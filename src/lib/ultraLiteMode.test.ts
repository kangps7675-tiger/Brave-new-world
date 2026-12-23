import { afterEach, describe, expect, it } from "vitest";
import {
  applyUltraLiteToLayerPrefs,
  estimateWeakDeviceHint,
  hasStoredPerfPrefs,
  layerPrefsEqual,
  layerPrefsForUltraLiteToggle,
} from "@/lib/ultraLiteMode";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";

function setHardwareConcurrency(value: number | undefined) {
  Object.defineProperty(navigator, "hardwareConcurrency", {
    value,
    configurable: true,
  });
}

function setDeviceMemory(value: number | undefined) {
  Object.defineProperty(navigator, "deviceMemory", {
    value,
    configurable: true,
  });
}

describe("estimateWeakDeviceHint", () => {
  const originalCores = navigator.hardwareConcurrency;

  afterEach(() => {
    setHardwareConcurrency(originalCores);
    setDeviceMemory(undefined);
  });

  it("코어 4개 이하면 약한 기기로 본다", () => {
    setHardwareConcurrency(4);
    expect(estimateWeakDeviceHint()).toBe(true);
  });

  it("코어 8개면 약한 기기로 보지 않는다", () => {
    setHardwareConcurrency(8);
    setDeviceMemory(undefined);
    expect(estimateWeakDeviceHint()).toBe(false);
  });

  it("deviceMemory가 4GB 이하면 코어 수와 무관하게 약한 기기로 본다", () => {
    setHardwareConcurrency(8);
    setDeviceMemory(4);
    expect(estimateWeakDeviceHint()).toBe(true);
  });

  it("신호가 아예 없으면(구형 브라우저) 약하다고 단정하지 않는다", () => {
    setHardwareConcurrency(undefined);
    setDeviceMemory(undefined);
    expect(estimateWeakDeviceHint()).toBe(false);
  });
});

describe("hasStoredPerfPrefs", () => {
  /**
   * 이 프로젝트 vitest 환경은 environment: "node" — window/localStorage가
   * 없다(다른 lib 테스트도 전부 순수 로직만 검증). 그래서 여기서 검증하는
   * 건 SSR 가드 자체: window가 없는 쪽(서버)에서는 항상 false여야
   * 재수화(hydration) 시 "저장된 게 있다"고 잘못 판단해 초기 추정을
   * 건너뛰는 일이 없다. localStorage 유무에 따른 분기는
   * loadPerfPrefs()가 이미 같은 PERF_PREFS_KEY로 커버한다.
   */
  it("window가 없으면(SSR) false — 재수화 시 안전한 기본값", () => {
    expect(typeof window).toBe("undefined");
    expect(hasStoredPerfPrefs()).toBe(false);
  });
});

describe("가벼운 모드의 구름", () => {
  it("구름 레이어를 끈다 — 내장 GPU에서 그래픽 메모리를 많이 쓴다", () => {
    const next = applyUltraLiteToLayerPrefs({ ...DEFAULT_LAYER_PREFS, showClouds: true });
    expect(next.showClouds).toBe(false);
  });
});

describe("Ultra-Lite 토글 때 레이어 설정 비교", () => {
  function fewActivePrefs(): LayerPrefs {
    const prefs = { ...DEFAULT_LAYER_PREFS } as unknown as Record<string, unknown>;
    for (const key of Object.keys(prefs)) {
      if (typeof prefs[key] === "boolean") prefs[key] = false;
    }
    prefs.showUkraineControl = true;
    prefs.showNeptun = true;
    prefs.showConflictEvents = true;
    return prefs as unknown as LayerPrefs;
  }

  it("끌 때는 강제 OFF를 되살리지 않고 캡 안이면 값이 그대로다", () => {
    const before = fewActivePrefs();
    const next = layerPrefsForUltraLiteToggle(before, false);
    expect(layerPrefsEqual(next, before)).toBe(true);
    expect(next.showUkraineControl).toBe(true);
    expect(next.showNeptun).toBe(true);
  });

  it("켤 때는 값이 바뀌므로 비교에서 걸린다", () => {
    const before = { ...fewActivePrefs(), showClouds: true };
    const next = layerPrefsForUltraLiteToggle(before, true);
    expect(layerPrefsEqual(next, before)).toBe(false);
    expect(next.showClouds).toBe(false);
  });

  it("참조가 달라도 값이 같으면 같은 설정으로 본다", () => {
    const a = fewActivePrefs();
    const b = { ...a };
    expect(layerPrefsEqual(a, b)).toBe(true);
    b.showNeptun = false;
    expect(layerPrefsEqual(a, b)).toBe(false);
  });
});
