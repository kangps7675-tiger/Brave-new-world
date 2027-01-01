import { describe, expect, it } from "vitest";
import {
  isTraderFinancialsOpenable,
  resolveTraderFinancialsTarget,
} from "@/lib/marketsAssetFinancials";
import {
  TRADER_WALL_CORE_PANELS,
  TRADER_WALL_GLOBAL_PANELS,
  TRADER_WALL_MARKET_PANELS,
  TRADER_WALL_MINI_TICKERS,
} from "@/lib/traderWall";

describe("resolveTraderFinancialsTarget — 개별 주식만 재무제표 대상", () => {
  it("미국 상장 개별주는 SEC EDGAR 대상(sec)으로 분류한다", () => {
    for (const symbol of ["AAPL", "NVDA", "LMT", "XOM", "TSM", "BABA", "BIDU", "BRK.B", "msft"]) {
      const target = resolveTraderFinancialsTarget(symbol);
      expect(target, symbol).toEqual({ kind: "sec", ticker: symbol.toUpperCase() });
      expect(isTraderFinancialsOpenable(symbol), symbol).toBe(true);
    }
  });

  it("비미국 상장 개별주는 외국 주식(foreign-equity)으로 분류해 정직한 안내 카드를 연다", () => {
    const cases: Array<[string, "KR" | "HK" | "OTHER"]> = [
      ["005930.KS", "KR"],
      ["000660.KS", "KR"],
      ["012450.KQ", "KR"],
      ["0700.HK", "HK"],
      ["0981.HK", "HK"],
      ["1211.HK", "HK"],
      ["0883.HK", "HK"],
      ["BA.L", "OTHER"],
      ["RHM.DE", "OTHER"],
      ["000001.SZ", "OTHER"],
    ];
    for (const [symbol, market] of cases) {
      const target = resolveTraderFinancialsTarget(symbol);
      expect(target, symbol).toEqual({ kind: "foreign-equity", ticker: symbol, market });
      expect(isTraderFinancialsOpenable(symbol), symbol).toBe(true);
    }
  });

  it("거시·금리·지수·선물·옵션·변동성·환율·원자재·코인·ETF는 재무제표 대상에서 제외한다", () => {
    const symbols = [
      "NQ=F",
      "ES=F",
      "CL=F",
      "GC=F",
      "2YY=F",
      "^GSPC",
      "^SOX",
      "^VIX",
      "^VXN",
      "^OVX",
      "^SKEW",
      "^TNX",
      "DX-Y.NYB",
      "KRW=X",
      "BTC-USD",
      "ETH-USD",
      "000001.SS",
      "000300.SS",
      "399001.SZ",
      "SPY",
      "QQQ",
      "FXI",
      "SMH",
      "GLD",
      "USO",
      "BDRY",
      "TTF",
      "BDI",
      "OAT",
    ];
    for (const symbol of symbols) {
      const target = resolveTraderFinancialsTarget(symbol);
      expect(target.kind, symbol).toBe("excluded");
      expect(isTraderFinancialsOpenable(symbol), symbol).toBe(false);
    }
  });

  it("빈 문자열·주식 꼴이 아닌 값도 제외한다", () => {
    for (const symbol of ["", "   ", "not a ticker", "!!!"]) {
      expect(resolveTraderFinancialsTarget(symbol).kind, symbol).toBe("excluded");
    }
  });

  it("핵심 종목 미니 카드: 삼성전자·SK하이닉스는 외국 주식, TSM·NVDA·LMT·XOM은 SEC, BTC·S&P는 제외", () => {
    const expected: Record<string, "sec" | "foreign-equity" | "excluded"> = {
      "005930.KS": "foreign-equity",
      "000660.KS": "foreign-equity",
      TSM: "sec",
      NVDA: "sec",
      LMT: "sec",
      XOM: "sec",
      "BTC-USD": "excluded",
      "^GSPC": "excluded",
    };
    for (const symbol of TRADER_WALL_MINI_TICKERS) {
      expect(resolveTraderFinancialsTarget(symbol).kind, symbol).toBe(expected[symbol]);
    }
  });

  it("히어로 차트 월·글로벌 지수의 거시 자산은 모두 재무제표 대상이 아니다", () => {
    const rows = [...TRADER_WALL_CORE_PANELS, ...TRADER_WALL_GLOBAL_PANELS].flatMap((panel) => panel.rows);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      if (!row.symbol) continue;
      expect(resolveTraderFinancialsTarget(row.symbol).kind, row.symbol).toBe("excluded");
    }
  });

  it("선물·옵션 호가창은 전부 제외, 중국주식 호가창은 미국 ADR만 SEC·홍콩 상장은 외국 주식으로 분류한다", () => {
    const panels = new Map(TRADER_WALL_MARKET_PANELS.map((panel) => [panel.id, panel]));
    for (const panelId of ["futures", "options"]) {
      for (const row of panels.get(panelId)!.rows) {
        expect(resolveTraderFinancialsTarget(row.symbol!).kind, row.symbol ?? row.id).toBe("excluded");
      }
    }
    const china = new Map(panels.get("china")!.rows.map((row) => [row.id, row.symbol!]));
    expect(resolveTraderFinancialsTarget(china.get("cn-baba")!).kind).toBe("sec");
    expect(resolveTraderFinancialsTarget(china.get("cn-bidu")!).kind).toBe("sec");
    expect(resolveTraderFinancialsTarget(china.get("cn-tencent")!).kind).toBe("foreign-equity");
    expect(resolveTraderFinancialsTarget(china.get("cn-smic")!).kind).toBe("foreign-equity");
    expect(resolveTraderFinancialsTarget(china.get("cn-byd")!).kind).toBe("foreign-equity");
    expect(resolveTraderFinancialsTarget(china.get("cn-cnooc")!).kind).toBe("foreign-equity");
    expect(resolveTraderFinancialsTarget(china.get("cn-sse")!).kind).toBe("excluded");
    expect(resolveTraderFinancialsTarget(china.get("cn-hsi")!).kind).toBe("excluded");
    expect(resolveTraderFinancialsTarget(china.get("cn-fxi")!).kind).toBe("excluded");
  });
});
