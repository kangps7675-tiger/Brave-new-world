/**
 * Nasdaq-100 구성 종목과 「3 시장」 히트맵 유니버스(S&P 500 ↔ 나스닥 100).
 *
 * 원본은 `src/data/nasdaq100ConstituentsCsv.ts`(Wikipedia 「List of NASDAQ-100 companies」 2026-12-21 기준 사본,
 * CC BY-SA 4.0 — Nasdaq 2026-12-11 연례 리컨스티튜션 발표와 같은 명단).
 * 지수는 100개 회사·101개 증권이다: Alphabet Inc.가 Class A(GOOGL)와 Class C(GOOG) 두 증권으로 들어 있다.
 *
 * S&P 500 표(`sp500.ts`)에 이미 있는 86개 종목은 이름·GICS 섹터·세부 산업·SEC CIK를 그대로 재사용한다.
 * S&P 500에 없는 15개(ANT·ARM·ASML·ALAB·CCEP·FER·MDLN·MELI·MSTR·NBIS·PDD·RKLB·SHOP·SPCX·TRI)만
 * Wikipedia 표의 ICB 업종을 GICS 11섹터 id로 옮기고 ICB 세부 업종을 산업 이름으로 쓴다.
 * 이 15개의 SEC CIK는 2026-12-28 `company_tickers.json`에서 확인한 값이다(아래 EXTRA_SEC_CIK).
 * 시세·시가총액은 여기 없다 — `/api/sp500-heatmap?universe=nasdaq100`이 Yahoo 시세로 채운다(추가 유료 API 0원).
 */

import { NASDAQ100_CONSTITUENTS_CSV } from "@/data/nasdaq100ConstituentsCsv";
import {
  SP500_AS_OF,
  SP500_CONSTITUENTS,
  SP500_SOURCE,
  SP500_YAHOO_SYMBOLS,
  sp500ByYahoo,
  type Sp500Constituent,
  type Sp500SectorId,
} from "@/lib/sp500";

export const NASDAQ100_AS_OF = "2026-12-21";
export const NASDAQ100_SOURCE = "Wikipedia 「List of NASDAQ-100 companies」 (2026-12-21 기준, CC BY-SA 4.0)";
/** 나스닥 100 — 100개 회사. 증권은 101개(Alphabet Class A·Class C 2종) */
export const NASDAQ100_COMPANY_COUNT = 100;

/** S&P 500 구성 종목과 같은 모양 — 트리맵(`sp500Treemap.ts`)·검색(`sp500Search.ts`)이 그대로 쓴다 */
export type Nasdaq100Constituent = Sp500Constituent;

/** 히트맵이 그리는 지수 — S&P 500(기본) 또는 나스닥 100 */
export type HeatmapUniverse = "sp500" | "nasdaq100";

/** S&P 500 표 밖 15종목의 SEC CIK — 2026-12-28 https://www.sec.gov/files/company_tickers.json 에서 확인 */
const EXTRA_SEC_CIK: Readonly<Record<string, string>> = {
  ANT: "0002130357",
  ARM: "0001973239",
  ASML: "0000937966",
  ALAB: "0001736297",
  CCEP: "0001650107",
  FER: "0001468522",
  MDLN: "0002046386",
  MELI: "0001099590",
  MSTR: "0001050446",
  NBIS: "0001513845",
  PDD: "0001737806",
  RKLB: "0001819994",
  SHOP: "0001594805",
  SPCX: "0001181412",
  TRI: "0001075124",
};

/** Wikipedia 표의 ICB 업종 → 화면의 GICS 11섹터 id */
const ICB_TO_SECTOR: Readonly<Record<string, Sp500SectorId>> = {
  Technology: "tech",
  Telecommunications: "comm",
  "Consumer Discretionary": "discretionary",
  "Consumer Staples": "staples",
  "Health Care": "health",
  Industrials: "industrials",
  "Basic Materials": "materials",
  Utilities: "utilities",
  Energy: "energy",
  Financials: "financials",
  "Real Estate": "realestate",
};

