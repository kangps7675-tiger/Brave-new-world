/**
 * 「주목 변동 종목 + 동시간대 3종 단서 묶음」 — 핵심 기업 주식(23개사) 중 임계치를 넘은
 * 종목 옆에 같은 시간대(최근 72시간)에 확인된 자료만 나란히 붙이는 순수 데이터 정리.
 *
 * 세 갈래(전부 무료 데이터 재사용 — 추가 유료 API 0원):
 *  1. 기업 뉴스 · SEC 8-K 공시 — `stockWindowClues.buildStockWindowClues`(#1105) 재사용
 *  2. DoD / DSCA 공고 — `defenseCompanyLinks.buildDefenseAwardsForTicker`(#1123) 재사용
 *  3. 동시간대 지정학 이벤트 — `/api/news-stream` 기사 중 회사명·티커·섹터 키워드가 겹치는 것
 *
 * 지키는 것
 *  - 주가가 왜 움직였는지 단정하지 않는다. 「원인 단정 아님」은 화면 문구(`equityMoveClueDisclaimer`)로 고정.
 *  - 창 밖(72시간보다 오래된) 항목은 버린다. 남는 것이 없으면 빈 목록 — 화면은 「확인된 관련 기록 없음」.
 *  - 값은 지어내지 않는다. 원문이 준 날짜·시각·출처·링크만 옮긴다(날짜만 있으면 날짜만).
 */

import type { CompanyNewsItem } from "@/lib/companyNews";
import type { CoreCompanySector } from "@/lib/companyNewsCore";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { SecFinancialFiling } from "@/lib/secFinancials";
import {
  buildDefenseAwardsForTicker,
  defenseCompanyBasisShort,
  type DefenseFeedStatus,
} from "@/lib/defenseCompanyLinks";
import {
  STOCK_CLUE_WINDOW_HOURS,
  STOCK_CLUE_WINDOW_MS,
  buildStockWindowClues,
  clueCompanyMatchNames,
  cluePrecision,
  clueTimestamp,
  type StockClue,
} from "@/lib/stockWindowClues";
import type {
  EquityMoveClueFeedStatus,
  EquityMoveClueGroupId,
} from "@/lib/markets/equityMoveFilter";

/** 한 갈래(그룹)에 보여 주는 최대 줄 수 */
export const EQUITY_MOVE_CLUE_GROUP_LIMIT = 3;

export type EquityMoveClueItem = {
  id: string;
  badge: string;
  source: string;
  title: string;
  publishedAt: string;
  precision: "date" | "datetime";
  ts: number;
  url: string;
  detail?: string;
};

export type EquityMoveClueGroup = {
  id: EquityMoveClueGroupId;
  items: EquityMoveClueItem[];
  /** 상한 전, 72시간 창 안에 확인된 전체 건수 */
  totalInWindow: number;
  truncated: boolean;
  status: EquityMoveClueFeedStatus;
};

export type EquityMoveClueBundle = {
  ticker: string;
  sector: CoreCompanySector;
  windowHours: number;
  windowStart: string;
  groups: EquityMoveClueGroup[];
  total: number;
};

export type EquityMoveClueStatuses = {
  /** `/api/sec-financials`(8-K·6-K·Form 4 공시) */
  filings?: EquityMoveClueFeedStatus;
  /** `/api/company-news` · `/api/company-news/core`(기업 보도) */
  news?: EquityMoveClueFeedStatus;
  /** `/api/official-records?tier=1`(국방부 계약 공고 포함) */
  officialRecords?: EquityMoveClueFeedStatus;
  /** `/api/dsca-fms` */
  dsca?: EquityMoveClueFeedStatus;
  /** `/api/news-stream` */
  newsStream?: EquityMoveClueFeedStatus;
};

export type BuildEquityMoveCluesInput = {
  ticker: string;
  sector: CoreCompanySector;
  companyName?: string | null;
  lang?: LabelLanguage;
  /** `/api/sec-financials` 응답의 filings */
  filings?: readonly SecFinancialFiling[];
  /** 확인 매체 기업 뉴스 — 72시간 창 안의 최신 것만 */
  news?: readonly CompanyNewsItem[];
  /** 1등급 공식 원문 — 국방부 계약(`dod-contracts`)만 쓴다 */
  officialRecords?: readonly OfficialRecord[];
  /** `/api/dsca-fms` 응답의 items */
  dscaItems?: readonly DscaFmsItem[];
  /** `/api/news-stream` 기사(확인 매체 + 국영 매체) */
  newsStream?: readonly NewsStreamItem[];
  /** 기준 시각 (epoch ms | ISO | Date). 없으면 창을 만들 수 없어 빈 묶음이다 */
  now: number | string | Date;
  windowMs?: number;
  groupLimit?: number;
  statuses?: EquityMoveClueStatuses;
};

/* ── 섹터 키워드 — 지정학 기사에서 이 섹터에 걸리는 낱말만 ─────────── */

