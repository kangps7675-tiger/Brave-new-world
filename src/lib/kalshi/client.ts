import { getCached, setCached } from "@/lib/apiCache";
import { isRelevantKalshiEvent } from "@/lib/kalshi/filter";
import type { KalshiV2Event } from "@/lib/kalshi/parse";

/**
 * Kalshi에서 지정학·거시 사건을 받아 둔다. API 키는 필요 없다.
 *
 * 두 길을 쓴다.
 * - **무엇을 볼지**: 공개 목록(`/v1/search/series?category=`)에서 갈래별로 거래가 많은
 *   사건을 훑는다. 열린 사건이 8천 개가 넘고 24시간 거래대금 순으로 정렬해 주지 않아서,
 *   v2만으로는 필요한 사건을 찾으려면 수십 번을 넘겨야 한다(요청 한도가 12회 남짓이다).
 * - **숫자**: 고른 사건의 마켓은 v2 `/events?tickers=…&with_nested_markets=true`로 다시
 *   받아 호가·거래량·마감을 읽는다. 화면에 적히는 숫자는 전부 이 응답에서만 나온다.
 *
 * 10분 캐시를 두고, 실패하면 마지막으로 받아 둔 목록을 stale로 내보낸다. Kalshi가 죽어도
 * Polymarket 목록은 그대로 뜬다 — 이 모듈은 Polymarket 쪽 코드를 건드리지 않는다.
 */

const KALSHI_BASE = "https://api.elections.kalshi.com";
const KALSHI_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TTL_MS = 10 * 60_000;
const CACHE_KEY = "kalshi:events:v2";

type CachedKalshiEvents = { events: KalshiV2Event[]; fetchedAt: string };

/** 갈래별로 몇 쪽까지 볼지. Politics는 사건이 많아 두 쪽까지 본다 */
const DISCOVERY_CATEGORIES: ReadonlyArray<{ category: string; pages: number }> = [
  { category: "Politics", pages: 2 },
  { category: "Economics", pages: 1 },
  { category: "Financials", pages: 1 },
  { category: "World", pages: 1 },
];

/** v2에 한 번에 물어볼 사건 수. 40개를 넘기면 URL이 길어지고 응답도 무거워진다 */
const EVENT_BATCH = 40;
/** 사건을 몇 개까지 볼지 — 화면에는 20줄 남짓만 올라간다 */
const MAX_EVENTS = 30;

type BrowseRow = {
  event_ticker?: string;
  series_ticker?: string;
  event_title?: string;
  event_subtitle?: string;
  category?: string;
  recent_volume?: number | null;
};

type BrowsePage = {
  current_page?: BrowseRow[];
  next_cursor?: string | null;
};

