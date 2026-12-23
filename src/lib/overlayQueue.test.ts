import { describe, expect, it } from "vitest";
import {
  buildOverlayBannerCandidates,
  canShowOverlayBanner,
  resolveTopOverlayBanner,
} from "@/lib/overlayQueue";
import { STRAITDESK_CONFIG } from "@/config/straitdesk.config";
import {
  ACTIVE_LAYER_CAP_DEFAULT,
  ACTIVE_LAYER_CAP_ULTRA,
} from "@/lib/layerExclusiveCap";

describe("overlayQueue", () => {
  it("picks airRaid over maritime and coach", () => {
    expect(
      resolveTopOverlayBanner({
        airRaid: true,
        maritime: true,
        tensionCut: true,
        coach: true,
      }),
    ).toBe("airRaid");
  });

  it("picks maritime over tensionCut", () => {
    expect(
      resolveTopOverlayBanner({
        maritime: true,
        tensionCut: true,
        coach: true,
      }),
    ).toBe("maritime");
  });

  it("사용자가 연 코치는 제안형보다 앞, 위험·사건 고지보다 뒤", () => {
    expect(
      resolveTopOverlayBanner({
        coach: true,
        tensionCut: true,
        intro: true,
      }),
    ).toBe("coach");
    for (const urgent of [
      "airRaid",
      "adsbEmergency",
      "escalation",
      "exercise",
      "maritime",
    ] as const) {
      expect(resolveTopOverlayBanner({ coach: true, [urgent]: true })).toBe(urgent);
    }
  });

  it("제안형끼리: 긴장 컷 > 소개 안내", () => {
    const order = ["tensionCut", "intro"] as const;
    for (let i = 0; i < order.length; i += 1) {
      const c = Object.fromEntries(order.slice(i).map((k) => [k, true]));
      expect(resolveTopOverlayBanner(c)).toBe(order[i]);
    }
  });

  it("어떤 조합이든 화면에 허용되는 건 정확히 하나", () => {
    const kinds = Object.keys(STRAITDESK_CONFIG.overlay.bannerPriority) as Array<
      keyof typeof STRAITDESK_CONFIG.overlay.bannerPriority
    >;
    const all = Object.fromEntries(kinds.map((k) => [k, true]));
    const allowed = kinds.filter((k) => canShowOverlayBanner(k, all));
    expect(allowed).toEqual(["airRaid"]);
  });

  it("canShowOverlayBanner only for top", () => {
    const c = { airRaid: true, maritime: true, coach: true };
    expect(canShowOverlayBanner("airRaid", c)).toBe(true);
    expect(canShowOverlayBanner("maritime", c)).toBe(false);
    expect(canShowOverlayBanner("coach", c)).toBe(false);
  });

  it("returns null when empty", () => {
    expect(resolveTopOverlayBanner({})).toBeNull();
  });

  it("buildOverlayBannerCandidates suppresses banners when briefing busy", () => {
    const c = buildOverlayBannerCandidates({
      briefingBusy: true,
      airRaidOffer: true,
      adsbEmergencyOffer: true,
      escalationOffer: true,
      exerciseOffer: true,
      maritimeOffer: true,
      tensionSpike: true,
      coachActive: true,
      isEconomyViewer: false,
      entryGateOpen: false,
      modePickerOpen: false,
    });
    expect(c.airRaid).toBe(false);
    expect(c.maritime).toBe(false);
    expect(c.tensionCut).toBe(false);
    expect(c.coach).toBe(true);
  });

  it("buildOverlayBannerCandidates gates tension on economy viewer", () => {
    const c = buildOverlayBannerCandidates({
      briefingBusy: false,
      airRaidOffer: false,
      adsbEmergencyOffer: false,
      escalationOffer: false,
      exerciseOffer: false,
      maritimeOffer: false,
      tensionSpike: true,
      coachActive: false,
      isEconomyViewer: true,
      entryGateOpen: false,
      modePickerOpen: false,
    });
    expect(c.tensionCut).toBe(false);
  });

  it("buildOverlayBannerCandidates: 소개 안내는 브리핑·게이트 중엔 빠진다", () => {
    const base = {
      briefingBusy: false,
      airRaidOffer: false,
      adsbEmergencyOffer: false,
      escalationOffer: false,
      exerciseOffer: false,
      maritimeOffer: false,
      tensionSpike: false,
      coachActive: false,
      introOpen: true,
      isEconomyViewer: false,
      entryGateOpen: false,
      modePickerOpen: false,
    };
    expect(buildOverlayBannerCandidates(base)).toMatchObject({ intro: true });
    expect(buildOverlayBannerCandidates({ ...base, briefingBusy: true })).toMatchObject({
      intro: false,
    });
    expect(buildOverlayBannerCandidates({ ...base, entryGateOpen: true })).toMatchObject({
      intro: false,
    });
  });

  it("첫 진입 「무엇을 볼까요?」가 열려 있으면 UKMTO·경보·오퍼 배너를 하나도 띄우지 않는다", () => {
    const c = buildOverlayBannerCandidates({
      briefingBusy: false,
      airRaidOffer: true,
      adsbEmergencyOffer: true,
      escalationOffer: true,
      exerciseOffer: true,
      maritimeOffer: true,
      tensionSpike: true,
      coachActive: true,
      introOpen: true,
      isEconomyViewer: false,
      entryGateOpen: false,
      modePickerOpen: false,
      onboardingOpen: true,
    });
    expect(Object.values(c).every((v) => v === false)).toBe(true);
    expect(resolveTopOverlayBanner(c)).toBeNull();
  });

  it("안내가 닫히면 막혀 있던 UKMTO(maritime) 제안이 그제서야 후보가 된다", () => {
    const base = {
      briefingBusy: false,
      airRaidOffer: false,
      adsbEmergencyOffer: false,
      escalationOffer: false,
      exerciseOffer: false,
      maritimeOffer: true,
      tensionSpike: false,
      coachActive: false,
      isEconomyViewer: false,
      entryGateOpen: false,
      modePickerOpen: false,
    };
    expect(resolveTopOverlayBanner(buildOverlayBannerCandidates({ ...base, onboardingOpen: true }))).toBeNull();
    expect(resolveTopOverlayBanner(buildOverlayBannerCandidates({ ...base, onboardingOpen: false }))).toBe("maritime");
  });
});

describe("straitdesk.config SSOT", () => {
  it("layer caps match config", () => {
    expect(ACTIVE_LAYER_CAP_DEFAULT).toBe(STRAITDESK_CONFIG.caps.fullModeMaxLayers);
    expect(ACTIVE_LAYER_CAP_ULTRA).toBe(STRAITDESK_CONFIG.caps.ultraLiteMaxLayers);
  });

  it("overlay priorities match config", () => {
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.airRaid).toBe(10);
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.coach).toBe(45);
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.tensionCut).toBe(50);
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.intro).toBe(60);
  });
});
