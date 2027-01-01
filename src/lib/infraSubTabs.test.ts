import { describe, expect, it } from "vitest";
import {
  DEFAULT_INFRA_SUB_TAB,
  INFRA_CABLES_ENERGY_KEYS,
  INFRA_MARITIME_ON_KEYS,
  INFRA_SUB_TABS,
  INFRA_SUB_TAB_IDS,
  applyInfraSubTab,
  detectInfraSubTab,
  infraSubTabLabel,
  infraSubTabPatch,
  infraSubTabToggleUpdates,
  matchesInfraSubTab,
} from "@/lib/infraSubTabs";
import {
  GLOBE_MODE_IDS,
  applyGlobeMode,
  detectGlobeMode,
  globeModePatch,
  matchesGlobeMode,
  observeSubTabPatch,
} from "@/lib/globeModes";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";
import {
  ACTIVE_LAYER_CAP_DEFAULT,
  countActiveLayers,
  enableLayerEvictingCap,
  isLayerCapCountedKey,
} from "@/lib/layerExclusiveCap";
import { regionAutoZoomPending, syncRegionZoomPrevForInfraSubTab } from "@/lib/globeRegionAutoZoom";
import { buildGlobeVisualKey } from "@/lib/globeVisualKey";
import { OBSERVE_LEGEND_ITEMS, observeOverallCount } from "@/lib/observeLegend";
import { OSINT_LAYER_ITEMS, osintViewPatch } from "@/lib/osintVisualHierarchy";

/** 테스트 기준선 — 첫 화면 기본값에서 짓값이 마디는 것은 끈다(관측창 프리셋이 건드리지 않는 키) */
const BASE_PREFS: LayerPrefs = { ...DEFAULT_LAYER_PREFS, showSanctionsEvasionCorridors: false };

/** 대시보드 applyInfraSubTab 과 같은 길 — 끄기 먼저, 켜기 나중에 togglePref 처럼 한 키씩 맞춘다 */
function applyLikeDashboard(start: LayerPrefs, tab: (typeof INFRA_SUB_TAB_IDS)[number]): LayerPrefs {
  let state = start;
  for (const [key, value] of infraSubTabToggleUpdates(state, tab)) {
    if (value === true && isLayerCapCountedKey(key)) {
      state = enableLayerEvictingCap(state, key, false);
    } else {
      state = { ...state, [key]: value } as LayerPrefs;
    }
  }
  return state;
}

