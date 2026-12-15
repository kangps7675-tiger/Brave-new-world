import { describe, expect, it } from "vitest";
import {
  SHOCKWAVE_INNER_COLOR,
  SHOCKWAVE_LIFE_MS,
  SHOCKWAVE_OUTER_COLOR,
  SHOCKWAVE_TAIL_DELAY_MS,
  shockwaveFrames,
} from "./shockwave";

describe("새 속보 이중 고리", () => {
  it("처음엔 안쪽 한 겹만 — 바깥 고리는 아직 출발하지 않았다", () => {
    const rings = shockwaveFrames(0);
    expect(rings).toHaveLength(1);
    expect(rings[0]!.color).toBe(SHOCKWAVE_INNER_COLOR);
  });

  it("반 박자 뒤엔 두 겹 — 안쪽이 앞서고 바깥이 따라온다", () => {
    const rings = shockwaveFrames(SHOCKWAVE_TAIL_DELAY_MS + 10);
    expect(rings).toHaveLength(2);
    expect(rings[0]!.r).toBeGreaterThan(rings[1]!.r);
    expect(rings[1]!.color).toBe(SHOCKWAVE_OUTER_COLOR);
  });

  it("시간이 갈수록 커지고 옅어진다", () => {
    const early = shockwaveFrames(200)[0]!;
    const late = shockwaveFrames(2_600)[0]!;
    expect(late.r).toBeGreaterThan(early.r);
    expect(late.o).toBeLessThan(early.o);
  });

  it("선 굵기는 안쪽이 더 두껍다 — 두 겹이 같은 원으로 보이지 않게", () => {
    const rings = shockwaveFrames(SHOCKWAVE_TAIL_DELAY_MS + 10);
    expect(rings[0]!.w).toBeGreaterThan(rings[1]!.w);
  });

  it("3초가 지나면 사라진다 — 지도에 흔적을 남기지 않는다", () => {
    expect(SHOCKWAVE_LIFE_MS).toBe(3_000);
    expect(shockwaveFrames(SHOCKWAVE_LIFE_MS)).toEqual([]);
    expect(shockwaveFrames(SHOCKWAVE_LIFE_MS + 1)).toEqual([]);
  });

  it("숫자가 아니거나 음수인 나이는 그리지 않는다", () => {
    expect(shockwaveFrames(Number.NaN)).toEqual([]);
    expect(shockwaveFrames(-1)).toEqual([]);
  });

  it("불투명도는 0~1 안에 있다", () => {
    for (const age of [0, 100, 500, 1_500, 2_999]) {
      for (const ring of shockwaveFrames(age)) {
        expect(ring.o).toBeGreaterThan(0);
        expect(ring.o).toBeLessThanOrEqual(1);
        expect(ring.r).toBeGreaterThan(0);
      }
    }
  });
});
