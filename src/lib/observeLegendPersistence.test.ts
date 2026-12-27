import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LAYER_PREFS,
  LAYER_PREFS_KEY,
  firstVisitLayerPrefs,
  gateLayerPrefs,
  loadLayerPrefs,
  type LayerPrefs,
} from "@/lib/layerPrefs";
import { enforceLabTier, isLabLayerKey } from "@/lib/layerLab";
import {
  clampPrefsToActiveCap,
  countActiveLayers,
  enableLayerEvictingCap,
  isLayerCapCountedKey,
} from "@/lib/layerExclusiveCap";
import { currentProductTier } from "@/lib/licensing/layerPrefGate";
import {
  OBSERVE_LEGEND_GROUPS,
  OBSERVE_LEGEND_ITEMS,
  observeGroupCount,
  observeItemOn,
  observeItemToggleUpdates,
  observeLegendKeys,
  observeOverallCount,
} from "@/lib/observeLegend";
import { OSINT_OBSERVE_PRESET_ON, applyOsintViewPatch } from "@/lib/osintVisualHierarchy";
import {
  ULTRA_LITE_FORCE_OFF,
  applyUltraLiteToLayerPrefs,
} from "@/lib/ultraLiteMode";

/**
 * 회귀 방지 — 2026-12-27 운영 사이트에서 관측창 핵심 범례 11개 중 7개만 켜지던 버그.
 *
 * `enforceLabTier`(`layerLab.ts`)가 LAB_LAYER_KEYS 를 prefs 에서 항상 false 로 덮어썼고,
 * 11개 범례가 쓰는 키 중 16개(해저케이블·해상 항로·데이터센터·IXP·유·가스·해저 배관·
 * GEM 발전소 8종·LNG 터미널)가 그 목록에 남아 있었다. 그래서 운영 빌드에서 11개 중
 * FIRMS·군용기·GPS 교란·정유시설 4개만 켜졌다.
 *
 * 여기서는 운영과 같은 조건(NODE_ENV=production, 유료 티어 플래그 없음 → currentProductTier()='free')에서
 * loadLayerPrefs() · applyLayerPrefs(flushPrefs 와 같은 경로) · 토글 병합 뒤에도
 * 11개 항목이 전부 켜진 채로 남는지 고정한다.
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
const documentElement = { lang: "", getAttribute: () => null };

function defineGlobal(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

/** layerPrefs.ts 의 1회 정착 키 — 저장본 값이 마이그레이션에 덮이지 않게 미리 표시해 둔다 */
const SETTLE_KEYS = [
  "straitdesk-axis-network-default-off-v1",
  "straitdesk-telegram-default-on-v1",
  "straitdesk-escalation-default-on-v1",
  "straitdesk-logistics-infra-default-off-v1",
  "straitdesk-observe-night-off-v1",
  "straitdesk-observe-global-default-on-v1",
  "straitdesk-facility-3d-default-on-v1",
];

const TIER_ENV_KEYS = ["COMMERCIAL_TIER_ENABLED", "NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED"] as const;
const savedEnv = new Map<string, string | undefined>();

/** flushPrefs(useLayerPrefsController.ts) 와 같은 순서 — 캡 clamp 뒤 enforceLabTier */
function flushThroughControllerGate(prefs: LayerPrefs, ultraLite = false): LayerPrefs {
  return enforceLabTier(clampPrefsToActiveCap(prefs, ultraLite));
}

/**
 * 토글 한 번을 실제 컨트롤러(togglePref → flushPrefs)와 같은 순서로 통과시킨다.
 * ObserveLegend 는 항목마다 묶인 키를 하나씩 onToggle 로 부른다.
 *  - 켜기: enableLayerEvictingCap(캡 초과 시 낮은 우선순위 강등) → clamp → enforceLabTier
 *  - 끄기/비집계 키: 값 대입 → clamp → enforceLabTier
 */
function toggleLikeController(
  prefs: LayerPrefs,
  key: keyof LayerPrefs,
  value: boolean,
  ultraLite = false,
): LayerPrefs {
  let next: LayerPrefs;
  if (value === true && isLayerCapCountedKey(key)) {
    next = prefs[key] === true ? prefs : enableLayerEvictingCap(prefs, key, ultraLite);
  } else {
    next = { ...prefs, [key]: value } as LayerPrefs;
  }
  return enforceLabTier(clampPrefsToActiveCap(next, ultraLite));
}

function seedSavedPrefs(prefs: LayerPrefs) {
  localStorage.clear();
  localStorage.setItem(LAYER_PREFS_KEY, JSON.stringify(prefs));
  for (const key of SETTLE_KEYS) localStorage.setItem(key, "1");
}

