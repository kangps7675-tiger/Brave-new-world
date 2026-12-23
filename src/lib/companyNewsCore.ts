/**
 * 핵심 섹터 기업 뉴스 — 하단 「속보 피드」 확장 창 [기업] 탭 전용 허용 목록.
 *
 * 방산 · 반도체 · 에너지 · 해운 네 섹터의 상장사만 대상으로 한다.
 * 소비자 기술·일반 주식 잡담(애플·테슬라·밈주식 등)은 넣지 않는다.
 * 티커 목록은 저장소의 기존 정본 목록에서 가져온다 — 새 목록을 따로 베끼지 않는다.
 *  - 방산: marketAssetBoard 의 defense 그룹 중 회사 뉴스 대상(coreNewsSymbols — 핵심 23개사 범위)
 *  - 반도체: marketAssetBoard 의 semis 그룹 중 회사 뉴스 대상 + SEC 공시 피드(SEC_COMPANIES)의 반도체
 *  - 에너지: SEC_COMPANIES 의 energy + 대형 석유 메이저(SHEL·TTE — 승인 범위에 예시로 든 두 곳)
 *  - 해운: themeCompanyAssets 의 shipping-choke 중 에너지 심볼을 뺀 나머지
 * ETF(ITA·SMH 등)는 개별 기업이 아니라서 뺀다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { CompanyNewsItem } from "@/lib/companyNews";
import { SEC_COMPANIES } from "@/lib/secFilings";
import { SEC_FINANCIAL_ETF_TICKERS, SEC_FINANCIAL_UNIVERSE } from "@/lib/secFinancials";
import { marketAssetCoreNewsSymbols } from "@/lib/marketAssetBoard";
import { tickerDisplayName } from "@/lib/stockTickers";
import { companyThemeSymbols } from "@/lib/themeCompanyAssets";

export type CoreCompanySector = "defense" | "semis" | "energy" | "shipping";
export type CoreSectorFilter = CoreCompanySector | "all";

export const CORE_SECTOR_ORDER: readonly CoreCompanySector[] = [
  "defense",
  "semis",
  "energy",
  "shipping",
];

export const CORE_SECTOR_LABELS: Record<CoreCompanySector, { ko: string; en: string }> = {
  defense: { ko: "방산", en: "Defense" },
  semis: { ko: "반도체", en: "Semiconductors" },
  energy: { ko: "에너지", en: "Energy" },
  shipping: { ko: "해운", en: "Shipping" },
};

export type CoreCompany = {
  ticker: string;
  /** Google News · Bing News RSS 검색에 쓰는 영문 회사명 */
  name: string;
  sector: CoreCompanySector;
};

/** RSS 검색 이름 보정 — 티커 표시명이 검색에 맞지 않거나 저장소 시세 목록에 없는 회사 */
const CORE_COMPANY_SEARCH_NAMES: Record<string, string> = {
  "047810.KS": "Korea Aerospace Industries",
  SHEL: "Shell plc",
  TTE: "TotalEnergies SE",
};

/** 표시 이름 보정 — TICKER_DISPLAY_NAMES 에 없는 새 섹터 대형주 */
const CORE_COMPANY_LABELS: Record<string, { ko: string; en: string }> = {
  SHEL: { ko: "셸", en: "Shell" },
  TTE: { ko: "토탈에너지스", en: "TotalEnergies" },
};

/** 에너지 섹터에 추가로 승인된 대형 석유 메이저 — 저장소 시세 목록에는 아직 없다 */
const CORE_ENERGY_EXTRA_TICKERS = ["SHEL", "TTE"] as const;

function stocksOnly(symbols: readonly string[]): string[] {
  return symbols.filter((symbol) => !SEC_FINANCIAL_ETF_TICKERS.has(symbol));
}

function sectorTickerLists(): Record<CoreCompanySector, string[]> {
  const defense = stocksOnly(marketAssetCoreNewsSymbols("defense"));
  const semis = [
    ...stocksOnly(marketAssetCoreNewsSymbols("semis")),
    ...SEC_COMPANIES.filter((company) => company.sector === "semis").map((company) => company.ticker),
  ];
  const energy = [
    ...SEC_COMPANIES.filter((company) => company.sector === "energy").map((company) => company.ticker),
    ...CORE_ENERGY_EXTRA_TICKERS,
  ];
  const energySet = new Set(energy);
  const shipping = companyThemeSymbols("shipping-choke").filter((symbol) => !energySet.has(symbol));
  return { defense, semis, energy, shipping };
}

function uniqueTickers(symbols: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of symbols) {
    const symbol = raw.trim().toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
  }
  return out;
}

