import { describe, expect, it, vi } from "vitest";
import { altitudeToMapLibreZoom } from "@/lib/mapLibreBasemap";
import type { PreConflictFlashpoint } from "@/lib/preConflictConvergence";
import {
  POLYMARKET_ALERT_FALLBACK_OPEN_MS,
  POLYMARKET_ALERT_FOCUS_BEARING,
  POLYMARKET_ALERT_FOCUS_PITCH,
  POLYMARKET_ALERT_MAX_ZOOM,
  POLYMARKET_ALERT_MIN_ZOOM,
  POLYMARKET_ALERT_ZOOM,
  executePolymarketAlertOpen,
  isValidPolymarketAlertCoords,
  planPolymarketAlertOpen,
  preloadPolymarketAlertFocusDictionaries,
  resetPolymarketAlertFocusDictionariesForTest,
  resolvePolymarketAlertRegion,
  type PolymarketAlertMarketLike,
} from "./alertFocus";

/**
 * 폴리마켓 급변 알림 클릭 → 연관 지역 flyTo.
 *  - 질문에서 연관 지역 좌표를 결정론적으로 찾는다(사전 밖이면 null — 날리지 않는다)
 *  - (0,0)·NaN 은 «좌표 없음»
 *  - 줌은 4.5~6.5, 모션 줄이기·라이트 모드는 즉시 이동(duration 0)
 */

const UNRELATED: PolymarketAlertMarketLike = {
  question: "Will Bitcoin close above $150,000 on December 31?",
};

describe("isValidPolymarketAlertCoords", () => {
  it("실제 좌표는 통과한다", () => {
    expect(isValidPolymarketAlertCoords(26.5667, 56.25)).toBe(true);
    expect(isValidPolymarketAlertCoords(-33.9, 18.4)).toBe(true);
    expect(isValidPolymarketAlertCoords(0.01, 0)).toBe(true);
  });

  it("(0,0)·NaN·범위 밖·숫자 아님은 거짓 — 기니만 한복판으로 날리지 않는다", () => {
    expect(isValidPolymarketAlertCoords(0, 0)).toBe(false);
    expect(isValidPolymarketAlertCoords(Number.NaN, 56.25)).toBe(false);
    expect(isValidPolymarketAlertCoords(26.5, Number.POSITIVE_INFINITY)).toBe(false);
    expect(isValidPolymarketAlertCoords(95, 56.25)).toBe(false);
    expect(isValidPolymarketAlertCoords(26.5, 200)).toBe(false);
    expect(isValidPolymarketAlertCoords(null, 56.25)).toBe(false);
    expect(isValidPolymarketAlertCoords("26.5", 56.25)).toBe(false);
  });
});

