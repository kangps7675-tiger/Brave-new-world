import { describe, expect, it } from "vitest";
import {
  MARKET_ASSET_FILTERS,
  MARKET_ASSET_GROUPS,
  buildMarketAssetGroups,
  formatMarketAssetChange,
  marketAssetCoreNewsSymbols,
  marketAssetFilterCount,
  marketAssetTone,
  marketAssetSymbols,
} from "@/lib/marketAssetBoard";
import { STOCK_TICKER_SYMBOLS, TICKER_DISPLAY_NAMES, type StockTickerItem } from "@/lib/stockTickers";

function ticker(symbol: string, price: number | null, changePercent: number | null, sparkline: number[] = [10, 11, 12]): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    changeBasis: "prev-day",
    asOf: null,
    sparkline,
  };
}

describe("선물·옵션·환율 보드 자산 목록", () => {
  it("모든 보드 심볼이 시세 카탈로그와 표시 이름에 등록되어 있다", () => {
    const catalog = new Set(STOCK_TICKER_SYMBOLS.map((entry) => entry.symbol));
    for (const group of MARKET_ASSET_GROUPS) {
      for (const symbol of group.symbols) {
        expect(catalog.has(symbol), `${symbol} not in STOCK_TICKER_SYMBOLS`).toBe(true);
        const name = TICKER_DISPLAY_NAMES[symbol];
        expect(name, `${symbol} has no display name`).toBeDefined();
        expect(name.ko.trim().length).toBeGreaterThan(0);
        expect(name.en.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("그룹 사이에 겹치는 심볼이 없다", () => {
    const all = MARKET_ASSET_GROUPS.flatMap((group) => [...group.symbols]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("요청한 선물·옵션·환율 심볼을 모두 포함한다", () => {
    const futures = MARKET_ASSET_GROUPS.find((group) => group.id === "futures")!.symbols;
    const options = MARKET_ASSET_GROUPS.find((group) => group.id === "options")!.symbols;
    const fx = MARKET_ASSET_GROUPS.find((group) => group.id === "fx")!.symbols;
    for (const symbol of ["ES=F", "NQ=F", "YM=F", "RTY=F", "HO=F", "RB=F", "PL=F", "PA=F", "ZS=F", "ZB=F", "ZN=F", "CL=F", "BZ=F", "NG=F", "GC=F", "SI=F", "HG=F", "ZW=F", "ZC=F"]) {
      expect(futures).toContain(symbol);
    }
    for (const symbol of ["^VIX", "^VXN", "^OVX", "^GVZ", "^SKEW", "^VIX3M"]) {
      expect(options).toContain(symbol);
    }
    for (const symbol of ["DX-Y.NYB", "KRW=X", "JPY=X", "EURUSD=X", "CNY=X", "GBPUSD=X", "CHF=X", "TWD=X", "ILS=X", "TRY=X", "AUDUSD=X", "INR=X", "SAR=X", "MXN=X"]) {
      expect(fx).toContain(symbol);
    }
  });

  it("탭은 전체·선물·옵션·환율·방산·지정학·중국·전략산업·반도체·매크로 열 개이고 개수가 심볼 수와 맞다", () => {
    expect(MARKET_ASSET_FILTERS.map((filter) => filter.id)).toEqual([
      "all",
      "futures",
      "options",
      "fx",
      "defense",
      "geopolitics",
      "china",
      "strategic",
      "semis",
      "macro",
    ]);
    expect(marketAssetFilterCount("all")).toBe(marketAssetSymbols("all").length);
    expect(marketAssetFilterCount("futures")).toBe(19);
    expect(marketAssetFilterCount("options")).toBe(6);
    expect(marketAssetFilterCount("fx")).toBe(14);
    expect(marketAssetFilterCount("defense")).toBe(18);
    expect(marketAssetFilterCount("geopolitics")).toBe(22);
    expect(marketAssetFilterCount("china")).toBe(7);
    expect(marketAssetFilterCount("strategic")).toBe(11);
    expect(marketAssetFilterCount("semis")).toBe(10);
    expect(marketAssetFilterCount("macro")).toBe(7);
    expect(marketAssetFilterCount("all")).toBe(114);
  });

  it("방산·주식 탭은 하단 「방산」 탭에 있던 종목·한국항공우주·L3해리스·유럽 방산과 주요 글로벌 방산주를 담는다", () => {
    const defense = MARKET_ASSET_GROUPS.find((group) => group.id === "defense")!;
    expect(defense.labelKo).toBe("방산·주식");
    expect(defense.labelEn).toBe("Defense stocks");
    for (const symbol of ["ITA", "LMT", "RTX", "NOC", "GD", "LHX", "012450.KS", "047810.KS", "RHM.DE", "BA.L", "BA", "ESLT", "7011.T", "HO.PA", "SAAB-B.ST", "LDO.MI", "079550.KS", "064350.KS"]) {
      expect(defense.symbols, symbol).toContain(symbol);
    }
  });

  it("지정학·공급망 탭은 드론·사이버·우라늄·희토류·비료·운임·에너지 서비스를 담는다", () => {
    const group = MARKET_ASSET_GROUPS.find((g) => g.id === "geopolitics")!;
    expect(group.labelKo).toBe("지정학·공급망");
    expect(group.labelEn).toBe("Geopolitics & supply");
    for (const symbol of ["AVAV", "KTOS", "PLTR", "RKLB", "CRWD", "PANW", "CCJ", "URA", "MP", "REMX", "MOS", "NTR", "BDRY", "MAERSK-B.CO", "HLAG.DE", "FCX", "ALB", "LNG", "SLB", "HAL", "IRDM", "CIEN"]) {
      expect(group.symbols, symbol).toContain(symbol);
    }
  });

  it("중국 전략기업 탭은 ADR·홍콩 상장 대표주·중국 대형주 ETF를 담는다", () => {
    const group = MARKET_ASSET_GROUPS.find((g) => g.id === "china")!;
    expect(group.labelKo).toBe("중국·전략기업");
    expect(group.labelEn).toBe("China · Strategic");
    for (const symbol of ["BABA", "BIDU", "0700.HK", "0981.HK", "1211.HK", "0883.HK", "FXI"]) {
      expect(group.symbols, symbol).toContain(symbol);
    }
  });

  it("전략산업 탭은 원전·SMR·조선·전력망·데이터센터 인프라를 담는다", () => {
    const group = MARKET_ASSET_GROUPS.find((g) => g.id === "strategic")!;
    expect(group.labelKo).toBe("원전·조선·전력망");
    expect(group.labelEn).toBe("Nuclear · Shipbuilding · Grid");
    for (const symbol of ["CEG", "VST", "SMR", "BWXT", "HII", "329180.KS", "042660.KS", "GEV", "ETN", "PWR", "VRT"]) {
      expect(group.symbols, symbol).toContain(symbol);
    }
  });

  it("AI 메모리·반도체 탭은 한국 메모리 2사·장비·파운드리를 담는다", () => {
    const group = MARKET_ASSET_GROUPS.find((g) => g.id === "semis")!;
    expect(group.labelKo).toBe("AI 메모리·반도체");
    expect(group.labelEn).toBe("AI memory · Semis");
    for (const symbol of ["005930.KS", "000660.KS", "LRCX", "AMAT", "KLAC", "8035.T", "TSM", "SMH", "NVDA", "ASML"]) {
      expect(group.symbols, symbol).toContain(symbol);
    }
  });

  it("매크로 탭은 채권·인플레·신용·은행·금융 자산을 담는다", () => {
    const group = MARKET_ASSET_GROUPS.find((g) => g.id === "macro")!;
    expect(group.labelKo).toBe("채권·신용·금융");
    expect(group.labelEn).toBe("Rates · Credit · Banks");
    for (const symbol of ["TLT", "TIP", "HYG", "LQD", "EMB", "KRE", "GS"]) {
      expect(group.symbols, symbol).toContain(symbol);
    }
  });

  it("회사 뉴스(companyNewsCore) 기준 목록은 새 티커를 넣어도 기존 핵심 23개사 범위를 유지한다", () => {
    const defenseCore = marketAssetCoreNewsSymbols("defense");
    const semisCore = marketAssetCoreNewsSymbols("semis");
    expect(defenseCore).toEqual(["ITA", "LMT", "RTX", "NOC", "GD", "012450.KS", "047810.KS", "LHX", "RHM.DE", "BA.L"]);
    expect(semisCore).toEqual(["005930.KS", "000660.KS", "LRCX", "TSM", "SMH", "NVDA", "ASML"]);
    for (const symbol of ["BA", "ESLT", "7011.T", "HO.PA", "SAAB-B.ST", "LDO.MI", "079550.KS", "064350.KS", "AMAT", "KLAC", "8035.T"]) {
      expect(defenseCore, symbol).not.toContain(symbol);
      expect(semisCore, symbol).not.toContain(symbol);
    }
    // coreNewsSymbols가 없는 그룹은 그대로 symbols 전체가 회사 뉴스 기준이다
    expect(marketAssetCoreNewsSymbols("geopolitics")).toEqual(marketAssetSymbols("geopolitics"));
  });
});

describe("전일 대비 등락 표시", () => {
  it("상승은 ▲와 +, 소수 둘째 자리", () => {
    expect(formatMarketAssetChange(1.244)).toEqual({ direction: "up", arrow: "▲", text: "+1.24%" });
  });

  it("하락은 ▼와 -", () => {
    expect(formatMarketAssetChange(-0.854)).toEqual({ direction: "down", arrow: "▼", text: "-0.85%" });
  });

  it("거의 0이면 보합 0.00%로 둔다", () => {
    expect(formatMarketAssetChange(0.004)).toEqual({ direction: "flat", arrow: "", text: "0.00%" });
    expect(formatMarketAssetChange(0)).toEqual({ direction: "flat", arrow: "", text: "0.00%" });
  });

  it("값이 없으면 0%가 아니라 —로 둔다", () => {
    expect(formatMarketAssetChange(null)).toEqual({ direction: "none", arrow: "", text: "—" });
    expect(formatMarketAssetChange(Number.NaN)).toEqual({ direction: "none", arrow: "", text: "—" });
    expect(marketAssetTone("none")).toBe("flat");
  });
});

describe("보드 행 묶기", () => {
  const tickers: StockTickerItem[] = [
    ticker("ES=F", 5800.5, 1.24),
    ticker("CL=F", 81.32, -0.85),
    ticker("^VIX", 18.98, 2.1),
    ticker("KRW=X", 1344.36, -0.32),
    ticker("GBPUSD=X", null, null, []),
  ];

  it("전체는 선물 → 옵션 → 환율 → 방산·주식 → 지정학·공급망 → 중국·전략기업 → 전략산업 → AI 메모리·반도체 → 채권·신용·금융 순이고 가격이 있는 행만 만든다", () => {
    const groups = buildMarketAssetGroups(tickers, "all");
    expect(groups.map((group) => group.id)).toEqual([
      "futures",
      "options",
      "fx",
      "defense",
      "geopolitics",
      "china",
      "strategic",
      "semis",
      "macro",
    ]);
    const futures = groups[0]!;
    expect(futures.rows.map((row) => row.symbol)).toEqual(["CL=F", "ES=F"]);
    expect(futures.missing).toBe(17);
    expect(futures.total).toBe(19);
    expect(groups[1]!.rows.map((row) => row.symbol)).toEqual(["^VIX"]);
    expect(groups[2]!.rows.map((row) => row.symbol)).toEqual(["KRW=X"]);
    // GBPUSD=X는 가격이 null이라 행에서 빠지고 missing에 든다
    expect(groups[2]!.missing).toBe(13);
  });

  it("필터를 고르면 그 그룹만 온다", () => {
    const fx = buildMarketAssetGroups(tickers, "fx");
    expect(fx).toHaveLength(1);
    expect(fx[0]!.id).toBe("fx");
  });

  it("방산·주식 필터는 방산 행만 돌려주고 가격이 없으면 미확인으로 센다", () => {
    const withDefense: StockTickerItem[] = [
      ...tickers,
      ticker("LMT", 512.4, 1.1),
      ticker("012450.KS", 412000, 2.4),
    ];
    const defense = buildMarketAssetGroups(withDefense, "defense");
    expect(defense).toHaveLength(1);
    expect(defense[0]!.id).toBe("defense");
    expect(defense[0]!.rows.map((row) => row.symbol)).toEqual(["LMT", "012450.KS"]);
    expect(defense[0]!.missing).toBe(16);
    expect(defense[0]!.total).toBe(18);
    expect(defense[0]!.rows[0]!.groupLabelKo).toBe("방산·주식");
  });
});
