import { describe, expect, it } from "vitest";
import {
  THEATER_ASSETS_CONFLICT,
  THEATER_ASSETS_ECONOMY,
  theaterAssetSymbols,
  theaterPrimarySymbols,
} from "@/lib/theaterAssets";
import { STOCK_TICKER_SYMBOLS, TICKER_DISPLAY_NAMES } from "@/lib/stockTickers";
import {
  CONFLICT_TICKER_STRIP_CORE,
  ECONOMY_TICKER_STRIP_CORE,
  mergeTickerStripSymbols,
} from "@/lib/stockTickers";

describe("theaterAssets conflict equity", () => {
  it("china-taiwan leads with TSM / SMH", () => {
    const symbols = theaterAssetSymbols("china-taiwan", "conflict");
    expect(symbols[0]).toBe("TSM");
    expect(symbols[1]).toBe("SMH");
    expect(symbols).not.toContain("CL=F");
  });

  it("korea leads with Samsung / hynix / SMH", () => {
    const symbols = theaterAssetSymbols("korea", "conflict");
    expect(symbols.slice(0, 3)).toEqual(["005930.KS", "000660.KS", "SMH"]);
  });

  it("middle-east uses defense primes not oil", () => {
    const symbols = theaterAssetSymbols("middle-east", "conflict");
    expect(symbols.slice(0, 3)).toEqual(["ITA", "LMT", "RTX"]);
    expect(symbols).not.toContain("CL=F");
  });
});

describe("theaterAssets economy futures", () => {
  it("russia-ukraine leads with grain then energy", () => {
    const symbols = theaterAssetSymbols("russia-ukraine", "economy");
    expect(symbols.slice(0, 4)).toEqual(["ZW=F", "ZC=F", "CL=F", "BZ=F"]);
  });

  it("middle-east leads with oil and natural gas", () => {
    const symbols = theaterAssetSymbols("middle-east", "economy");
    expect(symbols.slice(0, 3)).toEqual(["CL=F", "BZ=F", "NG=F"]);
  });

  it("china-taiwan has futures not chip equities", () => {
    const symbols = theaterAssetSymbols("china-taiwan", "economy");
    expect(symbols).toContain("CL=F");
    expect(symbols).not.toContain("TSM");
    expect(symbols).not.toContain("SMH");
  });

  it("theaterPrimarySymbols with limit still slices", () => {
    expect(theaterPrimarySymbols("russia-ukraine", 3, "economy")).toEqual([
      "ZW=F",
      "ZC=F",
      "CL=F",
    ]);
  });
});

describe("mergeTickerStripSymbols", () => {
  it("economy puts strip-external highlights first", () => {
    const merged = mergeTickerStripSymbols(["ZW=F", "CL=F"], "economy");
    expect(merged.slice(0, 2)).toEqual(["ZW=F", "CL=F"]);
    expect(merged).toContain("^VIX");
    expect(merged.filter((s) => s === "CL=F")).toHaveLength(1);
  });

  it("conflict core has no oil futures", () => {
    expect(mergeTickerStripSymbols([], "conflict")).toEqual([
      ...CONFLICT_TICKER_STRIP_CORE,
    ]);
    expect(CONFLICT_TICKER_STRIP_CORE).not.toContain("CL=F");
  });

  it("economy without highlights equals economy core", () => {
    expect(mergeTickerStripSymbols([], "economy")).toEqual([
      ...ECONOMY_TICKER_STRIP_CORE,
    ]);
  });
});

