/**
 * 평시 1차 OSINT 브리프 (`PRIMARY RECORD`) — 일반 2차 언론이 아니라 공식 1차 원문 + 축별 검증 보도.
 *
 * 6대 축(2026-12-21 지시) — 기존 무료 피드/공식 도메인만, 추가 유료 API 0원:
 *  - 거시·국채(macro): 연준 Fed·FOMC, 각국 중앙은행, 미 재무부 국채 입찰, CFTC COT 포지션 극단치
 *  - 에너지·운하(energy): EIA, OPEC/IEA, 파나마/수에즈 운하청, ENTSO-E
 *  - 통상·제재(trade): USTR, EU 무역·제재, BIS 수출통제, OFAC
 *  - 안보·공시(security): DSCA FMS, DoD 계약, SEC 8-K, UKMTO/NAVAREA, UN/IAEA
 *  - 검증 보도: 위 축에 직결되는 Tier 1 검증 속보·공식 보도(추측·칼럼·루머·Tier 3 제외)
 *
 * 각 줄에는 PRIMARY RECORD(또는 검증 보도) 배지 · 기관명 · 한 줄 요약 · 연관 참고 심볼 · 원문 열기가 붙는다.
 * 없는 데이터는 지어내지 않는다.
 */

import type { OfficialRecord } from "@/lib/officialRecords";
import type { StackItem } from "@/lib/incidentStack/build";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { CentralBankFeedPayload } from "@/lib/centralBankFeed";
import type { TreasuryAuctionsPayload } from "@/lib/treasuryAuctions";
import type { CftcCotPayload, CotMarket } from "@/lib/cftcCot";
import { COT_SOURCE_URL } from "@/lib/cftcCot";
import type { NewsStreamItem } from "@/lib/news/types";
import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";

export const PEACETIME_OSINT_LIMIT = 5;

/** 6대 축을 4개 필터 칩에 매핑한다 — COT는 거시·국채(macro) */
export type PrimaryAxis = "macro" | "energy" | "trade" | "security";
export type PrimaryAxisFilter = "all" | PrimaryAxis;

export const PRIMARY_AXIS_FILTERS: readonly PrimaryAxisFilter[] = ["all", "macro", "energy", "trade", "security"];

export const PRIMARY_AXIS_LABEL: Record<PrimaryAxisFilter, { ko: string; en: string }> = {
  all: { ko: "전체", en: "All" },
  macro: { ko: "거시/국채", en: "Macro/rates" },
  energy: { ko: "에너지/운하", en: "Energy/canal" },
  trade: { ko: "통상/제재", en: "Trade/sanctions" },
  security: { ko: "안보/공시", en: "Security/filings" },
};

/** 축별 연관 참고 심볼 — 투자 권유가 아니라 가격 반응 대조용 */
export const PRIMARY_AXIS_SYMBOLS: Record<PrimaryAxis, readonly string[]> = {
  macro: ["TLT", "DX-Y.NYB", "^VIX", "GC=F"],
  energy: ["CL=F", "NG=F", "TTF", "BDRY"],
  trade: ["TSM", "LRCX", "NVDA", "005930.KS"],
  security: ["LMT", "RTX", "CL=F", "BZ=F", "BDRY"],
};

export const PRIMARY_BADGE_LABEL = {
  primary: { ko: "PRIMARY RECORD", en: "PRIMARY RECORD" },
  verified: { ko: "검증 보도", en: "Verified report" },
} as const;

export const PRIMARY_SYMBOL_NOTE = {
  ko: "연관 참고 심볼 · 투자 권유 아님",
  en: "Related reference symbols · Not investment advice",
} as const;

export type PrimaryRowKind =
  | "official-record"
  | "official-doc"
  | "central-bank"
  | "treasury-auction"
  | "cot-extreme"
  | "maritime-advisory"
  | "verified-news";