const SECTOR_GEOPOLITICAL_PATTERNS: Record<CoreCompanySector, readonly RegExp[]> = {
  defense: [
    /\b(defen[cs]e|military|missiles?|arms sales?|weapons?|fighter jets?|warships?|submarines?|NATO|Pentagon|DoD|DSCA|artillery|air defense|THAAD|Patriot|HIMARS|F-35|AUKUS|drone strikes?)\b/i,
    /국방|방산|군사|무기\b|미사일|전투기|함정|잠수함|방공|군수|나토|펜타곤|드론\s*공격/,
  ],
  semis: [
    /\b(semiconductors?|chips?|foundry|wafer|fabs?|EUV|lithography|export controls?|TSMC|Nvidia|Samsung Electronics|SK hynix|ASML|Intel|HBM)\b/i,
    /반도체|웨이퍼|파운드리|수출\s*통제|수출\s*규제|삼성전자|SK하이닉스|엔비디아|대만\s*해협/,
  ],
  energy: [
    /\b(crude|oil|OPEC|natural gas|LNG|pipelines?|refiner(?:y|ies)|petroleum|barrels?|Brent|WTI|Exxon|Chevron|Shell|TotalEnergies|tankers?)\b/i,
    /원유|석유|천연가스|정유|유전|송유관|감산|OPEC|에너지\s*제재|원유\s*제재/,
  ],
  shipping: [
    /\b(shipping|tankers?|containers?|freight|vessels?|cargo|Strait of Hormuz|Suez|Red Sea|Bab el-Mandeb|Panama Canal|Taiwan Strait|Malacca|chokepoints?|Houthi|piracy|blockade|ports?)\b/i,
    /해운|선박|컨테이너|운임|탱커|호르무즈|수에즈|홍해|바브엘만데브|파나마\s*운하|대만\s*해협|말라카|봉쇄|나포|화물선|항만/,
  ],
};

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 지정학 기사 한 건이 이 종목·섹터에 겹치는가.
 * 회사 이름(법인 접미사 뗀 것·별칭)이나 티커가 제목·요약에 그대로 있거나, 섹터 키워드가 걸리면 일치로 본다.
 */
