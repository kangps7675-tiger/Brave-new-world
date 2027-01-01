import { describe, expect, it } from "vitest";
import { GLOBE_MODE_IDS } from "@/lib/globeModes";
import {
  MODE_ISOLATION_SUMMARY,
  MODE_SURFACES,
  MODE_SURFACE_IDS,
  isModeSurfaceVisible,
  modesForSurface,
  visibleSurfacesForMode,
} from "@/lib/modeVisibility";

describe("모드별 콜아웃·배너 격리 표 (2027-01-01 「관련있는 것들만 각 창에 뜨는걸로」)", () => {
  it("표에 오른 표면은 4모드 중 하나 이상에서만 보이고, 모든 표면은 정확히 한 묶음에 속한다", () => {
    for (const surface of MODE_SURFACE_IDS) {
      const modes = modesForSurface(surface);
      expect(modes.length, surface).toBeGreaterThan(0);
      for (const m of modes) expect(GLOBE_MODE_IDS, surface).toContain(m);
    }
    // 「여러 모드에 같은 배너」는 분쟁 속보 목록(지도 모드 둘) 하나만 허용한다
    const multi = MODE_SURFACE_IDS.filter((s) => MODE_SURFACES[s].modes.length > 1);
    expect(multi.sort()).toEqual(
      [
        "country-impact-panel",
        "first-signal-hero",
        "news-spot-sidebar",
        "pre-event-scrubber",
        "travel-advisory-beacon",
      ].sort(),
    );
  });

  it("1 시장 — 금융·거시·기업 속보와 시장 급변만. 지도 분쟁·인프라·GPS 재밍 카드는 숨긴다", () => {
    expect(isModeSurfaceVisible("macro-banner", "trader")).toBe(true);
    expect(isModeSurfaceVisible("asset-flash", "trader")).toBe(true);
    expect(isModeSurfaceVisible("market-session-flash", "trader")).toBe(true);
    expect(isModeSurfaceVisible("conditional-alerts", "trader")).toBe(true);
    expect(isModeSurfaceVisible("trader-flash-banner", "trader")).toBe(true);
    for (const hidden of [
      "gps-jam-card",
      "observe-legend",
      "tactical-legend",
      "physical-anomaly-flash",
      "grid-bgp-flash",
      "theater-convergence-flash",
      "convergence-spotlight",
      "news-spot-sidebar",
    ] as const) {
      expect(isModeSurfaceVisible(hidden, "trader"), hidden).toBe(false);
    }
  });

  it("2 예측 — 국가 강조·계약 카드·확률 콜아웃만. 실물시장 급변 배너·분쟁/인프라 감시자·속보 목록은 숨긴다", () => {
    for (const shown of [
      "prediction-spike-callout",
      "prediction-country-highlight",
      "prediction-panel",
      "prediction-contract-card",
    ] as const) {
      expect(isModeSurfaceVisible(shown, "prediction"), shown).toBe(true);
    }
    for (const hidden of [
      "macro-banner",
      "asset-flash",
      "market-session-flash",
      "conditional-alerts",
      "grid-bgp-flash",
      "physical-anomaly-flash",
      "theater-convergence-flash",
      "convergence-spotlight",
      "gps-jam-card",
      "news-spot-sidebar",
      "carrier-range-chip",
      "observe-legend",
      "tactical-legend",
      "first-signal-hero",
      "pre-event-scrubber",
      "travel-advisory-beacon",
      "country-impact-panel",
    ] as const) {
      expect(isModeSurfaceVisible(hidden, "prediction"), hidden).toBe(false);
    }
  });

  it("3 분쟁 — 교전·군사 핀과 수렴 경보만. 인프라 범례·GPS 재밍 카드·시장 급변 배너는 숨긴다", () => {
    for (const shown of [
      "theater-convergence-flash",
      "convergence-spotlight",
      "carrier-range-chip",
      "tactical-legend",
      "news-spot-sidebar",
    ] as const) {
      expect(isModeSurfaceVisible(shown, "tactical"), shown).toBe(true);
    }
    for (const hidden of [
      "macro-banner",
      "asset-flash",
      "market-session-flash",
      "grid-bgp-flash",
      "physical-anomaly-flash",
      "gps-jam-card",
      "observe-legend",
      "prediction-panel",
    ] as const) {
      expect(isModeSurfaceVisible(hidden, "tactical"), hidden).toBe(false);
    }
  });

  it("4 인프라 — 물리/OSINT 레이어와 신호 배너만. 교전 수렴 경보·시장 급변 배너는 숨긴다", () => {
    for (const shown of [
      "grid-bgp-flash",
      "physical-anomaly-flash",
      "gps-jam-card",
      "observe-legend",
      "first-signal-hero",
      "pre-event-scrubber",
    ] as const) {
      expect(isModeSurfaceVisible(shown, "observe"), shown).toBe(true);
    }
    for (const hidden of [
      "macro-banner",
      "asset-flash",
      "market-session-flash",
      "theater-convergence-flash",
      "convergence-spotlight",
      "carrier-range-chip",
      "tactical-legend",
      "conditional-alerts",
    ] as const) {
      expect(isModeSurfaceVisible(hidden, "observe"), hidden).toBe(false);
    }
  });

  it("모드별 요약은 4모드 모두 있고 서로 다르다", () => {
    expect(Object.keys(MODE_ISOLATION_SUMMARY).sort()).toEqual([...GLOBE_MODE_IDS].sort());
    for (const mode of GLOBE_MODE_IDS) {
      expect(MODE_ISOLATION_SUMMARY[mode].length).toBeGreaterThan(0);
      expect(visibleSurfacesForMode(mode).length).toBeGreaterThan(0);
    }
    expect(MODE_ISOLATION_SUMMARY.trader).not.toEqual(MODE_ISOLATION_SUMMARY.observe);
  });
});
