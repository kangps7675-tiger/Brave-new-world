import { describe, expect, it } from "vitest";
import {
  STRIKE_FLASH_MS,
  isNightAt,
  pickStrikeFlashes,
  strikeFlashAlpha,
  strikeFlashRadiusPx,
  type StrikeFlashCandidate,
} from "@/lib/strikeFlash";

/** 2026-12-15 12:00 UTC — 동아시아는 밤, 서아프리카는 낮 */
const NOW = Date.parse("2026-12-15T12:00:00Z");
const fresh = new Date(NOW - 5 * 60_000).toISOString();

function flame(over: Partial<StrikeFlashCandidate>): StrikeFlashCandidate {
  return { id: "a", lat: 35, lng: 135, publishedAt: fresh, verdict: "confirmed", ...over };
}

describe("isNightAt", () => {
  it("태양 반대쪽은 밤, 직하점 쪽은 낮", () => {
    expect(isNightAt(35, 135, NOW)).toBe(true);
    expect(isNightAt(0, 0, NOW)).toBe(false);
  });
  it("좌표가 없으면 밤이 아니다", () => {
    expect(isNightAt(Number.NaN, 0, NOW)).toBe(false);
  });
});

describe("pickStrikeFlashes", () => {
  it("확인·방금·밤인 불꽃만 고른다", () => {
    const done = new Set<string>();
    const got = pickStrikeFlashes(
      [
        flame({ id: "ok" }),
        flame({ id: "likely", verdict: "likely" }),
        flame({ id: "nodata", verdict: "nodata" }),
        flame({ id: "old", publishedAt: new Date(NOW - 40 * 60_000).toISOString() }),
        flame({ id: "day", lat: 0, lng: 0 }),
        flame({ id: "noverdict", verdict: undefined }),
      ],
      NOW,
      done,
    );
    expect(got.map((f) => f.id)).toEqual(["ok"]);
  });
  it("한 번 번쩍인 불꽃은 다시 고르지 않는다", () => {
    const done = new Set<string>();
    expect(pickStrikeFlashes([flame({})], NOW, done)).toHaveLength(1);
    expect(pickStrikeFlashes([flame({})], NOW, done)).toHaveLength(0);
  });
  it("동시에 3개까지만 고르고 나머지는 다음 차례로 남긴다", () => {
    const done = new Set<string>();
    const many = ["1", "2", "3", "4", "5"].map((id) => flame({ id }));
    expect(pickStrikeFlashes(many, NOW, done)).toHaveLength(3);
    expect(done.has("4")).toBe(false);
    expect(pickStrikeFlashes(many, NOW, done)).toHaveLength(2);
  });
  it("자리가 없으면(room 0) 고르지 않고 done에도 올리지 않는다", () => {
    const done = new Set<string>();
    expect(pickStrikeFlashes([flame({})], NOW, done, 0)).toHaveLength(0);
    expect(done.size).toBe(0);
  });
});

describe("밝기와 반지름", () => {
  it("올라갔다가 부드럽게 0으로 돌아온다", () => {
    expect(strikeFlashAlpha(0)).toBe(0);
    expect(strikeFlashAlpha(200)).toBe(1);
    expect(strikeFlashAlpha(900)).toBeGreaterThan(0.2);
    expect(strikeFlashAlpha(900)).toBeLessThan(0.6);
    expect(strikeFlashAlpha(STRIKE_FLASH_MS)).toBe(0);
  });
  it("두 번 번쩍이지 않는다 — 정점 뒤로는 줄어들기만 한다", () => {
    let prev = strikeFlashAlpha(200);
    for (let t = 250; t < STRIKE_FLASH_MS; t += 50) {
      const a = strikeFlashAlpha(t);
      expect(a).toBeLessThanOrEqual(prev);
      prev = a;
    }
  });
  it("반지름은 계속 커진다", () => {
    expect(strikeFlashRadiusPx(0)).toBe(10);
    expect(strikeFlashRadiusPx(STRIKE_FLASH_MS)).toBe(44);
    expect(strikeFlashRadiusPx(600)).toBeGreaterThan(strikeFlashRadiusPx(300));
  });
});
