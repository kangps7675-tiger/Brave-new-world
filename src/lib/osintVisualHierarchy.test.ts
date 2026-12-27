import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";
import {
  FIRST_SCREEN_BREAKING_OFF,
  FIRST_SCREEN_BREAKING_ON,
  LOW_SPEC_FIRST_VISIT_OFF,
} from "@/lib/firstScreenLayers";
import { countActiveLayers, ACTIVE_LAYER_CAP_DEFAULT, ACTIVE_LAYER_CAP_ULTRA } from "@/lib/layerExclusiveCap";
import {
  OSINT_COMPACT_CORE_ON,
  OSINT_GROUPS,
  OSINT_INFRA_KEYS,
  OSINT_LAYER_ITEMS,
  OSINT_OBSERVE_OFF_KEYS,
  OSINT_OBSERVE_PRESET_ON,
  OSINT_TERRAIN_WAR_ON,
  applyOsintViewPatch,
  isOsintItemOn,
  osintGroupCounts,
  osintItemsForGroup,
  osintOverallCounts,
  osintViewPatch,
  osintViewRole,
} from "@/lib/osintVisualHierarchy";

describe("OSINT 레이어 목록 — 실제 토글만 가리킨다", () => {
  it("모든 항목의 prefKey가 DEFAULT_LAYER_PREFS에 불리언으로 존재한다", () => {
    for (const item of OSINT_LAYER_ITEMS) {
      expect(Object.prototype.hasOwnProperty.call(DEFAULT_LAYER_PREFS, item.prefKey)).toBe(true);
      expect(typeof DEFAULT_LAYER_PREFS[item.prefKey]).toBe("boolean");
    }
  });

  it("id와 prefKey가 항목마다 하나뿐이다", () => {
    const ids = OSINT_LAYER_ITEMS.map((i) => i.id);
    const keys = OSINT_LAYER_ITEMS.map((i) => i.prefKey as string);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("모든 항목은 정의된 그룹에 속하고 그룹 합이 전체와 같다", () => {
    let sum = 0;
    for (const g of OSINT_GROUPS) sum += osintItemsForGroup(g.id).length;
    expect(sum).toBe(OSINT_LAYER_ITEMS.length);
  });

  it("기존 레이어 패널의 대표 레이어(신호·해상·네트워크·에너지·군사)가 빠짐없이 들어 있다", () => {
    const keys = new Set(OSINT_LAYER_ITEMS.map((i) => i.prefKey as string));
    for (const must of [
      "showFirmsFires",
      "showConflictEvents",
      "showUkmtoIncidents",
      "showNavareaWarnings",
      "showMilitaryActivity",
      "showGpsInterference",
      "showMilitaryBases",
      "showIntelHotspots",
      "showMilitaryExercises",
      "showMissileSilos",
      "showAis",
      "showShippingLanes",
      "showSubmarineCables",
      "showInternetExchanges",
      "showAiDataCenters",
      "showOilPipelines",
      "showGasPipelines",
      "showSubseaPipelines",
      "showLngTerminals",
      "showCrinkInfraPowerLine",
      "showGemSteel",
      "showNuclearSites",
      "showNightSide",
      "showStrikeFlash",
    ]) {
      expect(keys.has(must)).toBe(true);
    }
  });

  it("그룹별 켜짐/전체와 전체 합이 맞는다", () => {
    const prefs: Partial<LayerPrefs> = { ...DEFAULT_LAYER_PREFS, showFirmsFires: true, showSubmarineCables: true };
    const sig = osintGroupCounts(prefs, "signals");
    expect(sig.on).toBeGreaterThanOrEqual(1);
    expect(osintGroupCounts(prefs, "network").on).toBe(1);
    const all = osintOverallCounts(prefs);
    expect(all.total).toBe(OSINT_LAYER_ITEMS.length);
    expect(isOsintItemOn(prefs, OSINT_LAYER_ITEMS.find((i) => i.prefKey === "showFirmsFires")!)).toBe(true);
  });

  it("지역·국가 하드코딩이 없다(전 세계 공통)", () => {
    for (const item of OSINT_LAYER_ITEMS) {
      expect(/\b(iraq|iran|israel|ukraine|taiwan|korea|hormuz|red sea)\b/i.test(item.ko)).toBe(false);
    }
  });
});

describe("보기 역할 분리 — 관측창 / 모바일 / 지형", () => {
  /** 실제 첫 방문 기준선 — 속보 첫 화면(ON/OFF 목록)을 먼저 적용한 상태 */
  function breakingBaseline(lowSpec: boolean): LayerPrefs {
    const next: Record<string, unknown> = { ...DEFAULT_LAYER_PREFS };
    for (const key of FIRST_SCREEN_BREAKING_OFF) next[key] = false;
    for (const [key, on] of Object.entries(FIRST_SCREEN_BREAKING_ON)) {
      if (on === true) next[key] = true;
    }
    if (lowSpec) for (const key of LOW_SPEC_FIRST_VISIT_OFF) next[key] = false;
    return next as unknown as LayerPrefs;
  }

  it("역할 판정: 지형이면 지형, 아니면 좁은 화면=모바일 관측, 넓으면 관측창", () => {
    expect(osintViewRole({ compact: false, terrain: false })).toBe("observe-intel");
    expect(osintViewRole({ compact: true, terrain: false })).toBe("observe-compact");
    expect(osintViewRole({ compact: false, terrain: true })).toBe("terrain-war");
    expect(osintViewRole({ compact: true, terrain: true })).toBe("terrain-war");
  });

  it("관측창: 야경 OFF, 인프라·신호 ON, 레이어 상한(30) 안에 머문다", () => {
    const patch = osintViewPatch("observe-intel") as Record<string, unknown>;
    expect(patch.showNightSide).toBe(false);
    for (const key of OSINT_OBSERVE_PRESET_ON) expect(patch[key as string]).toBe(true);
    for (const key of OSINT_OBSERVE_OFF_KEYS) expect(patch[key as string]).toBe(false);
    // 3계열 핵심 인프라가 프리셋에 들어 있다
    for (const key of [
      "showSubmarineCables",
      "showShippingLanes",
      "showOilPipelines",
      "showGasPipelines",
      "showAiDataCenters",
      "showInternetExchanges",
    ] as const) {
      expect(patch[key as string]).toBe(true);
    }
    const next = applyOsintViewPatch(breakingBaseline(false), "observe-intel");
    expect(countActiveLayers(next)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
  });

  it("모바일(좁은 화면): 가벼운 핵심만 ON, 무거운 인프라 선은 OFF, 야경 OFF", () => {
    const patch = osintViewPatch("observe-compact") as Record<string, unknown>;
    expect(patch.showNightSide).toBe(false);
    for (const key of OSINT_INFRA_KEYS) expect(patch[key as string]).toBe(false);
    for (const key of OSINT_COMPACT_CORE_ON) expect(patch[key as string]).toBe(true);
    const next = applyOsintViewPatch(breakingBaseline(true), "observe-compact");
    expect(next.showSubmarineCables).toBe(false);
    expect(next.showOilPipelines).toBe(false);
    expect(next.showShippingLanes).toBe(false);
    expect(next.showInternetExchanges).toBe(false);
    expect(next.showFirmsFires).toBe(true);
    expect(next.showConflictEvents).toBe(true);
    expect(next.showUkmtoIncidents).toBe(true);
    // 좁은 화면은 Ultra 상한(16)을 넘지 않는다
    expect(countActiveLayers(next)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_ULTRA);
  });

  it("지형: 전쟁 속보 중심 — 인프라 선·점은 모두 OFF, 야경 OFF", () => {
    const patch = osintViewPatch("terrain-war") as Record<string, unknown>;
    for (const key of OSINT_INFRA_KEYS) expect(patch[key as string]).toBe(false);
    for (const key of OSINT_TERRAIN_WAR_ON) expect(patch[key as string]).toBe(true);
    expect(patch.showNightSide).toBe(false);
    const next = applyOsintViewPatch(breakingBaseline(false), "terrain-war");
    for (const key of OSINT_INFRA_KEYS) expect(next[key]).toBe(false);
    expect(next.showFirmsFires).toBe(true);
    expect(next.showConflictEvents).toBe(true);
    expect(next.showMilitaryActivity).toBe(true);
    expect(countActiveLayers(next)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
    // 인프라와 군사·배경은 겹치지 않는다
    for (const key of OSINT_INFRA_KEYS) {
      expect(OSINT_TERRAIN_WAR_ON.includes(key)).toBe(false);
    }
  });
});
