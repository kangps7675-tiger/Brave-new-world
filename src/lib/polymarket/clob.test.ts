import { describe, expect, it } from "vitest";
import {
  applyPriceChange,
  normalizeOrderBook,
  parseBookLevels,
  parseMarketWsMessage,
} from "@/lib/polymarket/clob";

const BOOK = {
  asset_id: "111111111111111111111111",
  timestamp: "1797167330570",
  bids: [
    { price: "0.90", size: "100" },
    { price: "0.89", size: "200" },
    { price: "0.85", size: "1000" },
  ],
  asks: [
    { price: "0.93", size: "50" },
    { price: "0.94", size: "150" },
  ],
};

describe("parseBookLevels", () => {
  it("0~1 밖 가격과 0 이하 잔량은 버리고, 같은 가격은 마지막 값으로 둔다", () => {
    const levels = parseBookLevels([
      { price: "0.9", size: "10" },
      { price: "0.9", size: "20" },
      { price: "0", size: "5" },
      { price: "0.5", size: "0" },
      { price: "x", size: "3" },
      { price: 0.4, size: 7 },
    ]);
    expect(levels).toEqual([
      { price: 0.9, size: 20 },
      { price: 0.4, size: 7 },
    ]);
  });
});

describe("normalizeOrderBook", () => {
  it("최우선가·중간값·스프레드·±2¢ 깊이를 계산한다", () => {
    const book = normalizeOrderBook(BOOK);
    expect(book.bestBid).toBeCloseTo(0.9, 5);
    expect(book.bestAsk).toBeCloseTo(0.93, 5);
    expect(book.mid).toBeCloseTo(0.915, 5);
    expect(book.spread).toBeCloseTo(0.03, 5);
    expect(book.bids.map((l) => l.price)).toEqual([0.9, 0.89, 0.85]);
    expect(book.asks.map((l) => l.price)).toEqual([0.93, 0.94]);
    expect(book.depth.bidUsd).toBe(268);
    expect(book.depth.askUsd).toBe(188);
    expect(book.asOf).toBe(1797167330);
  });

  it("한쪽이 비어도 중간값은 있는 쪽 가격으로 둔다", () => {
    const book = normalizeOrderBook({ bids: [{ price: "0.4", size: "1" }], asks: [] });
    expect(book.mid).toBeCloseTo(0.4, 5);
    expect(book.spread).toBeNull();
  });
});

describe("applyPriceChange", () => {
  it("잔량 0은 칸을 빼고, 최우선가를 다시 계산한다", () => {
    const book = normalizeOrderBook(BOOK);
    const next = applyPriceChange(book, { assetId: "x", price: 0.9, size: 0, side: "BUY" });
    expect(next.bestBid).toBeCloseTo(0.89, 5);
    expect(next.spread).toBeCloseTo(0.04, 5);
  });

  it("새 매도 호가가 끼어들면 최우선 매도가 바뀐다", () => {
    const book = normalizeOrderBook(BOOK);
    const next = applyPriceChange(book, { assetId: "x", price: 0.92, size: 10, side: "SELL" });
    expect(next.bestAsk).toBeCloseTo(0.92, 5);
    expect(next.mid).toBeCloseTo(0.91, 5);
  });
});

describe("parseMarketWsMessage", () => {
  it("book 스냅샷(배열)을 호가창으로 바꾼다", () => {
    const msgs = parseMarketWsMessage([{ ...BOOK, event_type: "book", last_trade_price: "0.92" }]);
    expect(msgs).toHaveLength(1);
    const msg = msgs[0]!;
    expect(msg.kind).toBe("book");
    if (msg.kind === "book") {
      expect(msg.assetId).toBe("111111111111111111111111");
      expect(msg.book.bestBid).toBeCloseTo(0.9, 5);
      expect(msg.lastTradePrice).toBeCloseTo(0.92, 5);
    }
  });

  it("price_change 한 메시지에 담긴 두 자산을 각각 꺼낸다", () => {
    const msgs = parseMarketWsMessage({
      event_type: "price_change",
      timestamp: "1",
      price_changes: [
        { asset_id: "A", price: "0.55", size: "245", side: "BUY", best_bid: "0.92", best_ask: "0.93" },
        { asset_id: "B", price: "0.45", size: "245", side: "SELL", best_bid: "0.07", best_ask: "0.08" },
        { asset_id: "C", price: "bad", size: "1", side: "BUY" },
      ],
    });
    expect(msgs).toHaveLength(2);
    expect(msgs[0]).toMatchObject({ kind: "price_change", assetId: "A", bestBid: 0.92, bestAsk: 0.93 });
    expect(msgs[1]).toMatchObject({ kind: "price_change", assetId: "B" });
  });

  it("체결가·눈금·모르는 이벤트를 구분한다", () => {
    expect(parseMarketWsMessage({ event_type: "last_trade_price", asset_id: "A", price: "0.61" })[0]).toMatchObject({
      kind: "last_trade_price",
      price: 0.61,
    });
    expect(parseMarketWsMessage({ event_type: "tick_size_change", asset_id: "A", new_tick_size: "0.001" })[0]).toMatchObject({
      kind: "tick_size",
      tickSize: 0.001,
    });
    expect(parseMarketWsMessage({ event_type: "something_new" })[0]).toMatchObject({ kind: "unknown" });
  });
});
