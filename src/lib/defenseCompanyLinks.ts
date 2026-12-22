/**
 * DoD 계약 공고 · DSCA 대외군사판매(FMS) 통보 ↔ 상장 방산주 양방향 연결.
 *
 * 결정론적 규칙만 쓴다(네트워크·LLM 없음):
 *  - DoD 계약 문단에서 이미 읽어 둔 `record.tickers`(업체명·티커) → 「원문 계약 문단의 업체명·티커」
 *  - `/api/official-docs` 문서 태그의 `ticker:XXX` → 「문서에 붙은 티커 태그」
 *  - 원문 제목·요약·발췌에 회사 이름이나 티커가 그대로 나오면 → 「원문에 나온 회사명·티커」
 *  - DSCA 통보처럼 원문에 수주 업체 이름이 없는 문서는 무기 체계명 키워드 표로만 잇는다
 *    → 「무기 체계명 키워드 연관(수주 확인 아님)」. 이 연결은 수주 업체를 확인한 것이 아니다.
 *
 * 화면 문구에는 매수·매도·목표가 같은 투자 의견이나 주가 인과 단정을 넣지 않는다.
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */

import type { DscaFmsItem } from "@/lib/dscaFms";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

export type DefenseMatchBasis = "official-ticker" | "ticker-tag" | "document-name" | "weapon-system";

export type DefenseFeedStatus = "ok" | "loading" | "unavailable";

export type DefenseCompanyLink = {
  ticker: string;
  nameKo: string;
  nameEn: string;
  /** 가장 강한 근거 하나 — 표시·정렬에 쓴다 */
  basis: DefenseMatchBasis;
  /** 근거가 된 원문 낱말(회사명·티커·체계명) */
  matchedTerms: string[];
};

type SystemRule = { re: RegExp };

type CompanyDef = {
  ticker: string;
  nameKo: string;
  nameEn: string;
  /** 영문 이름·별칭(티커 자체는 따로 센다) */
  aliases: readonly string[];
  /** DSCA 무기 체계명에서 찾는 키워드 — 수주 업체 확인이 아니라 체계명 연관이다 */
  systems?: readonly SystemRule[];
};

/**
 * 상장 방산사 목록 — 기존 `defenseTickersOf`(commandFeeds.ts)와 `TICKER_DISPLAY_NAMES`를 기준으로 맞췄다.
 * 무기 체계 표는 널리 알려진 주계약자를 키워드로만 적은 것이고, 화면에서는 항상
 * 「무기 체계명 키워드 연관(수주 확인 아님)」이라고 밝힌다.
 */