export type PeacetimeOsintRow = {
  id: string;
  /** PRIMARY RECORD 발급 기관 표기 */
  agency: string;
  source: string;
  title: string;
  summary: string;
  url: string;
  /** epoch ms (없으면 null) */
  at: number | null;
  /** 출처 갈래 — 공식 원문 기록 / 해상 공식 경보 등 */
  kind: PrimaryRowKind;
  axis?: PrimaryAxis;
  /** 연관 참고 심볼 */
  symbols?: string[];
  /** 배지 — 1차 원문이면 primary, 검증 보도면 verified */
  badge?: "primary" | "verified";
  bisExportControl?: boolean;
};

const AXIS_RES: Record<PrimaryAxis, RegExp> = {
  macro:
    /\b(?:fomc|federal reserve|the fed|fed\b|rate (?:decision|cut|hike|hold)|cuts? rates?|hikes? rates?|interest rates?|monetary policy|central bank|ecb\b|bank of japan|boj\b|bank of korea|bank of england|pboc\b|treasury|yield|auction|inflation|cpi|pce|dollar|swap line|balance sheet|qra|cot\b|positioning)\b|금리|연준|연방준비제도|FOMC|중앙은행|국채|입찰|물가|통화정책|포지션|달러/i,
  energy:
    /\b(?:eia\b|opec\+?|iea\b|entso-e|suez|panama canal|crude|oil|natural gas|lng|ttf|refiner(?:y|ies)|pipeline|power grid|electricity|stocks? report|hormuz|red sea|tanker|tankers|vessel|vessels|shipping|freight|chokepoint|strait|canal|port|harbou?r)\b|원유|유가|가스|오펙|OPEC|운하|수에즈|파나마|정유|파이프라인|전력망|재고|호르무즈|홍해|유조선|선박|해운|해협|항만/i,
  trade:
    /\b(?:ustr|section 301|tariff|tariffs|trade (?:deal|policy|war)|export[ -]controls?|entity list|bis\b|ofac\b|sanctions?|embargo|anti-dumping|wto|eu trade)\b|관세|통상|수출통제|엔티티\s?리스트|제재|무역|금수|301조/i,
  security:
    /\b(?:dsca|arms sale|foreign military sale|fms\b|defense contract|dod|pentagon|ukmto|navarea|sec\b|8-k|10-q|10-k|form 4|missile|military|nato|iaea|un security council|sanctions monitoring)\b|방산|무기|군사|국방|계약|해상|해군|미사일|나토|NATO|IAEA|안보리|공시/i,
};

const HOST_AXIS: ReadonlyArray<readonly [RegExp, PrimaryAxis]> = [
  [/federalreserve\.gov|ecb\.europa\.eu|boj\.or\.jp|bankofengland\.co\.uk|bok\.or\.kr|home\.treasury\.gov|treasury\.gov|bis\.org|imf\.org|cftc\.gov$/i, "macro"],
  [/eia\.gov|opec\.org|iea\.org|entsoe\.eu|suezcanal\.gov\.eg|pancanal\.com/i, "energy"],
  [/ustr\.gov|bis\.doc\.gov|bis\.gov|commerce\.gov|ofac\.treasury\.gov|trade\.ec\.europa\.eu/i, "trade"],
  [/dsca\.mil|defense\.gov|sec\.gov|ukmto\.org|nga\.mil|un\.org|iaea\.org|nato\.int/i, "security"],
];

