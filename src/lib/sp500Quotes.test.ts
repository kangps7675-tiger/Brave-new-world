import { describe, expect, it } from "vitest";
import { dominantMarketState, fetchSp500Quotes, toSp500QuoteRow } from "@/lib/sp500Quotes";

describe("S&P 500 시세 묶음", () => {
  it("quote 한 건 → 한 줄. 전일 종가가 있으면 등락률을 직접 계산한다", () => {
    expect(
      toSp500QuoteRow({
        symbol: "AAPL",
        regularMarketPrice: 101,
        regularMarketPreviousClose: 100,
        regularMarketChangePercent: 9,
        marketCap: 4e12,
        regularMarketTime: new Date(Date.UTC(2026, 11, 24, 21)),
      }),
    ).toEqual({ s: "AAPL", p: 101, c: 1, m: 4e12, t: Date.UTC(2026, 11, 24, 21) });
    expect(toSp500QuoteRow({ symbol: "X", regularMarketPrice: "n/a", marketCap: 0 })).toEqual({
      s: "X",
      p: null,
      c: null,
      m: null,
      t: null,
    });
    expect(toSp500QuoteRow({ regularMarketPrice: 1 })).toBeNull();
  });

  it("묶음 하나가 실패해도 나머지는 살리고, 목록 밖·중복 심볼은 버린다", async () => {
    const symbols = Array.from({ length: 250 }, (_, i) => `S${i}`);
    let call = 0;
    const result = await fetchSp500Quotes(async (chunk) => {
      call += 1;
      if (call === 2) throw new Error("boom");
      return [
        ...chunk.map((s) => ({ symbol: s, regularMarketPrice: 10, regularMarketChangePercent: 1, marketState: "REGULAR" })),
        { symbol: "EVIL", regularMarketPrice: 1 },
        { symbol: chunk[0], regularMarketPrice: 99 },
      ];
    }, symbols);
    expect(call).toBe(3);
    expect(result.ok).toBe(true);
    expect(result.count).toBe(150);
    expect(result.total).toBe(250);
    expect(result.rows.find((row) => row.s === "EVIL")).toBeUndefined();
    expect(result.marketState).toBe("REGULAR");
  });

  it("하나도 못 받으면 ok:false", async () => {
    const result = await fetchSp500Quotes(async () => {
      throw new Error("down");
    }, ["A", "B"]);
    expect(result.ok).toBe(false);
    expect(result.rows).toEqual([]);
    expect(result.error).toBeTruthy();
  });

  it("장 상태 — 가장 많이 보인 값", () => {
    expect(dominantMarketState(["CLOSED", "CLOSED", "POSTPOST", "x"])).toBe("CLOSED");
    expect(dominantMarketState(["PREPRE", "PRE", "REGULAR"])).toBe("PRE");
    expect(dominantMarketState([])).toBe("UNKNOWN");
  });
});