describe("지정학·거시 연관 확장", () => {
  it("모든 전장·지경학 심볼이 시세 카탈로그와 표시명에 있다", () => {
    const catalog = new Set(STOCK_TICKER_SYMBOLS.map((entry) => entry.symbol));
    for (const table of [THEATER_ASSETS_CONFLICT, THEATER_ASSETS_ECONOMY]) {
      for (const [theater, entry] of Object.entries(table)) {
        for (const symbol of entry.symbols) {
          expect(catalog.has(symbol), `${theater}:${symbol}`).toBe(true);
          expect(TICKER_DISPLAY_NAMES[symbol], `${theater}:${symbol}`).toBeDefined();
        }
      }
    }
  });

  it("드론·사이버·우라늄·희토류·방산·우주 개별주가 전장 연관 종목에 들어간다", () => {
    const ru = theaterAssetSymbols("russia-ukraine", "conflict");
    for (const symbol of ["AVAV", "KTOS", "PLTR", "RKLB", "CRWD", "PANW", "LHX"]) {
      expect(ru, symbol).toContain(symbol);
    }
    const me = theaterAssetSymbols("middle-east", "conflict");
    for (const symbol of ["AVAV", "KTOS", "PLTR", "RKLB", "CRWD", "PANW"]) {
      expect(me, symbol).toContain(symbol);
    }
    const tw = theaterAssetSymbols("china-taiwan", "conflict");
    for (const symbol of ["MP", "CCJ", "PLTR", "RKLB", "CRWD", "PANW"]) {
      expect(tw, symbol).toContain(symbol);
    }
  });

  it("흑해·홍해 곡물·운임 자산과 매크로·중앙은행 자산이 지경학 전장에 들어간다", () => {
    const ru = theaterAssetSymbols("russia-ukraine", "economy");
    expect(ru).toEqual(expect.arrayContaining(["MOS", "BDRY", "TLT", "HYG"]));
    const me = theaterAssetSymbols("middle-east", "economy");
    expect(me).toEqual(expect.arrayContaining(["BDRY", "MOS", "TLT", "HYG"]));
    const atl = theaterAssetSymbols("atlantic", "economy");
    expect(atl).toEqual(expect.arrayContaining(["EURUSD=X", "CHF=X", "TLT", "HYG", "KRE", "GS"]));
    const all = theaterAssetSymbols("all", "economy");
    for (const symbol of ["TLT", "TIP", "HYG", "EURUSD=X", "JPY=X", "CNY=X", "CHF=X", "KRE", "GS", "BDRY", "MOS"]) {
      expect(all, symbol).toContain(symbol);
    }
  });
});

describe("중국 전략기업·전략산업 전장 확장", () => {
  it("중국 전략기업이 대만·남중국해·한국 전장 연관 종목에 들어간다", () => {
    const tw = theaterAssetSymbols("china-taiwan", "conflict");
    for (const symbol of ["BABA", "BIDU", "0700.HK", "0981.HK", "1211.HK", "0883.HK", "FXI", "LRCX", "FCX", "ALB"]) {
      expect(tw, symbol).toContain(symbol);
    }
    const sea = theaterAssetSymbols("southeast-asia", "conflict");
    expect(sea).toEqual(expect.arrayContaining(["BABA", "0700.HK", "1211.HK", "FXI"]));
    const kr = theaterAssetSymbols("korea", "conflict");
    expect(kr).toEqual(expect.arrayContaining(["329180.KS", "042660.KS", "HII", "BWXT", "LRCX"]));
  });

  it("원전·조선·전력망·통신·LNG·광물 티커가 전략 전장에 들어간다", () => {
    const global = theaterAssetSymbols("global", "conflict");
    for (const symbol of ["CEG", "VST", "SMR", "BWXT", "HII", "329180.KS", "042660.KS", "GEV", "ETN", "PWR", "VRT", "LNG", "ALB", "FCX", "IRDM", "CIEN", "RHM.DE", "BA.L"]) {
      expect(global, symbol).toContain(symbol);
    }
    const atl = theaterAssetSymbols("atlantic", "conflict");
    expect(atl).toEqual(expect.arrayContaining(["RHM.DE", "BA.L", "CEG", "VST", "SMR", "GEV", "ETN", "PWR", "VRT"]));
  });
});