export function classifyPrimaryAxis(input: {
  url?: string | null;
  title?: string | null;
  summary?: string | null;
  bisExportControl?: boolean;
  sourceId?: string | null;
}): PrimaryAxis {
  if (input.bisExportControl) return "trade";
  if (input.sourceId === "dsca" || input.sourceId === "dod" || input.sourceId === "dod-contracts" || input.sourceId === "unsc" || input.sourceId === "iaea") {
    return "security";
  }
  if (input.sourceId === "ofac") return "trade";
  const url = (input.url ?? "").toLowerCase();
  for (const [re, axis] of HOST_AXIS) {
    if (re.test(url)) return axis;
  }
  // federalregister.gov는 제목 낱말로 가른다
  const text = `${input.title ?? ""} ${input.summary ?? ""}`;
  if (AXIS_RES.energy.test(text)) return "energy";
  if (AXIS_RES.trade.test(text)) return "trade";
  if (AXIS_RES.macro.test(text)) return "macro";
  if (AXIS_RES.security.test(text)) return "security";
  // 낱말이 어느 축에도 안 걸리면 일반 지정학·안보 뉴스로 본다(안보·전보)
  return "security";
}

function validHttpUrl(url: string | null | undefined): string | null {
  const u = (url ?? "").trim();
  return /^https?:\/\//i.test(u) ? u : null;
}

function axisSymbols(axis: PrimaryAxis, extra?: readonly string[]): string[] {
  const out: string[] = [];
  const add = (s: string) => {
    if (s && !out.includes(s)) out.push(s);
  };
  for (const s of extra ?? []) add(s);
  for (const s of PRIMARY_AXIS_SYMBOLS[axis]) add(s);
  return out.slice(0, 5);
}

export function osintRowFromOfficialRecord(record: OfficialRecord): PeacetimeOsintRow | null {
  const url = validHttpUrl(record.sourceUrl);
  if (!url) return null;
  const at = Date.parse(record.publishedAt);
  const axis = classifyPrimaryAxis({
    url,
    title: record.title,
    summary: record.summary,
    bisExportControl: Boolean(record.bisExportControl?.matched),
    sourceId: record.sourceId,
  });
  const extra = record.bisExportControl?.matched ? ["TSM", "LRCX", "NVDA"] : undefined;
  return {
    id: `record:${record.id}`,
    agency: record.agency || record.source,
    source: record.source,
    title: record.title,
    summary: record.summary || record.excerpt || "",
    url,
    at: Number.isFinite(at) ? at : null,
    kind: "official-record",
    axis,
    symbols: axisSymbols(axis, extra),
    badge: "primary",
    ...(record.bisExportControl?.matched ? { bisExportControl: true } : {}),
  };
}

export function osintRowFromMaritimeItem(item: StackItem): PeacetimeOsintRow | null {
  if (item.source !== "ukmto" && item.source !== "nga") return null;
  const url = validHttpUrl(item.url);
  if (!url) return null;
  return {
    id: `maritime:${item.id}`,
    agency: item.source === "ukmto" ? "UKMTO" : "NGA",
    source: item.sourceLabel ?? (item.source === "ukmto" ? "UKMTO" : "NGA"),
    title: item.title,
    summary: item.detail?.trim() ?? "",
    url,
    at: Number.isFinite(item.at) ? item.at : null,
    kind: "maritime-advisory",
    axis: "security",
    symbols: axisSymbols("security"),
    badge: "primary",
  };
}

/** 폴링 공식 문서(`/api/official-docs`) → 1차 원문 줄 */
export function osintRowsFromPolledDocs(docs: readonly PolledDoc[] | null | undefined, lang: LabelLanguage = "ko"): PeacetimeOsintRow[] {
  const out: PeacetimeOsintRow[] = [];
  for (const doc of docs ?? []) {
    const url = validHttpUrl(doc.url);
    if (!url) continue;
    const at = doc.publishedAt ? Date.parse(doc.publishedAt) : Number.NaN;
    const title = (lang === "ko" ? doc.titleKo?.trim() || doc.title : doc.titleEn?.trim() || doc.title)?.trim();
    if (!title) continue;
    const summary = (lang === "ko" ? doc.summaryKo?.trim() || doc.summary : doc.summaryEn?.trim() || doc.summary)?.trim() ?? "";
    const axis = classifyPrimaryAxis({ url, title, summary });
    out.push({
      id: `doc:${doc.id}`,
      agency: doc.agency || doc.issuerId,
      source: doc.feed || doc.agency || doc.issuerId,
      title,
      summary,
      url,
      at: Number.isFinite(at) ? at : null,
      kind: "official-doc",
      axis,
      symbols: axisSymbols(axis),
      badge: "primary",
    });
  }
  return out;
}

