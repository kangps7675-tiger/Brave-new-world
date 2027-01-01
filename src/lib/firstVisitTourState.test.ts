import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  isFirstVisitTourActive,
  resetFirstVisitTourActive,
  setFirstVisitTourActive,
} from "@/lib/firstVisitTourState";
import { shouldRenderFlashAlertOverlay } from "@/components/globe/FlashAlertOverlay";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

/**
 * 2026-12-30 실서버 확인 — 첫 진입 투어 말풍선(「1 / 8 · 처음이면 30초만」) 위에 속보 배너(FlashAlertOverlay)가
 * 그대로 덮여 본문과 「다음」·「투어 스킵」을 가렸다. 투어가 열려 있는 동안만 같은 상단 가운데 자리를 쓰는
 * 자동 알림을 잠시 내린다. 투어가 끝나거나 스킵되면(언마운트) 바로 풀린다.
 */
afterEach(() => {
  resetFirstVisitTourActive();
});

describe("첫 방문 투어 활성 상태 저장소", () => {
  it("처음에는 꺼져 있다", () => {
    expect(isFirstVisitTourActive()).toBe(false);
  });

  it("켜고 끄면 상태가 바뀌고, 같은 값은 그대로다", () => {
    setFirstVisitTourActive(true);
    expect(isFirstVisitTourActive()).toBe(true);
    setFirstVisitTourActive(true);
    expect(isFirstVisitTourActive()).toBe(true);
    setFirstVisitTourActive(false);
    expect(isFirstVisitTourActive()).toBe(false);
  });
});

describe("투어가 열려 있는 동안의 속보 배너 렌더 판단", () => {
  const base = {
    mounted: true,
    mobileBlocked: false,
    landingCurtainActive: false,
    suspended: false,
    showEdge: false,
    showBanner: false,
  };

  it("투어 중에는 배너·테두리가 서 있어도 그리지 않는다", () => {
    expect(
      shouldRenderFlashAlertOverlay({ ...base, firstVisitTourActive: true, showBanner: true }),
    ).toBe(false);
    expect(
      shouldRenderFlashAlertOverlay({ ...base, firstVisitTourActive: true, showEdge: true }),
    ).toBe(false);
    expect(
      shouldRenderFlashAlertOverlay({
        ...base,
        firstVisitTourActive: true,
        showBanner: true,
        showEdge: true,
      }),
    ).toBe(false);
  });

  it("투어가 끝나면(플래그 꺼짐) 예전처럼 배너·테두리를 그린다", () => {
    expect(shouldRenderFlashAlertOverlay({ ...base, showBanner: true })).toBe(true);
    expect(shouldRenderFlashAlertOverlay({ ...base, showEdge: true })).toBe(true);
  });

  it("모바일 차단은 투어 여부와 상관없이 언제나 먼저 막는다", () => {
    expect(
      shouldRenderFlashAlertOverlay({ ...base, mobileBlocked: true, showBanner: true }),
    ).toBe(false);
    expect(
      shouldRenderFlashAlertOverlay({
        ...base,
        mobileBlocked: true,
        firstVisitTourActive: true,
        showBanner: true,
      }),
    ).toBe(false);
  });
});

describe("투어 중 자동 알림 잠시 내리기 — 배선 확인", () => {
  it("FirstVisitTour는 화면에 떠 있는 동안 켜고, 언마운트·비활성에서 끈다", () => {
    const src = read("../components/FirstVisitTour.tsx");
    expect(src).toContain("setFirstVisitTourActive(true)");
    expect(src).toContain("return () => setFirstVisitTourActive(false);");
    expect(src).toContain("return undefined;");
  });

  it("FlashAlertOverlay는 투어 활성 훅을 읽어 렌더 판단에 넘긴다 — 소리는 id를 소비만 하고 울리지 않는다", () => {
    const src = read("../components/globe/FlashAlertOverlay.tsx");
    expect(src).toContain('import { useFirstVisitTourActive } from "@/lib/firstVisitTourState";');
    expect(src).toContain("const firstVisitTourActive = useFirstVisitTourActive();");
    expect(src).toContain("firstVisitTourActive,");
    expect(src).toContain("if (firstVisitTourActive) continue;");
    // 첫 진입 30초 사운드 유예는 그대로 flashAlertSound 모듈이 맡는다(손대지 않는다)
    const sound = read("./flashAlertSound.ts");
    expect(sound).toContain("isEntrySoundGraceActive(nowMs)");
  });

  it("같은 상단 가운데 자리를 쓰는 자동 알림도 투어 중에는 잠시 내린다", () => {
    expect(read("../components/globe/TravelAdvisoryBeacon.tsx")).toContain(
      "urgent && !firstVisitTourActive",
    );
    const bell = read("../components/globe/traderWall/MarketBellSwitch.tsx");
    expect(bell).toContain("useFirstVisitTourActive()");
    expect(bell).toContain("if (events.length === 0 || firstVisitTourActive) return null;");
    const poly = read("../components/globe/PolymarketNavChip.tsx");
    expect(poly).toContain("useFirstVisitTourActive()");
    expect(poly).toContain("!firstVisitTourActive && shouldShowSpikeCardStack(");
  });
});
