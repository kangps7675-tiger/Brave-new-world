import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LAYER_PREFS,
  LAYER_PREFS_KEY,
  firstVisitLayerPrefs,
  gateLayerPrefs,
  loadLayerPrefs,
  type LayerPrefs,
} from "@/lib/layerPrefs";
import { isLabLayerKey, isLabPanelItem } from "@/lib/layerLab";
import { ACTIVE_LAYER_CAP_DEFAULT, countActiveLayers } from "@/lib/layerExclusiveCap";
import {
  GROUND_FACILITY_EXTRUSION_MIN_ZOOM,
  GROUND_FACILITY_FADE_END_ZOOM,
  GROUND_FACILITY_FADE_START_ZOOM,
  GROUND_FACILITY_MAX_ZOOM,
  GROUND_FACILITY_MIN_ZOOM,
  GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM,
  groundFacilityHeightExpression,
  groundFacilityOpacityExpression,
} from "@/lib/groundFacilities3d";
import {
  CRINK_BASE_EXTRUSION_MIN_ZOOM,
  CRINK_BASE_EXTRUSION_MAX_ZOOM,
  CRINK_BASE_FADE_END_ZOOM,
  CRINK_BASE_FADE_START_ZOOM,
  crinkBaseHeightExpression,
  crinkBaseOpacityExpression,
} from "@/lib/crinkBases3d";
import { VECTOR_BUILDINGS_MIN_ZOOM } from "@/lib/osmVectorBuildings";
import { applyOsintViewPatch, OSINT_OBSERVE_PRESET_ON } from "@/lib/osintVisualHierarchy";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf-8");

/**
 * 2026-12-27 필성 지시 회귀 방지 — 「전략시설은 기본적으로 3d로 보여야」·「군사시설도 마찬가지」.
 *
 * 1) 3D 표시 시작 줌을 낮췄다 — 지상 전략시설 6(전략 핵시설 5.5), CRINK 핵심 기지 6.
 *    저줌 전 세계(2~4)에서는 무장하지 않고, 줌 12+의 실제 OSM 건물(3d-buildings) 인계 규칙은 그대로.
 * 2) 데스크톱 기본 화면(관측창 프리셋)에서 전략 핵시설 3D·CRINK 기지 3D가 기본 ON.
 * 3) 모바일(좁은 화면)·Ultra-Lite 저사양 자동 보호는 그대로 OFF/평면 점.
 */

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    get length() {
      return store.size;
    },
    key: (index: number) => [...store.keys()][index] ?? null,
  };
}

const localStorage = createMemoryStorage();
const sessionStorage = createMemoryStorage();
const dispatchEvent = vi.fn();

