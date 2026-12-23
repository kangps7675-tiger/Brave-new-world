import { describe, expect, it } from "vitest";
import {
  FRED_ONLY_TICKER_SYMBOLS,
  MARKET_GROUPS,
  STOCK_TICKER_SYMBOLS,
  TICKER_DISPLAY_NAMES,
  formatTickerChangePercent,
  tickerDisplayName,
} from "@/lib/stockTickers";

describe("formatTickerChangePercent", () => {
  it("formats bare percent by default", () => {
    expect(formatTickerChangePercent(1.24)).toBe("+1.2%");
    expect(formatTickerChangePercent(-0.87)).toBe("-0.9%");
    expect(formatTickerChangePercent(null)).toBe("—");
  });

  it("labels prior-day basis in plain language", () => {
    expect(formatTickerChangePercent(2.1, { lang: "ko", withBasis: true })).toBe(
      "전일 +2.1%",
    );
    expect(formatTickerChangePercent(-1.5, { lang: "en", withBasis: true })).toBe(
      "-1.5% d/d",
    );
  });
});

describe("지정학·매크로 연관 시세 카탈로그", () => {
  const REQUIRED: Array<[string, string, string]> = [
    ["AVAV", "에어로바이런먼트", "AeroVironment"],
    ["KTOS", "크라토스 디펜스", "Kratos Defense"],
    ["PLTR", "팔란티어", "Palantir"],
    ["CRWD", "크라우드스트라이크", "CrowdStrike"],
    ["PANW", "팔로알토 네트웍스", "Palo Alto Networks"],
    ["CCJ", "카메코", "Cameco"],
    ["URA", "Global X 우라늄 ETF", "Global X Uranium ETF"],
    ["MP", "MP 머티리얼즈", "MP Materials"],
    ["LHX", "L3해리스", "L3Harris"],
    ["RKLB", "로켓랩", "Rocket Lab"],
    ["MOS", "모자이크", "Mosaic"],
    ["TLT", "미 국채 20년+ ETF", "iShares 20+ Year Treasury Bond ETF"],
    ["TIP", "물가연동채 ETF", "iShares TIPS Bond ETF"],
    ["HYG", "하이일드 회사채 ETF", "iShares iBoxx High Yield Corporate Bond ETF"],
    ["KRE", "지역은행 ETF", "SPDR S&P Regional Banking ETF"],
    ["GS", "골드만삭스", "Goldman Sachs"],
    ["BABA", "알리바바", "Alibaba"],
    ["BIDU", "바이두", "Baidu"],
    ["0700.HK", "텐센트", "Tencent"],
    ["0981.HK", "SMIC", "SMIC"],
    ["1211.HK", "BYD", "BYD"],
    ["0883.HK", "CNOOC", "CNOOC"],
    ["FXI", "중국 대형주 ETF", "iShares China Large-Cap ETF"],
    ["CEG", "컨스텔레이션 에너지", "Constellation Energy"],
    ["VST", "비스트라", "Vistra"],
    ["SMR", "뉴스케일 파워", "NuScale Power"],
    ["BWXT", "BWX 테크놀로지스", "BWX Technologies"],
    ["HII", "헌팅턴 잉걸스", "Huntington Ingalls"],
    ["329180.KS", "HD현대중공업", "HD Hyundai Heavy Industries"],
    ["042660.KS", "한화오션", "Hanwha Ocean"],
    ["GEV", "GE 버노바", "GE Vernova"],
    ["ETN", "이튼", "Eaton"],
    ["PWR", "콴타 서비스", "Quanta Services"],
    ["VRT", "버티브", "Vertiv"],
    ["RHM.DE", "라인메탈", "Rheinmetall"],
    ["BA.L", "BAE 시스템스", "BAE Systems"],
    ["LRCX", "램 리서치", "Lam Research"],
    ["LNG", "셰니어 에너지", "Cheniere Energy"],
    ["ALB", "앨버말", "Albemarle"],
    ["FCX", "프리포트 맥모란", "Freeport-McMoRan"],
    ["IRDM", "이리듐", "Iridium Communications"],
    ["CIEN", "시에나", "Ciena"],
    // 2026-12-24 누락된 핵심 지정학 자산·티커
    ["BA", "보잉", "Boeing"],
    ["ESLT", "엘빗 시스템즈", "Elbit Systems"],
    ["7011.T", "미쓰비시중공업", "Mitsubishi Heavy Industries"],
    ["HO.PA", "탈레스", "Thales"],
    ["SAAB-B.ST", "사브", "Saab"],
    ["LDO.MI", "레오나르도", "Leonardo"],
    ["079550.KS", "LIG넥스원", "LIG Nex1"],
    ["064350.KS", "현대로템", "Hyundai Rotem"],
    ["MAERSK-B.CO", "머스크", "Maersk"],
    ["HLAG.DE", "하팍로이드", "Hapag-Lloyd"],
    ["SLB", "SLB", "SLB"],
    ["HAL", "핼리버튼", "Halliburton"],
    ["AMAT", "어플라이드 머티어리얼즈", "Applied Materials"],
    ["KLAC", "KLA", "KLA"],
    ["8035.T", "도쿄일렉트론", "Tokyo Electron"],
    ["REMX", "희토류", "Rare Earth"],
    ["NTR", "뉴트리엔", "Nutrien"],
    ["INR=X", "인도 루피", "USD/INR"],
    ["SAR=X", "사우디 리얄", "USD/SAR"],
    ["MXN=X", "멕시코 페소", "USD/MXN"],
    ["EMB", "신흥국 달러채", "Emerging Markets Bond"],
    ["LQD", "투자등급 회사채", "Investment Grade Corporate Bond"],
    ["^VIX3M", "3개월 변동성", "3-Month Volatility"],
  ];

  it("신규 개별주·ETF·달러 지수·환율·운임·비트코인을 카탈로그와 한글/영문 표시명에 등록한다", () => {
    const catalog = new Set(STOCK_TICKER_SYMBOLS.map((entry) => entry.symbol));
    for (const [symbol, koPart, enPart] of REQUIRED) {
      expect(catalog.has(symbol), symbol).toBe(true);
      const name = TICKER_DISPLAY_NAMES[symbol];
      expect(name, `${symbol} display name`).toBeDefined();
      expect(name.ko).toContain(koPart);
      expect(name.en).toContain(enPart);
      expect(tickerDisplayName(symbol, "ko")).toBe(name.ko);
      expect(tickerDisplayName(symbol, "en")).toBe(name.en);
    }
    for (const symbol of ["DX-Y.NYB", "BTC-USD", "BDRY", "EURUSD=X", "JPY=X", "CNY=X", "CHF=X", "NOC", "GD", "012450.KS", "005930.KS", "000660.KS"]) {
      expect(catalog.has(symbol), symbol).toBe(true);
      expect(tickerDisplayName(symbol, "ko").length, symbol).toBeGreaterThan(0);
      expect(tickerDisplayName(symbol, "en").length, symbol).toBeGreaterThan(0);
    }
  });

  it("카탈로그에 중복 심볼이 없고 모든 심볼에 표시명이 있다", () => {
    const symbols = STOCK_TICKER_SYMBOLS.map((entry) => entry.symbol);
    expect(new Set(symbols).size).toBe(symbols.length);
    for (const symbol of symbols) {
      expect(TICKER_DISPLAY_NAMES[symbol], symbol).toBeDefined();
    }
  });

  it("시장 묶음의 모든 심볼이 카탈로그에 있다", () => {
    const catalog = new Set(
      [...STOCK_TICKER_SYMBOLS, ...FRED_ONLY_TICKER_SYMBOLS].map((entry) => entry.symbol),
    );
    for (const group of MARKET_GROUPS) {
      for (const symbol of group.symbols) {
        expect(catalog.has(symbol), `${group.id}:${symbol}`).toBe(true);
      }
    }
  });
});
