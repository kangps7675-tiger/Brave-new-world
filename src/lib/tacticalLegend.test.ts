import { describe, expect, it } from "vitest";
import { applyOsintViewPatch } from "@/lib/osintVisualHierarchy";
import { GLOBE_MODES, globeModePatch, globeModeForHotkey, observeSubTabPatch } from "@/lib/globeModes";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";
import { enforceLabTier, isLabLayerKey } from "@/lib/layerLab";
import { stripLegacyConflictPrefs } from "@/lib/conflictEvents/flags";
import { clampPrefsToActiveCap, enableLayerEvictingCap, isLayerCapCountedKey, countActiveLayers } from "@/lib/layerExclusiveCap";
import {
  TACTICAL_LEGEND_GROUPS,
  TACTICAL_LEGEND_ITEMS,
  TACTICAL_TOGGLE_ITEMS,
  tacticalGroupCount,
  tacticalItemCount,
  tacticalItemOn,
  tacticalItemToggleUpdates,
  tacticalLegendKeys,
  tacticalOverallCount,
} from "@/lib/tacticalLegend";

/** GlobeDashboard.applyGlobeModePreset 과 같은 순서 — patch 키를 togglePref 처럼 하나씩 맞춘다 */
function applyPresetLikeDashboard(start: LayerPrefs, patch: Record<string, unknown>): LayerPrefs {
  let cur = { ...start } as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (cur[key] === value) continue;
    if (value === true && isLayerCapCountedKey(key as keyof LayerPrefs)) {
      cur = enableLayerEvictingCap(cur as unknown as LayerPrefs, key as keyof LayerPrefs, false) as unknown as Record<string, unknown>;
    } else {
      cur = { ...cur, [key]: value };
    }
  }
  return cur as unknown as LayerPrefs;
}

/** useLayerPrefsController.flushPrefs 와 같은 게이트 — cap → 실험실 게이트 → 레거시 정리 */
function flushGate(prefs: LayerPrefs): LayerPrefs {
  return stripLegacyConflictPrefs(enforceLabTier(clampPrefsToActiveCap(prefs, false)));
}

function toggle(prefs: LayerPrefs, key: keyof LayerPrefs, value: boolean): LayerPrefs {
  const next =
    value === true && isLayerCapCountedKey(key)
      ? enableLayerEvictingCap(prefs, key, false)
      : ({ ...prefs, [key]: value } as LayerPrefs);
  return flushGate(next);
}