/** CSV 원본 → Nasdaq-100 구성 종목. 중복 종목·모르는 업종 줄은 버린다 */
export function parseNasdaq100Csv(csv: string): Nasdaq100Constituent[] {
  const out: Nasdaq100Constituent[] = [];
  const seen = new Set<string>();
  for (const raw of csv.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [symbol, name, icbIndustry, icbSubsector] = line.split("|").map((part) => part?.trim() ?? "");
    if (!symbol || !name || !icbIndustry) continue;
    const upper = symbol.toUpperCase();
    if (seen.has(upper)) continue;
    // S&P 500 표에 이미 있으면 그 메타데이터(GICS 섹터·세부 산업·CIK)를 그대로 쓴다
    const reuse = sp500ByYahoo(upper);
    if (reuse) {
      seen.add(upper);
      out.push(reuse);
      continue;
    }
    const sector = ICB_TO_SECTOR[icbIndustry];
    if (!sector) continue;
    seen.add(upper);
    out.push({
      symbol: upper,
      yahoo: upper.replace(/\./g, "-"),
      name,
      sector,
      industry: icbSubsector || icbIndustry,
      cik: EXTRA_SEC_CIK[upper] ?? "",
    });
  }
  return out;
}

export const NASDAQ100_CONSTITUENTS: readonly Nasdaq100Constituent[] = parseNasdaq100Csv(NASDAQ100_CONSTITUENTS_CSV);

export const NASDAQ100_YAHOO_SYMBOLS: readonly string[] = NASDAQ100_CONSTITUENTS.map((row) => row.yahoo);

const NASDAQ100_BY_YAHOO = new Map(NASDAQ100_CONSTITUENTS.map((row) => [row.yahoo, row] as const));

export function nasdaq100ByYahoo(symbol: string): Nasdaq100Constituent | undefined {
  return NASDAQ100_BY_YAHOO.get(symbol);
}

export function nasdaq100ConstituentsInSector(sector: Sp500SectorId): Nasdaq100Constituent[] {
  return NASDAQ100_CONSTITUENTS.filter((row) => row.sector === sector);
}

/* ── 히트맵 유니버스(S&P 500 ↔ 나스닥 100) ────────────────────── */

export type HeatmapUniverseDef = {
  id: HeatmapUniverse;
  ko: string;
  en: string;
  /** 이 지수의 구성 종목 — 트리맵·시장 폭·검색이 같은 목록을 본다 */
  constituents: readonly Sp500Constituent[];
  byYahoo: (symbol: string) => Sp500Constituent | undefined;
  /** 구성 종목(증권) 수 — S&P 500 503 · 나스닥 100 101 */
  count: number;
  asOf: string;
  source: string;
};

const SP500_UNIVERSE: HeatmapUniverseDef = {
  id: "sp500",
  ko: "S&P 500",
  en: "S&P 500",
  constituents: SP500_CONSTITUENTS,
  byYahoo: sp500ByYahoo,
  count: SP500_CONSTITUENTS.length,
  asOf: SP500_AS_OF,
  source: SP500_SOURCE,
};

const NASDAQ100_UNIVERSE: HeatmapUniverseDef = {
  id: "nasdaq100",
  ko: "나스닥 100",
  en: "Nasdaq 100",
  constituents: NASDAQ100_CONSTITUENTS,
  byYahoo: nasdaq100ByYahoo,
  count: NASDAQ100_CONSTITUENTS.length,
  asOf: NASDAQ100_AS_OF,
  source: NASDAQ100_SOURCE,
};

/** 화면 토글 순서 — S&P 500(기본) → 나스닥 100 */
export const HEATMAP_UNIVERSES: readonly HeatmapUniverseDef[] = [SP500_UNIVERSE, NASDAQ100_UNIVERSE];

export function heatmapUniverseDef(id: HeatmapUniverse): HeatmapUniverseDef {
  return id === "nasdaq100" ? NASDAQ100_UNIVERSE : SP500_UNIVERSE;
}

export function heatmapUniverseLabel(id: HeatmapUniverse, lang: "ko" | "en"): string {
  const def = heatmapUniverseDef(id);
  return lang === "en" ? def.en : def.ko;
}

/** 쿼리 파라미터 `?universe=` → 유니버스. 모르는 값·빈 값은 기본(S&P 500) */
export function parseHeatmapUniverse(raw: string | null | undefined): HeatmapUniverse {
  const value = (raw ?? "").trim().toLowerCase();
  return value === "nasdaq100" || value === "nasdaq-100" || value === "ndx" ? "nasdaq100" : "sp500";
}

export function heatmapUniverseSymbols(id: HeatmapUniverse): readonly string[] {
  return id === "nasdaq100" ? NASDAQ100_YAHOO_SYMBOLS : SP500_YAHOO_SYMBOLS;
}

/** 어느 유니버스의 종목이든 Yahoo 심볼로 찾는다 — S&P 500 표 먼저, 없으면 나스닥 100 추가 종목 */
export function heatmapConstituentByYahoo(yahoo: string): Sp500Constituent | undefined {
  return sp500ByYahoo(yahoo) ?? nasdaq100ByYahoo(yahoo);
}
