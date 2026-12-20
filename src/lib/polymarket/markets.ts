import type { NewsTheater } from "@/lib/news/types";
import { seedSparkPoints } from "@/lib/polymarket/liveBatch";
import { classifyTopic, isEvidenceMatch, resolveMarketKeywords } from "@/lib/polymarket/keywords";
import type {
  PolymarketListPayload,
  PolymarketMarket,
  PolymarketTopic,
} from "@/lib/polymarket/types";

/**
 * Polymarket gamma API(events) 응답을 우리 목록 모양으로 바꾼다.
 *
 * 사건(event) 하나에 마켓이 수십 개 달린다. 대부분은 이미 끝났거나 0%/100%에 붙어
 * 더 움직이지 않는다. 화면에는 사건마다 지금 살아 움직이는 마켓 하나만 올린다.
 */

export type GammaMarket = {
  id?: string;
  question?: string;
  /** 여러 결과가 한 사건에 묶인 마켓의 결과 이름("25 bps increase", "No change", "0.2%" …) */
  groupItemTitle?: string;
  slug?: string;
  description?: string;
  endDate?: string;
  endDateIso?: string;
  startDate?: string;
  outcomes?: string;
  outcomePrices?: string;
  clobTokenIds?: string;
  /** 온체인 컨디션 id — 큰손 체결 조회(`data-api /v2/trades?condition=`)에 쓴다 */
  conditionId?: string;
  closed?: boolean;
  active?: boolean;
  acceptingOrders?: boolean;
  oneDayPriceChange?: number | null;
  oneHourPriceChange?: number | null;
  oneWeekPriceChange?: number | null;
  oneMonthPriceChange?: number | null;
  volume24hr?: number | null;
  volumeNum?: number | null;
  liquidityNum?: number | null;
  lastTradePrice?: number | null;
};

export type GammaEvent = {
  id?: string;
  title?: string;
  slug?: string;
  description?: string;
  endDate?: string;
  volume24hr?: number | null;
  liquidity?: number | null;
  closed?: boolean;
  active?: boolean;
  markets?: GammaMarket[];
  tags?: Array<{ label?: string; slug?: string }>;
};

function parseJsonArray(raw: string | undefined): unknown[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function num(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

/** Yes 쪽 가격(0~1). Yes가 첫 칸이 아닌 마켓도 있어 이름으로 찾는다. */
export function yesPriceOf(market: GammaMarket): number | null {
  const outcomes = parseJsonArray(market.outcomes).map((o) => String(o).trim().toLowerCase());
  const prices = parseJsonArray(market.outcomePrices).map((p) => Number(p));
  const at = outcomes.findIndex((o) => o === "yes");
  const price = prices[at >= 0 ? at : 0];
  if (typeof price !== "number" || !Number.isFinite(price)) return null;
  // 소수점 넷째 자리에서 잘리는 마켓이 있어 0~1 범위만 확인한다
  return price >= 0 && price <= 1 ? price : null;
}

function tokenAt(market: GammaMarket, want: "yes" | "no"): string | null {
  const outcomes = parseJsonArray(market.outcomes).map((o) => String(o).trim().toLowerCase());
  const tokens = parseJsonArray(market.clobTokenIds).map((t) => String(t));
  const at = outcomes.findIndex((o) => o === want);
  const index = at >= 0 ? at : want === "yes" ? 0 : 1;
  const token = tokens[index];
  return token && /^\d{20,}$/.test(token) ? token : null;
}

/** 시계열 조회에 쓰는 Yes 토큰. outcomes에서 Yes 칸과 같은 자리의 토큰이다. */
export function yesTokenIdOf(market: GammaMarket): string | null {
  return tokenAt(market, "yes");
}

/** No 쪽 토큰. 포지션 보유자 코멘트에서 어느 쪽에 걸었는지 가릴 때 쓴다. */
export function noTokenIdOf(market: GammaMarket): string | null {
  return tokenAt(market, "no");
}

/** 0%/100%에 붙어 더 움직이지 않는 마켓 */
export function isPinnedPrice(price: number | null): boolean {
  return price != null && (price <= 0.02 || price >= 0.98);
}

function marketEndDate(market: GammaMarket): string | null {
  const raw = market.endDateIso?.trim() || market.endDate?.trim();
  if (!raw) return null;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
}

/** 마감 표시 상태 — 날짜가 지났는데 아직 정산 전인 마켓을 「D-0」으로 보이지 않게 한다 */
export function closeState(endDate: string | null, now: number): "none" | "passed" | "today" | "open" {
  if (!endDate) return "none";
  const ts = Date.parse(endDate);
  if (!Number.isFinite(ts)) return "none";
  if (ts < now) return "passed";
  if (ts - now <= 86_400_000) return "today";
  return "open";
}

export function daysUntil(iso: string | null, now: number): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, Math.ceil((ts - now) / 86_400_000));
}

