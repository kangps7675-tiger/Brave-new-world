/**
 * 미국 재무부 국채 입찰 결과 — 2년·5년·10년·30년 Note/Bond.
 *
 * U.S. Treasury Fiscal Data 의 Treasury Securities Auctions Data(키 없음, 공개)를 읽는다.
 *  - `auctions_query?filter=security_type:in:(Note,Bond),bid_to_cover_ratio:gt:0,
 *    floating_rate:eq:No,inflation_index_security:eq:No&sort=-auction_date&page[size]=60`
 *  - 결과가 실린 입찰만(`bid_to_cover_ratio > 0`) 최신순으로 받는다.
 *  - 변동금리채(FRN)와 물가연동채(TIPS)는 뺀다. 재발행은 `original_security_term` 으로
 *    원래 만기(2Y·5Y·10Y·30Y)에 묶는다(예: `9-Year 10-Month` → 10-Year).
 *
 * 계산하는 값:
 *  - `bidToCover` = `bid_to_cover_ratio`
 *  - `highYieldPct` = `high_yield`
 *  - `indirectPct`·`directPct`·`dealerPct` = 각 낙찰액 / `total_accepted`
 *  - 직전 입찰 대비 응찰배율 변화
 *
 * 꼬리(tail = 고수익률 − when-issued 수익률)는 만들지 않는다. Fiscal Data 에는 when-issued
 * 수익률이 없어 `tailBps` 는 항상 null 이고, 약세 판정은 응찰배율 2.35 미만만 본다
 * (꼬리가 1.5bp 를 넘으면 약세 — 다만 이 원천에서 꼬리를 낼 수 없어 쓰지 않는다).
 */

export const TREASURY_AUCTIONS_SOURCE_URL =
  "https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/";
export const TREASURY_AUCTIONS_API_BASE =
  "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/auctions_query";

export const WEAK_BID_TO_COVER = 2.35;
export const WEAK_TAIL_BPS = 1.5;

export const TREASURY_TERM_IDS = ["2Y", "5Y", "10Y", "30Y"] as const;
export type TreasuryTermId = (typeof TREASURY_TERM_IDS)[number];

const TERM_MONTHS: Record<TreasuryTermId, number> = { "2Y": 24, "5Y": 60, "10Y": 120, "30Y": 360 };
/** 재발행 만기 표기(1-Year 10-Month 등)를 원래 만기로 묶을 때 허용하는 오차(개월) */
const TERM_MATCH_TOLERANCE_MONTHS = 3;

const AUCTION_FIELDS = [
  "auction_date",
  "issue_date",
  "security_type",
  "security_term",
  "original_security_term",
  "cusip",
  "high_yield",
  "bid_to_cover_ratio",
  "offering_amt",
  "total_accepted",
  "total_tendered",
  "primary_dealer_accepted",
  "indirect_bidder_accepted",
  "direct_bidder_accepted",
  "reopening",
  "floating_rate",
  "inflation_index_security",
  "pdf_filenm_comp_results",
].join(",");

const AUCTION_FILTER =
  "security_type:in:(Note,Bond),bid_to_cover_ratio:gt:0,floating_rate:eq:No,inflation_index_security:eq:No";

export function treasuryAuctionsApiUrl(pageSize = 60): string {
  const params = new URLSearchParams({
    filter: AUCTION_FILTER,
    sort: "-auction_date",
    "page[size]": String(pageSize),
    fields: AUCTION_FIELDS,
  });
  return `${TREASURY_AUCTIONS_API_BASE}?${params.toString()}`;
}

export type TreasuryWeakReason = "bid-to-cover" | "tail";

export type TreasuryAuction = {
  termId: TreasuryTermId;
  securityType: string;
  /** 원문 만기 표기 — 예: "9-Year 10-Month" */
  securityTermRaw: string;
  auctionDate: string;
  issueDate: string | null;
  cusip: string | null;
  reopening: boolean;
  highYieldPct: number | null;
  bidToCover: number | null;
  offeringBn: number | null;
  totalAcceptedBn: number | null;
  /** 간접 낙찰 비중 (%) = indirect_bidder_accepted / total_accepted */
  indirectPct: number | null;
  /** 직접 낙찰 비중 (%) */
  directPct: number | null;
  /** 프라이머리 딜러 낙찰 비중 (%) */
  dealerPct: number | null;
  /** 고수익률 − when-issued 수익률(bp). Fiscal Data에 when-issued 수익률이 없어 항상 null */
  tailBps: number | null;
  weakDemand: boolean;
  weakReasons: TreasuryWeakReason[];
  previousAuctionDate: string | null;
  previousBidToCover: number | null;
  bidToCoverChange: number | null;
  sourceUrl: string;
};

export type TreasuryAuctionsPayload = {
  ok: boolean;
  available: boolean;
  fetchedAt: string;
  auctions: TreasuryAuction[];
  /** 이번에 결과를 찾지 못한 만기 */
  missingTerms: TreasuryTermId[];
  weakCount: number;
  thresholds: { weakBidToCover: number; weakTailBps: number };
  notes: string[];
  error?: string;
};

