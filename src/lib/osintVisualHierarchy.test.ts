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
  OSINT_FAMILY_HEX,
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
  osintWhyFor,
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
      "showOilRefineries",
      "showDams",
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
    // 저사양 추정(weak) 노트북도 데스크톱이면 관측창 — 예전엔 모바일 프리셋으로 떨어져 인프라가 0%였다
    expect(osintViewRole({ compact: false, terrain: false, weak: true })).toBe("observe-intel");
    expect(osintViewRole({ compact: true, terrain: false })).toBe("observe-compact");
    expect(osintViewRole({ compact: false, terrain: true })).toBe("terrain-war");
    expect(osintViewRole({ compact: true, terrain: true })).toBe("terrain-war");
  });

  it("관측창(2026-12-27 지시): 인프라·항공모함·훈련구역·사건 콜아웃만 남기고 나머지는 전부 내린다", () => {
    const patch = osintViewPatch("observe-intel") as Record<string, unknown>;
    expect(patch.showNightSide).toBe(false);
    for (const key of OSINT_OBSERVE_PRESET_ON) expect(patch[key as string]).toBe(true);
    for (const key of OSINT_OBSERVE_OFF_KEYS) expect(patch[key as string]).toBe(false);
    // ① 인프라 — 케이블·항로·배관·LNG·IXP·AI 데이터센터·정유시설·대형 댐
    for (const key of [
      "showSubmarineCables",
      "showShippingLanes",
      "showOilPipelines",
      "showGasPipelines",
      "showSubseaPipelines",
      "showLngTerminals",
      "showOilRefineries",
      "showDams",
      "showAiDataCenters",
      "showInternetExchanges",
    ] as const) {
      expect(patch[key as string], key).toBe(true);
    }
    // ② 항공모함 위치 ③ 훈련 구역·통제구역 ④ 사건 콜아웃(전장 이벤트)
    for (const key of [
      "showUsCarriers",
      "showMilitaryExercises",
      "showMilitaryWarningZones",
      "showConflictEvents",
    ] as const) {
      expect(patch[key as string], key).toBe(true);
    }
    // ⑤ 2026-12-27 필성 지시 — 전략시설·군사시설 3D는 데스크톱 기본 ON
    //    (전략 핵시설 검은 3D 매스 · CRINK 공개 핵심 기지 3D)
    for (const key of ["showStrategicNuclearSites", "showCrinkBases"] as const) {
      expect(patch[key as string], key).toBe(true);
    }
    // ⑥ 2026-12-27 필성 지시 「항모는 관측과 전술에서 모두 보이는걸오」·「항모 및 주요함선」 —
    //    관측창에도 항모·외국 항모(키로프급은 showUsCarriers 공유)·핵잠·전군 편제·군함 AIS를 남긴다
    for (const key of [
      "showUsCarriers",
      "showNuclearSubWatch",
      "showMajorMilitaryOob",
      "showAis",
      "showAisMilitary",
    ] as const) {
      expect(patch[key as string], key).toBe(true);
    }
    // 상선 AIS는 관측창에서 끈 채 군함 AIS만 — 관측창을 상선으로 채우지 않는다
    expect(patch.showAisMilitary).toBe(true);
    expect(patch.showAisCommercial).toBe(false);
    // 나머지는 전부 내린다 — 야경·경보·배경
    for (const key of [
      "showUkmtoIncidents",
      "showNavareaWarnings",
      "showTzevaAdom",
      "showNeptun",
      "showEscalationSignals",
      "showAirTraffic",
      "showUkraineControl",
      "showAlliedBlocs",
      "showClouds",
      "showCityLabels",
      "showCelestial",
      "showStrikeFlash",
      "showReefWatch",
      "showLaunchHazards",
    ] as const) {
      expect(patch[key as string], key).toBe(false);
    }
    // 2026-12-27 최종 시안 — 11개 핵심 범례(신호 3·네트워크 4·에너지 4)가 모두 켜진다
    for (const key of [
      "showFirmsFires",
      "showMilitaryActivity",
      "showGpsInterference",
      "showGemCoalPlants",
      "showGemOilGasPlants",
      "showGemNuclear",
      "showGemSolar",
      "showGemWind",
      "showGemHydro",
      "showGemGeothermal",
      "showGemBioenergy",
    ] as const) {
      expect(patch[key as string], key).toBe(true);
    }
    // OSINT 목록의 모든 항목이 observePreset 값과 정확히 같다 — 목록 밖 레이어가 새지 않는다
    for (const item of OSINT_LAYER_ITEMS) {
      expect(patch[item.prefKey as string], item.prefKey as string).toBe(item.observePreset === true);
    }
    // 남기는 레이어는 정확히 31개 — 11핵심(+댐·항모·훈련2·사건 + GEM 전력 8·안에 포함) + 전략·군사시설 3D 2 + 주요 함선(핵잠·전군 편제·군함 AIS 3)
    expect(OSINT_OBSERVE_PRESET_ON.length).toBe(31);
    expect(OSINT_OBSERVE_PRESET_ON).toContain("showStrategicNuclearSites");
    expect(OSINT_OBSERVE_PRESET_ON).toContain("showCrinkBases");
    expect(OSINT_OBSERVE_PRESET_ON).toContain("showNuclearSubWatch");
    expect(OSINT_OBSERVE_PRESET_ON).toContain("showMajorMilitaryOob");
    expect(OSINT_OBSERVE_PRESET_ON).toContain("showAis");
    expect(OSINT_OBSERVE_PRESET_ON).toContain("showAisMilitary");
    const next = applyOsintViewPatch(breakingBaseline(false), "observe-intel");
    expect(countActiveLayers(next)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
    // 관측창 프리셋 뒤에는 남긴 것들이 켜져 있다
    expect(next.showSubmarineCables).toBe(true);
    expect(next.showUsCarriers).toBe(true);
    expect(next.showMilitaryExercises).toBe(true);
    expect(next.showConflictEvents).toBe(true);
    expect(next.showFirmsFires).toBe(true);
    expect(next.showMilitaryActivity).toBe(true);
    expect(next.showGpsInterference).toBe(true);
    expect(next.showUkmtoIncidents).toBe(false);
    expect(next.showTzevaAdom).toBe(false);
    expect(next.showNightSide).toBe(false);
  });

  it("정유시설·대형 댐은 에너지 그룹의 무광 골드 항목이고, 모바일 가벼운 핵심(compactCore)에는 넣지 않는다", () => {
    const refinery = OSINT_LAYER_ITEMS.find((i) => i.prefKey === "showOilRefineries")!;
    const dam = OSINT_LAYER_ITEMS.find((i) => i.prefKey === "showDams")!;
    expect(refinery.group).toBe("energy");
    expect(dam.group).toBe("energy");
    expect(refinery.color).toBe(OSINT_FAMILY_HEX.energy);
    expect(dam.color).toBe(OSINT_FAMILY_HEX.energy);
    expect(refinery.shape).toBe("dot");
    expect(dam.shape).toBe("triangle");
    expect(refinery.staticKind).toBe("oil-refinery");
    expect(dam.staticKind).toBe("dam");
    expect(refinery.compactCore).toBeUndefined();
    expect(dam.compactCore).toBeUndefined();
    expect(refinery.infra).toBe(true);
    expect(dam.infra).toBe(true);
    // WHY 한 줄 — 사용자 지시 문구 그대로
    expect(osintWhyFor("oil-refineries", false)).toBe("공습·가동 중단 시 휘발유·디젤 가격 직결");
    expect(osintWhyFor("dams", false)).toBe("파괴·차단 시 전력·식수·하류 도시 마비");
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
    // 모바일 보호 — 전략·군사시설 3D는 좁은 화면 첫 진입에서 켜지 않는다(속보 첫 화면 OFF 목록 유지)
    expect(next.showCrinkBases).toBe(false);
    expect(next.showStrategicNuclearSites).toBe(false);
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