async function fetchBrowsePage(category: string, cursor: string | null): Promise<{ rows: BrowseRow[]; next: string | null }> {
  const params = new URLSearchParams({ query: "", category, limit: "50" });
  if (cursor) params.set("cursor", cursor);
  try {
    const res = await fetch(`${KALSHI_BASE}/v1/search/series?${params.toString()}`, {
      headers: { "User-Agent": KALSHI_UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return { rows: [], next: null };
    const json = (await res.json()) as BrowsePage;
    return {
      rows: Array.isArray(json.current_page) ? json.current_page : [],
      next: typeof json.next_cursor === "string" && json.next_cursor ? json.next_cursor : null,
    };
  } catch {
    return { rows: [], next: null };
  }
}

/** 갈래별 사건 목록 — 실패한 갈래는 조용히 빼고 나머지로 간다 */
async function loadBrowseRows(): Promise<BrowseRow[]> {
  const out: BrowseRow[] = [];
  for (const { category, pages } of DISCOVERY_CATEGORIES) {
    let cursor: string | null = null;
    for (let page = 0; page < pages; page += 1) {
      const { rows, next } = await fetchBrowsePage(category, cursor);
      if (rows.length === 0) break;
      out.push(...rows);
      if (!next) break;
      cursor = next;
    }
  }
  return out;
}

/**
 * 목록에 올릴 사건 고르기 — 갈래·사건 코드로 걷어낸 뒤 24시간 거래대금 순.
 * 거래대금을 모르는 사건은 뒤로 보낸다.
 */
export function selectEventTickers(rows: BrowseRow[], max = MAX_EVENTS): string[] {
  const seen = new Set<string>();
  const picked: Array<{ ticker: string; volume: number }> = [];
  for (const row of rows) {
    const ticker = (row.event_ticker ?? "").trim();
    if (!ticker || seen.has(ticker)) continue;
    const text = `${row.event_title ?? ""} ${row.event_subtitle ?? ""}`;
    if (!isRelevantKalshiEvent(text, { category: row.category, eventTicker: ticker })) continue;
    seen.add(ticker);
    picked.push({ ticker, volume: typeof row.recent_volume === "number" ? row.recent_volume : 0 });
  }
  picked.sort((a, b) => b.volume - a.volume);
  return picked.slice(0, max).map((row) => row.ticker);
}

async function fetchEvents(v2Tickers: string[]): Promise<KalshiV2Event[] | null> {
  if (v2Tickers.length === 0) return [];
  const out: KalshiV2Event[] = [];
  for (let i = 0; i < v2Tickers.length; i += EVENT_BATCH) {
    const chunk = v2Tickers.slice(i, i + EVENT_BATCH);
    const params = new URLSearchParams({ tickers: chunk.join(","), with_nested_markets: "true", limit: "200" });
    try {
      const res = await fetch(`${KALSHI_BASE}/trade-api/v2/events?${params.toString()}`, {
        headers: { "User-Agent": KALSHI_UA, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { events?: KalshiV2Event[] };
      if (!Array.isArray(json.events)) return null;
      out.push(...json.events);
    } catch {
      return null;
    }
  }
  return out;
}

let lastGood: CachedKalshiEvents | null = null;

/**
 * 지정학·거시 Kalshi 사건을 받아 둔다.
 * `source`는 live(방금 받음) / cache(10분 안) / stale(마지막으로 받아 둔 것).
 * `fetchedAt`은 실제로 상류에서 받아 둔 시각이다(요청 시각으로 덮지 않는다).
 */
export async function loadKalshiEvents(): Promise<{
  events: KalshiV2Event[];
  source: "live" | "cache" | "stale" | "error";
  notes: string[];
  fetchedAt: string | null;
}> {
  const hit = getCached<CachedKalshiEvents>(CACHE_KEY);
  if (hit && Array.isArray(hit.events)) {
    return { events: hit.events, source: "cache", notes: [], fetchedAt: hit.fetchedAt ?? null };
  }

  const notes: string[] = [];
  const rows = await loadBrowseRows();
  if (rows.length === 0) {
    if (lastGood && lastGood.events.length > 0) {
      return {
        events: lastGood.events,
        source: "stale",
        notes: ["Kalshi 목록을 받지 못해 마지막으로 받아 둔 사건을 보여 줍니다."],
        fetchedAt: lastGood.fetchedAt,
      };
    }
    return { events: [], source: "error", notes: ["Kalshi 목록을 받지 못했습니다."], fetchedAt: null };
  }

  const tickers = selectEventTickers(rows);
  if (tickers.length === 0) {
    notes.push("Kalshi에서 지정학·거시로 볼 만한 사건을 찾지 못했습니다.");
    return { events: [], source: "error", notes, fetchedAt: null };
  }

  const events = await fetchEvents(tickers);
  if (!events || events.length === 0) {
    if (lastGood && lastGood.events.length > 0) {
      return {
        events: lastGood.events,
        source: "stale",
        notes: ["Kalshi 마켓 응답이 없어 마지막으로 받아 둔 사건을 보여 줍니다."],
        fetchedAt: lastGood.fetchedAt,
      };
    }
    return { events: [], source: "error", notes: ["Kalshi 마켓을 받지 못했습니다."], fetchedAt: null };
  }

  const fetchedAt = new Date().toISOString();
  setCached(CACHE_KEY, { events, fetchedAt }, TTL_MS);
  lastGood = { events, fetchedAt };
  return { events, source: "live", notes, fetchedAt };
}
