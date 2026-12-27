import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import { enforceLabTier, isLabLayerKey, isLabPanelItem, LAB_LAYER_KEYS } from "./layerLab";

const KEEP = [
  "showAis", "showAisMilitary", "showAisCommercial", "showDisguisedVessels", "showAirTraffic",
  "showMilitaryActivity", "showGpsInterference", "showFirmsFires", "showUkraineControl",
  "showNeptun", "showTzevaAdom", "showUkmtoIncidents", "showNavareaWarnings", "showMilitaryWarningZones", "showConflictEvents",
  "showUsCarriers", "showAlliedBlocs",
  "showAxisNetwork", "showConflictTheaterIran", "showConflictTheaterUkraine",
  // 확전 신호 배너 — 2026-12-19 일반 화면으로 올렸다
  "showEscalationSignals",
  // 관측창 핵심 범례 11개가 쓰는 키(2026-12-27 해제) — 운영 화면에서 꺼지면 안 된다
  "showSubmarineCables", "showShippingLanes", "showAiDataCenters", "showInternetExchanges",
  "showOilPipelines", "showGasPipelines", "showSubseaPipelines", "showLngTerminals",
  "showOilRefineries", "showDams",
  "showGemCoalPlants", "showGemOilGasPlants", "showGemNuclear", "showGemSolar",
  "showGemWind", "showGemHydro", "showGemGeothermal", "showGemBioenergy",
  // GEM 광산·산업 7종은 이번에 풀지 않았다 — 실험실에 그대로 남는다
  // 전술창(2키) 「전쟁의 양상」 — 실데이터가 있는 세 키만 해제(2026-12-27)
  "showWarZones", "showConflictZones", "showEuropeDroneIncidents",
];

describe("layerLab", () => {
  it("모든 키가 실제 LayerPrefs boolean이다", () => {
    for (const k of LAB_LAYER_KEYS) {
      expect(typeof (DEFAULT_LAYER_PREFS as Record<string, unknown>)[k]).toBe("boolean");
    }
  });
  it("증거·맥락·승격 레이어는 실험실에 없다", () => {
    for (const k of KEEP) expect(isLabLayerKey(k)).toBe(false);
  });
  it("해제한 11개 핵심 범례의 패널 항목은 레이어 패널에서도 숨기지 않는다", () => {
    for (const id of [
      "cables", "shipping", "ixp", "ai-dc", "oil-pipelines", "gas-pipelines", "lng-terminals",
      "subsea-pipelines", "firms", "military-air", "gps-interference",
    ]) {
      expect(isLabPanelItem(id), id).toBe(false);
    }
    // GEM 그룹은 광산·산업 7종이 아직 실험실이라 패널에서 계속 숨긴다
    expect(isLabPanelItem("gem-resources")).toBe(true);
  });
  it("확전 신호는 레이어 패널에서도 숨기지 않는다", () => {
    expect(isLabPanelItem("escalation-signals")).toBe(false);
    const out = enforceLabTier({ ...DEFAULT_LAYER_PREFS, showEscalationSignals: true }, false);
    expect(out.showEscalationSignals).toBe(true);
  });
  it("전술창 전쟁 레이어 3개는 해제돼 lab 플래그와 무관하게 유지되고 패널에서도 보인다", () => {
    const on = {
      ...DEFAULT_LAYER_PREFS,
      showWarZones: true,
      showConflictZones: true,
      showEuropeDroneIncidents: true,
    };
    for (const flag of [false, true]) {
      const out = enforceLabTier(on, flag);
      expect(out.showWarZones).toBe(true);
      expect(out.showConflictZones).toBe(true);
      expect(out.showEuropeDroneIncidents).toBe(true);
    }
    for (const id of ["war-zones", "conflict-zones", "europe-drone-incidents"]) {
      expect(isLabPanelItem(id), id).toBe(false);
    }
    // 실데이터 없는 UCDP 는 실험실에 그대로 남는다(가짜 해제 금지)
    expect(isLabLayerKey("showUcdpEvents")).toBe(true);
    // 레거시 네온(통합 전장 이벤트로 대체)도 실험실에 남는다
    expect(isLabLayerKey("showNorthKoreaMissileTests")).toBe(true);
  });
  it("뺀 레이어는 lab 플래그가 켜져도 OFF, 증거 키는 유지", () => {
    const on = { ...DEFAULT_LAYER_PREFS, showAis: true, showGemCement: true, showCrinkInfraRoad: true };
    const out = enforceLabTier(on, true);
    expect(out.showGemCement).toBe(false);
    expect(out.showCrinkInfraRoad).toBe(false);
    expect(out.showAis).toBe(true);
    // 해제한 16개 키는 lab 플래그와 무관하게 유지된다
    const observe = {
      ...DEFAULT_LAYER_PREFS,
      showGemSolar: true,
      showSubmarineCables: true,
      showShippingLanes: true,
      showAiDataCenters: true,
      showInternetExchanges: true,
      showOilPipelines: true,
      showGasPipelines: true,
      showSubseaPipelines: true,
      showLngTerminals: true,
      showDams: true,
    };
    const kept = enforceLabTier(observe, true);
    for (const k of [
      "showGemSolar", "showSubmarineCables", "showShippingLanes", "showAiDataCenters",
      "showInternetExchanges", "showOilPipelines", "showGasPipelines", "showSubseaPipelines",
      "showLngTerminals", "showDams",
    ] as const) {
      expect(kept[k], k).toBe(true);
    }
  });
  it("바뀔 게 없으면 같은 객체", () => {
    const clean = Object.fromEntries(
      Object.entries(DEFAULT_LAYER_PREFS).map(([k, v]) => [k, isLabLayerKey(k) ? false : v]),
    ) as typeof DEFAULT_LAYER_PREFS;
    expect(enforceLabTier(clean, false)).toBe(clean);
  });
});