/**
 * 사건 하나에서 대표 마켓을 고른다.
 *
 * 1) 끝나지 않았고 2~98% 사이에서 움직이는 마켓만 남긴다.
 * 2) 그중 24시간 거래대금이 가장 큰 것. 거래대금이 없으면 50%에 가까운 것.
 * 3) 남는 게 없으면 null — 사건째로 뺀다.
 */
export function pickRepresentativeMarket(event: GammaEvent): { market: GammaMarket; price: number } | null {
  const live = (event.markets ?? [])
    .map((m) => ({ market: m, price: yesPriceOf(m) }))
    .filter(
      (row): row is { market: GammaMarket; price: number } =>
        row.price != null &&
        row.market.closed !== true &&
        row.market.active !== false &&
        !isPinnedPrice(row.price),
    );
  if (live.length === 0) return null;

  live.sort((a, b) => {
    const aVol = num(a.market.volume24hr) ?? num(a.market.volumeNum) ?? 0;
    const bVol = num(b.market.volume24hr) ?? num(b.market.volumeNum) ?? 0;
    if (bVol !== aVol) return bVol - aVol;
    // 거래가 없으면 50%에 가까운 쪽이 지금 판단이 갈리는 질문이다
    return Math.abs(a.price - 0.5) - Math.abs(b.price - 0.5);
  });
  return live[0]!;
}

export function eventUrl(event: GammaEvent): string {
  const slug = event.slug?.trim();
  return slug ? `https://polymarket.com/event/${slug}` : "https://polymarket.com/markets";
}

/** 화면에 사건·마켓 주소를 만들 때 쓰는 마켓 slug */
export function marketUrl(slug: string | null | undefined): string | null {
  const clean = slug?.trim();
  return clean ? `https://polymarket.com/market/${clean}` : null;
}

export type GammaMarketLookup = {
  id: string;
  question: string | null;
  /** Yes 마지막 가격(0~1). 가격 칸이 없으면 null */
  probability: number | null;
  endDate: string | null;
  conditionId: string | null;
};

const GAMMA_MARKET_URL = "https://gamma-api.polymarket.com/markets";
const GAMMA_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";

/**
 * Gamma에서 마켓 하나를 다시 읽는다 — 화면이 `p`(확률)를 빠뜨리고 근거를 청해도
 * 결론에 «0%»를 적지 않도록 서버가 직접 확인하는 길이다. 실패하면 null.
 */