function searchNameOf(ticker: string): string {
  return (
    CORE_COMPANY_SEARCH_NAMES[ticker] ??
    SEC_FINANCIAL_UNIVERSE[ticker]?.name ??
    tickerDisplayName(ticker, "en")
  );
}

/** [기업] 탭이 수집하는 핵심 섹터 상장사 — 섹터 순서(방산 → 반도체 → 에너지 → 해운), 중복 없음 */
export const CORE_SECTOR_COMPANIES: readonly CoreCompany[] = (() => {
  const lists = sectorTickerLists();
  const seen = new Set<string>();
  const out: CoreCompany[] = [];
  for (const sector of CORE_SECTOR_ORDER) {
    for (const ticker of uniqueTickers(lists[sector])) {
      if (seen.has(ticker)) continue;
      seen.add(ticker);
      out.push({ ticker, name: searchNameOf(ticker), sector });
    }
  }
  return out;
})();

export const CORE_COMPANY_BY_TICKER: ReadonlyMap<string, CoreCompany> = new Map(
  CORE_SECTOR_COMPANIES.map((company) => [company.ticker, company]),
);

export function isCoreCompanyTicker(ticker: string): boolean {
  return CORE_COMPANY_BY_TICKER.has(ticker.trim().toUpperCase());
}

export function coreSectorLabel(sector: CoreCompanySector, lang: LabelLanguage = "ko"): string {
  return CORE_SECTOR_LABELS[sector][lang];
}

export function coreCompanyLabel(ticker: string, lang: LabelLanguage = "ko"): string {
  const symbol = ticker.trim().toUpperCase();
  const extra = CORE_COMPANY_LABELS[symbol];
  if (extra) return lang === "en" ? extra.en : extra.ko;
  return tickerDisplayName(symbol, lang);
}

/** [기업] 탭 기사 한 줄 — 기존 기업 뉴스 항목에 어느 회사·섹터 기사인지 붙인 것 */
export type CoreCompanyNewsItem = CompanyNewsItem & {
  ticker: string;
  companyName: string | null;
  sector: CoreCompanySector;
};

export type CoreCompanyNewsSectorStatus = {
  id: CoreCompanySector;
  /** 이 섹터에서 이번에 부른 회사 수 */
  companies: number;
  /** RSS를 받은 회사 수 */
  ok: number;
  /** 실패(또는 시간 초과)한 회사 수 */
  failed: number;
  /** 이번 응답에 실린 기사 수(최신순 상한 적용 뒤) */
  count: number;
};

export type CoreCompanyNewsSourceStatus = {
  ticker: string;
  sector: CoreCompanySector;
  ok: boolean;
  count: number;
};

/** GET /api/company-news/core 응답 */
export type CoreCompanyNewsPayload = {
  ok: boolean;
  fetchedAt: string;
  cached: boolean;
  items: CoreCompanyNewsItem[];
  sectors: CoreCompanyNewsSectorStatus[];
  sources: CoreCompanyNewsSourceStatus[];
  error?: string;
};

export function filterCoreNewsBySector(
  items: readonly CoreCompanyNewsItem[],
  filter: CoreSectorFilter,
): CoreCompanyNewsItem[] {
  if (filter === "all") return [...items];
  return items.filter((item) => item.sector === filter);
}

export function coreNewsSectorCounts(
  items: readonly CoreCompanyNewsItem[],
): Record<CoreSectorFilter, number> {
  const counts: Record<CoreSectorFilter, number> = {
    all: items.length,
    defense: 0,
    semis: 0,
    energy: 0,
    shipping: 0,
  };
  for (const item of items) counts[item.sector] += 1;
  return counts;
}

/**
 * 기사 시각 표기 — 24시간 안쪽은 상대 시각(방금/N분 전/N시간 전),
 * 그보다 오래됐거나 시각이 어긋난 값은 한국 시간(UTC+9) `MM.DD HH:MM`.
 */
export function formatCoreNewsDate(
  iso: string | null | undefined,
  lang: LabelLanguage = "ko",
  now: number = Date.now(),
): string {
  if (!iso) return "";
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const en = lang === "en";
  const diff = now - at;
  if (diff >= 0) {
    const minutes = Math.floor(diff / 60_000);
    if (minutes < 1) return en ? "Just now" : "방금";
    if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  }
  const kst = new Date(at + 9 * 3600_000);
  const mm = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(kst.getUTCDate()).padStart(2, "0");
  const hh = String(kst.getUTCHours()).padStart(2, "0");
  const mi = String(kst.getUTCMinutes()).padStart(2, "0");
  return `${mm}.${dd} ${hh}:${mi}`;
}