/** 중앙은행 직통 피드(`/api/central-banks`) → 거시·국채 1차 원문 */
export function osintRowsFromCentralBank(payload: CentralBankFeedPayload | null | undefined): PeacetimeOsintRow[] {
  const out: PeacetimeOsintRow[] = [];
  for (const item of payload?.items ?? []) {
    const url = validHttpUrl(item.sourceUrl);
    if (!url) continue;
    const at = Date.parse(item.publishedAt);
    out.push({
      id: `cb:${item.id}`,
      agency: item.bankName,
      source: item.bankName,
      title: item.title,
      summary: item.summary ?? "",
      url,
      at: Number.isFinite(at) ? at : null,
      kind: "central-bank",
      axis: "macro",
      symbols: axisSymbols("macro"),
      badge: "primary",
    });
  }
  return out;
}

/** 미 재무부 국채 입찰 결과(`/api/treasury-auctions`) → 거시·국채 1차 원문 */
export function osintRowsFromTreasuryAuctions(
  payload: TreasuryAuctionsPayload | null | undefined,
  lang: LabelLanguage = "ko",
): PeacetimeOsintRow[] {
  const en = lang === "en";
  const out: PeacetimeOsintRow[] = [];
  for (const a of payload?.auctions ?? []) {
    const url = validHttpUrl(a.sourceUrl);
    if (!url) continue;
    const at = Date.parse(a.auctionDate);
    const yieldText = a.highYieldPct != null ? `${a.highYieldPct.toFixed(3)}%` : null;
    const btcText = a.bidToCover != null ? `${a.bidToCover.toFixed(2)}x` : null;
    const head = en
      ? `${a.securityType} ${a.securityTermRaw} auction`
      : `${a.securityType} ${a.securityTermRaw} 국채 입찰`;
    const metrics = [
      yieldText ? (en ? `high yield ${yieldText}` : `낙찰금리 ${yieldText}`) : null,
      btcText ? (en ? `bid-to-cover ${btcText}` : `응찰배수 ${btcText}`) : null,
    ].filter(Boolean);
    const weak = a.weakDemand
      ? en
        ? "Weak demand flagged"
        : "부진한 수요 표시"
      : en
        ? "Demand not flagged weak"
        : "수요 부진 표시 없음";
    out.push({
      id: `auction:${a.termId}:${a.auctionDate}`,
      agency: en ? "U.S. Treasury" : "미 재무부",
      source: "Treasury Fiscal Data",
      title: metrics.length > 0 ? `${head} — ${metrics.join(" · ")}` : head,
      summary: weak,
      url,
      at: Number.isFinite(at) ? at : null,
      kind: "treasury-auction",
      axis: "macro",
      symbols: axisSymbols("macro", ["^TNX", "ZN=F"]),
      badge: "primary",
    });
  }
  return out;
}

const COT_SYMBOLS: Record<string, readonly string[]> = {
  wti: ["CL=F", "BZ=F"],
  gold: ["GC=F"],
  copper: ["HG=F"],
  ust10y: ["TLT", "^TNX"],
  jpy: ["JPY=X", "DX-Y.NYB"],
  spx: ["ES=F", "^VIX"],
};

const COT_ZONE_LABEL: Record<string, { ko: string; en: string }> = {
  "long-extreme": { ko: "롱 극단", en: "long extreme" },
  "short-extreme": { ko: "숏 극단", en: "short extreme" },
  "long-stretch": { ko: "롱 과열", en: "long stretch" },
  "short-stretch": { ko: "숏 과열", en: "short stretch" },
  neutral: { ko: "중립", en: "neutral" },
};

