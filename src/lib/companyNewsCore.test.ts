import { describe, expect, it } from "vitest";
import {
  CORE_COMPANY_BY_TICKER,
  CORE_SECTOR_COMPANIES,
  CORE_SECTOR_ORDER,
  coreCompanyLabel,
  coreNewsSectorCounts,
  coreSectorLabel,
  filterCoreNewsBySector,
  formatCoreNewsDate,
  isCoreCompanyTicker,
  type CoreCompanyNewsItem,
} from "@/lib/companyNewsCore";
import { SEC_FINANCIAL_ETF_TICKERS } from "@/lib/secFinancials";

describe("핵심 섹터 기업 뉴스 허용 목록", () => {
  it("방산·반도체·에너지·해운 네 섹터만 두고, 섹터마다 회사가 있다", () => {
    expect(CORE_SECTOR_ORDER).toEqual(["defense", "semis", "energy", "shipping"]);
    for (const sector of CORE_SECTOR_ORDER) {
      expect(CORE_SECTOR_COMPANIES.filter((company) => company.sector === sector).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("저장소 정본 목록의 핵심 종목을 담고, 소비자 기술주·ETF·지수는 뺀다", () => {
    const tickers = new Set(CORE_SECTOR_COMPANIES.map((company) => company.ticker));
    for (const ticker of [
      "LMT",
      "RTX",
      "NOC",
      "GD",
      "012450.KS",
      "047810.KS",
      "BA.L",
      "RHM.DE",
      "LHX",
      "NVDA",
      "TSM",
      "ASML",
      "INTC",
      "005930.KS",
      "000660.KS",
      "LRCX",
      "XOM",
      "CVX",
      "SHEL",
      "TTE",
      "ZIM",
      "FRO",
      "STNG",
    ]) {
      expect(tickers.has(ticker), ticker).toBe(true);
    }
    for (const excluded of [
      "AAPL",
      "MSFT",
      "GOOGL",
      "AMZN",
      "META",
      "JPM",
      "TSLA",
      "ITA",
      "SMH",
      "XLE",
      "JETS",
      "BDRY",
      "BTC-USD",
      "CL=F",
    ]) {
      expect(tickers.has(excluded), excluded).toBe(false);
    }
  });

  it("ETF 티커는 한 곳도 들어오지 않는다", () => {
    for (const company of CORE_SECTOR_COMPANIES) {
      expect(SEC_FINANCIAL_ETF_TICKERS.has(company.ticker), company.ticker).toBe(false);
    }
  });

  it("핵심 기업은 23개사 그대로 — 시세 보드에 더한 새 방산·반도체 티커는 뉴스 수집에 넣지 않는다", () => {
    expect(CORE_SECTOR_COMPANIES.length).toBe(23);
    for (const ticker of ["BA", "ESLT", "7011.T", "HO.PA", "SAAB-B.ST", "LDO.MI", "079550.KS", "064350.KS", "AMAT", "KLAC", "8035.T"]) {
      expect(isCoreCompanyTicker(ticker), ticker).toBe(false);
    }
  });

  it("티커는 중복 없이 대문자로 정규화되고, 섹터·검색 이름이 채워진다", () => {
    const seen = new Set<string>();
    for (const company of CORE_SECTOR_COMPANIES) {
      expect(company.ticker).toBe(company.ticker.toUpperCase());
      expect(seen.has(company.ticker), company.ticker).toBe(false);
      seen.add(company.ticker);
      expect(company.name.trim().length, company.ticker).toBeGreaterThan(0);
    }
    expect(CORE_COMPANY_BY_TICKER.size).toBe(CORE_SECTOR_COMPANIES.length);
    expect(isCoreCompanyTicker("lmt")).toBe(true);
    expect(isCoreCompanyTicker("AAPL")).toBe(false);
  });

  it("섹터 라벨과 회사 표시 이름을 한국어·영어로 준다", () => {
    expect(coreSectorLabel("defense", "ko")).toBe("방산");
    expect(coreSectorLabel("semis", "en")).toBe("Semiconductors");
    expect(coreSectorLabel("energy", "ko")).toBe("에너지");
    expect(coreSectorLabel("shipping", "en")).toBe("Shipping");
    expect(coreCompanyLabel("LMT", "ko")).toBe("록히드마틴");
    expect(coreCompanyLabel("SHEL", "en")).toBe("Shell");
    expect(coreCompanyLabel("TTE", "ko")).toBe("토탈에너지스");
  });
});

const items: CoreCompanyNewsItem[] = [
  {
    id: "https://example.com/lmt",
    title: "Lockheed Martin wins missile defense contract",
    source: "Reuters",
    tier: 1,
    publishedAt: "2026-12-21T14:05:00.000Z",
    link: "https://example.com/lmt",
    ticker: "LMT",
    companyName: "Lockheed Martin Corp",
    sector: "defense",
  },
  {
    id: "https://example.com/nvda",
    title: "NVIDIA raises data-center outlook",
    source: "Bloomberg",
    tier: 1,
    publishedAt: "2026-12-21T09:00:00.000Z",
    link: "https://example.com/nvda",
    ticker: "NVDA",
    companyName: "NVIDIA Corp",
    sector: "semis",
  },
  {
    id: "https://example.com/xom",
    title: "ExxonMobil signs LNG supply deal",
    source: "CNBC",
    tier: 2,
    publishedAt: "2026-12-20T22:30:00.000Z",
    link: "https://example.com/xom",
    ticker: "XOM",
    companyName: "ExxonMobil Holdings Corp",
    sector: "energy",
  },
];

describe("핵심 기업 뉴스 거르기·시각 표기", () => {
  it("섹터 필터는 그 섹터 기사만 남기고, 전체는 원본 순서를 지킨다", () => {
    expect(filterCoreNewsBySector(items, "all").map((item) => item.ticker)).toEqual(["LMT", "NVDA", "XOM"]);
    expect(filterCoreNewsBySector(items, "semis").map((item) => item.ticker)).toEqual(["NVDA"]);
    expect(filterCoreNewsBySector(items, "shipping")).toEqual([]);
  });

  it("섹터별 건수를 센다", () => {
    expect(coreNewsSectorCounts(items)).toEqual({ all: 3, defense: 1, semis: 1, energy: 1, shipping: 0 });
  });

  it("24시간 안쪽은 상대 시각, 오래된 기사는 한국 시간 MM.DD HH:MM", () => {
    const now = Date.parse("2026-12-22T03:00:00Z");
    expect(formatCoreNewsDate("2026-12-22T02:58:00Z", "ko", now)).toBe("2분 전");
    expect(formatCoreNewsDate("2026-12-22T00:00:00Z", "ko", now)).toBe("3시간 전");
    expect(formatCoreNewsDate("2026-12-21T14:05:00Z", "ko", now)).toBe("12시간 전");
    expect(formatCoreNewsDate("2026-12-21T14:05:00Z", "en", now)).toBe("12h ago");
    expect(formatCoreNewsDate("2026-12-18T14:05:00Z", "ko", now)).toBe("12.18 23:05");
    expect(formatCoreNewsDate("2026-12-18T14:05:00Z", "en", now)).toBe("12.18 23:05");
    expect(formatCoreNewsDate(null, "ko", now)).toBe("");
    expect(formatCoreNewsDate("not-a-date", "ko", now)).toBe("");
  });
});
