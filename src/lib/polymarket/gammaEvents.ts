import { getCached, setCached } from "@/lib/apiCache";
import {
  buildMarketList,
  mergeEvents,
  type EvidenceCounter,
  type GammaEvent,
} from "@/lib/polymarket/markets";
import type { PolymarketMarket, PolymarketTopic } from "@/lib/polymarket/types";

/**
 * Polymarket gamma API에서 지정학 태그가 붙은 활성 사건을 받아 둔다.
 *
 * 목록(`/api/polymarket`)과 전체 고래 테이프(`/api/polymarket/tape`)가 같은 사건 묶음을
 * 봐야 마켓 이름과 조건 id가 어긋나지 않는다. 그래서 사건을 읽는 일은 여기 한 곳에 둔다.
 * gamma는 태그 하나에 3MB 넘게 돌려주므로 10분 메모리 캐시를 두고, 실패하면 마지막으로
 * 받아 둔 목록을 stale로 내보낸다.
 */

const GAMMA_URL = "https://gamma-api.polymarket.com/events";
const GAMMA_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TAGS = ["geopolitics", "ukraine", "middle-east"] as const;
const TTL_MS = 10 * 60_000;
const CACHE_KEY = "polymarket:events:v2";

let lastGood: GammaEvent[] | null = null;

async function fetchTag(tag: string): Promise<GammaEvent[] | null> {
  try {
    const url = `${GAMMA_URL}?limit=50&active=true&closed=false&tag_slug=${encodeURIComponent(tag)}&order=volume24hr&ascending=false`;
    const res = await fetch(url, {
      headers: { "User-Agent": GAMMA_UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    return Array.isArray(json) ? (json as GammaEvent[]) : null;
  } catch {
    return null;
  }
}

export async function loadGeopoliticsEvents(): Promise<{
  events: GammaEvent[];
  source: "gamma" | "cache" | "stale";
  notes: string[];
}> {
  const hit = getCached<GammaEvent[]>(CACHE_KEY);
  if (hit) return { events: hit, source: "cache", notes: [] };

  const batches = await Promise.all(TAGS.map((tag) => fetchTag(tag)));
  const notes: string[] = [];
  const events = mergeEvents(batches);
  if (events.length > 0) {
    const missing = TAGS.filter((_, i) => batches[i] == null);
    if (missing.length > 0) {
      notes.push(`일부 태그 응답이 비었습니다: ${missing.join(", ")}`);
    }
    setCached(CACHE_KEY, events, TTL_MS);
    lastGood = events;
    return { events, source: "gamma", notes };
  }
  if (lastGood && lastGood.length > 0) {
    return {
      events: lastGood,
      source: "stale",
      notes: ["Polymarket 응답이 없어 마지막으로 받아 둔 목록을 보여 줍니다."],
    };
  }
  return { events: [], source: "stale", notes: ["Polymarket 목록을 받지 못했습니다."] };
}

/** 사건 묶음에서 화면 목록과 같은 규칙으로 마켓을 고른다 (테이프가 같은 마켓을 보게) */
export async function loadGeopoliticsMarkets(options: {
  now: number;
  limit: number;
  topic?: PolymarketTopic | "all";
  countEvidence?: EvidenceCounter;
}): Promise<{ markets: PolymarketMarket[]; events: GammaEvent[]; source: "gamma" | "cache" | "stale"; notes: string[] }> {
  const { events, source, notes } = await loadGeopoliticsEvents();
  const markets = buildMarketList({
    events,
    now: options.now,
    limit: options.limit,
    topic: options.topic ?? "all",
    countEvidence: options.countEvidence,
  });
  return { markets, events, source, notes };
}
