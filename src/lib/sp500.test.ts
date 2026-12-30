import { describe, expect, it } from "vitest";
import {
  SP500_CONSTITUENTS,
  SP500_SECTORS,
  SP500_YAHOO_SYMBOLS,
  parseSp500Csv,
  sp500ByYahoo,
  sp500ShortName,
  sp500YahooSymbol,
} from "@/lib/sp500";

describe("S&P 500 구성 종목", () => {
  it("503종목 전부를 11개 GICS 섹터로 읽는다(중복·모르는 섹터 없음)", () => {
    expect(SP500_CONSTITUENTS.length).toBeGreaterThanOrEqual(500);
    expect(new Set(SP500_YAHOO_SYMBOLS).size).toBe(SP500_YAHOO_SYMBOLS.length);
    const sectors = new Set(SP500_CONSTITUENTS.map((row) => row.sector));
    expect(sectors.size).toBe(SP500_SECTORS.length);
    for (const row of SP500_CONSTITUENTS) {
      expect(row.industry.length, row.symbol).toBeGreaterThan(0);
      expect(row.cik, row.symbol).toMatch(/^\d{10}$/);
    }
  });

  it("점이 든 종목코드는 Yahoo 심볼로 바꾼다(BRK.B → BRK-B)", () => {
    expect(sp500YahooSymbol("BRK.B")).toBe("BRK-B");
    expect(sp500ByYahoo("BRK-B")?.symbol).toBe("BRK.B");
    expect(sp500ByYahoo("BF-B")?.name).toContain("Forman");
    expect(sp500ByYahoo("AAPL")?.sector).toBe("tech");
    expect(sp500ByYahoo("JPM")?.sector).toBe("financials");
  });

  it("짧은 이름은 꼬리를 뗀다", () => {
    expect(sp500ShortName("Alphabet Inc. (Class A)")).toBe("Alphabet");
    expect(sp500ShortName("Home Depot (The)")).toBe("Home Depot");
    expect(sp500ShortName("Coca-Cola Company (The)")).toBe("Coca-Cola");
    expect(sp500ShortName("Lilly (Eli)")).toBe("Lilly");
  });

  it("빈 줄·섹터를 모르는 줄·중복은 버린다", () => {
    const rows = parseSp500Csv("AAA|A Co|Energy|Integrated Oil & Gas|0000000001\n\nBBB|B Co|Unknown|X|1\nAAA|dup|Energy|X|2");
    expect(rows.map((row) => row.symbol)).toEqual(["AAA"]);
  });
});