describe("관측창 범례 11개 — 운영 티어에서도 꺼지지 않는다 (회귀 방지)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    dispatchEvent.mockClear();
    // layerPrefs 는 프로덕션(NODE_ENV=production)에서만 localStorage 를 읽는다
    vi.stubEnv("NODE_ENV", "production");
    for (const key of TIER_ENV_KEYS) {
      savedEnv.set(key, process.env[key]);
      delete process.env[key];
    }
    defineGlobal("localStorage", localStorage);
    defineGlobal("sessionStorage", sessionStorage);
    defineGlobal("window", {
      dispatchEvent,
      location: { search: "" },
      matchMedia: () => ({ matches: false }),
      setTimeout: (fn: () => void) => {
        fn();
        return 0;
      },
    });
    defineGlobal("document", { referrer: "", documentElement });
    vi.stubGlobal("navigator", {
      languages: ["ko-KR"],
      language: "ko-KR",
      hardwareConcurrency: 8,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    for (const key of TIER_ENV_KEYS) {
      const prev = savedEnv.get(key);
      if (prev === undefined) delete process.env[key];
      else process.env[key] = prev;
    }
    savedEnv.clear();
  });

  it("전제: 운영 기본 티어는 free 이고 paid 플래그는 꺼져 있다", () => {
    expect(currentProductTier()).toBe("free");
  });

  it("11개 항목이 쓰는 키는 하나도 실험실(layerLab) 목록에 없다", () => {
    for (const item of OBSERVE_LEGEND_ITEMS) {
      for (const key of item.keys) {
        expect(isLabLayerKey(key), `${item.id} → ${String(key)}`).toBe(false);
      }
    }
    // 대형 댐도 실험실 목록에 없다
    expect(isLabLayerKey("showDams")).toBe(false);
  });

  it("loadLayerPrefs(): 저장본에 11개 키가 ON 이면 그대로 true 로 돌아온다 (11/11)", () => {
    const saved = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");
    seedSavedPrefs(saved);

    const loaded = loadLayerPrefs();

    expect(observeOverallCount(loaded)).toEqual({ on: 11, total: 11 });
    for (const group of OBSERVE_LEGEND_GROUPS) {
      expect(observeGroupCount(loaded, group), group.id).toEqual({
        on: group.items.length,
        total: group.items.length,
      });
    }
    for (const key of observeLegendKeys()) {
      expect(loaded[key], String(key)).toBe(true);
    }
    expect(loaded.showDams).toBe(true);
  });

  it("applyLayerPrefs(flushPrefs 경로): 관측창 프리셋 31개가 게이트를 지나도 11/11 이다", () => {
    const preset = enforceLabTier(applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel"));
    // 콘텐츠 레이어 상한(30) 안에 들어온다 — 캡 clamp 가 관측창 프리셋을 잘라내지 않는다
    expect(countActiveLayers(preset)).toBeLessThanOrEqual(30);

    const applied = flushThroughControllerGate(preset);

    expect(observeOverallCount(applied)).toEqual({ on: 11, total: 11 });
    expect(applied.showDams).toBe(true);
    expect(countActiveLayers(applied)).toBeLessThanOrEqual(30);
    // 관측창 프리셋이 켜는 OSINT 레이어 31개가 하나도 빠지지 않는다 (주요 함선 4 포함)
    expect(OSINT_OBSERVE_PRESET_ON).toHaveLength(31);
    for (const key of OSINT_OBSERVE_PRESET_ON) {
      expect(applied[key], String(key)).toBe(true);
    }
    // 2026-12-27 — 전략·군사시설 3D는 데스크톱 관측창 기본 ON이며 실험실 게이트도 통과한다
    expect(applied.showCrinkBases).toBe(true);
    expect(applied.showStrategicNuclearSites).toBe(true);
    // 2026-12-27 필성 지시 「항모는 관측과 전술에서 모두 보이는걸오」·「항모 및 주요함선」 —
    // 관측창 11/11 뒤에도 항모·핵잠·전군 편제·군함 AIS가 상한에 밀리지 않고 남는다
    for (const key of ["showUsCarriers", "showNuclearSubWatch", "showMajorMilitaryOob", "showAis", "showAisMilitary"] as const) {
      expect(applied[key], key).toBe(true);
    }
  });

  it("toggle: 11개 항목을 하나씩 껐다 켜도 게이트 뒤에 그대로 남는다 (OFF → ON 왕복)", () => {
    // 모든 항목이 꺼진 상태에서 시작
    let prefs = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");
    for (const key of observeLegendKeys()) prefs = flushThroughControllerGate({ ...prefs, [key]: false } as LayerPrefs);
    expect(observeOverallCount(prefs)).toEqual({ on: 0, total: 11 });

    // ObserveLegend 의 toggleItem 과 같은 순서 — observeItemToggleUpdates 가 준 키마다 onToggle
    for (const item of OBSERVE_LEGEND_ITEMS) {
      for (const [key, value] of observeItemToggleUpdates(prefs, item)) {
        prefs = toggleLikeController(prefs, key, value);
      }
      expect(observeItemOn(prefs, item), `${item.id} 켠 직후`).toBe(true);
    }
    expect(observeOverallCount(prefs)).toEqual({ on: 11, total: 11 });
    for (const key of observeLegendKeys()) expect(prefs[key], String(key)).toBe(true);

    // 다시 하나씩 끄기 → 0/11, 다시 켜기 → 11/11
    for (const item of OBSERVE_LEGEND_ITEMS) {
      for (const [key] of observeItemToggleUpdates(prefs, item)) {
        prefs = toggleLikeController(prefs, key, false);
      }
    }
    expect(observeOverallCount(prefs)).toEqual({ on: 0, total: 11 });
    for (const item of OBSERVE_LEGEND_ITEMS) {
      for (const [key, value] of observeItemToggleUpdates(prefs, item)) {
        prefs = toggleLikeController(prefs, key, value);
      }
    }
    expect(observeOverallCount(prefs)).toEqual({ on: 11, total: 11 });
  });

  it("첫 방문(firstVisitLayerPrefs)도 게이트(gateLayerPrefs)를 지나 11/11 이다", () => {
    const firstVisit = gateLayerPrefs(firstVisitLayerPrefs(DEFAULT_LAYER_PREFS));
    expect(observeOverallCount(firstVisit)).toEqual({ on: 11, total: 11 });
    expect(firstVisit.showDams).toBe(true);
  });

  it("저장본이 없는 dev(비프로덕션) 경로는 firstVisitLayerPrefs 를 그대로 쓴다", () => {
    vi.stubEnv("NODE_ENV", "development");
    const dev = loadLayerPrefs();
    expect(observeOverallCount(dev)).toEqual({ on: 11, total: 11 });
  });

  it("Ultra-Lite 수동 토글은 조용히 막히지 않는다 — 강제 OFF 는 프리셋·자동 보호에만 적용된다", () => {
    const observe = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");
    const autoProtected = applyUltraLiteToLayerPrefs(observe);
    // 본래 목적(WebGL 컨텍스트 손실 자동 보호)은 그대로: 4개 키를 내린다
    for (const key of ["showSubmarineCables", "showInternetExchanges", "showAiDataCenters", "showGpsInterference"] as const) {
      expect(ULTRA_LITE_FORCE_OFF, String(key)).toContain(key);
      expect(autoProtected[key], `자동 보호 ${String(key)}`).toBe(false);
    }

    // 사용자가 직접 누르면(flushPrefs 경로: clamp 만, applyUltraLiteToLayerPrefs 를 부르지 않는다)
    // 4개 키가 true 로 살아남는다 — Ultra-Lite 캡(16) 안에서 낮은 우선순위 레이어가 자리를 비운다
    let manual: LayerPrefs = autoProtected;
    for (const key of ["showSubmarineCables", "showInternetExchanges", "showAiDataCenters", "showGpsInterference"] as const) {
      manual = toggleLikeController(manual, key, true, true);
      expect(manual[key], `수동 토글 ${String(key)}`).toBe(true);
    }
    expect(countActiveLayers(manual)).toBeLessThanOrEqual(16);
  });

  it("유료 티어(COMMERCIAL_TIER_ENABLED=true)에서는 계약 게이트가 GPS 교란만 따로 막는다 — 실험실 게이트와 무관", () => {
    process.env.NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED = "true";
    expect(currentProductTier()).toBe("paid");

    const gated = gateLayerPrefs(applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel"));

    // 11개 중 10개는 유료에서도 켜진다 (GEM·World Bank·Climate TRACE·공개 데이터)
    expect(observeOverallCount(gated)).toEqual({ on: 10, total: 11 });
    // GPS 교란은 GPSJam.org 가 commercialUse='license-required' 라 유료 노출이 막힌다 (layerLab 아님)
    const gps = OBSERVE_LEGEND_ITEMS.find((i) => i.id === "gps-jamming")!;
    expect(observeItemOn(gated, gps)).toBe(false);
    expect(isLabLayerKey("showGpsInterference")).toBe(false);
    for (const item of OBSERVE_LEGEND_ITEMS) {
      if (item.id === "gps-jamming") continue;
      expect(observeItemOn(gated, item), item.id).toBe(true);
    }
  });
});