export async function fetchGammaMarketById(
  id: string,
  options: { timeoutMs?: number } = {},
): Promise<GammaMarketLookup | null> {
  const trimmed = id.trim();
  if (!/^\d{1,20}$/.test(trimmed)) return null;
  try {
    const res = await fetch(`${GAMMA_MARKET_URL}/${trimmed}`, {
      headers: { "User-Agent": GAMMA_UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? 6_000),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    const row = Array.isArray(json) ? json[0] : json;
    if (!row || typeof row !== "object") return null;
    const market = row as GammaMarket;
    return {
      id: String(market.id ?? trimmed),
      question: market.question?.trim() || null,
      probability: yesPriceOf(market),
      endDate: marketEndDate(market),
      conditionId: /^0x[0-9a-fA-F]{64}$/.test(market.conditionId ?? "") ? market.conditionId! : null,
    };
  } catch {
    return null;
  }
}

function cleanText(raw: string | undefined, limit: number): string | null {
  if (!raw) return null;
  const text = raw
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

export type EvidenceCounter = (
  market: {
    keywordIds: string[];
    subjectIds: string[];
    /** 질문에 실제로 나온 주체 */
    entityIds: string[];
    theater: NewsTheater | null;
    question: string;
    topic: PolymarketTopic;
  },
) => { news: number; official: number } | null;

/** gamma 사건 목록 → 화면 목록. 근거 건수는 넘겨받은 함수로 센다(자료가 없으면 null). */
export function buildMarketList(options: {
  events: GammaEvent[];
  now: number;
  limit: number;
  topic: PolymarketTopic | "all";
  countEvidence?: EvidenceCounter;
}): PolymarketMarket[] {
  const out: PolymarketMarket[] = [];
  for (const event of options.events) {
    if (event.closed === true || event.active === false) continue;
    const picked = pickRepresentativeMarket(event);
    if (!picked) continue;
    const tokenId = yesTokenIdOf(picked.market);
    if (!tokenId) continue;

    const tags = (event.tags ?? []).map((t) => t.label ?? t.slug ?? "").filter(Boolean).join(" ");
    const kw = resolveMarketKeywords([picked.market.question, event.title, tags]);
    const topic = classifyTopic([picked.market.question, event.title, tags]);
    const price = picked.price;
    const endDate = marketEndDate(picked.market) ?? (event.endDate ? new Date(event.endDate).toISOString() : null);

    const evidence =
      options.countEvidence?.({
        keywordIds: kw.ids,
        subjectIds: kw.subjectIds,
        entityIds: kw.questionSubjectIds,
        theater: kw.theater,
        question: picked.market.question?.trim() || event.title || "",
        topic,
      }) ?? null;

    out.push({
      id: String(picked.market.id ?? ""),
      eventId: String(event.id ?? ""),
      eventSlug: event.slug ?? "",
      eventTitle: event.title ?? "",
      question: picked.market.question?.trim() || event.title || "",
      tags,
      topic,
      probability: price,
      change24h: num(picked.market.oneDayPriceChange),
      change1w: num(picked.market.oneWeekPriceChange),
      volume24h: num(picked.market.volume24hr) ?? num(event.volume24hr),
      liquidity: num(picked.market.liquidityNum) ?? num(event.liquidity),
      endDate,
      daysToClose: daysUntil(endDate, options.now),
      tokenId,
      noTokenId: noTokenIdOf(picked.market),
      conditionId: /^0x[0-9a-fA-F]{64}$/.test(picked.market.conditionId ?? "") ? picked.market.conditionId! : null,
      url: eventUrl(event),
      focus: kw.focus,
      theater: kw.theater,
      keywordIds: kw.ids,
      subjects: kw.subjects,
      evidence: evidence
        ? { news: evidence.news, official: evidence.official, total: evidence.news + evidence.official }
        : null,
      resolution: cleanText(picked.market.description, 320),
      // 미니 그래프 기준선 — 1주·1일·1시간 변동에서 가격을 거꾸로 되짚는다.
      // 변동 값이 없으면 지금 확률 한 점만 가고, 화면이 실시간 값을 뒤에 잇는다.
      spark: seedSparkPoints({
        price,
        oneHourChange: num(picked.market.oneHourPriceChange),
        oneDayChange: num(picked.market.oneDayPriceChange),
        oneWeekChange: num(picked.market.oneWeekPriceChange),
      }),
    });
  }

  const filtered = options.topic === "all" ? out : out.filter((m) => m.topic === options.topic);
  // 24시간 거래대금이 큰 순서. 값이 없는 마켓은 뒤로 보낸다.
  filtered.sort((a, b) => (b.volume24h ?? -1) - (a.volume24h ?? -1));
  return filtered.slice(0, options.limit);
}

export function countByTopic(markets: PolymarketMarket[]): Record<PolymarketTopic, number> {
  const counts: Record<PolymarketTopic, number> = { maritime: 0, conflict: 0, leadership: 0, other: 0 };
  for (const m of markets) counts[m.topic] += 1;
  return counts;
}

/** gamma 응답 목록을 사건 id 기준으로 합친다. 태그를 여러 번 불러도 같은 사건은 한 번만. */
export function mergeEvents(batches: Array<GammaEvent[] | null>): GammaEvent[] {
  const byId = new Map<string, GammaEvent>();
  for (const batch of batches) {
    for (const event of batch ?? []) {
      const id = String(event.id ?? "");
      if (!id || event.closed === true) continue;
      const prev = byId.get(id);
      // 같은 사건이 두 번 오면 24시간 거래대금이 큰 쪽을 남긴다
      if (!prev || (num(event.volume24hr) ?? 0) > (num(prev.volume24hr) ?? 0)) byId.set(id, event);
    }
  }
  return Array.from(byId.values()).sort((a, b) => (num(b.volume24hr) ?? 0) - (num(a.volume24hr) ?? 0));
}

export function buildListPayload(options: {
  events: GammaEvent[];
  now: number;
  limit: number;
  topic: PolymarketTopic | "all";
  source: PolymarketListPayload["source"];
  countEvidence?: EvidenceCounter;
  notes?: string[];
  error?: string;
  /** 실제 상류 수집 시각 — 없으면 now로 대체(기존 테스트·호출 호환) */
  fetchedAt?: string | null;
}): PolymarketListPayload {
  const markets = buildMarketList({
    events: options.events,
    now: options.now,
    limit: options.limit,
    topic: options.topic,
    countEvidence: options.countEvidence,
  });
  const all = buildMarketList({
    events: options.events,
    now: options.now,
    limit: Number.MAX_SAFE_INTEGER,
    topic: "all",
    countEvidence: undefined,
  });
  return {
    ok: markets.length > 0,
    fetchedAt: options.fetchedAt ?? new Date(options.now).toISOString(),
    source: options.source,
    markets,
    counts: {
      events: options.events.length,
      liveMarkets: all.length,
      shown: markets.length,
      byTopic: countByTopic(all),
    },
    notes: options.notes ?? [],
    error: options.error,
  };
}

/** 목록에 올릴 만한지 — 근거 매칭 단위 테스트와 화면에서 같이 쓴다. */
export function matchesMarketText(
  text: string,
  market: { keywordIds: string[]; subjectIds: string[] },
): boolean {
  return isEvidenceMatch(text, { ids: market.keywordIds, subjectIds: market.subjectIds }).ok;
}

/**
 * 첫 진입에 크게 열어 줄 대표 마켓. 거래대금이 크고 24시간 변동이 큰 쪽을 고른다.
 * 근거가 붙은 마켓에 약간의 가점을 준다 — 빈 카드만 늘어놓지 않으려는 것.
 * 마감일이 지난 마켓은 뺀다. 남는 게 없으면 null이다.
 */
export function pickHeadlineMarket(markets: PolymarketMarket[], now: number = Date.now()): PolymarketMarket | null {
  let best: { market: PolymarketMarket; score: number } | null = null;
  for (const market of markets) {
    // 마감일이 지났는데 아직 정산 전인 질문은 대표로 세우지 않는다(목록에는 남는다)
    if (closeState(market.endDate, now) === "passed") continue;
    const volume = market.volume24h ?? 0;
    const move = Math.abs(market.change24h ?? 0);
    const evidence = market.evidence?.total ?? 0;
    const score = Math.log10(1 + volume) * (1 + move * 4) + Math.min(3, evidence) * 0.4;
    if (!best || score > best.score) best = { market, score };
  }
  return best?.market ?? null;
}