export const DEFENSE_COMPANIES: readonly CompanyDef[] = [
  {
    ticker: "LMT",
    nameKo: "록히드마틴",
    nameEn: "Lockheed Martin",
    aliases: ["Lockheed Martin", "Lockheed"],
    systems: [
      { re: /\bF-35\b|Lightning II/i },
      { re: /\bF-22\b/i },
      { re: /\bF-16\b/i },
      { re: /\bC-130\b/i },
      { re: /\bC-5\b/i },
      { re: /\bTHAAD\b/i },
      { re: /\bPAC-3\b/i },
      { re: /\bHIMARS\b/i },
      { re: /\bGMLRS\b/i },
      { re: /\bATACMS\b/i },
      { re: /\bJavelin\b/i },
      { re: /\bAegis\b/i },
      { re: /\bCH-53K\b/i },
      { re: /\bUH-60\b|\bHH-60\b/i },
      { re: /\bSikorsky\b/i },
    ],
  },
  {
    ticker: "RTX",
    nameKo: "RTX",
    nameEn: "RTX",
    aliases: ["Raytheon", "Pratt & Whitney", "Pratt and Whitney", "Collins Aerospace"],
    systems: [
      { re: /\bTomahawk\b/i },
      { re: /\bPatriot\b/i },
      { re: /\bJavelin\b/i },
      { re: /\bAMRAAM\b/i },
      { re: /\bSM-3\b/i },
      { re: /\bSM-6\b/i },
      { re: /\bESSM\b/i },
      { re: /\bPhalanx\b/i },
      { re: /\bSeaRAM\b/i },
      { re: /\bNASAMS\b/i },
      { re: /\bF-35\b/i },
    ],
  },
  {
    ticker: "NOC",
    nameKo: "노스럽 그러먼",
    nameEn: "Northrop Grumman",
    aliases: ["Northrop Grumman", "Northrop"],
    systems: [
      { re: /\bB-21\b/i },
      { re: /\bB-2\b/i },
      { re: /\bE-2D\b/i },
      { re: /\bGlobal Hawk\b/i },
      { re: /\bTriton\b/i },
      { re: /\bSentinel\b/i },
      { re: /\bMinuteman\b/i },
      { re: /\bLGM-35\b/i },
    ],
  },
  {
    ticker: "GD",
    nameKo: "제너럴 다이내믹스",
    nameEn: "General Dynamics",
    aliases: ["General Dynamics"],
    systems: [
      { re: /\bM1 Abrams\b|\bAbrams\b/i },
      { re: /\bStryker\b/i },
      { re: /\bBradley\b/i },
      { re: /\bVirginia-class\b/i },
      { re: /\bColumbia-class\b/i },
      { re: /\bArleigh Burke\b/i },
      { re: /\bZumwalt\b/i },
    ],
  },
  {
    ticker: "BA",
    nameKo: "보잉",
    nameEn: "Boeing",
    aliases: ["Boeing"],
    systems: [
      { re: /\bF-15\b/i },
      { re: /\bF\/A-18\b|\bEA-18\b/i },
      { re: /\bC-17\b/i },
      { re: /\bP-8\b/i },
      { re: /\bKC-46\b/i },
      { re: /\bAH-64\b|\bApache\b/i },
      { re: /\bCH-47\b|\bChinook\b/i },
      { re: /\bV-22\b/i },
    ],
  },
  {
    ticker: "HII",
    nameKo: "헌팅턴 잉걸스",
    nameEn: "Huntington Ingalls",
    aliases: ["Huntington Ingalls", "Ingalls Shipbuilding", "Newport News Shipbuilding"],
    systems: [
      { re: /\bVirginia-class\b/i },
      { re: /\bColumbia-class\b/i },
      { re: /\bArleigh Burke\b/i },
      { re: /\bLPD\b/i },
      { re: /amphibious transport dock/i },
    ],
  },
  {
    ticker: "LHX",
    nameKo: "L3해리스",
    nameEn: "L3Harris",
    aliases: ["L3Harris", "L3 Harris"],
  },
  {
    ticker: "TXT",
    nameKo: "텍스트론",
    nameEn: "Textron",
    aliases: ["Textron", "Bell Textron"],
    systems: [{ re: /\bV-22\b/i }],
  },
  {
    ticker: "LDOS",
    nameKo: "레이도스",
    nameEn: "Leidos",
    aliases: ["Leidos"],
  },
  {
    ticker: "BAH",
    nameKo: "부즈 앨런 해밀턴",
    nameEn: "Booz Allen Hamilton",
    aliases: ["Booz Allen", "Booz Allen Hamilton"],
  },
  {
    ticker: "CACI",
    nameKo: "CACI",
    nameEn: "CACI",
    aliases: ["CACI International"],
  },
  {
    ticker: "SAIC",
    nameKo: "SAIC",
    nameEn: "SAIC",
    aliases: ["Science Applications International", "SAIC"],
  },
  {
    ticker: "KTOS",
    nameKo: "크라토스 디펜스",
    nameEn: "Kratos Defense",
    aliases: ["Kratos Defense", "Kratos"],
  },
  {
    ticker: "AVAV",
    nameKo: "에어로바이런먼트",
    nameEn: "AeroVironment",
    aliases: ["AeroVironment"],
    systems: [{ re: /\bSwitchblade\b/i }],
  },
  {
    ticker: "RKLB",
    nameKo: "로켓랩",
    nameEn: "Rocket Lab",
    aliases: ["Rocket Lab"],
  },
  {
    ticker: "PLTR",
    nameKo: "팔란티어",
    nameEn: "Palantir",
    aliases: ["Palantir", "Palantir Technologies"],
  },
  {
    ticker: "BAESY",
    nameKo: "BAE 시스템스",
    nameEn: "BAE Systems",
    aliases: ["BAE Systems"],
  },
];