describe("resolvePolymarketAlertRegion — 질문 → 연관 지역", () => {
  it("질문이 해역 이름을 직접 말하면 그 해역이 가장 정확하다 — 호르무즈", () => {
    const region = resolvePolymarketAlertRegion({
      question: "Will Iran close the Strait of Hormuz before 2027?",
      focus: { lat: 35.7, lng: 51.4, labelKo: "이란", labelEn: "Iran" },
    });
    expect(region).not.toBeNull();
    expect(region!.source).toBe("gazetteer");
    expect(region!.precision).toBe("region");
    expect(region!.labelEn).toBe("Strait of Hormuz");
    expect(region!.lat).toBeCloseTo(26.5667, 3);
    expect(region!.lng).toBeCloseTo(56.25, 3);
    expect(region!.zoom).toBe(POLYMARKET_ALERT_ZOOM.region);
  });

  it("도시 이름이 질문에 있으면 도시 스케일 — 포크로우스크(우크라이나)", () => {
    const region = resolvePolymarketAlertRegion({
      question: "Will Russia capture Pokrovsk by March 2026?",
      focus: { lat: 55.75, lng: 37.6, labelKo: "러시아", labelEn: "Russia" },
    });
    expect(region).not.toBeNull();
    expect(region!.source).toBe("gazetteer");
    expect(region!.precision).toBe("city");
    expect(region!.labelEn).toBe("Pokrovsk");
    expect(region!.lat).toBeCloseTo(48.282, 3);
    expect(region!.lng).toBeCloseTo(37.1828, 3);
    expect(region!.zoom).toBe(POLYMARKET_ALERT_ZOOM.city);
  });

  it("해역·도시 이름이 없으면 마켓의 초점(서버 keywords)을 쓴다 — 베네수엘라", () => {
    const region = resolvePolymarketAlertRegion({
      question: "Will the US strike Venezuela before 2027?",
      focus: { lat: 8.0, lng: -66.0, labelKo: "베네수엘라", labelEn: "Venezuela" },
    });
    expect(region).not.toBeNull();
    expect(region!.source).toBe("market-focus");
    expect(region!.precision).toBe("country");
    expect(region!.lat).toBe(8.0);
    expect(region!.lng).toBe(-66.0);
    expect(region!.labelKo).toBe("베네수엘라");
    expect(region!.zoom).toBe(POLYMARKET_ALERT_ZOOM.country);
  });

  it("초점이 비어 있으면 키워드 주체에서 다시 찾는다", () => {
    const region = resolvePolymarketAlertRegion({
      question: "Will the US strike Venezuela before 2027?",
      focus: null,
    });
    expect(region).not.toBeNull();
    expect(region!.source).toBe("keywords");
    expect(region!.precision).toBe("country");
    expect(region!.labelKo).toBe("베네수엘라");
    expect(region!.lat).toBeCloseTo(8.0, 2);
    expect(region!.lng).toBeCloseTo(-66.0, 2);
  });

  it("해역형 주체(수에즈·파나마 운하)는 나라보다 좁은 해역 스케일로", () => {
    const suez = resolvePolymarketAlertRegion({
      question: "Will the Suez Canal close before 2027?",
      focus: { lat: 30.0, lng: 32.6, labelKo: "수에즈", labelEn: "Suez" },
    });
    expect(suez).not.toBeNull();
    expect(suez!.precision).toBe("region");
    expect(suez!.zoom).toBe(POLYMARKET_ALERT_ZOOM.region);
  });

  it("화약고 사전 — 화약고를 가리키는 말이 질문에 있으면 그 권역", () => {
    const flashpoint: PreConflictFlashpoint = {
      id: "fp-test",
      nameKo: "시험 화약고",
      nameEn: "Test flashpoint",
      placeKo: "",
      placeEn: "",
      lat: 12.3,
      lng: 45.6,
      boxes: [],
      keywords: ["quux"],
    };
    const region = resolvePolymarketAlertRegion(
      { question: "Will quux escalations happen in 2026?" },
      { flashpoints: [flashpoint], world: null },
    );
    expect(region).not.toBeNull();
    expect(region!.source).toBe("flashpoint");
    expect(region!.precision).toBe("region");
    expect(region!.lat).toBe(12.3);
    expect(region!.lng).toBe(45.6);
    expect(region!.labelKo).toBe("시험 화약고");
    expect(region!.zoom).toBe(POLYMARKET_ALERT_ZOOM.region);
  });

  it("세계 도시 사전은 마지막 폴백 — 도시 스케일", () => {
    const region = resolvePolymarketAlertRegion(
      { question: "Will the zzz event happen in 2026?" },
      {
        flashpoints: [],
        world: () => ({
          lat: -33.92,
          lng: 18.42,
          label: "Cape Town",
          country: "South Africa",
          precision: "city",
          partIndex: 0,
        }),
      },
    );
    expect(region).not.toBeNull();
    expect(region!.source).toBe("world-place");
    expect(region!.precision).toBe("city");
    expect(region!.lat).toBeCloseTo(-33.92, 2);
    expect(region!.zoom).toBe(POLYMARKET_ALERT_ZOOM.city);
  });

  it("세계 도시 사전의 나라 대표 도시(country-rep)는 나라 스케일로", () => {
    const region = resolvePolymarketAlertRegion(
      { question: "Will the zzz event happen in 2026?" },
      {
        flashpoints: [],
        world: () => ({
          lat: 19.43,
          lng: -99.13,
          label: "Mexico City",
          country: "Mexico",
          precision: "country-rep",
          partIndex: 0,
        }),
      },
    );
    expect(region).not.toBeNull();
    expect(region!.source).toBe("world-place");
    expect(region!.precision).toBe("country");
    expect(region!.zoom).toBe(POLYMARKET_ALERT_ZOOM.country);
  });

  it("무관한 질문은 null — 날아가지 않는다", () => {
    expect(resolvePolymarketAlertRegion(UNRELATED, { flashpoints: [], world: null })).toBeNull();
    expect(resolvePolymarketAlertRegion(null)).toBeNull();
    expect(resolvePolymarketAlertRegion({ question: "   " })).toBeNull();
  });

  it("(0,0)·NaN 초점은 믿지 않는다 — 기니만으로 날리지 않는다", () => {
    expect(resolvePolymarketAlertRegion({ ...UNRELATED, focus: { lat: 0, lng: 0 } }, { flashpoints: [], world: null })).toBeNull();
    expect(
      resolvePolymarketAlertRegion({ ...UNRELATED, focus: { lat: Number.NaN, lng: 10 } }, { flashpoints: [], world: null }),
    ).toBeNull();
    expect(
      resolvePolymarketAlertRegion({ ...UNRELATED, focus: { lat: 0, lng: 0 } }, { flashpoints: [], world: null }),
    ).toBeNull();
  });
});