describe("전술창(2키) 전쟁 레이어 — 실험실 해제 + 프리셋 회귀", () => {
  const WAR_KEYS = [
    "showEuropeDroneIncidents",
    "showConflictEvents",
    "showFirmsFires",
    "showUkmtoIncidents",
    "showNeptun",
    "showTzevaAdom",
  ] as const;

  it("관측창 상태에서 3키(분쟁)를 누르면 전쟁 레이어가 모두 살아남는다(enforceLabTier 통과 후 true)", () => {
    expect(globeModeForHotkey({ key: "3", code: "Digit3" })).toBe("tactical");
    const observe = flushGate(
      applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel") as LayerPrefs,
    );
    const tactical = applyPresetLikeDashboard(observe, globeModePatch("tactical") as Record<string, unknown>);
    const afterGate = flushGate(tactical);
    for (const key of WAR_KEYS) expect(afterGate[key], key).toBe(true);
    // 2027-01-02 「빗금은 기본 꺼지도록」 — 전쟁·교전 구역 빗금은 전술 프리셋에서 기본 OFF
    expect(afterGate.showWarZones).toBe(false);
    // 레이어 상한(30) 안에 머문다
    expect(countActiveLayers(afterGate)).toBeLessThanOrEqual(30);
  });

  it("전술 프리셋은 추정 분쟁 지역(데모)을 켜지 않는다", () => {
    expect((globeModePatch("tactical") as Record<string, unknown>).showConflictZones).toBe(false);
  });

  it("해제한 세 키는 실험실 목록에 없다 — UCDP·레거시 미사일은 그대로 막혀 있다", () => {
    for (const key of ["showWarZones", "showConflictZones", "showEuropeDroneIncidents"] as const) {
      expect(isLabLayerKey(key), key).toBe(false);
    }
    expect(isLabLayerKey("showUcdpEvents")).toBe(true);
    expect(isLabLayerKey("showNorthKoreaMissileTests")).toBe(true);
    // 데이터 없는 UCDP·레거시 미사일은 전술 프리셋이 켜지 않는다
    expect(Object.keys(globeModePatch("tactical"))).not.toContain("showUcdpEvents");
    expect(Object.keys(globeModePatch("tactical"))).not.toContain("showNorthKoreaMissileTests");
  });

  it("togglePref 왕복 — 전술 레이어를 끄고 다시 켜도 게이트를 통과해 왕복한다", () => {
    const observe = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel") as LayerPrefs;
    const tactical = flushGate(applyPresetLikeDashboard(observe, globeModePatch("tactical") as Record<string, unknown>));
    for (const key of ["showWarZones", "showConflictZones", "showEuropeDroneIncidents"] as const) {
      const off = toggle(tactical, key, false);
      expect(off[key], `${key} off`).toBe(false);
      const on = toggle(off, key, true);
      expect(on[key], `${key} on`).toBe(true);
      expect(isLabLayerKey(key)).toBe(false);
    }
  });

  it("1키(관측)·3키(트레이더) 프리셋은 전술 해제 키를 바꾸지 않는다", () => {
    const observe = GLOBE_MODES.observe.patch as Record<string, unknown>;
    const trader = GLOBE_MODES.trader.patch as Record<string, unknown>;
    for (const key of ["showWarZones", "showConflictZones", "showEuropeDroneIncidents"]) {
      expect(Object.keys(trader)).not.toContain(key);
      expect(observe[key]).toBe(false);
    }
  });

  it("진영·전술 + 러우전 본토 타격·예멘–사우디 키가 2키 전환 뒤 상한(30)에서도 살아 있다", () => {
    // 관측창 상태에서 2키
    const observe = flushGate(
      applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel") as LayerPrefs,
    );
    const afterObserve = flushGate(
      applyPresetLikeDashboard(observe, globeModePatch("tactical") as Record<string, unknown>),
    );
    // 상한이 꽉 찬 상태(여분 레이어로 30개를 채운 뒤)에서도 2키 전환 키가 밀리지 않는다
    let crowded: LayerPrefs = { ...DEFAULT_LAYER_PREFS } as LayerPrefs;
    for (const [key, value] of Object.entries(globeModePatch("tactical") as Record<string, unknown>)) {
      if (value === false) crowded = { ...crowded, [key]: false } as LayerPrefs;
    }
    crowded = clampPrefsToActiveCap(crowded, false);
    expect(countActiveLayers(crowded)).toBeLessThanOrEqual(30);
    const afterCrowded = flushGate(
      applyPresetLikeDashboard(crowded, globeModePatch("tactical") as Record<string, unknown>),
    );
    const MUST = [
      // 진영
      "showFactionColors",
      "showAlliedBlocs",
      // 러우전 실황
      "showUkraineControl",
      "showUkraineStrikesOnRussia",
      "showNeptun",
      "showConflictTheaterUkraine",
      // 예멘–사우디·홍해 실황
      "showConflictTheaterYemen",
      "showUkmtoIncidents",
      "showConflictEvents",
      // 나머지 전술 키
      "showEuropeDroneIncidents",
      "showFirmsFires",
      "showTzevaAdom",
      "showAis",
      "showAisMilitary",
      "showAisCommercial",
      "showMilitaryActivity",
      "showMilitaryExercises",
      "showMilitaryWarningZones",
      "showLaunchHazards",
      "showUsCarriers",
      "showNuclearSubWatch",
      "showMajorMilitaryOob",
    ] as const;
    for (const state of [afterObserve, afterCrowded]) {
      for (const key of MUST) expect(state[key], key).toBe(true);
      // 빗금(전쟁·교전 구역)은 기본 OFF
      expect(state.showWarZones).toBe(false);
      expect(countActiveLayers(state)).toBeLessThanOrEqual(30);
    }
  });
});