/** CFTC 주간 COT(`/api/cftc-cot`) → 포지션 극단치만 1차 원문 줄로 */
export function osintRowsFromCotExtremes(
  payload: CftcCotPayload | null | undefined,
  lang: LabelLanguage = "ko",
): PeacetimeOsintRow[] {
  const en = lang === "en";
  const out: PeacetimeOsintRow[] = [];
  for (const m of payload?.markets ?? []) {
    const zone = m.nonCommercial?.zone;
    if (!zone || zone === "neutral") continue;
    const pos = m.nonCommercial;
    if (zone === "long-stretch" || zone === "short-stretch") continue; // 극단치만
    const name = en ? m.nameEn : m.nameKo;
    const pct = pos.percentile != null ? `${pos.percentile.toFixed(0)}%ile` : null;
    const at = Date.parse(m.reportDate || payload?.reportDate || "");
    out.push({
      id: `cot:${m.id}:${m.reportDate}`,
      agency: "CFTC · COT",
      source: "CFTC Commitments of Traders",
      title: en
        ? `${name} net positioning ${COT_ZONE_LABEL[zone].en}${pct ? ` (${pct})` : ""}`
        : `${name} 순포지션 ${COT_ZONE_LABEL[zone].ko}${pct ? ` (백분위 ${pct})` : ""}`,
      summary: en
        ? `Report ${m.reportDate} · weekly change ${pos.weeklyChange ?? "—"} contracts`
        : `기준일 ${m.reportDate} · 주간 순포지션 변화 ${pos.weeklyChange ?? "—"}계약`,
      url: COT_SOURCE_URL,
      at: Number.isFinite(at) ? at : null,
      kind: "cot-extreme",
      axis: "macro",
      symbols: axisSymbols("macro", COT_SYMBOLS[m.id] ?? []),
      badge: "primary",
    });
  }
  return out;
}

/** 추측·칼럼·해설 — 검증 보도에서도 뺀다 */
const NEWS_SPECULATION_RE =
  /\b(?:analysis|analysts? (?:say|warn|expect)|column|opinion|commentary|editorial|outlook|preview|what to watch|explainer|forecast|prediction)\b|전망|분석|칼럼|오피니언|사설|해설|우려|예측|관전\s?포인트/i;

/**
 * 축에 직결되는 Tier 1 검증 속보·공식 보도 — 추측·칼럼·루머·Tier 3는 제외.
 * 제목·요약이 어느 축의 낱말과 실제로 걸릴 때만 싣는다.
 */