const COMPANY_BY_TICKER = new Map(DEFENSE_COMPANIES.map((company) => [company.ticker, company]));
const COMPANY_ORDER = new Map(DEFENSE_COMPANIES.map((company, index) => [company.ticker, index]));

const BASIS_PRIORITY: Record<DefenseMatchBasis, number> = {
  "official-ticker": 0,
  "ticker-tag": 1,
  "document-name": 2,
  "weapon-system": 3,
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isHangulTerm(value: string): boolean {
  return /[가-힣]/.test(value);
}

function asciiNamePattern(term: string): string {
  const parts = term
    .trim()
    .split(/\s+/)
    .map((part) => (part === "&" ? "(?:&|and)" : escapeRegExp(part)));
  return `(?<![A-Za-z0-9])${parts.join("\\s+")}(?![A-Za-z0-9])`;
}

function nameTermsOf(company: CompanyDef): string[] {
  const terms = new Set<string>();
  for (const term of [company.nameEn, ...company.aliases, company.nameKo]) {
    const clean = (term ?? "").trim();
    if (clean.length >= 2) terms.add(clean);
  }
  return [...terms];
}

function findNameMatches(text: string, company: CompanyDef): string[] {
  const out: string[] = [];
  for (const term of nameTermsOf(company)) {
    let matched = false;
    if (isHangulTerm(term)) {
      matched = text.includes(term);
    } else {
      const re = new RegExp(asciiNamePattern(term), "i");
      matched = re.test(text);
    }
    if (matched && !out.includes(term)) out.push(term);
  }
  return out;
}

/** 티커는 대문자 그대로 쓴 경우만 센다 — 짧은 티커(BA·GD 등)가 일반 단어에 걸리지 않게 */
function findTickerInText(text: string, ticker: string): boolean {
  const re = new RegExp(`(?<![A-Za-z0-9])\\$?${escapeRegExp(ticker)}(?![A-Za-z0-9])`);
  return re.test(text);
}

function findSystemMatches(text: string, company: CompanyDef): string[] {
  const out: string[] = [];
  for (const rule of company.systems ?? []) {
    const match = rule.re.exec(text);
    if (match && !out.includes(match[0])) out.push(match[0]);
  }
  return out;
}

type LinkAccumulator = Map<string, { basis: DefenseMatchBasis; terms: Set<string> }>;

function addLink(acc: LinkAccumulator, ticker: string, basis: DefenseMatchBasis, terms: readonly string[]): void {
  if (!COMPANY_BY_TICKER.has(ticker)) return;
  const existing = acc.get(ticker);
  if (!existing) {
    acc.set(ticker, { basis, terms: new Set(terms) });
    return;
  }
  for (const term of terms) existing.terms.add(term);
  if (BASIS_PRIORITY[basis] < BASIS_PRIORITY[existing.basis]) existing.basis = basis;
}

function toLinks(acc: LinkAccumulator): DefenseCompanyLink[] {
  const out: DefenseCompanyLink[] = [];
  for (const [ticker, value] of acc) {
    const company = COMPANY_BY_TICKER.get(ticker)!;
    out.push({
      ticker,
      nameKo: company.nameKo,
      nameEn: company.nameEn,
      basis: value.basis,
      matchedTerms: [...value.terms].slice(0, 4),
    });
  }
  return out.sort(
    (a, b) =>
      BASIS_PRIORITY[a.basis] - BASIS_PRIORITY[b.basis] ||
      (COMPANY_ORDER.get(a.ticker) ?? 99) - (COMPANY_ORDER.get(b.ticker) ?? 99),
  );
}

function collectDefenseLinks(args: {
  text: string;
  /** 이미 구조화된 티커 — `official-ticker` 또는 `ticker-tag` 로 올린다 */
  seedTickers?: readonly { ticker: string; basis: "official-ticker" | "ticker-tag" }[];
  /** 체계명 키워드 표를 쓸지 — DSCA 통보·국방부 문서에만 */
  allowSystemKeywords?: boolean;
}): DefenseCompanyLink[] {
  const acc: LinkAccumulator = new Map();
  const text = args.text ?? "";

  for (const seed of args.seedTickers ?? []) {
    const ticker = seed.ticker.trim().toUpperCase();
    if (COMPANY_BY_TICKER.has(ticker)) addLink(acc, ticker, seed.basis, [ticker]);
  }

  for (const company of DEFENSE_COMPANIES) {
    const ticker = company.ticker;
    const nameMatches = findNameMatches(text, company);
    if (nameMatches.length > 0) addLink(acc, ticker, "document-name", nameMatches);
    if (findTickerInText(text, ticker)) addLink(acc, ticker, "document-name", [ticker]);
    if (args.allowSystemKeywords) {
      const systemMatches = findSystemMatches(text, company);
      if (systemMatches.length > 0) addLink(acc, ticker, "weapon-system", systemMatches);
    }
  }

  return toLinks(acc);
}

/** 국방부 계약 공고 등 1등급 공식 원문 → 연관 상장 방산사 */
export function defenseLinksForOfficialRecord(record: OfficialRecord): DefenseCompanyLink[] {
  const text = [record.title, record.summary, record.excerpt, ...(record.matchedKeywords ?? [])]
    .filter(Boolean)
    .join(" ");
  const seedTickers = (record.tickers ?? []).map((ticker) => ({
    ticker,
    basis: "official-ticker" as const,
  }));
  const isDsca = record.sourceId === "dsca" || /\bDSCA\b|Defense Security Cooperation/i.test(`${record.agency} ${record.source}`);
  return collectDefenseLinks({ text, seedTickers, allowSystemKeywords: isDsca });
}

/** DSCA 대외군사판매 통보 → 연관 상장 방산사(체계명 키워드 포함, 수주 확인 아님) */
export function defenseLinksForDscaItem(item: DscaFmsItem): DefenseCompanyLink[] {
  const text = [item.title, item.system, item.summary].filter(Boolean).join(" ");
  return collectDefenseLinks({ text, allowSystemKeywords: true });
}

function tickerTagsOf(tags: string): string[] {
  return (tags ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => /^ticker:[A-Z]{1,5}(?:[.-][A-Z]{1,2})?$/.test(tag))
    .map((tag) => tag.slice("ticker:".length));
}

/** `/api/official-docs` 문서 → 연관 상장 방산사 (태그의 `ticker:` · 원문 이름) */
export function defenseLinksForPolledDoc(
  doc: Pick<PolledDoc, "title" | "summary" | "tags"> & Partial<Pick<PolledDoc, "titleEn" | "summaryEn" | "feed" | "agency">>,
): DefenseCompanyLink[] {
  const text = [doc.title, doc.titleEn ?? "", doc.summary, doc.summaryEn ?? ""].filter(Boolean).join(" ");
  const seedTickers = tickerTagsOf(doc.tags).map((ticker) => ({ ticker, basis: "ticker-tag" as const }));
  const defenseAgency = /\bdefen[cs]e\b|\bDSCA\b|\bDOD\b|department of war|\bDoD\b/i.test(
    `${doc.agency ?? ""} ${doc.feed ?? ""}`,
  );
  return collectDefenseLinks({ text, seedTickers, allowSystemKeywords: defenseAgency });
}

/** 임의의 원문 글 → 연관 상장 방산사 (문서 제목·요약 매칭용) */
export function defenseLinksForText(text: string, options: { allowSystemKeywords?: boolean } = {}): DefenseCompanyLink[] {
  return collectDefenseLinks({ text, allowSystemKeywords: options.allowSystemKeywords ?? false });
}

/* ── 종목 → 관련 DoD 계약·DSCA 통보 ─────────────────────────── */

export type DefenseAwardsLinkItem = {
  id: string;
  kind: "dod-contracts" | "dsca";
  date: string;
  title: string;
  url: string | null;
  basis: DefenseMatchBasis;
  matchedTerms: string[];
};

export type DefenseAwardsForTicker = {
  ticker: string;
  contracts: DefenseAwardsLinkItem[];
  dsca: DefenseAwardsLinkItem[];
  counts: { contracts: number; dsca: number; total: number };
  status: { officialRecords: DefenseFeedStatus; dsca: DefenseFeedStatus };
};

function safeExternalUrl(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  return raw;
}

function sortAwardsDesc(items: DefenseAwardsLinkItem[]): DefenseAwardsLinkItem[] {
  return [...items].sort((a, b) => {
    const ta = Date.parse(a.date.length === 10 ? `${a.date}T00:00:00.000Z` : a.date);
    const tb = Date.parse(b.date.length === 10 ? `${b.date}T00:00:00.000Z` : b.date);
    return (tb || 0) - (ta || 0) || a.id.localeCompare(b.id);
  });
}

/**
 * 한 종목에 연결된 국방부 계약 공고와 DSCA 무기판매 통보를 모은다.
 * 일치하는 근거가 없으면 빈 배열과 실제 건수(0)를 돌려주고, 피드를 못 받았으면 상태를 unavailable로 남긴다.
 */
export function buildDefenseAwardsForTicker(args: {
  ticker: string;
  companyName?: string | null;
  /** `/api/official-records`의 1등급 공식 원문 — `dod-contracts`만 센다 */
  officialRecords?: readonly OfficialRecord[];
  /** `/api/dsca-fms`의 DSCA FMS 통보 */
  dscaItems?: readonly DscaFmsItem[];
  officialRecordsStatus?: DefenseFeedStatus;
  dscaStatus?: DefenseFeedStatus;
}): DefenseAwardsForTicker {
  const ticker = (args.ticker ?? "").trim().toUpperCase();
  const officialStatus: DefenseFeedStatus =
    args.officialRecordsStatus ?? (args.officialRecords ? "ok" : "loading");
  const dscaStatus: DefenseFeedStatus = args.dscaStatus ?? (args.dscaItems ? "ok" : "loading");

  const contracts: DefenseAwardsLinkItem[] = [];
  for (const record of args.officialRecords ?? []) {
    if (record.sourceId !== "dod-contracts") continue;
    const link = defenseLinksForOfficialRecord(record).find((row) => row.ticker === ticker);
    if (!link) continue;
    contracts.push({
      id: record.id,
      kind: "dod-contracts",
      date: record.publishedAt,
      title: record.title,
      url: safeExternalUrl(record.sourceUrl),
      basis: link.basis,
      matchedTerms: link.matchedTerms,
    });
  }

  const dsca: DefenseAwardsLinkItem[] = [];
  for (const item of args.dscaItems ?? []) {
    const link = defenseLinksForDscaItem(item).find((row) => row.ticker === ticker);
    if (!link) continue;
    dsca.push({
      id: `dsca:${item.documentNumber || item.id}`,
      kind: "dsca",
      date: item.publishedDate,
      title: item.title || item.system || item.country || "DSCA notice",
      url: safeExternalUrl(item.sourceUrl),
      basis: link.basis,
      matchedTerms: link.matchedTerms,
    });
  }

  const sortedContracts = sortAwardsDesc(contracts);
  const sortedDsca = sortAwardsDesc(dsca);
  return {
    ticker,
    contracts: sortedContracts,
    dsca: sortedDsca,
    counts: {
      contracts: sortedContracts.length,
      dsca: sortedDsca.length,
      total: sortedContracts.length + sortedDsca.length,
    },
    status: { officialRecords: officialStatus, dsca: dscaStatus },
  };
}

/* ── 표시 문구 ─────────────────────────────────────────────── */

export function defenseAwardsLinksTitle(en: boolean): string {
  return en ? "U.S. DoD contracts · DSCA arms sales links" : "미 국방부 계약 · DSCA 무기판매 연결";
}

export function defenseAwardsLinksNote(en: boolean): string {
  return en
    ? "Lists only items whose company name, ticker or weapon-system wording matches the source text. No link to share-price moves is asserted, and this is not investment advice."
    : "회사명·티커·무기 체계명이 원문에 겹친 항목만 나열했습니다. 계약 상대나 주가 등락과의 인과를 단정하지 않으며 투자 권유·매매 의견이 아닙니다.";
}

export function defenseAwardsLinksLiteNote(en: boolean): string {
  return en
    ? "Lite mode — DoD contract and DSCA arms-sale links are not fetched."
    : "라이트 모드 — 국방부 계약·DSCA 무기판매 연결은 추가 조회하지 않습니다.";
}

export function defenseCompanyBasisLabel(basis: DefenseMatchBasis, en: boolean): string {
  if (basis === "official-ticker") {
    return en ? "Contractor ticker in the source contract text" : "원문 계약 문단의 업체명·티커";
  }
  if (basis === "ticker-tag") return en ? "Ticker tag on the document" : "문서에 붙은 티커 태그";
  if (basis === "document-name") return en ? "Company name or ticker in the source text" : "원문에 나온 회사명·티커";
  return en ? "Weapon-system keyword link (contractor not confirmed)" : "무기 체계명 키워드 연관(수주 확인 아님)";
}

export function defenseCompanyBasisShort(basis: DefenseMatchBasis, en: boolean): string {
  if (basis === "weapon-system") {
    return en ? "system keyword link, not award confirmation" : "체계명 연관 · 수주 확인 아님";
  }
  if (basis === "official-ticker" || basis === "ticker-tag") return en ? "source ticker" : "원문 티커";
  return en ? "named in source" : "원문에 표기";
}

export function defenseCompanyLinksHeading(en: boolean): string {
  return en ? "Linked listed defense companies" : "연관 상장 방산사";
}

export function defenseAwardsFeedLabel(kind: "dod-contracts" | "dsca", en: boolean): string {
  if (kind === "dod-contracts") return en ? "DoD contract notices" : "국방부 계약 공고";
  return en ? "DSCA arms-sale notices" : "DSCA 무기판매 통보";
}

export function defenseAwardsFeedStatusText(
  kind: "dod-contracts" | "dsca",
  status: DefenseFeedStatus,
  count: number,
  en: boolean,
): string {
  if (status === "loading") return en ? "checking…" : "확인 중…";
  if (status === "unavailable") return en ? "unconfirmed" : "미확인";
  if (count === 0) return en ? "no confirmed match" : "확인된 연결 없음";
  return en ? `${count} linked` : `${count}건 연결`;
}

export function defenseAwardsTruncatedCopy(shown: number, total: number, en: boolean): string {
  return en ? `Showing newest ${shown} of ${total}` : `최신 ${shown}건만 표시 · 전체 ${total}건`;
}

export function defenseAwardsOpenOriginalLabel(en: boolean): string {
  return en ? "Open original ↗" : "원문 열기 ↗";
}

export function defenseAwardsWindowNote(en: boolean): string {
  return en ? "From the feeds currently loaded on this page" : "이 화면에 받아 둔 피드 기준";
}

/** 매수·매도·목표가 같은 투자 의견 문구 — 이 판의 문구에는 하나도 없어야 한다 */
const DEFENSE_ADVICE_WORDING =
  /매수|매도|추천|수혜|유망|저평가|고평가|목표가|투자의견|\bbuy\b|\bsell\b|\brecommend(?:ation|ed)?\b|\bundervalued\b|\btarget price\b/i;

export function containsDefenseAdviceWording(text: string): boolean {
  return DEFENSE_ADVICE_WORDING.test(text ?? "");
}
