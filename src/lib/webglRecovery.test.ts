import { describe, expect, it } from "vitest";
import {
  AUTO_RELOAD_COOLDOWN_MS,
  TILE_CACHE_CAP_NORMAL,
  TILE_CACHE_CAP_ULTRA_LITE,
  mapTileCacheCap,
  shouldAutoReloadAfterContextLoss,
} from "@/lib/webglRecovery";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
  };
}

describe("mapTileCacheCap", () => {
  it("가벼운 모드가 더 낮다", () => {
    expect(mapTileCacheCap(true)).toBe(TILE_CACHE_CAP_ULTRA_LITE);
    expect(mapTileCacheCap(false)).toBe(TILE_CACHE_CAP_NORMAL);
    expect(TILE_CACHE_CAP_ULTRA_LITE).toBeLessThan(TILE_CACHE_CAP_NORMAL);
  });
});

describe("shouldAutoReloadAfterContextLoss", () => {
  const now = 1_800_000_000_000;
  it("처음에는 허락하고 시각을 적는다", () => {
    const s = fakeStorage();
    expect(shouldAutoReloadAfterContextLoss(now, s)).toBe(true);
    expect(shouldAutoReloadAfterContextLoss(now + 1000, s)).toBe(false);
  });
  it("쿨다운이 지나면 다시 허락한다", () => {
    const s = fakeStorage();
    shouldAutoReloadAfterContextLoss(now, s);
    expect(shouldAutoReloadAfterContextLoss(now + AUTO_RELOAD_COOLDOWN_MS + 1, s)).toBe(true);
  });
  it("저장소가 없거나 막혀 있으면 열지 않는다(무한 반복 방지)", () => {
    expect(shouldAutoReloadAfterContextLoss(now, null)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {},
    };
    expect(shouldAutoReloadAfterContextLoss(now, broken)).toBe(false);
  });
});
