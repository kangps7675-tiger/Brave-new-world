import { describe, expect, it } from "vitest";
import {
  HEATMAP_UNIVERSES,
  NASDAQ100_AS_OF,
  NASDAQ100_COMPANY_COUNT,
  NASDAQ100_CONSTITUENTS,
  NASDAQ100_YAHOO_SYMBOLS,
  heatmapConstituentByYahoo,
  heatmapUniverseDef,
  heatmapUniverseLabel,
  heatmapUniverseSymbols,
  nasdaq100ByYahoo,
  nasdaq100ConstituentsInSector,
  parseHeatmapUniverse,
  parseNasdaq100Csv,
} from "@/lib/nasdaq100";
import { SP500_CONSTITUENTS, SP500_SECTORS, SP500_YAHOO_SYMBOLS, sp500ByYahoo } from "@/lib/sp500";
import { buildSp500Breadth } from "@/lib/sp500Treemap";
import { heatmapCacheKey, stubSp500Heatmap } from "@/lib/sp500Quotes";
import { heatmapQuotesUrl } from "@/components/globe/traderWall/useSp500Heatmap";
import { searchConstituents } from "@/lib/sp500Search";

/**
 * Nasdaq-100 구성 종목 — 2026-12-21 리컨스티튜션 반영 Wikipedia 표(100개 회사·101개 증권).
 * S&P 500 표에 있는 86종목은 그 메타데이터를 재사용하고, 없는 15종목만 ICB 분류로 보태는지 확인한다.
 */

const EXTRAS = ["ANT", "ARM", "ASML", "ALAB", "CCEP", "FER", "MDLN", "MELI", "MSTR", "NBIS", "PDD", "RKLB", "SHOP", "SPCX", "TRI"];
const BRIEF_EXAMPLES = ["NVDA", "AAPL", "MSFT", "AMZN", "AVGO", "META", "TSLA", "GOOGL", "GOOG", "COST", "NFLX", "AMD", "PEP", "LIN", "ADBE", "CSCO", "TMUS", "QCOM", "INTU", "TXN"];

