/**
 * S&P 500 구성 종목 — 트레이더 월 히트맵(503종목 전부)과 기업 속보 매칭이 같이 쓴다.
 *
 * 원본은 `src/data/sp500ConstituentsCsv.ts`(Wikipedia 표 사본, 종목코드·회사명·GICS 섹터·세부 산업·SEC CIK).
 * 시세·시가총액은 여기 없다 — `/api/sp500-heatmap`이 Yahoo 시세로 채운다.
 */

import { SP500_CONSTITUENTS_CSV } from "@/data/sp500ConstituentsCsv";

export const SP500_AS_OF = "2026-12-21";
export const SP500_SOURCE = "Wikipedia 「List of S&P 500 companies」 (2026-12-21 사본, CC BY-SA 4.0)";

export type Sp500SectorId =
  | "tech"
  | "comm"
  | "discretionary"
  | "staples"
  | "health"
  | "financials"
  | "industrials"
  | "energy"
  | "materials"
  | "utilities"
  | "realestate";

export type Sp500Constituent = {
  /** 표 그대로의 종목코드(BRK.B) */
  symbol: string;
  /** Yahoo 시세 심볼(BRK-B) */
  yahoo: string;
  name: string;
  sector: Sp500SectorId;
  /** GICS 세부 산업(원문 영어) */
  industry: string;
  cik: string;
};

export type Sp500SectorDef = {
  id: Sp500SectorId;
  gics: string;
  ko: string;
  en: string;
};

/** GICS 11개 섹터 — 화면 순서 */
export const SP500_SECTORS: readonly Sp500SectorDef[] = [
  { id: "tech", gics: "Information Technology", ko: "정보기술", en: "Information Technology" },
  { id: "comm", gics: "Communication Services", ko: "커뮤니케이션", en: "Communication Services" },
  { id: "discretionary", gics: "Consumer Discretionary", ko: "경기소비재", en: "Consumer Discretionary" },
  { id: "financials", gics: "Financials", ko: "금융", en: "Financials" },
  { id: "health", gics: "Health Care", ko: "헬스케어", en: "Health Care" },
  { id: "industrials", gics: "Industrials", ko: "산업재", en: "Industrials" },
  { id: "staples", gics: "Consumer Staples", ko: "필수소비재", en: "Consumer Staples" },
  { id: "energy", gics: "Energy", ko: "에너지", en: "Energy" },
  { id: "utilities", gics: "Utilities", ko: "유틸리티", en: "Utilities" },
  { id: "realestate", gics: "Real Estate", ko: "부동산", en: "Real Estate" },
  { id: "materials", gics: "Materials", ko: "소재", en: "Materials" },
];

const SECTOR_BY_GICS = new Map(SP500_SECTORS.map((sector) => [sector.gics, sector.id] as const));
const SECTOR_DEF_BY_ID = new Map(SP500_SECTORS.map((sector) => [sector.id, sector] as const));

/** 표의 종목코드 → Yahoo 심볼(점 → 하이픈, BRK.B → BRK-B) */
export function sp500YahooSymbol(symbol: string): string {
  return symbol.trim().toUpperCase().replace(/\./g, "-");
}

/** CSV 원본 → 구성 종목. 섹터를 모르는 줄·중복 종목은 버린다 */
export function parseSp500Csv(csv: string): Sp500Constituent[] {
  const out: Sp500Constituent[] = [];
  const seen = new Set<string>();
  for (const raw of csv.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [symbol, name, gics, industry, cik] = line.split("|").map((part) => part?.trim() ?? "");
    if (!symbol || !name || !gics) continue;
    const sector = SECTOR_BY_GICS.get(gics);
    if (!sector) continue;
    const upper = symbol.toUpperCase();
    if (seen.has(upper)) continue;
    seen.add(upper);
    out.push({
      symbol: upper,
      yahoo: sp500YahooSymbol(upper),
      name,
      sector,
      industry: industry || gics,
      cik: cik || "",
    });
  }
  return out;
}

export const SP500_CONSTITUENTS: readonly Sp500Constituent[] = parseSp500Csv(SP500_CONSTITUENTS_CSV);

export const SP500_YAHOO_SYMBOLS: readonly string[] = SP500_CONSTITUENTS.map((row) => row.yahoo);

const BY_YAHOO = new Map(SP500_CONSTITUENTS.map((row) => [row.yahoo, row] as const));

export function sp500ByYahoo(symbol: string): Sp500Constituent | undefined {
  return BY_YAHOO.get(symbol);
}

/** 한 섹터에 속한 구성 종목만 — 모바일 히트맵 섹터 확대 보기가 이 부분 집합으로 트리맵을 다시 그린다 */
export function sp500ConstituentsInSector(sector: Sp500SectorId): Sp500Constituent[] {
  return SP500_CONSTITUENTS.filter((row) => row.sector === sector);
}

export function sp500SectorDef(id: Sp500SectorId): Sp500SectorDef {
  return SECTOR_DEF_BY_ID.get(id)!;
}

export function sp500SectorLabel(id: Sp500SectorId, lang: "ko" | "en"): string {
  const def = SECTOR_DEF_BY_ID.get(id);
  if (!def) return id;
  return lang === "en" ? def.en : def.ko;
}

/** 화면에 쓰는 짧은 회사 이름 — 「Alphabet Inc. (Class A)」 → 「Alphabet」, 「Home Depot (The)」 → 「Home Depot」 */
export function sp500ShortName(name: string): string {
  return name
    .replace(/\s*\((?:The|Class [A-Z])\)\s*/gi, " ")
    .replace(/\s*\(Eli\)/i, "")
    .trim()
    .replace(/,?\s+(?:Inc\.?|Incorporated|Corporation|Corp\.?|Company|Co\.|plc|Ltd\.?|Limited|Group|Holdings)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}
