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

  it("picks tickerSpike over tensionCut and after maritime", () => {
    expect(
      resolveTopOverlayBanner({
        tickerSpike: true,
        tensionCut: true,
        coach: true,
      }),
    ).toBe("tickerSpike");
    expect(
      resolveTopOverlayBanner({
        maritime: true,
        tickerSpike: true,
      }),
    ).toBe("maritime");
  });

  it("picks tensionCut over hotTheater", () => {
    expect(
      resolveTopOverlayBanner({
        tensionCut: true,
        hotTheater: true,
      }),
    ).toBe("tensionCut");
  });

  it("사용자가 연 코치는 제안형보다 앞, 위험·사건 고지보다 뒤", () => {
    expect(
      resolveTopOverlayBanner({
        coach: true,
        tensionCut: true,
        hotTheater: true,
        intro: true,
        tourInvite: true,
        ultraLite: true,
      }),
    ).toBe("coach");
    for (const urgent of [
      "airRaid",
      "adsbEmergency",
      "escalation",
      "exercise",
      "maritime",
      "tickerSpike",
    ] as const) {
      expect(resolveTopOverlayBanner({ coach: true, [urgent]: true })).toBe(urgent);
    }
  });

  it("제안형끼리: 긴장 컷 > 핫 전장 > 순회 소개 > 투어 초대 > Ultra-Lite", () => {
    const order = ["tensionCut", "hotTheater", "intro", "tourInvite", "ultraLite"] as const;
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
      tickerSpikeOffer: true,
      tensionSpike: true,
      hotTheaterOffer: true,
      coachActive: true,
      ultraLiteOffer: true,
      isEconomyViewer: false,
      entryGateOpen: false,
      modePickerOpen: false,
    });
    expect(c.airRaid).toBe(false);
    expect(c.maritime).toBe(false);
    expect(c.tickerSpike).toBe(false);
    expect(c.tensionCut).toBe(false);
    expect(c.hotTheater).toBe(false);
    expect(c.ultraLite).toBe(false);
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
      tickerSpikeOffer: true,
      tensionSpike: true,
      hotTheaterOffer: true,
      coachActive: false,
      ultraLiteOffer: true,
      isEconomyViewer: true,
      entryGateOpen: false,
      modePickerOpen: false,
    });
    expect(c.tensionCut).toBe(false);
    expect(c.tickerSpike).toBe(true);
    expect(c.hotTheater).toBe(true);
    expect(c.ultraLite).toBe(true);
  });

  it("buildOverlayBannerCandidates: 순회 소개·투어 초대는 브리핑·게이트 중엔 빠진다", () => {
    const base = {
      briefingBusy: false,
      airRaidOffer: false,
      adsbEmergencyOffer: false,
      escalationOffer: false,
      exerciseOffer: false,
      maritimeOffer: false,
      tickerSpikeOffer: false,
      tensionSpike: false,
      hotTheaterOffer: false,
      coachActive: false,
      introOpen: true,
      tourInviteOffer: true,
      ultraLiteOffer: false,
      isEconomyViewer: false,
      entryGateOpen: false,
      modePickerOpen: false,
    };
    expect(buildOverlayBannerCandidates(base)).toMatchObject({ intro: true, tourInvite: true });
    expect(buildOverlayBannerCandidates({ ...base, briefingBusy: true })).toMatchObject({
      intro: false,
      tourInvite: false,
    });
    expect(buildOverlayBannerCandidates({ ...base, entryGateOpen: true })).toMatchObject({
      intro: false,
      tourInvite: false,
    });
  });

  it("picks coach over ultraLite", () => {
    expect(
      resolveTopOverlayBanner({
        coach: true,
        ultraLite: true,
      }),
    ).toBe("coach");
  });
});

describe("straitdesk.config SSOT", () => {
  it("layer caps match config", () => {
    expect(ACTIVE_LAYER_CAP_DEFAULT).toBe(STRAITDESK_CONFIG.caps.fullModeMaxLayers);
    expect(ACTIVE_LAYER_CAP_ULTRA).toBe(STRAITDESK_CONFIG.caps.ultraLiteMaxLayers);
  });

  it("overlay priorities match config", () => {
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.airRaid).toBe(10);
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.tickerSpike).toBe(42);
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.coach).toBe(45);
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.hotTheater).toBe(55);
    expect(STRAITDESK_CONFIG.overlay.bannerPriority.ultraLite).toBe(65);
  });
});