export type TreasuryAuctionRow = {
  auctionDate: string;
  issueDate: string | null;
  securityType: string;
  securityTerm: string;
  originalTerm: string | null;
  termId: TreasuryTermId;
  cusip: string | null;
  highYieldPct: number | null;
  bidToCover: number;
  offeringUsd: number | null;
  totalAcceptedUsd: number | null;
  indirectAcceptedUsd: number | null;
  directAcceptedUsd: number | null;
  dealerAcceptedUsd: number | null;
  reopening: boolean;
};

export function parseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\$/g, "").replace(/,/g, "");
  if (!text || text.toLowerCase() === "null" || text.toUpperCase() === "N/A") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function isoDateOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match ? match[1]! : null;
}

/**
 * 만기 표기 → 2Y·5Y·10Y·30Y. `original_security_term`("10-Year")을 먼저 보고,
 * 없으면 `security_term`("9-Year 10-Month")의 연·월을 합쳐 가까운 만기에 3개월 안으로 묶는다.
 * 3년·7년·20년처럼 대상이 아닌 만기는 null.
 */
export function termIdOf(originalTerm: string | null, securityTerm: string | null): TreasuryTermId | null {
  for (const raw of [originalTerm, securityTerm]) {
    if (!raw) continue;
    const match = /^\s*(\d+)\s*-?\s*Year(?:\s+(\d+)\s*-?\s*Month)?/i.exec(raw);
    if (!match) continue;
    const years = Number(match[1]);
    const months = match[2] ? Number(match[2]) : 0;
    if (!Number.isFinite(years) || !Number.isFinite(months)) continue;
    const total = years * 12 + months;
    let best: TreasuryTermId | null = null;
    let bestGap = Infinity;
    for (const id of TREASURY_TERM_IDS) {
      const gap = Math.abs(total - TERM_MONTHS[id]);
      if (gap <= TERM_MATCH_TOLERANCE_MONTHS && gap < bestGap) {
        best = id;
        bestGap = gap;
      }
    }
    if (best) return best;
  }
  return null;
}

/** Fiscal Data `auctions_query` 응답 → 대상 만기의 완료된 명목 국채 입찰 행(최신순) */
export function parseTreasuryAuctionRows(payload: unknown): TreasuryAuctionRow[] {
  const rawRows =
    payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown }).data)
      ? ((payload as { data: unknown[] }).data ?? [])
      : [];

  const rows: TreasuryAuctionRow[] = [];
  for (const raw of rawRows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const securityType = typeof row.security_type === "string" ? row.security_type : "";
    if (securityType !== "Note" && securityType !== "Bond") continue;
    // 변동금리채(FRN)·물가연동채(TIPS)는 쿠폰 국채 입찰과 성격이 달라 뺀다
    if (typeof row.floating_rate === "string" && row.floating_rate.toLowerCase() === "yes") continue;
    if (typeof row.inflation_index_security === "string" && row.inflation_index_security.toLowerCase() === "yes") {
      continue;
    }
    const auctionDate = isoDateOf(row.auction_date);
    const bidToCover = parseNumber(row.bid_to_cover_ratio);
    if (!auctionDate || bidToCover == null) continue;
    const securityTerm = typeof row.security_term === "string" ? row.security_term.trim() : "";
    const originalTerm =
      typeof row.original_security_term === "string" ? row.original_security_term.trim() : null;
    const termId = termIdOf(originalTerm, securityTerm);
    if (!termId) continue;

    rows.push({
      auctionDate,
      issueDate: isoDateOf(row.issue_date),
      securityType,
      securityTerm,
      originalTerm,
      termId,
      cusip: typeof row.cusip === "string" && row.cusip.trim() !== "" ? row.cusip.trim() : null,
      highYieldPct: parseNumber(row.high_yield),
      bidToCover,
      offeringUsd: parseNumber(row.offering_amt),
      totalAcceptedUsd: parseNumber(row.total_accepted),
      indirectAcceptedUsd: parseNumber(row.indirect_bidder_accepted),
      directAcceptedUsd: parseNumber(row.direct_bidder_accepted),
      dealerAcceptedUsd: parseNumber(row.primary_dealer_accepted),
      reopening: typeof row.reopening === "string" && row.reopening.toLowerCase() === "yes",
    });
  }

  return rows.sort((a, b) => b.auctionDate.localeCompare(a.auctionDate));
}

function sharePct(accepted: number | null, total: number | null): number | null {
  if (accepted == null || total == null || total <= 0) return null;
  return round((accepted / total) * 100, 1);
}

function bnOrNull(usd: number | null): number | null {
  return usd == null ? null : round(usd / 1_000_000_000, 1);
}