describe("주요 함선 — 1키(관측창)·2키(전술창) 모두 기본 ON + 상한(30) 회귀", () => {
  // 2026-12-27 필성 지시 「항모는 관측과 전술에서 모두 보이는걸오」 · 「항모 및 주요함선」
  //  · showUsCarriers — 미 항모 + 외국 항모·키로프급(같은 스위치를 공유한다)
  //  · showNuclearSubWatch — 미·중·러 3대 핵잠(공개 확인 72h)
  //  · showMajorMilitaryOob — 주요국 전군 편제
  //  · showAis + showAisMilitary — 군함 AIS
  // 2027-01-01 — 4 인프라 안에 서브 탭 3종(`케이블·에너지` 기본 | `해상·항로` | `함께 보기`)이 생겨,
  //   관측창 기본(케이블·에너지)은 이동체 점광(AIS 선박·항공기·군용기)을 내리고, 해상·항로 탭이 AIS 를 켠다.
  //   정적 OSINT 표시(항모·핵잠·전군 편제)는 관측창 기본에서도 그대로 남는다.
  const SHIP_KEYS = [
    "showUsCarriers",
    "showNuclearSubWatch",
    "showMajorMilitaryOob",
    "showAis",
    "showAisMilitary",
  ] as const;
  const OBSERVE_STATIC_SHIP_KEYS = ["showUsCarriers", "showNuclearSubWatch", "showMajorMilitaryOob"] as const;

  it("2키(전술창) 프리셋이 주요 함선 키를 모두 true로 켠다", () => {
    const patch = globeModePatch("tactical") as Record<string, unknown>;
    for (const key of SHIP_KEYS) expect(patch[key], key).toBe(true);
    // 군함·상선 AIS는 하위 필터다 — 상한 슬롯을 쓰지 않는다(상한이 차도 꺼지지 않음)
    expect(isLayerCapCountedKey("showAisMilitary")).toBe(false);
    expect(isLayerCapCountedKey("showAisCommercial")).toBe(false);
  });

  it("1키(관측창) 기본 프리셋은 항모·핵잠·전군 편제를 남기고, 군함 AIS는 해상·항로 서브 탭이 켠다", () => {
    const patch = globeModePatch("observe") as Record<string, unknown>;
    for (const key of OBSERVE_STATIC_SHIP_KEYS) expect(patch[key], key).toBe(true);
    // 2027-01-01 서브 탭 분리 — 기본 「케이블·에너지」는 이동체 점광(AIS)을 내린다
    expect(patch.showAis).toBe(false);
    expect(patch.showAisMilitary).toBe(false);
    // 「해상·항로」 탭은 항모·핵잠·전군 편제와 함께 군함·상선 AIS 를 모두 켠다
    const maritime = observeSubTabPatch("maritime") as Record<string, unknown>;
    for (const key of SHIP_KEYS) expect(maritime[key], key).toBe(true);
    expect(maritime.showAisCommercial).toBe(true);
    // 외국 항모·키로프급은 별도 키 없이 showUsCarriers로 필터된다(시드 좌표는 공개 기준 그대로)
    expect(Object.keys(patch)).not.toContain("showForeignCarriers");
    expect(Object.keys(patch)).not.toContain("showRussianWarships");
  });

  it("1키→2키→1키 왕복(대시보드와 같은 순차 적용) 뒤에도 주요 함선이 상한(30)에 밀리지 않는다", () => {
    let state = flushGate(applyPresetLikeDashboard(DEFAULT_LAYER_PREFS, globeModePatch("observe") as Record<string, unknown>));
    for (const key of OBSERVE_STATIC_SHIP_KEYS) expect(state[key], `observe ${key}`).toBe(true);
    expect(state.showAis).toBe(false);
    expect(countActiveLayers(state)).toBeLessThanOrEqual(30);
    // 관측창 11개 전체 범례도 그대로
    for (const key of ["showOilRefineries", "showInternetExchanges", "showGemWind", "showLngTerminals", "showDams"] as const) {
      expect(state[key], `observe ${key}`).toBe(true);
    }

    state = flushGate(applyPresetLikeDashboard(state, globeModePatch("tactical") as Record<string, unknown>));
    for (const key of SHIP_KEYS) expect(state[key], `tactical ${key}`).toBe(true);
    expect(state.showAisCommercial).toBe(true);
    expect(countActiveLayers(state)).toBeLessThanOrEqual(30);

    state = flushGate(applyPresetLikeDashboard(state, globeModePatch("observe") as Record<string, unknown>));
    for (const key of OBSERVE_STATIC_SHIP_KEYS) expect(state[key], `observe again ${key}`).toBe(true);
    expect(state.showAis).toBe(false);
    for (const key of ["showOilRefineries", "showInternetExchanges", "showGemWind", "showLngTerminals", "showDams"] as const) {
      expect(state[key], `observe again ${key}`).toBe(true);
    }
    expect(countActiveLayers(state)).toBeLessThanOrEqual(30);
  });

  it("상한이 꽉 찬 상태에서 2키를 눌러도 항모·핵잠·편제·군함 AIS가 살아남는다", () => {
    // 무거운 기본값을 30개까지 채운 뒤 전술 프리셋을 적용
    const crowded = clampPrefsToActiveCap({ ...DEFAULT_LAYER_PREFS } as LayerPrefs, false);
    expect(countActiveLayers(crowded)).toBeLessThanOrEqual(30);
    const after = flushGate(applyPresetLikeDashboard(crowded, globeModePatch("tactical") as Record<string, unknown>));
    for (const key of SHIP_KEYS) expect(after[key], key).toBe(true);
    expect(countActiveLayers(after)).toBeLessThanOrEqual(30);
  });
});

