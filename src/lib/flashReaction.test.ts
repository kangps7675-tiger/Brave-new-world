import { describe, expect, it } from "vitest";
import { computeFlashReaction, formatReactionValue, REACTION_BAR_MS, type ReactionSpec } from "./flashReaction";

const BAR = REACTION_BAR_MS;
const T0 = Date.UTC(2027, 0, 2, 12, 0, 0);

function bars(startT: number, closes: number[]) {
  return closes.map((c, i) => ({ t: startT + i * BAR, o: c, h: c, l: c, c }));
}

const PCT: ReactionSpec = { symbol: "NQ=F", kind: "pct" };

describe("computeFlashReaction", () => {
  it("발행 뒤 15분이 안 지났으면 집계 중, 6시간을 넘으면 없음", () => {
    const h = new Map([["NQ=F", bars(T0 - 4 * BAR, [100, 100, 100, 100, 101])]]);
    expect(computeFlashReaction(T0, h, T0 + 5 * 60_000, [PCT])).toEqual({ state: "pending" });
    expect(computeFlashReaction(T0, h, T0 + 7 * 3_600_000, [PCT])).toEqual({ state: "none" });
  });

  it("발행 전에 닫힌 마지막 봉 종가 대비 발행 뒤 닫힌 마지막 봉 종가의 변동을 잰다", () => {
    // 봉 시작 T0-2B, T0-B(발행 직전에 닫힘, c=100), T0(발행 뒤 닫힘, c=101), T0+B(c=102)
    const h = new Map([["NQ=F", bars(T0 - 2 * BAR, [99, 100, 101, 102])]]);
    const r = computeFlashReaction(T0, h, T0 + 3 * BAR, [PCT]);
    expect(r.state).toBe("ready");
    if (r.state !== "ready") return;
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.value).toBeCloseTo(2, 5);
    expect(r.rows[0]!.minutes).toBe(30);
    expect(formatReactionValue(r.rows[0]!)).toBe("+2.00%");
  });

  it("아직 안 닫힌 봉은 쓰지 않는다", () => {
    const h = new Map([["NQ=F", bars(T0 - 2 * BAR, [99, 100, 101, 150])]]);
    const r = computeFlashReaction(T0, h, T0 + 2 * BAR - 60_000, [PCT]);
    expect(r.state === "ready" && r.rows[0]!.value).toBeCloseTo(1, 5);
  });

  it("금리는 bp로 적는다", () => {
    const spec: ReactionSpec = { symbol: "^TNX", kind: "bp" };
    const h = new Map([["^TNX", bars(T0 - 2 * BAR, [4.2, 4.2, 4.26, 4.26])]]);
    const r = computeFlashReaction(T0, h, T0 + 3 * BAR, [spec]);
    expect(r.state === "ready" && formatReactionValue(r.rows[0]!)).toBe("+6.0bp");
  });

  it("기준 봉이 발행보다 한참 앞서 있으면(휴장) 그 자산은 뺀다", () => {
    const h = new Map([["NQ=F", bars(T0 - 10 * BAR, [100, 100, 101, 102])]]);
    const r = computeFlashReaction(T0 + 8 * BAR, h, T0 + 12 * BAR, [PCT]);
    expect(r).toEqual({ state: "none" });
  });

  it("이력이 없으면 값을 채우지 않는다", () => {
    expect(computeFlashReaction(T0, new Map(), T0 + 3 * BAR, [PCT])).toEqual({ state: "none" });
  });
});
