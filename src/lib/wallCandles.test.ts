import { describe, expect, it } from "vitest";
import {
  buildWallCandleGeometry,
  formatCandleTimeKst,
  previousCloseFrom,
  toWallCandles,
  withLiveCandle,
  yieldSpreadBp,
} from "@/lib/wallCandles";

describe("트레이더 월 봉 차트", () => {
  it("실제 시가·고가·저가·종가가 있으면 그대로 봉을 만든다", () => {
    const candles = toWallCandles([
      { t: 1, o: 10, h: 12, l: 9, c: 11 },
      { t: 2, o: 11, h: 11.5, l: 10, c: 10.5 },
    ]);
    expect(candles).toEqual([
      { t: 1, o: 10, h: 12, l: 9, c: 11, derived: false },
      { t: 2, o: 11, h: 11.5, l: 10, c: 10.5, derived: false },
    ]);
  });

  it("종가만 있으면 직전 종가 → 종가 막대로 두고 derived 표시(봉을 지어내지 않는다)", () => {
    const candles = toWallCandles([{ t: 1, c: 10 }, { t: 2, c: 12 }, { t: 3, c: 11 }]);
    expect(candles.map((c) => [c.o, c.h, c.l, c.c, c.derived])).toEqual([
      [10, 10, 10, 10, true],
      [10, 12, 10, 12, true],
      [12, 12, 11, 11, true],
    ]);
  });

  it("현재가는 마지막 봉 종가에만 반영하고 고가·저가를 넓힌다", () => {
    const base = toWallCandles([{ t: 1, o: 10, h: 12, l: 9, c: 11 }]);
    const live = withLiveCandle(base, 13);
    expect(live[0]).toMatchObject({ c: 13, h: 13, l: 9, o: 10 });
    expect(withLiveCandle(base, null)).toEqual(base);
  });

  it("좌표 — 위가 고가, 몸통은 시가·종가 사이, 오른 봉·내린 봉 구분", () => {
    const geo = buildWallCandleGeometry(
      toWallCandles([
        { t: 1, o: 11, h: 21, l: 1, c: 16 },
        { t: 2, o: 16, h: 17, l: 6, c: 6 },
      ]),
      100,
      100,
      { pad: 0, gapRatio: 0, prevClose: 11 },
    );
    expect(geo.candles).toHaveLength(2);
    expect(geo.candles[0]!.tone).toBe("up");
    expect(geo.candles[1]!.tone).toBe("down");
    expect(geo.candles[0]!.wickTop).toBe(0);
    expect(geo.candles[0]!.wickBottom).toBe(100);
    expect(geo.candles[0]!.bodyTop).toBe(25);
    expect(geo.candles[0]!.bodyHeight).toBe(25);
    expect(geo.prevCloseY).toBe(50);
    expect(geo.lastY).toBe(75);
    // 범위 밖 전일 종가는 선을 긋지 않는다(축을 늘리지 않는다)
    const far = buildWallCandleGeometry(toWallCandles([{ t: 1, o: 10, h: 12, l: 9, c: 11 }]), 50, 50, { prevClose: 100 });
    expect(far.prevCloseY).toBeNull();
  });

  it("전일 종가·장단기차·KST 시각", () => {
    expect(previousCloseFrom(101, 1)).toBeCloseTo(100, 6);
    expect(previousCloseFrom(null, 1)).toBeNull();
    expect(previousCloseFrom(100, null)).toBeNull();
    expect(yieldSpreadBp(4.2, 3.9)).toBe(30);
    expect(yieldSpreadBp(3.8, 4.1)).toBe(-30);
    expect(yieldSpreadBp(null, 4)).toBeNull();
    expect(formatCandleTimeKst(Date.UTC(2026, 11, 27, 0, 15))).toBe("09:15");
  });
});
