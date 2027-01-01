import { describe, expect, it } from "vitest";
import {
  AUTO_RELOAD_COOLDOWN_MS,
  GPU_BLOCKED_RECHECK_LIMIT_MS,
  RECENT_CONTEXT_LOSS_MS,
  decideAfterContextLoss,
  hadRecentWebglContextLoss,
  markWebglContextLost,
  shouldRecheckBlockedGpu,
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
  it("일반/풀모드 상한은 64에서 36으로 낮춰 VRAM 상한을 약 44% 줄인다", () => {
    expect(TILE_CACHE_CAP_NORMAL).toBe(36);
    expect(TILE_CACHE_CAP_ULTRA_LITE).toBe(24);
    expect((TILE_CACHE_CAP_NORMAL - TILE_CACHE_CAP_ULTRA_LITE) / 36).toBeLessThan(1);
    expect(1 - TILE_CACHE_CAP_NORMAL / 64).toBeCloseTo(0.4375, 4);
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

describe("decideAfterContextLoss — 그래픽이 막혀 있으면 새로고침하지 않는다", () => {
  it("새 WebGL2가 안 열리면 새로고침 대신 이 화면에서 기다린다(자동 새로고침 허락을 쓰지 않는다)", () => {
    let asked = false;
    const next = decideAfterContextLoss({
      canCreateWebgl2: false,
      autoReloadAllowed: () => {
        asked = true;
        return true;
      },
    });
    expect(next).toBe("gpu-blocked");
    expect(asked).toBe(false);
  });
  it("새 WebGL2가 열리고 허락되면 새로 연다", () => {
    expect(decideAfterContextLoss({ canCreateWebgl2: true, autoReloadAllowed: () => true })).toBe("reload");
  });
  it("새 WebGL2는 열리지만 최근에 이미 새로 열었으면 버튼만 준다", () => {
    expect(decideAfterContextLoss({ canCreateWebgl2: true, autoReloadAllowed: () => false })).toBe("manual");
  });
});

describe("shouldRecheckBlockedGpu", () => {
  it("상한 시간 안에서만 다시 재 본다", () => {
    expect(shouldRecheckBlockedGpu(1000, 1000 + GPU_BLOCKED_RECHECK_LIMIT_MS - 1)).toBe(true);
    expect(shouldRecheckBlockedGpu(1000, 1000 + GPU_BLOCKED_RECHECK_LIMIT_MS)).toBe(false);
  });
});

describe("markWebglContextLost / hadRecentWebglContextLoss", () => {
  const now = 1_800_000_000_000;
  it("방금 잃었으면 참, 오래됐으면 거짓", () => {
    const s = fakeStorage();
    expect(hadRecentWebglContextLoss(now, s)).toBe(false);
    markWebglContextLost(now, s);
    expect(hadRecentWebglContextLoss(now + 1000, s)).toBe(true);
    expect(hadRecentWebglContextLoss(now + RECENT_CONTEXT_LOSS_MS, s)).toBe(false);
  });
  it("저장소가 없거나 막혀 있어도 던지지 않는다", () => {
    expect(() => markWebglContextLost(now, null)).not.toThrow();
    expect(hadRecentWebglContextLoss(now, null)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => markWebglContextLost(now, broken)).not.toThrow();
    expect(hadRecentWebglContextLoss(now, broken)).toBe(false);
  });
});