describe("nasdaq100 — 구성 종목 데이터", () => {
  it("증권은 정확히 101개(100개 회사)이고 중복이 없다", () => {
    expect(NASDAQ100_CONSTITUENTS).toHaveLength(101);
    expect(NASDAQ100_YAHOO_SYMBOLS).toHaveLength(101);
    expect(new Set(NASDAQ100_YAHOO_SYMBOLS).size).toBe(101);
    expect(new Set(NASDAQ100_CONSTITUENTS.map((row) => row.symbol)).size).toBe(101);
    // Alphabet Inc.가 Class A(GOOGL)·Class C(GOOG) 두 증권으로 들어 있어 회사 수는 100
    const companies = new Set(NASDAQ100_CONSTITUENTS.map((row) => row.name.replace(/\s*\(Class [A-Z]\)\s*$/, "").trim()));
    expect(companies.size).toBe(NASDAQ100_COMPANY_COUNT);
    expect(companies.size).toBe(100);
    expect(NASDAQ100_CONSTITUENTS.filter((row) => row.yahoo === "GOOGL" || row.yahoo === "GOOG")).toHaveLength(2);
    expect(NASDAQ100_AS_OF).toBe("2026-12-21");
  });

  it("모든 종목의 섹터가 GICS 11섹터 id 안에 있고, 섹터별 조회가 그 섹터만 돌려준다", () => {
    const valid = new Set(SP500_SECTORS.map((sector) => sector.id));
    for (const row of NASDAQ100_CONSTITUENTS) {
      expect(valid.has(row.sector), row.symbol).toBe(true);
      expect(row.name.length, row.symbol).toBeGreaterThan(0);
      expect(row.industry.length, row.symbol).toBeGreaterThan(0);
      expect(row.yahoo, row.symbol).toBe(row.symbol.replace(/\./g, "-"));
    }
    let total = 0;
    for (const sector of SP500_SECTORS) {
      const rows = nasdaq100ConstituentsInSector(sector.id);
      expect(rows.every((row) => row.sector === sector.id)).toBe(true);
      total += rows.length;
    }
    expect(total).toBe(101);
    // 나스닥 100에는 부동산 종목이 없다 — 빈 섹터를 지어내지 않는다
    expect(nasdaq100ConstituentsInSector("realestate")).toEqual([]);
  });

  it("브리프 예시 종목을 포함한다 — GOOGL·GOOG 둘 다", () => {
    for (const symbol of BRIEF_EXAMPLES) {
      expect(nasdaq100ByYahoo(symbol), symbol).toBeDefined();
    }
  });

  it("S&P 500 표에 있는 86종목은 이름·섹터·산업·CIK를 그대로 재사용한다", () => {
    const overlap = NASDAQ100_CONSTITUENTS.filter((row) => sp500ByYahoo(row.yahoo));
    expect(overlap).toHaveLength(86);
    for (const row of overlap) {
      expect(row).toEqual(sp500ByYahoo(row.yahoo));
    }
    // 겹치는 종목은 모두 CIK가 있다
    expect(overlap.every((row) => row.cik.length > 0)).toBe(true);
  });

  it("S&P 500에 없는 15종목만 ICB 분류로 보탠다 — CIK는 SEC company_tickers.json에서 확인한 10자리 값", () => {
    const extras = NASDAQ100_CONSTITUENTS.filter((row) => !sp500ByYahoo(row.yahoo));
    expect(extras.map((row) => row.symbol).sort()).toEqual(EXTRAS.slice().sort());
    for (const row of extras) {
      expect(row.cik, row.symbol).toMatch(/^\d{10}$/);
    }
    // 101종목 모두 CIK가 있다 — 지어낸 값 없이 2026-12-28 SEC company_tickers.json에서 확인
    expect(NASDAQ100_CONSTITUENTS.every((row) => /^\d{10}$/.test(row.cik))).toBe(true);
    expect(new Set(NASDAQ100_CONSTITUENTS.map((row) => row.cik)).size).toBe(100); // Alphabet A·C는 같은 CIK
    const asml = nasdaq100ByYahoo("ASML");
    expect(asml?.sector).toBe("tech");
    expect(asml?.industry).toBe("Industrial Machinery");
    expect(nasdaq100ByYahoo("CCEP")?.sector).toBe("staples");
    expect(nasdaq100ByYahoo("SPCX")?.sector).toBe("comm");
    expect(nasdaq100ByYahoo("MDLN")?.sector).toBe("health");
    expect(nasdaq100ByYahoo("FER")?.sector).toBe("industrials");
  });

  it("2026-12-21 리컨스티튜션에서 빠진 종목과 S&P 500 전용 종목은 나스닥 100 목록에 없다", () => {
    for (const gone of ["ALNY", "CRWV", "DXCM", "MCHP", "ODFL"]) {
      expect(nasdaq100ByYahoo(gone), gone).toBeUndefined();
    }
    // 2026-12-21 명단에 없는 예전 나스닥 100 종목·S&P 500 전용 종목
    for (const notIn of ["AZN", "TEAM", "ZS", "BRK-B", "JPM", "XOM"]) {
      expect(nasdaq100ByYahoo(notIn), notIn).toBeUndefined();
    }
  });

  it("파서는 중복·업종 미상 줄을 버린다", () => {
    const parsed = parseNasdaq100Csv(
      ["NVDA|Nvidia|Technology|Semiconductors", "NVDA|Nvidia dup|Technology|Semiconductors", "ZZZZ|Unknown Co|Mystery Sector|Whatever", "ASML|ASML Holding|Technology|Industrial Machinery"].join("\n"),
    );
    expect(parsed.map((row) => row.symbol)).toEqual(["NVDA", "ASML"]);
    expect(parsed[0]).toEqual(sp500ByYahoo("NVDA"));
    expect(parsed[1].cik).toBe("0000937966");
  });
});