describe("planPolymarketAlertOpen — 알림 클릭 시 지도 처리", () => {
  const market: PolymarketAlertMarketLike = {
    question: "Will Iran close the Strait of Hormuz before 2027?",
    focus: { lat: 35.7, lng: 51.4, labelKo: "이란", labelEn: "Iran" },
  };

  it("평소에는 착지 펄스 뒤 여는 비행 + 줌인 — 착지 줌은 4.5~6.5 안", () => {
    const plan = planPolymarketAlertOpen(market);
    expect(plan.kind).toBe("fly");
    if (plan.kind !== "fly") return;
    expect(plan.zoomIn).toBe(true);
    expect(plan.lat).toBeCloseTo(26.5667, 3);
    expect(plan.lng).toBeCloseTo(56.25, 3);
    const zoom = altitudeToMapLibreZoom(plan.altitude);
    expect(zoom).toBeGreaterThanOrEqual(POLYMARKET_ALERT_MIN_ZOOM);
    expect(zoom).toBeLessThanOrEqual(POLYMARKET_ALERT_MAX_ZOOM);
    expect(zoom).toBeCloseTo(POLYMARKET_ALERT_ZOOM.region, 1);
    expect(plan.pitch).toBe(POLYMARKET_ALERT_FOCUS_PITCH);
    expect(plan.bearing).toBe(POLYMARKET_ALERT_FOCUS_BEARING);
  });

  it("모든 정밀도의 착지 줌이 4.5~6.5 안이다", () => {
    for (const zoom of Object.values(POLYMARKET_ALERT_ZOOM)) {
      expect(zoom).toBeGreaterThanOrEqual(POLYMARKET_ALERT_MIN_ZOOM);
      expect(zoom).toBeLessThanOrEqual(POLYMARKET_ALERT_MAX_ZOOM);
    }
  });

  it("모션 줄이기 설정이면 긴 애니메이션 없이 즉시 이동(jump, 0ms)", () => {
    const plan = planPolymarketAlertOpen(market, { reducedMotion: true });
    expect(plan.kind).toBe("jump");
    if (plan.kind !== "jump") return;
    expect(plan.durationMs).toBe(0);
    expect(plan.altitude).toBeGreaterThan(0);
    expect(plan.lat).toBeCloseTo(26.5667, 3);
    expect(plan.lng).toBeCloseTo(56.25, 3);
  });

  it("라이트 모드(ultraLite)도 즉시 이동(jump)으로 처리한다", () => {
    const plan = planPolymarketAlertOpen(market, { liteMode: true });
    expect(plan.kind).toBe("jump");
    if (plan.kind !== "jump") return;
    expect(plan.durationMs).toBe(0);
    expect(plan.altitude).toBeGreaterThan(0);
  });

  it("연관 지역이 없으면 날리지 않고 창만 연다(open-only)", () => {
    expect(planPolymarketAlertOpen(UNRELATED, { dictionaries: { flashpoints: [], world: null } })).toEqual({
      kind: "open-only",
      reason: "no-region",
    });
    expect(planPolymarketAlertOpen(null)).toEqual({ kind: "open-only", reason: "no-region" });
    // 모션 줄이기여도 연관 지역이 없으면 open-only
    expect(planPolymarketAlertOpen(UNRELATED, { reducedMotion: true, dictionaries: { flashpoints: [], world: null } }).kind).toBe(
      "open-only",
    );
  });
});