describe("4 인프라 서브 탭 3종 — 순서·기본값·이름", () => {
  it("순서는 케이블·에너지 → 해상·항로 → 함께 보기, 기본은 케이블·에너지다", () => {
    expect(INFRA_SUB_TAB_IDS).toEqual(["cables-energy", "maritime", "both"]);
    expect(INFRA_SUB_TABS.map((t) => t.id)).toEqual([...INFRA_SUB_TAB_IDS]);
    expect(DEFAULT_INFRA_SUB_TAB).toBe("cables-energy");
    expect(infraSubTabLabel("cables-energy", "ko")).toBe("케이블·에너지");
    expect(infraSubTabLabel("maritime", "ko")).toBe("해상·항로");
    expect(infraSubTabLabel("both", "ko")).toBe("함께 보기");
    expect(infraSubTabLabel("maritime", "en")).toBe("Maritime & lanes");
    // 영어 이름에는 한글이 없다
    for (const tab of INFRA_SUB_TABS) {
      expect(tab.en).not.toMatch(/[가-힣]/);
      expect(tab.hintEn).not.toMatch(/[가-힣]/);
      expect(tab.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("상단 4모드 바는 그대로 4개다 — 5모드로 늘리지 않는다", () => {
    expect(GLOBE_MODE_IDS).toEqual(["trader", "prediction", "tactical", "observe"]);
  });
});

describe("서브 탭 프리셋 — 케이블·에너지(기본)", () => {
  it("기본(4 인프라 진입)은 해저케이블·파이프라인·LNG·정유·데이터센터·IXP·발전소·초크포인트를 켜고 AIS·항공기·군용기·해상 항로를 내린다", () => {
    const observe = globeModePatch("observe");
    // 켜는 레이어 — 네트워크·에너지 인프라
    for (const key of [
      "showSubmarineCables",
      "showInternetExchanges",
      "showAiDataCenters",
      "showOilPipelines",
      "showGasPipelines",
      "showSubseaPipelines",
      "showLngTerminals",
      "showOilRefineries",
      "showDams",
      "showGemCoalPlants",
      "showGemOilGasPlants",
      "showGemNuclear",
      "showGemSolar",
      "showGemWind",
      "showGemHydro",
      "showGemGeothermal",
      "showGemBioenergy",
      "showLogisticsRisk",
    ] as const) {
      expect(observe[key], key).toBe(true);
    }
    // 끄는(숨기는) 레이어 — 이동체 점광 + 해상 항로
    for (const key of [
      "showAis",
      "showAisMilitary",
      "showAisCommercial",
      "showAirTraffic",
      "showMilitaryActivity",
      "showShippingLanes",
    ] as const) {
      expect(observe[key], key).toBe(false);
    }
    // 탭이 건드리지 않는 관측 신호는 그대로 (FIRMS·GPS 교란·훈련구역·사건 콜아웃·항모·핵잠)
    for (const key of [
      "showFirmsFires",
      "showGpsInterference",
      "showMilitaryExercises",
      "showMilitaryWarningZones",
      "showConflictEvents",
      "showUsCarriers",
      "showNuclearSubWatch",
      "showMajorMilitaryOob",
      "showStrategicNuclearSites",
      "showCrinkBases",
    ] as const) {
      expect(observe[key], key).toBe(true);
    }
    expect(observe.showNightSide).toBe(true);
  });

  it("탭 패치에 우크라 전선·NEPTUN 키가 없어 자동 확대(regionAutoZoomPending)가 서지 않는다", () => {
    for (const tab of INFRA_SUB_TAB_IDS) {
      const keys = Object.keys(infraSubTabPatch(tab));
      expect(keys, tab).not.toContain("showUkraineControl");
      expect(keys, tab).not.toContain("showNeptun");
    }
    // 전술 상태에서 관측 기본으로 간 뒤, 서브 탭을 여러 번 돌아도 확대 예약이 없다
    let state = applyGlobeMode(BASE_PREFS, "tactical");
    state = applyGlobeMode(state, "observe");
    let prev = { ukraine: false, neptun: false };
    for (const tab of ["maritime", "both", "cables-energy", "maritime"] as const) {
      state = applyLikeDashboard(state, tab);
      const pending = regionAutoZoomPending(prev, {
        ukraine: state.showUkraineControl,
        neptun: state.showNeptun,
      });
      expect(pending, tab).toEqual({ ukraine: false, neptun: false });
      prev = { ukraine: state.showUkraineControl, neptun: state.showNeptun };
    }
    // 사용자가 직접 우크라 전선을 켜 둔 상태에서 서브 탭을 눌러도 그 직전 값이 보존된다 — 확대 예약 없음
    const withManualUkraine = { ...state, showUkraineControl: true };
    for (const tab of INFRA_SUB_TAB_IDS) {
      const seeded = syncRegionZoomPrevForInfraSubTab({ ukraine: true, neptun: false }, tab);
      expect(seeded, tab).toEqual({ ukraine: true, neptun: false });
      const after = applyLikeDashboard(withManualUkraine, tab);
      expect(after.showUkraineControl, tab).toBe(true); // 탭은 우크라 레이어를 건드리지 않는다
      expect(regionAutoZoomPending(seeded, { ukraine: after.showUkraineControl, neptun: after.showNeptun }), tab).toEqual({
        ukraine: false,
        neptun: false,
      });
    }
  });
});

describe("서브 탭 프리셋 — 해상·항로", () => {
  it("AIS 선박(군함·상선)·해상 항로·해협/항만·항공기를 켜고, 해저케이블·파이프라인·육상 에너지 시설 핀은 내린다", () => {
    const maritime = observeSubTabPatch("maritime");
    for (const key of [
      "showAisMilitary",
      "showAisCommercial",
      "showAis",
      "showShippingLanes",
      "showAirTraffic",
      "showMilitaryActivity",
      "showLogisticsRisk",
    ] as const) {
      expect(maritime[key], key).toBe(true);
    }
    for (const key of [
      "showSubmarineCables",
      "showInternetExchanges",
      "showAiDataCenters",
      "showOilPipelines",
      "showGasPipelines",
      "showSubseaPipelines",
      "showLngTerminals",
      "showOilRefineries",
      "showDams",
      "showGemCoalPlants",
      "showGemOilGasPlants",
      "showGemNuclear",
      "showGemSolar",
      "showGemWind",
      "showGemHydro",
      "showGemGeothermal",
      "showGemBioenergy",
    ] as const) {
      expect(maritime[key], key).toBe(false);
    }
    // 관측 신호(FIRMS·GPS 교란·훈련구역·사건 콜아웃)와 야경은 그대로 남는다
    for (const key of [
      "showFirmsFires",
      "showGpsInterference",
      "showMilitaryExercises",
      "showConflictEvents",
      "showUsCarriers",
      "showNightSide",
    ] as const) {
      expect(maritime[key], key).toBe(true);
    }
  });
});

describe("서브 탭 프리셋 — 함께 보기", () => {
  it("분리 전 관측창 프리셋(osintViewPatch observe-intel)과 OSINT 목록 값이 모두 같다", () => {
    const both = observeSubTabPatch("both") as Record<string, unknown>;
    const base = osintViewPatch("observe-intel") as Record<string, unknown>;
    for (const item of OSINT_LAYER_ITEMS) {
      // 야경은 관측창 프리셋 바깥에서 globeModes 가 true 로 두는 배경 조명이다(탭 무관)
      if (item.prefKey === "showNightSide") continue;
      expect(both[item.prefKey as string], item.prefKey as string).toBe(base[item.prefKey as string]);
    }
    // 둘 다 표시 — 케이블·에너지도, AIS·항로·군용기도 켜진다
    for (const key of ["showSubmarineCables", "showOilPipelines", "showAis", "showAisMilitary", "showShippingLanes", "showMilitaryActivity"] as const) {
      expect(both[key], key).toBe(true);
    }
    expect(both.showLogisticsRisk).toBe(false);
    expect(both.showAirTraffic).toBe(false);
  });
});

describe("서브 탭 전환 — 상한(30) 안전과 사용자 수동 토글 존중", () => {
  it("타 모드에서 관측으로 들어온 뒤에도 상한 자동 강등 없이 그 탭 상태에 정확히 닿는다", () => {
    const starts: Array<[string, LayerPrefs]> = [
      ["기본값 → 관측", applyGlobeMode(BASE_PREFS, "observe")],
      ["전술 → 관측", applyGlobeMode(applyGlobeMode(BASE_PREFS, "tactical"), "observe")],
      ["예측 → 관측", applyGlobeMode(applyGlobeMode(BASE_PREFS, "prediction"), "observe")],
      ["시장 → 관측", applyGlobeMode(applyGlobeMode(BASE_PREFS, "trader"), "observe")],
    ];
    for (const [label, start] of starts) {
      for (const tab of INFRA_SUB_TAB_IDS) {
        const after = applyLikeDashboard(start, tab);
        expect(countActiveLayers(after), `${label} → ${tab}`).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
        // 탭이 정한 키는 모두 그 탭 값과 같다
        for (const [key, value] of Object.entries(infraSubTabPatch(tab))) {
          expect((after as Record<string, unknown>)[key], `${label} → ${tab} · ${key}`).toBe(value);
        }
      }
    }
  });

  it("탭을 돌고 돌아도 레이어 수가 상한을 넘지 않고, 탭 사이를 오가도 강등(켜졌다 꺼짐)이 없다", () => {
    let state = applyLikeDashboard(BASE_PREFS, "cables-energy");
    expect(countActiveLayers(state)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
    // 실제 진입 순서 — 기본값 → 4 인프라(케이블·에너지 기본)
    let observeBase = applyGlobeMode(BASE_PREFS, "observe");
    observeBase = applyLikeDashboard(observeBase, "cables-energy");
    expect(countActiveLayers(observeBase)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
    state = observeBase;
    for (const tab of ["maritime", "both", "cables-energy", "both", "maritime", "cables-energy"] as const) {
      const next = applyLikeDashboard(state, tab);
      expect(countActiveLayers(next), tab).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
      // 강등이 있었다면 그 탭의 키가 꺼져 있을 것이다 — 탭 키는 모두 탭 값과 같아야 한다
      for (const [key, value] of Object.entries(infraSubTabPatch(tab))) {
        expect((next as Record<string, unknown>)[key], `${tab} · ${key}`).toBe(value);
      }
      state = next;
    }
  });

  it("업데이트 목록은 끄기 먼저·켜기 나중이고, 이미 같은 값은 건드리지 않는다", () => {
    const from = applyGlobeMode(DEFAULT_LAYER_PREFS, "observe");
    const updates = infraSubTabToggleUpdates(from, "maritime");
    const firstOn = updates.findIndex(([, value]) => value === true);
    expect(firstOn).toBeGreaterThan(0);
    expect(updates.every(([, value]) => value === false)).toBe(false);
    expect(updates.slice(0, firstOn).every(([, value]) => value === false)).toBe(true);
    expect(updates.slice(firstOn).every(([, value]) => value === true)).toBe(true);
    // 켜는 순서 — AIS 세부 필터가 showAis 보다 먼저다(선박이 통째로 걸러지는 순간 방지)
    const onKeys = updates.slice(firstOn).map(([key]) => key);
    expect(onKeys.indexOf("showAisMilitary")).toBeLessThan(onKeys.indexOf("showAis"));
    expect(onKeys.indexOf("showAisCommercial")).toBeLessThan(onKeys.indexOf("showAis"));
    // 이미 그 탭 상태면 바꿀 것이 없다
    expect(infraSubTabToggleUpdates(applyInfraSubTab(from, "maritime"), "maritime")).toEqual([]);
  });

  it("탭을 누른 뒤 사용자가 범례에서 직접 바꾼 값은 다음 탭을 누르기 전까지 그대로다", () => {
    let state = applyLikeDashboard(DEFAULT_LAYER_PREFS, "cables-energy");
    // 사용자가 해저케이블을 직접 끈다 — 탭은 자동으로 되돌리지 않는다
    state = { ...state, showSubmarineCables: false } as LayerPrefs;
    expect(state.showSubmarineCables).toBe(false);
    expect(detectInfraSubTab(state)).toBeNull();
    // 다른 탭을 누르면 그 탭 프리셋이 케이블을 다시 켠다
    const next = applyLikeDashboard(state, "maritime");
    expect(next.showSubmarineCables).toBe(false); // 해상·항로는 케이블을 내린다
    const back = applyLikeDashboard(next, "cables-energy");
    expect(back.showSubmarineCables).toBe(true);
  });

  it("탭 패치가 정하는 키는 모두 실제 LayerPrefs 키다 — 오타·가짜 레이어 0건", () => {
    for (const tab of INFRA_SUB_TAB_IDS) {
      for (const key of Object.keys(infraSubTabPatch(tab))) {
        expect(key in DEFAULT_LAYER_PREFS, `${tab} · ${key}`).toBe(true);
      }
    }
    // 범례 11개 항목 가운데 네트워크·에너지 8개 키가 모두 탭 패치에 등장한다(신호 3개는 관측창 기본이 정한다)
    const all = new Set(
      INFRA_SUB_TAB_IDS.flatMap((tab) => Object.keys(infraSubTabPatch(tab))),
    );
    for (const item of OBSERVE_LEGEND_ITEMS) {
      if (item.id === "firms" || item.id === "military-air" || item.id === "gps-jamming") continue;
      for (const key of item.keys) expect(all.has(key as string), `${item.id} · ${String(key)}`).toBe(true);
    }
  });
});

describe("시각 범례(#1412) 연동 — 탭이 바뀌면 켜진 선·불빛 건수와 항목이 그 탭에 맞게 바뀐다", () => {
  const counts = {
    firms: 120,
    milAircraft: 8,
    gpsJam: 3,
    cables: 42,
    shipping: 31,
    "kind:ai-data-center": 12,
    "kind:internet-exchange": 9,
    oilPipelines: 4,
    gasPipelines: 5,
    subseaPipelines: 2,
    "kind:gem-coal-plant": 100,
    "kind:gem-oil-gas-plant": 80,
    "kind:gem-nuclear": 20,
    "kind:gem-solar": 60,
    "kind:gem-wind": 50,
    "kind:gem-hydro": 30,
    "kind:gem-geothermal": 10,
    "kind:gem-bioenergy": 15,
    "kind:oil-refinery": 7,
    "kind:lng-terminal": 6,
  };

  it("케이블·에너지 — 네트워크·에너지 항목만(항로·군용기 없음), 해상·항로 — 항로·군용기만(케이블·에너지 없음)", () => {
    const cables = buildGlobeVisualKey(
      "observe",
      applyGlobeMode(DEFAULT_LAYER_PREFS, "observe"),
      counts,
    );
    const maritime = buildGlobeVisualKey(
      "observe",
      applyInfraSubTab(applyGlobeMode(DEFAULT_LAYER_PREFS, "observe"), "maritime"),
      counts,
    );
    const both = buildGlobeVisualKey(
      "observe",
      applyInfraSubTab(applyGlobeMode(DEFAULT_LAYER_PREFS, "observe"), "both"),
      counts,
    );
    const ids = (key: ReturnType<typeof buildGlobeVisualKey>) =>
      key.groups
        .flatMap((g) => g.entries.map((e) => e.id))
        .filter((id) => id !== "night-side")
        .sort();

    expect(ids(cables)).toEqual(
      [
        "cables",
        "data-centers",
        "firms",
        "gps-jamming",
        "ixp",
        "lng-terminals",
        "oil-gas",
        "pipelines",
        "power-grid",
      ].sort(),
    );
    expect(ids(maritime)).toEqual(["firms", "gps-jamming", "military-air", "shipping"].sort());
    expect(ids(both)).toEqual(
      [
        "cables",
        "data-centers",
        "firms",
        "gps-jamming",
        "ixp",
        "lng-terminals",
        "military-air",
        "oil-gas",
        "pipelines",
        "power-grid",
        "shipping",
      ].sort(),
    );
    // 건수도 탭에 맞게 — 해저케이블 42건·항로 31건
    const cablesEntry = cables.groups.flatMap((g) => g.entries).find((e) => e.id === "cables");
    expect(cablesEntry?.count).toBe(42);
    expect(cablesEntry?.glow).toBeTruthy();
    const shippingEntry = maritime.groups.flatMap((g) => g.entries).find((e) => e.id === "shipping");
    expect(shippingEntry?.count).toBe(31);
    // 두 탭에서 시각 범례 「켜진 표시」 수가 서로 다르다 (야경 1개는 기본 ON이라 함께 센다)
    expect(cables.activeCount).not.toBe(maritime.activeCount);
    expect(cables.activeCount).toBe(10);
    expect(maritime.activeCount).toBe(5);
    expect(both.activeCount).toBe(12);
    expect(ids(cables)).not.toContain("night-side");
    // 요약 문구도 따라 바뀐다
    expect(cables.summaryKo).not.toBe(maritime.summaryKo);
    expect(maritime.summaryKo).toContain("불빛·점");
  });

  it("11개 토글 범례 카운트도 탭에 맞게 바뀐다 — 케이블·에너지 9/11 · 해상·항로 4/11 · 함께 보기 11/11", () => {
    const observe = applyGlobeMode(DEFAULT_LAYER_PREFS, "observe");
    expect(observeOverallCount(observe)).toEqual({ on: 9, total: 11 });
    expect(observeOverallCount(applyInfraSubTab(observe, "maritime"))).toEqual({ on: 4, total: 11 });
    expect(observeOverallCount(applyInfraSubTab(observe, "both"))).toEqual({ on: 11, total: 11 });
  });
});

describe("detectGlobeMode — 세 서브 탭 모두 4 인프라로 판별하고 다른 모드와 겹치지 않는다", () => {
  it("케이블·에너지·해상·항로·함께 보기 상태가 모두 observe로 판별된다", () => {
    const base = applyGlobeMode(DEFAULT_LAYER_PREFS, "observe");
    for (const tab of INFRA_SUB_TAB_IDS) {
      const state = applyInfraSubTab(base, tab);
      expect(matchesGlobeMode(state, "observe"), tab).toBe(true);
      expect(matchesInfraSubTab(state, tab), tab).toBe(true);
      expect(detectGlobeMode(state), tab).toBe("observe");
      expect(detectInfraSubTab(state), tab).toBe(tab);
    }
    expect(detectInfraSubTab({ ...base, showAis: true })).toBeNull();
  });

  it("어느 서브 탭 상태도 다른 모드(시장·예측·전황)에 맞지 않는다", () => {
    const base = applyGlobeMode(DEFAULT_LAYER_PREFS, "observe");
    for (const tab of INFRA_SUB_TAB_IDS) {
      const state = applyInfraSubTab(base, tab);
      for (const other of GLOBE_MODE_IDS.filter((id) => id !== "observe")) {
        expect(matchesGlobeMode(state, other), `${tab} vs ${other}`).toBe(false);
      }
    }
  });

  it("케이블·에너지·해상·항로 탭은 레이어 상한(30) 안에 머문다", () => {
    const base = applyGlobeMode(BASE_PREFS, "observe");
    expect(countActiveLayers(base)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
    expect(countActiveLayers(applyInfraSubTab(base, "maritime"))).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
    expect(countActiveLayers(applyInfraSubTab(base, "both"))).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
    // 케이블·에너지 28 (이동체 3개를 내리고 초크포인트 1개를 더했다) · 해상·항로 15 · 함께 보기 30(분리 전 그대로)
    expect(countActiveLayers(base)).toBe(28);
    expect(countActiveLayers(applyInfraSubTab(base, "maritime"))).toBe(15);
    expect(countActiveLayers(applyInfraSubTab(base, "both"))).toBe(ACTIVE_LAYER_CAP_DEFAULT);
  });

  it("필요한 키 목록이 서로 겹치지 않게 정의돼 있다(케이블·에너지 키와 해상·항로 키는 갈린다)", () => {
    const cables = new Set<string>(INFRA_CABLES_ENERGY_KEYS as readonly string[]);
    const maritime = new Set<string>(INFRA_MARITIME_ON_KEYS as readonly string[]);
    for (const key of cables) expect(maritime.has(key), key).toBe(false);
    expect(cables.has("showLogisticsRisk")).toBe(false);
    expect(maritime.has("showLogisticsRisk")).toBe(true);
  });
});
