import { describe, expect, it } from "vitest";
import { annotateDepth, bookMetrics, normalizeOrderBook, WALL_USD } from "@/lib/polymarket/clob";

/**
 * 호가창 깊이 계산 — 화면이 그리는 막대·스프레드·쏠림·벽이 모두 여기서 나온다.
 * 값은 모두 CLOB이 준 호가에서만 계산하고, 없는 값은 null로 둔다.
 */

const BOOK_WITH_WALL = {
  bids: [
    { price: "0.50", size: "20000" }, // $10,000 — 벽
    { price: "0.49", size: "1000" },
    { price: "0.48", size: "1000" },
  ],
  asks: [
    { price: "0.52", size: "500" },
    { price: "0.53", size: "500" },
    { price: "0.56", size: "900" }, // ±2¢ 밖
  ],
};

const BOOK_NO_WALL = {
  bids: [
    { price: "0.5", size: "15000" }, // $7,500
    { price: "0.49", size: "6000" }, // 누적 $10,440 — 여기서 $10k를 넘는다
    { price: "0.48", size: "100" },
  ],
  asks: [{ price: "0.52", size: "100" }],
};

describe("annotateDepth", () => {
  it("최우선가에서 먼 순서로 누적 잔량·누적 금액을 붙인다", () => {
    const rows = annotateDepth(
      [
        { price: 0.48, size: 1000 },
        { price: 0.5, size: 20000 },
        { price: 0.49, size: 1000 },
      ],
      "bid",
    );
    expect(rows.map((row) => row.price)).toEqual([0.5, 0.49, 0.48]);
    expect(rows.map((row) => row.cumulative)).toEqual([20000, 21000, 22000]);
    expect(rows[0]!.usd).toBe(WALL_USD);
    expect(rows[0]!.wall).toBe(true);
    // 벽에서 이미 $10k를 넘었으므로 뒤 칸을 «$10k 경계»로 또 표시하지 않는다
    expect(rows.some((row) => row.sweep)).toBe(false);
  });

  it("벽이 없어도 여러 칸을 합쳐 $10k를 넘는 칸을 경계로 표시한다", () => {
    const rows = annotateDepth(
      [
        { price: 0.5, size: 15000 },
        { price: 0.49, size: 6000 },
      ],
      "bid",
    );
    expect(rows[0]!.wall).toBe(false);
    expect(rows[0]!.cumulativeUsd).toBe(7500);
    expect(rows[1]!.sweep).toBe(true);
    expect(rows[1]!.cumulativeUsd).toBe(10440);
  });

  it("매도 쪽은 가격이 낮은 칸부터 최우선이다", () => {
    const rows = annotateDepth(
      [
        { price: 0.53, size: 500 },
        { price: 0.52, size: 500 },
      ],
      "ask",
    );
    expect(rows.map((row) => row.price)).toEqual([0.52, 0.53]);
  });
});

describe("bookMetrics", () => {
  it("스프레드를 ¢와 중간값 대비 %로 같이 낸다", () => {
    const metrics = bookMetrics(normalizeOrderBook(BOOK_WITH_WALL));
    expect(metrics.spreadCents).toBeCloseTo(2, 5);
    expect(metrics.spreadPct).toBeCloseTo(3.9, 1);
  });

  it("사려는 쪽·팔려는 쪽 쏠림 비중을 100으로 맞춘다", () => {
    const metrics = bookMetrics(normalizeOrderBook(BOOK_WITH_WALL));
    const book = normalizeOrderBook(BOOK_WITH_WALL);
    expect(book.depth.bidUsd).toBe(10970);
    expect(book.depth.askUsd).toBe(525);
    expect(metrics.bidSharePct).toBeCloseTo(95.4, 1);
    expect((metrics.bidSharePct ?? 0) + (metrics.askSharePct ?? 0)).toBeCloseTo(100, 1);
  });

  it("$10k 한 칸을 벽으로 세고 가장 큰 벽을 알려 준다", () => {
    const book = normalizeOrderBook({
      bids: BOOK_WITH_WALL.bids,
      asks: [{ price: "0.55", size: "30000" }],
    });
    const metrics = bookMetrics(book);
    expect(metrics.walls.bid).toBe(1);
    expect(metrics.walls.ask).toBe(1);
    expect(metrics.biggestWall).toEqual({ side: "ask", price: 0.55, usd: 16500 });
    expect(metrics.sweep.bid).toBeNull();
  });

  it("벽이 없으면 sweep이 $10k를 넘는 지점을 가리킨다", () => {
    const metrics = bookMetrics(normalizeOrderBook(BOOK_NO_WALL));
    expect(metrics.walls.bid).toBe(0);
    expect(metrics.sweep.bid).toEqual({ price: 0.49, cumulativeUsd: 10440 });
  });

  it("한쪽이 비면 쏠림은 100/0이고 스프레드는 null — 스프레드가 없다고 0¢로 말하지 않는다", () => {
    const metrics = bookMetrics(normalizeOrderBook({ bids: [{ price: "0.4", size: "10" }], asks: [] }));
    expect(metrics.bidSharePct).toBe(100);
    expect(metrics.askSharePct).toBe(0);
    expect(metrics.spreadCents).toBeNull();
    expect(metrics.biggestWall).toBeNull();
  });

  it("양쪽에 잔량이 하나도 없으면 쏠림 비중을 말하지 않는다", () => {
    const metrics = bookMetrics(normalizeOrderBook({ bids: [], asks: [] }));
    expect(metrics.bidSharePct).toBeNull();
    expect(metrics.askSharePct).toBeNull();
  });
});