describe("nasdaq100 — 히트맵 유니버스 전환", () => {
  it("유니버스 정의 — S&P 500 503 · 나스닥 100 101, 화면 토글 순서는 S&P 500 먼저", () => {
    expect(HEATMAP_UNIVERSES.map((def) => def.id)).toEqual(["sp500", "nasdaq100"]);
    expect(heatmapUniverseDef("sp500").count).toBe(SP500_CONSTITUENTS.length);
    expect(heatmapUniverseDef("sp500").count).toBe(503);
    expect(heatmapUniverseDef("nasdaq100").count).toBe(101);
    expect(heatmapUniverseDef("nasdaq100").constituents).toBe(NASDAQ100_CONSTITUENTS);
    expect(heatmapUniverseDef("sp500").constituents).toBe(SP500_CONSTITUENTS);
    expect(heatmapUniverseLabel("nasdaq100", "ko")).toBe("나스닥 100");
    expect(heatmapUniverseLabel("nasdaq100", "en")).toBe("Nasdaq 100");
    expect(heatmapUniverseLabel("sp500", "ko")).toBe("S&P 500");
    expect(heatmapUniverseSymbols("sp500")).toBe(SP500_YAHOO_SYMBOLS);
    expect(heatmapUniverseSymbols("nasdaq100")).toBe(NASDAQ100_YAHOO_SYMBOLS);
  });

  it("쿼리 파라미터 파서 — 나스닥 100만 나스닥 100, 모르는 값은 기본 S&P 500", () => {
    expect(parseHeatmapUniverse("nasdaq100")).toBe("nasdaq100");
    expect(parseHeatmapUniverse("NASDAQ-100")).toBe("nasdaq100");
    expect(parseHeatmapUniverse("ndx")).toBe("nasdaq100");
    expect(parseHeatmapUniverse("sp500")).toBe("sp500");
    expect(parseHeatmapUniverse("")).toBe("sp500");
    expect(parseHeatmapUniverse(null)).toBe("sp500");
    expect(parseHeatmapUniverse("evil")).toBe("sp500");
  });

  it("시세 주소·캐시 키·stub 총수가 유니버스별로 갈린다 — 기본 S&P 500 주소는 그대로", () => {
    expect(heatmapQuotesUrl()).toBe("/api/sp500-heatmap");
    expect(heatmapQuotesUrl("sp500")).toBe("/api/sp500-heatmap");
    expect(heatmapQuotesUrl("nasdaq100")).toBe("/api/sp500-heatmap?universe=nasdaq100");
    expect(heatmapCacheKey("sp500")).toBe("sp500-heatmap:v1");
    expect(heatmapCacheKey("nasdaq100")).toBe("sp500-heatmap:nasdaq100:v1");
    expect(heatmapCacheKey("nasdaq100")).not.toBe(heatmapCacheKey("sp500"));
    expect(stubSp500Heatmap("nasdaq100").total).toBe(101);
    expect(stubSp500Heatmap("sp500").total).toBe(503);
    expect(stubSp500Heatmap().total).toBe(503);
  });

  it("어느 유니버스의 종목이든 Yahoo 심볼로 찾는다 — S&P 500에 없는 ASML도 찾는다", () => {
    expect(heatmapConstituentByYahoo("NVDA")).toEqual(sp500ByYahoo("NVDA"));
    expect(heatmapConstituentByYahoo("ASML")).toEqual(nasdaq100ByYahoo("ASML"));
    expect(heatmapConstituentByYahoo("NOPE")).toBeUndefined();
    expect(sp500ByYahoo("ASML")).toBeUndefined();
  });

  it("시장 폭은 그 유니버스 종목만 센다 — 나스닥 100은 101종목 합계", () => {
    const quotes = new Map(NASDAQ100_CONSTITUENTS.map((row, i) => [row.yahoo, { price: 100, changePercent: i % 2 === 0 ? 1.5 : -0.8, marketCap: 1e9 * (i + 1), time: null }] as const));
    const breadth = buildSp500Breadth(quotes, NASDAQ100_CONSTITUENTS);
    expect(breadth.up + breadth.down + breadth.flat).toBe(101);
    expect(breadth.missing).toBe(0);
    expect(breadth.sectors.find((sector) => sector.id === "realestate")?.marketCap).toBe(0);
    expect(breadth.sectors.reduce((sum, sector) => sum + sector.up + sector.down + sector.flat, 0)).toBe(101);
  });

  it("검색은 그 유니버스 종목만 — 나스닥 100에서 ASML·앤트로픽을 찾고 BRK-B는 없다", () => {
    expect(searchConstituents("asml", NASDAQ100_CONSTITUENTS)[0]?.yahoo).toBe("ASML");
    expect(searchConstituents("앤트로픽", NASDAQ100_CONSTITUENTS)[0]?.yahoo).toBe("ANT");
    expect(searchConstituents("브로드컴", NASDAQ100_CONSTITUENTS)[0]?.yahoo).toBe("AVGO");
    expect(searchConstituents("BRK.B", NASDAQ100_CONSTITUENTS)).toEqual([]);
    expect(searchConstituents("BRK.B", SP500_CONSTITUENTS)[0]?.yahoo).toBe("BRK-B");
    // 나스닥 100에는 없고 S&P 500에만 있는 종목(예: JPM)은 나스닥 100 검색에서 빠진다
    expect(searchConstituents("jpmorgan", NASDAQ100_CONSTITUENTS).map((hit) => hit.yahoo)).not.toContain("JPM");
    expect(searchConstituents("jpmorgan", SP500_CONSTITUENTS).map((hit) => hit.yahoo)).toContain("JPM");
    expect(searchConstituents("", NASDAQ100_CONSTITUENTS)).toEqual([]);
  });
});