describe("전술 범례(전쟁의 양상) — 토글·카운트", () => {
  it("네 그룹(타격·교전 / 전선·구역 / 예멘–사우디·홍해 / 위성 열감지)과 전술 프리셋 키를 모두 덮는다", () => {
    expect(TACTICAL_LEGEND_GROUPS.map((g) => g.id)).toEqual(["strike", "front", "yemen", "thermal"]);
    const keys = new Set(tacticalLegendKeys());
    for (const key of [
      "showWarZones",
      "showConflictZones",
      "showEuropeDroneIncidents",
      "showConflictEvents",
      "showFirmsFires",
      "showUkmtoIncidents",
      "showNeptun",
      "showTzevaAdom",
      "showUkraineControl",
      "showLaunchHazards",
      "showUkraineStrikesOnRussia",
      "showConflictTheaterYemen",
    ] as const) {
      expect(keys.has(key), key).toBe(true);
    }
    // 머리말에 필성 지시 용어가 들어 있다
    const text = TACTICAL_LEGEND_ITEMS.map((i) => `${i.ko} ${i.en}`).join(" | ");
    expect(text).toContain("드론 피격");
    expect(text).toContain("공습·포격");
    expect(text).toContain("교전");
    expect(text).toContain("UKMTO 해상 경보");
    expect(text).toContain("전쟁·교전 구역");
    expect(text).toContain("위성 열감지 (산불·공장 포함, 폭격 단정 불가)");
    expect(text).toContain("교차확인 (위성 열감지 + 보도 일치)");
    // 2026-12-27 「러우전 실황 예멘-사우디 실황도 같이」
    expect(text).toContain("우크라→러시아 본토 타격 (보도·미확인)");
    expect(text).toContain("예멘–사우디 · 홍해 전장 이벤트");
    expect(text).toContain("후티 통제면 (LiveUA)");
  });

  it("항목 토글은 묶인 키를 반대로 맞추고, 파생 항목(교차확인)은 토글이 없다", () => {
    const prefs = { ...DEFAULT_LAYER_PREFS, showWarZones: true } as LayerPrefs;
    const warZonesItem = TACTICAL_LEGEND_ITEMS.find((i) => i.id === "war-zones")!;
    expect(tacticalItemOn(prefs, warZonesItem)).toBe(true);
    expect(tacticalItemToggleUpdates(prefs, warZonesItem)).toEqual([["showWarZones", false]]);
    const cross = TACTICAL_LEGEND_ITEMS.find((i) => i.id === "crosscheck")!;
    expect(cross.keys).toHaveLength(0);
    expect(tacticalItemOn(prefs, cross)).toBeNull();
    expect(tacticalItemToggleUpdates(prefs, cross)).toEqual([]);
    // 숫자는 실제 불러온 카운트만 — 없으면 null
    expect(tacticalItemCount(cross, { firmsCrossCheck: 3 })).toBe(3);
    expect(tacticalItemCount(cross, {})).toBeNull();
  });

  it("그룹·전체 카운터는 토글 항목만 센다", () => {
    const off: Record<string, unknown> = { ...DEFAULT_LAYER_PREFS };
    for (const key of tacticalLegendKeys()) off[key] = false;
    const prefs = off as unknown as LayerPrefs;
    const total = TACTICAL_TOGGLE_ITEMS.length;
    expect(tacticalOverallCount(prefs).total).toBe(total);
    expect(tacticalOverallCount(prefs).on).toBe(0);
    const on = { ...prefs, showWarZones: true, showFirmsFires: true } as LayerPrefs;
    expect(tacticalOverallCount(on).on).toBe(2);
    const front = TACTICAL_LEGEND_GROUPS.find((g) => g.id === "front")!;
    expect(tacticalGroupCount(on, front)).toEqual({ on: 1, total: front.items.length });
  });
});