export function newsMatchesEquity(
  item: Pick<NewsStreamItem, "title" | "titleKo" | "summary" | "bodyKo">,
  ticker: string,
  sector: CoreCompanySector,
  companyName?: string | null,
): boolean {
  const symbol = ticker.trim().toUpperCase();
  const text = [item.title, item.titleKo, item.summary, item.bodyKo].filter(Boolean).join(" ");
  if (!text.trim()) return false;

  const names = clueCompanyMatchNames(symbol, companyName);
  if (names.length > 0) {
    const hay = ` ${normalizeForMatch(text)} `;
    if (names.some((name) => hay.includes(` ${name} `))) return true;
  }
  // 티커는 대문자 그대로 쓴 경우만 센다 — 짧은 티커가 일반 단어에 걸리지 않게
  if (new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(symbol)}(?![A-Za-z0-9])`).test(text)) return true;
  return SECTOR_GEOPOLITICAL_PATTERNS[sector].some((re) => re.test(text));
}

/* ── 갈래별 상태 ───────────────────────────────────────────── */

/**
 * 갈래 상태 — 자료가 하나라도 있으면 ok. 없으면 피드 상태를 그대로 읽는다:
 * 하나라도 확인 중이면 loading, 하나라도 실패했으면 unavailable(0건과 미확인을 가른다), 전부 ok면 ok.
 */
function groupStatus(
  hasItems: boolean,
  states: readonly (EquityMoveClueFeedStatus | undefined)[],
): EquityMoveClueFeedStatus {
  if (hasItems) return "ok";
  const known = states.filter((state): state is EquityMoveClueFeedStatus => state != null);
  if (known.length === 0) return "ok";
  if (known.includes("loading")) return "loading";
  if (known.includes("unavailable")) return "unavailable";
  return "ok";
}

/** 창 안의 항목만 최신순 상한으로 자른다 */
function capGroup(groupId: EquityMoveClueGroupId, items: EquityMoveClueItem[], limit: number, status: EquityMoveClueFeedStatus): EquityMoveClueGroup {
  const sorted = [...items].sort((a, b) => b.ts - a.ts || a.id.localeCompare(b.id));
  const capped = sorted.slice(0, Math.max(0, limit));
  return {
    id: groupId,
    items: capped,
    totalInWindow: sorted.length,
    truncated: sorted.length > capped.length,
    status,
  };
}

function fromStockClue(clue: StockClue): EquityMoveClueItem {
  return {
    id: clue.id,
    badge: clue.badge,
    source: clue.source,
    title: clue.title,
    publishedAt: clue.publishedAt,
    precision: clue.precision,
    ts: clue.ts,
    url: clue.url,
    ...(clue.detail ? { detail: clue.detail } : {}),
  };
}

/* ── 메인 ─────────────────────────────────────────────────── */

export function buildEquityMoveClues(input: BuildEquityMoveCluesInput): EquityMoveClueBundle {
  const lang: LabelLanguage = input.lang === "en" ? "en" : "ko";
  const en = lang === "en";
  const windowMs = input.windowMs ?? STOCK_CLUE_WINDOW_MS;
  const limit = Math.max(0, input.groupLimit ?? EQUITY_MOVE_CLUE_GROUP_LIMIT);
  const nowMs =
    typeof input.now === "number" ? input.now : input.now instanceof Date ? input.now.getTime() : Date.parse(input.now);
  const symbol = input.ticker.trim().toUpperCase();
  const statuses = input.statuses ?? {};

  const emptyBundle: EquityMoveClueBundle = {
    ticker: symbol,
    sector: input.sector,
    windowHours: Math.round(windowMs / 3_600_000),
    windowStart: Number.isFinite(nowMs) ? new Date(nowMs - windowMs).toISOString() : "",
    groups: [
      capGroup("documents", [], limit, groupStatus(false, [statuses.filings, statuses.news])),
      capGroup("defense", [], limit, groupStatus(false, [statuses.officialRecords, statuses.dsca])),
      capGroup("geopolitical", [], limit, groupStatus(false, [statuses.newsStream])),
    ],
    total: 0,
  };
  if (!Number.isFinite(nowMs)) return emptyBundle;

  const cutoff = nowMs - windowMs;
  const inWindow = (ts: number) => Number.isFinite(ts) && ts >= cutoff && ts <= nowMs;

  /* 1) 기업 뉴스 · SEC 8-K 공시 — #1105 buildStockWindowClues 재사용 (공백: filings + news 만) */
  const stockClues = buildStockWindowClues({
    ticker: symbol,
    lang,
    companyName: input.companyName ?? null,
    filings: input.filings,
    policyDocs: [],
    officialRecords: [],
    news: input.news,
    now: nowMs,
    windowMs,
    maxItems: 40,
    maxNews: 40,
  });
  const documentItems = stockClues.items
    .filter((clue) => clue.kind === "filing" || clue.kind === "insider" || clue.kind === "news")
    .map(fromStockClue);
  const documentsStatus = groupStatus(documentItems.length > 0, [statuses.filings, statuses.news]);

  /* 2) DoD / DSCA 공고 — #1123 buildDefenseAwardsForTicker 재사용 후 같은 72시간 창으로 자른다 */
  const toFeedStatus = (status: EquityMoveClueFeedStatus | undefined): DefenseFeedStatus | undefined =>
    status == null ? undefined : status === "loading" ? "loading" : status === "ok" ? "ok" : "unavailable";
  const awards = buildDefenseAwardsForTicker({
    ticker: symbol,
    companyName: input.companyName ?? null,
    officialRecords: input.officialRecords,
    dscaItems: input.dscaItems,
    officialRecordsStatus: toFeedStatus(statuses.officialRecords),
    dscaStatus: toFeedStatus(statuses.dsca),
  });
  const defenseItems: EquityMoveClueItem[] = [];
  for (const item of [...awards.contracts, ...awards.dsca]) {
    const ts = clueTimestamp(item.date);
    if (!inWindow(ts)) continue;
    defenseItems.push({
      id: `${item.kind}:${item.id}`,
      badge: item.kind === "dod-contracts" ? (en ? "DoD contract" : "국방부 계약") : "DSCA",
      source: item.kind === "dod-contracts" ? "U.S. DoD Contracts" : "DSCA",
      title: item.title,
      publishedAt: item.date,
      precision: cluePrecision(item.date),
      ts,
      url: item.url ?? "",
      detail: defenseCompanyBasisShort(item.basis, en),
    });
  }
  const defenseStatus = groupStatus(defenseItems.length > 0, [statuses.officialRecords, statuses.dsca]);

  /* 3) 동시간대 지정학 이벤트 — /api/news-stream 중 회사명·티커·섹터 키워드가 겹치는 기사 */
  const geoItems: EquityMoveClueItem[] = [];
  const seenGeo = new Set<string>();
  for (const item of input.newsStream ?? []) {
    const publishedAt = item.pubDate ?? "";
    const ts = clueTimestamp(publishedAt);
    if (!inWindow(ts)) continue;
    if (!item.title) continue;
    if (!newsMatchesEquity(item, symbol, input.sector, input.companyName)) continue;
    const key = (item.link || item.id || item.title).trim().toLowerCase();
    if (!key || seenGeo.has(key)) continue;
    seenGeo.add(key);
    geoItems.push({
      id: `geo:${item.id || key}`,
      badge: en ? "Geopolitics" : "지정학",
      source: item.source || (en ? "Public RSS" : "공개 RSS"),
      title: en ? item.title : (item.titleKo?.trim() || item.title),
      publishedAt,
      precision: cluePrecision(publishedAt),
      ts,
      url: item.link || "",
    });
  }
  const geoStatus = groupStatus(geoItems.length > 0, [statuses.newsStream]);

  const groups = [
    capGroup("documents", documentItems, limit, documentsStatus),
    capGroup("defense", defenseItems, limit, defenseStatus),
    capGroup("geopolitical", geoItems, limit, geoStatus),
  ];
  return {
    ...emptyBundle,
    groups,
    total: groups.reduce((sum, group) => sum + group.items.length, 0),
  };
}

export { STOCK_CLUE_WINDOW_HOURS };