export function osintRowsFromVerifiedNews(
  news: readonly NewsStreamItem[] | null | undefined,
  lang: LabelLanguage = "ko",
  limit = 8,
): PeacetimeOsintRow[] {
  const en = lang === "en";
  const out: PeacetimeOsintRow[] = [];
  for (const item of news ?? []) {
    const url = validHttpUrl(item.link);
    if (!url) continue;
    if (item.trustTier !== 1) continue;
    if (item.outletVetted === false) continue;
    if (
      isRumorTabloidNoise({
        title: item.title,
        titleKo: item.titleKo,
        link: item.link,
        source: item.source,
        publisher: item.publisher,
        category: item.category,
        outletVetted: item.outletVetted,
      })
    ) {
      continue;
    }
    const title = (lang === "ko" ? item.titleKo?.trim() || item.title : item.title)?.trim();
    if (!title) continue;
    const summary = (lang === "ko" ? item.bodyKo?.trim() || item.summary || "" : item.summary || "").trim();
    if (NEWS_SPECULATION_RE.test(`${title} ${summary.slice(0, 120)}`)) continue;
    const text = `${title} ${summary.slice(0, 240)}`;
    let axis: PrimaryAxis | null = null;
    for (const candidate of ["trade", "energy", "macro", "security"] as const) {
      if (AXIS_RES[candidate].test(text)) {
        axis = candidate;
        break;
      }
    }
    if (!axis) continue;
    const at = Date.parse(item.pubDate ?? "");
    out.push({
      id: `news:${item.id}`,
      agency: item.publisher || item.source || (en ? "Wire report" : "통신 보도"),
      source: item.publisher || item.source || "",
      title,
      summary,
      url,
      at: Number.isFinite(at) ? at : null,
      kind: "verified-news",
      axis,
      symbols: axisSymbols(axis),
      badge: "verified",
    });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * 평시 1차 OSINT 브리프 줄 — 1등급 공식 원문(최신순)과 UKMTO/NGA 공식 해상 경보를 합쳐
 * 최신순으로 최대 limit건. 중복 id·주소는 한 번만. (기존 호출 호환용)
 */
export function buildPeacetimeOsintBrief(input: {
  records?: readonly OfficialRecord[] | null;
  items?: readonly StackItem[] | null;
  limit?: number;
  lang?: LabelLanguage;
}): PeacetimeOsintRow[] {
  const rows: PeacetimeOsintRow[] = [];
  const seen = new Set<string>();
  const push = (row: PeacetimeOsintRow | null) => {
    if (!row) return;
    const key = `${row.url}|${row.title}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(row);
  };
  for (const record of input.records ?? []) {
    if (record.tier !== 1) continue;
    push(osintRowFromOfficialRecord(record));
  }
  for (const item of input.items ?? []) push(osintRowFromMaritimeItem(item));
  rows.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return rows.slice(0, input.limit ?? PEACETIME_OSINT_LIMIT);
}

/**
 * 6대 축 평시 풀 — 공식 1차 원문 + CFTC COT 극단치 + 축별 Tier 1 검증 보도를 합쳐 최신순으로.
 */
export function buildPrimaryBriefPool(input: {
  records?: readonly OfficialRecord[] | null;
  docs?: readonly PolledDoc[] | null;
  centralBank?: CentralBankFeedPayload | null;
  auctions?: TreasuryAuctionsPayload | null;
  cot?: CftcCotPayload | null;
  items?: readonly StackItem[] | null;
  news?: readonly NewsStreamItem[] | null;
  lang?: LabelLanguage;
  limit?: number;
}): PeacetimeOsintRow[] {
  const lang = input.lang ?? "ko";
  const rows: PeacetimeOsintRow[] = [];
  const seen = new Set<string>();
  const push = (row: PeacetimeOsintRow | null) => {
    if (!row) return;
    const key = `${row.url}|${row.title}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(row);
  };
  for (const record of input.records ?? []) {
    if (record.tier !== 1) continue;
    push(osintRowFromOfficialRecord(record));
  }
  for (const row of osintRowsFromPolledDocs(input.docs, lang)) push(row);
  for (const row of osintRowsFromCentralBank(input.centralBank)) push(row);
  for (const row of osintRowsFromTreasuryAuctions(input.auctions, lang)) push(row);
  for (const row of osintRowsFromCotExtremes(input.cot, lang)) push(row);
  for (const item of input.items ?? []) push(osintRowFromMaritimeItem(item));
  for (const row of osintRowsFromVerifiedNews(input.news, lang)) push(row);
  rows.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return rows.slice(0, input.limit ?? 60);
}

export function filterPrimaryBriefByAxis(
  rows: readonly PeacetimeOsintRow[],
  filter: PrimaryAxisFilter,
): PeacetimeOsintRow[] {
  if (filter === "all") return [...rows];
  return rows.filter((row) => (row.axis ?? "macro") === filter);
}

/** 한 줄 요약 — 제목과 사실상 같으면 반복하지 않는다 */
export function osintSummaryLine(row: PeacetimeOsintRow): string {
  const summary = row.summary.replace(/\s+/g, " ").trim();
  const title = row.title.replace(/\s+/g, " ").trim();
  if (!summary) return "";
  if (summary.toLowerCase() === title.toLowerCase()) return "";
  if (summary.length > 140) return `${summary.slice(0, 139)}…`;
  return summary;
}

export type { CotMarket };