describe("executePolymarketAlertOpen — 판단을 호출로", () => {
  const market: PolymarketAlertMarketLike = {
    question: "Will Iran close the Strait of Hormuz before 2027?",
    focus: { lat: 35.7, lng: 51.4 },
  };

  it("fly — flyThenOpen(zoomIn)에 좌표·고도·open을 넘기고 flyTo 는 부르지 않는다", () => {
    const plan = planPolymarketAlertOpen(market);
    expect(plan.kind).toBe("fly");
    if (plan.kind !== "fly") return;
    const open = vi.fn();
    const flyThenOpen = vi.fn();
    const flyTo = vi.fn();
    executePolymarketAlertOpen(plan, { open, flyThenOpen, flyTo });
    expect(flyThenOpen).toHaveBeenCalledTimes(1);
    const req = flyThenOpen.mock.calls[0]![0];
    expect(req.coords).toEqual({ lat: plan.lat, lng: plan.lng });
    expect(req.altitude).toBe(plan.altitude);
    expect(req.zoomIn).toBe(true);
    expect(typeof req.open).toBe("function");
    // 착지 뒤 열리도록 — 지금 바로 열지 않는다
    expect(open).not.toHaveBeenCalled();
    req.open();
    expect(open).toHaveBeenCalledTimes(1);
    expect(flyTo).not.toHaveBeenCalled();
  });

  it("jump — flyTo(duration 0)로 즉시 이동한 뒤 바로 창을 연다", () => {
    const plan = planPolymarketAlertOpen(market, { reducedMotion: true });
    expect(plan.kind).toBe("jump");
    if (plan.kind !== "jump") return;
    const open = vi.fn();
    const flyThenOpen = vi.fn();
    const flyTo = vi.fn();
    executePolymarketAlertOpen(plan, { open, flyThenOpen, flyTo });
    expect(flyTo).toHaveBeenCalledTimes(1);
    const [lat, lng, altitude, durationMs, camera] = flyTo.mock.calls[0]!;
    expect(lat).toBeCloseTo(26.5667, 3);
    expect(lng).toBeCloseTo(56.25, 3);
    expect(altitude).toBe(plan.altitude);
    expect(durationMs).toBe(0);
    expect(camera).toEqual({ pitch: POLYMARKET_ALERT_FOCUS_PITCH, bearing: POLYMARKET_ALERT_FOCUS_BEARING });
    expect(open).toHaveBeenCalledTimes(1);
    expect(flyThenOpen).not.toHaveBeenCalled();
  });

  it("open-only — 창만 연다(flyThenOpen·flyTo 호출 없음)", () => {
    const plan = planPolymarketAlertOpen(UNRELATED, { dictionaries: { flashpoints: [], world: null } });
    const open = vi.fn();
    const flyThenOpen = vi.fn();
    const flyTo = vi.fn();
    executePolymarketAlertOpen(plan, { open, flyThenOpen, flyTo });
    expect(open).toHaveBeenCalledTimes(1);
    expect(flyThenOpen).not.toHaveBeenCalled();
    expect(flyTo).not.toHaveBeenCalled();
  });

  it("flyThenOpen 이 없으면 flyTo 뒤 780ms 에 창을 연다", () => {
    const plan = planPolymarketAlertOpen(market);
    const open = vi.fn();
    const flyTo = vi.fn();
    let scheduled: (() => void) | null = null;
    let scheduledMs = -1;
    executePolymarketAlertOpen(plan, {
      open,
      flyTo,
      setTimeout: (fn, ms) => {
        scheduled = fn;
        scheduledMs = ms;
        return 0;
      },
    });
    expect(flyTo).toHaveBeenCalledTimes(1);
    expect(flyTo.mock.calls[0]![3]).toBe(900);
    expect(open).not.toHaveBeenCalled();
    expect(scheduledMs).toBe(POLYMARKET_ALERT_FALLBACK_OPEN_MS);
    expect(scheduled).not.toBeNull();
    (scheduled as unknown as () => void)();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("flyThenOpen 도 flyTo 도 없으면 바로 창만 연다", () => {
    const plan = planPolymarketAlertOpen(market);
    const open = vi.fn();
    executePolymarketAlertOpen(plan, { open });
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe("preloadPolymarketAlertFocusDictionaries — 느린 사전 불러오기", () => {
  it("화약고·세계 도시 사전을 불러 온 뒤에는 세계 도시만 아는 질문도 도시로 잡힌다", async () => {
    resetPolymarketAlertFocusDictionariesForTest();
    await expect(preloadPolymarketAlertFocusDictionaries()).resolves.toBeUndefined();
    const region = resolvePolymarketAlertRegion({
      question: "Will the summit in Ulaanbaatar happen in 2026?",
    });
    expect(region).not.toBeNull();
    expect(region!.source).toBe("world-place");
    expect(region!.precision).toBe("city");
    expect(region!.lat).toBeCloseTo(47.919, 2);
    expect(region!.lng).toBeCloseTo(106.915, 2);
    resetPolymarketAlertFocusDictionariesForTest();
  });
});