export function buildTreasuryAuction(row: TreasuryAuctionRow, previous: TreasuryAuctionRow | null): TreasuryAuction {
  const weakReasons: TreasuryWeakReason[] = [];
  if (row.bidToCover < WEAK_BID_TO_COVER) weakReasons.push("bid-to-cover");
  // tailBps 는 이 원천에 when-issued 수익률이 없어 계산하지 않는다(null). 그래서 "tail" 사유는 붙지 않는다.

  const bidToCoverChange = previous ? round(row.bidToCover - previous.bidToCover, 2) : null;

  return {
    termId: row.termId,
    securityType: row.securityType,
    securityTermRaw: row.securityTerm,
    auctionDate: row.auctionDate,
    issueDate: row.issueDate,
    cusip: row.cusip,
    reopening: row.reopening,
    highYieldPct: row.highYieldPct,
    bidToCover: round(row.bidToCover, 2),
    offeringBn: bnOrNull(row.offeringUsd),
    totalAcceptedBn: bnOrNull(row.totalAcceptedUsd),
    indirectPct: sharePct(row.indirectAcceptedUsd, row.totalAcceptedUsd),
    directPct: sharePct(row.directAcceptedUsd, row.totalAcceptedUsd),
    dealerPct: sharePct(row.dealerAcceptedUsd, row.totalAcceptedUsd),
    tailBps: null,
    weakDemand: weakReasons.length > 0,
    weakReasons,
    previousAuctionDate: previous?.auctionDate ?? null,
    previousBidToCover: previous ? round(previous.bidToCover, 2) : null,
    bidToCoverChange,
    sourceUrl: TREASURY_AUCTIONS_SOURCE_URL,
  };
}

/** 만기별 가장 최근 입찰 하나와 그 직전 입찰을 묶는다. 결과는 2Y·5Y·10Y·30Y 순. */
export function buildTreasuryAuctions(rows: readonly TreasuryAuctionRow[]): {
  auctions: TreasuryAuction[];
  missingTerms: TreasuryTermId[];
} {
  const byTerm = new Map<TreasuryTermId, TreasuryAuctionRow[]>();
  for (const row of rows) {
    const list = byTerm.get(row.termId) ?? [];
    list.push(row);
    byTerm.set(row.termId, list);
  }

  const auctions: TreasuryAuction[] = [];
  const missingTerms: TreasuryTermId[] = [];
  for (const termId of TREASURY_TERM_IDS) {
    const list = (byTerm.get(termId) ?? []).sort((a, b) => b.auctionDate.localeCompare(a.auctionDate));
    const latest = list[0];
    if (!latest) {
      missingTerms.push(termId);
      continue;
    }
    auctions.push(buildTreasuryAuction(latest, list[1] ?? null));
  }
  return { auctions, missingTerms };
}

export function emptyTreasuryAuctionsPayload(error: string): TreasuryAuctionsPayload {
  return {
    ok: false,
    available: false,
    fetchedAt: new Date().toISOString(),
    auctions: [],
    missingTerms: [...TREASURY_TERM_IDS],
    weakCount: 0,
    thresholds: { weakBidToCover: WEAK_BID_TO_COVER, weakTailBps: WEAK_TAIL_BPS },
    notes: [],
    error,
  };
}

const FETCH_TIMEOUT_MS = 12_000;
const USER_AGENT = "CrossCheckGlobe/1.0 treasury-auctions (fiscaldata.treasury.gov)";

export type LoadTreasuryAuctionsOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

export async function loadTreasuryAuctions(
  options: LoadTreasuryAuctionsOptions = {},
): Promise<TreasuryAuctionsPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const url = treasuryAuctionsApiUrl();

  const res = await fetchImpl(url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`upstream_http_${res.status}`);
  const json = (await res.json()) as unknown;

  const rows = parseTreasuryAuctionRows(json);
  const { auctions, missingTerms } = buildTreasuryAuctions(rows);
  const ok = auctions.length > 0;

  const notes = [
    "U.S. Treasury Fiscal Data — Treasury Securities Auctions Data (auctions_query). Keyless, public domain.",
    "Latest completed nominal coupon auction per term (2Y, 5Y, 10Y, 30Y). FRNs and TIPS excluded; reopenings grouped by original term.",
    "Bid-to-cover = bid_to_cover_ratio. Bidder shares = accepted / total accepted.",
    "Tail (high yield minus when-issued yield) is not in Fiscal Data; when-issued yield is not published there, so tailBps is null.",
    "Weak demand flag: bid-to-cover < 2.35, or tail > 1.5bp (tail unavailable in this source, so bid-to-cover only).",
  ];

  return {
    ok,
    available: ok,
    fetchedAt: new Date().toISOString(),
    auctions,
    missingTerms,
    weakCount: auctions.filter((a) => a.weakDemand).length,
    thresholds: { weakBidToCover: WEAK_BID_TO_COVER, weakTailBps: WEAK_TAIL_BPS },
    notes,
    ...(ok ? {} : { error: "no completed 2Y/5Y/10Y/30Y auctions in source" }),
  };
}
