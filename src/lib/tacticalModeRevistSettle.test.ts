import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LAYER_PREFS,
  LAYER_PREFS_KEY,
  loadLayerPrefs,
  type LayerPrefs,
} from "@/lib/layerPrefs";
import { GLOBE_MODE_STORAGE_KEY } from "@/lib/globeModePref";

/**
 * 전술창(2키) 새 기본 프리셋 1회 정착 — 2026-12-27.
 *
 * 「진영이랑 전술 모두 기본적으로 진영이랑 전술 켜지도록 설정」·
 * 「전술창에서는 러우전 실황 예멘-사우디 실황도 같이 보여야함」.
 *
 * 저장된 마지막 모드가 전술창인 데스크톱 재방문자는 저장본에 옛 전술 상태(진영색 OFF·
 * 본토 타격 OFF 등)가 남아 있으므로, 한 번만 전술 프리셋을 맞춘다.
 * 그 뒤 수동으로 끈 값은 존중하고, 모바일 좁은 화면은 건드리지 않는다.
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
  Object.defineProperty(globalThis, name, {
    value,
    configurable: true,
    writable: true,
  });
}

/** 다른 1회 정착 키 — 저장본이 마이그레이션에 덮이지 않게 미리 표시해 둔다 */
const OTHER_SETTLE_KEYS = [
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

function setupGlobals(opts: { compact?: boolean } = {}) {
  defineGlobal("localStorage", localStorage);
  defineGlobal("sessionStorage", sessionStorage);
  defineGlobal("window", {
    dispatchEvent,
    location: { search: "" },
    matchMedia: () => ({ matches: opts.compact === true }),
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
}

/** 옛 전술장 상태가 저장돼 있는 재방문자 (진영색 OFF · 본토 타격 OFF · 예멘 전장 OFF) */
function seedOldTacticalVisitor(opts: { storedMode: string | null; compact?: boolean }) {
  localStorage.clear();
  sessionStorage.clear();
  const saved: Partial<LayerPrefs> = {
    ...DEFAULT_LAYER_PREFS,
    showFactionColors: false,
    showAlliedBlocs: false,
    showUkraineStrikesOnRussia: false,
    showConflictTheaterYemen: false,
    showUkraineControl: true,
  };
  localStorage.setItem(LAYER_PREFS_KEY, JSON.stringify(saved));
  for (const key of OTHER_SETTLE_KEYS) localStorage.setItem(key, "1");
  if (opts.storedMode) localStorage.setItem(GLOBE_MODE_STORAGE_KEY, opts.storedMode);
  setupGlobals({ compact: opts.compact });
}

describe("전술창(2키) 새 기본 프리셋 — 재방문 1회 정착", () => {
  beforeEach(() => {
    dispatchEvent.mockClear();
    vi.stubEnv("NODE_ENV", "production");
    for (const key of TIER_ENV_KEYS) {
      savedEnv.set(key, process.env[key]);
      delete process.env[key];
    }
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

  it("마지막 모드가 전술창인 데스크톱 재방문자 → 진영색·진영 블록·러우전 본토 타격·예멘–사우디 전장이 켜진다", () => {
    seedOldTacticalVisitor({ storedMode: "tactical" });

    const loaded = loadLayerPrefs();

    expect(loaded.showFactionColors).toBe(true);
    expect(loaded.showAlliedBlocs).toBe(true);
    expect(loaded.showUkraineStrikesOnRussia).toBe(true);
    expect(loaded.showConflictTheaterYemen).toBe(true);
    expect(loaded.showConflictTheaterUkraine).toBe(true);
    // 2027-01-02 — 전쟁·교전 구역 빗금은 전황 프리셋 기본 OFF
    expect(loaded.showWarZones).toBe(false);
    expect(loaded.showUkmtoIncidents).toBe(true);
  });

  it("정착은 딱 한 번 — 그 뒤 사용자가 끈 값(진영색 OFF·본토 타격 OFF)은 다시 덮지 않는다", () => {
    seedOldTacticalVisitor({ storedMode: "tactical" });
    loadLayerPrefs(); // 1회 정착 소모

    // 사용자가 범례에서 끈다
    const saved = JSON.parse(localStorage.getItem(LAYER_PREFS_KEY)!) as Partial<LayerPrefs>;
    saved.showFactionColors = false;
    saved.showUkraineStrikesOnRussia = false;
    localStorage.setItem(LAYER_PREFS_KEY, JSON.stringify(saved));

    const loaded = loadLayerPrefs();
    expect(loaded.showFactionColors).toBe(false);
    expect(loaded.showUkraineStrikesOnRussia).toBe(false);
  });

  it("마지막 모드가 관측창·트레이더창이면 전술 프리셋을 켜지 않는다", () => {
    seedOldTacticalVisitor({ storedMode: "observe" });
    const observe = loadLayerPrefs();
    expect(observe.showFactionColors).toBe(false);
    expect(observe.showUkraineStrikesOnRussia).toBe(false);

    localStorage.removeItem("straitdesk-tactical-global-default-on-v1");
    seedOldTacticalVisitor({ storedMode: "trader" });
    const trader = loadLayerPrefs();
    expect(trader.showFactionColors).toBe(false);
  });

  it("모바일 좁은 화면(compact)은 보호 — 전술 프리셋을 강제로 켜지 않는다", () => {
    seedOldTacticalVisitor({ storedMode: "tactical", compact: true });
    const loaded = loadLayerPrefs();
    expect(loaded.showFactionColors).toBe(false);
    expect(loaded.showUkraineStrikesOnRussia).toBe(false);
  });
});