function defineGlobal(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

/** layerPrefs.ts 의 1회 정착 키 — 이 회귀 테스트만 보려는 새 키 말고는 미리 소모해 둔다 */
const OTHER_SETTLE_KEYS = [
  "straitdesk-axis-network-default-off-v1",
  "straitdesk-telegram-default-on-v1",
  "straitdesk-escalation-default-on-v1",
  "straitdesk-logistics-infra-default-off-v1",
  "straitdesk-observe-night-off-v1",
  "straitdesk-observe-global-default-on-v1",
];
const FACILITY_SETTLE_KEY = "straitdesk-facility-3d-default-on-v1";

function stubDevice(opts: { compact: boolean; cores?: number }) {
  defineGlobal("document", {
    referrer: "",
    documentElement: {
      lang: "",
      getAttribute: (name: string) => (name === "data-compact" ? (opts.compact ? "1" : "0") : null),
    },
  });
  defineGlobal("window", {
    dispatchEvent,
    location: { search: "" },
    matchMedia: () => ({ matches: false }),
    setTimeout: (fn: () => void) => {
      fn();
      return 0;
    },
  });
  vi.stubGlobal("navigator", {
    languages: ["ko-KR"],
    language: "ko-KR",
    hardwareConcurrency: opts.cores ?? 8,
  });
}

function seedSavedPrefs(prefs: LayerPrefs, opts: { consumeFacilityKey: boolean }) {
  localStorage.clear();
  localStorage.setItem(LAYER_PREFS_KEY, JSON.stringify(prefs));
  for (const key of OTHER_SETTLE_KEYS) localStorage.setItem(key, "1");
  if (opts.consumeFacilityKey) localStorage.setItem(FACILITY_SETTLE_KEY, "1");
}

describe("전략·군사시설 3D — 낮춘 시작 줌", () => {
  it("지상 전략시설 3D: 무장 5.5 · 돌출 6 · 전략 핵시설 5.5 — 저줌(2~4)은 안 켜진다", () => {
    expect(GROUND_FACILITY_MIN_ZOOM).toBe(5.5);
    expect(GROUND_FACILITY_EXTRUSION_MIN_ZOOM).toBe(6);
    expect(GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM).toBe(5.5);
    expect(GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM).toBeLessThan(GROUND_FACILITY_EXTRUSION_MIN_ZOOM);
    expect(GROUND_FACILITY_MIN_ZOOM).toBeGreaterThan(4);
  });

  it("CRINK 핵심 기지 3D: 돌출 6 — 지상 전략시설 3D와 같은 시작 줌", () => {
    expect(CRINK_BASE_EXTRUSION_MIN_ZOOM).toBe(6);
    expect(CRINK_BASE_EXTRUSION_MIN_ZOOM).toBe(GROUND_FACILITY_EXTRUSION_MIN_ZOOM);
    expect(CRINK_BASE_EXTRUSION_MIN_ZOOM).toBeGreaterThan(4);
  });

  it("줌 12+ 실제 OSM 건물(3d-buildings) 인계 규칙은 그대로 — 상한 14 · 페이드 11.5→13.5 · 건물 12+", () => {
    expect(GROUND_FACILITY_MAX_ZOOM).toBe(14);
    expect(GROUND_FACILITY_FADE_START_ZOOM).toBe(11.5);
    expect(GROUND_FACILITY_FADE_END_ZOOM).toBe(13.5);
    expect(CRINK_BASE_EXTRUSION_MAX_ZOOM).toBe(14);
    expect(CRINK_BASE_FADE_START_ZOOM).toBe(11.5);
    expect(CRINK_BASE_FADE_END_ZOOM).toBe(13.5);
    expect(VECTOR_BUILDINGS_MIN_ZOOM).toBe(12);
  });

  it("높이·불투명도 식: 첫 스톱이 낮춘 시작 줌과 같고 상징 배율(×56·×48)로 시작한다", () => {
    const h = groundFacilityHeightExpression() as unknown[];
    expect(h[3]).toBe(5.5);
    expect(h[4]).toEqual(["*", ["get", "heightM"], 56]);
    const op = groundFacilityOpacityExpression() as unknown[];
    expect(op[3]).toBe(GROUND_FACILITY_MIN_ZOOM);

    const ch = crinkBaseHeightExpression() as unknown[];
    expect(ch[3]).toBe(6);
    expect(ch[4]).toEqual(["*", ["get", "heightM"], 48]);
    const cop = crinkBaseOpacityExpression() as unknown[];
    expect(cop[3]).toBe(CRINK_BASE_EXTRUSION_MIN_ZOOM);
  });

  it("배선 레이어는 상수로 시작 줌을 따라간다(하드코딩 8/6.5가 레이어에 남아 있지 않다)", () => {
    const layers = read("src/components/globe/GroundInfraLayers.tsx");
    expect(layers).toContain("minzoom={GROUND_FACILITY_EXTRUSION_MIN_ZOOM}");
    expect(layers).toContain("minzoom={GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM}");
    expect(layers).toContain("minzoom={GROUND_FACILITY_MIN_ZOOM}");
    const mapGlobe = read("src/components/MapGlobeView.tsx");
    expect(mapGlobe).toContain("const groundArmed = mapZoom >= GROUND_FACILITY_MIN_ZOOM;");
    expect(mapGlobe).toContain("armed={groundArmed}");

    const crink = read("src/components/globe/CrinkBasesLayers.tsx");
    expect(crink).toContain("minzoom={CRINK_BASE_EXTRUSION_MIN_ZOOM}");
    expect(crink).toContain("const dotMaxZoomProps = lite ? {} : { maxzoom: CRINK_BASE_EXTRUSION_MIN_ZOOM };");
  });

  it("상징 치수 표기는 그대로다(실측 도면 아님)", () => {
    expect(read("src/lib/groundFacilities3d.ts")).toContain("상징 치수");
    expect(read("src/lib/crinkBases3d.ts")).toContain("상징 치수");
    expect(read("src/components/globe/GroundFacilityCard.tsx")).toContain(
      "상징 3D 블록 · 실측 건물 도면 아님 · 공개 좌표 기준 외곽선",
    );
  });
});

describe("전략·군사시설 3D — 데스크톱 기본 ON, 모바일·Ultra-Lite 보호", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    dispatchEvent.mockClear();
    vi.stubEnv("NODE_ENV", "production");
    defineGlobal("localStorage", localStorage);
    defineGlobal("sessionStorage", sessionStorage);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("실험실 잠금(layerLab)이 두 레이어를 막지 않는다", () => {
    for (const key of ["showCrinkBases", "showStrategicNuclearSites"] as const) {
      expect(isLabLayerKey(key), key).toBe(false);
      expect(isLabPanelItem(key.replace(/^show/, "").replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)), key).toBe(false);
    }
    const gated = gateLayerPrefs(applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel"));
    expect(gated.showCrinkBases).toBe(true);
    expect(gated.showStrategicNuclearSites).toBe(true);
  });

  it("관측창(데스크톱) 프리셋은 두 레이어를 켜고, 레이어 상한(30) 안에 머문다", () => {
    expect(OSINT_OBSERVE_PRESET_ON).toContain("showCrinkBases");
    expect(OSINT_OBSERVE_PRESET_ON).toContain("showStrategicNuclearSites");
    const desktop = gateLayerPrefs(applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel"));
    expect(desktop.showCrinkBases).toBe(true);
    expect(desktop.showStrategicNuclearSites).toBe(true);
    expect(countActiveLayers(desktop)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
  });

  it("데스크톱 첫 방문(firstVisitLayerPrefs) — 두 레이어 모두 ON, 게이트 뒤에도 유지", () => {
    stubDevice({ compact: false });
    const v = gateLayerPrefs(firstVisitLayerPrefs(DEFAULT_LAYER_PREFS));
    expect(v.showCrinkBases).toBe(true);
    expect(v.showStrategicNuclearSites).toBe(true);
    // 전략 핵시설 3D(검은 매스) · CRINK 기지 3D가 실제로 켜지는 키다
    expect(countActiveLayers(v)).toBeLessThanOrEqual(ACTIVE_LAYER_CAP_DEFAULT);
  });

  it("모바일(좁은 화면) 첫 방문 — 두 레이어 모두 OFF 그대로 (모바일 보호)", () => {
    stubDevice({ compact: true });
    const v = gateLayerPrefs(firstVisitLayerPrefs(DEFAULT_LAYER_PREFS));
    expect(v.showCrinkBases).toBe(false);
    expect(v.showStrategicNuclearSites).toBe(false);
  });

  it("데스크톱 저장본(v39)에는 1회 ON을 정착한다 — 저장본에 false가 남아 있어도 기본 화면에 보인다", () => {
    stubDevice({ compact: false });
    seedSavedPrefs(
      { ...DEFAULT_LAYER_PREFS, showCrinkBases: false, showStrategicNuclearSites: false },
      { consumeFacilityKey: false },
    );
    const loaded = loadLayerPrefs();
    expect(loaded.showCrinkBases).toBe(true);
    expect(loaded.showStrategicNuclearSites).toBe(true);
    expect(localStorage.getItem(FACILITY_SETTLE_KEY)).toBe("1");
  });

  it("정착 뒤 사용자가 끄면 그 선택을 존중한다 — 두 번째 로드는 저장값 그대로", () => {
    stubDevice({ compact: false });
    seedSavedPrefs(
      { ...DEFAULT_LAYER_PREFS, showCrinkBases: false, showStrategicNuclearSites: false },
      { consumeFacilityKey: true },
    );
    const loaded = loadLayerPrefs();
    expect(loaded.showCrinkBases).toBe(false);
    expect(loaded.showStrategicNuclearSites).toBe(false);
  });

  it("모바일 저장본에는 1회 ON을 적용하지 않는다 — 좁은 화면 보호 유지", () => {
    stubDevice({ compact: true });
    seedSavedPrefs(
      { ...DEFAULT_LAYER_PREFS, showCrinkBases: false, showStrategicNuclearSites: false },
      { consumeFacilityKey: false },
    );
    const loaded = loadLayerPrefs();
    expect(loaded.showCrinkBases).toBe(false);
    expect(loaded.showStrategicNuclearSites).toBe(false);
  });

  it("Ultra-Lite 저사양 보호는 렌더 쪽에 그대로 남아 있다 — 3D 시설 레이어는 ultraLite에서 안 그린다", () => {
    const layers = read("src/components/globe/GroundInfraLayers.tsx");
    expect(layers).toContain("const facilityVisible = armed && !ultraLite && facilityFc.features.length > 0;");
    expect(read("src/components/globe/hooks/useGroundInfraData.ts")).toContain("const active = enabled && !ultraLite;");
    // CRINK 기지는 Ultra-Lite에서 돌출을 끄고 평면 점만 그린다
    const crink = read("src/components/globe/CrinkBasesLayers.tsx");
    expect(crink).toContain("lite: boolean");
    expect(crink).toContain("{!lite ? (");
    expect(read("src/components/MapGlobeView.tsx")).toContain(
      "<CrinkBasesLayers active={showCrinkBases} lite={ultraLite} />",
    );
    expect(layers).toContain("const osmVisible = osmArmed && !ultraLite;");
  });
});
