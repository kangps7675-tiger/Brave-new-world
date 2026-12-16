import { getCached, setCached } from "@/lib/apiCache";
import { mergeEvents, type GammaEvent } from "@/lib/polymarket/markets";
import { toMacroEvents, type MacroMarketEvent } from "@/lib/polymarket/macroMarkets";

/**
 * Polymarket gamma API에서 매크로 일정과 붙을 만한 사건을 받아 둔다.
 *
 * 지정학 목록(`/api/polymarket`)은 geopolitics·ukraine·middle-east 태그만 보므로 연준·CPI 같은
 * 경제 태그가 빠진다. 매크로 카운트다운은 economy·inflation·fed·ecb·boj·pce·cpi·jobs-report
 * 태그를 따로 받아, 달력(announcementCalendar)의 날짜와 제목이 맞는 사건만 남긴다.
 *
 * gamma는 태그 하나에 수백 KB~수 MB를 돌려주므로 10분 메모리 캐시를 둔다. 실패하면 마지막으로
 * 받아 둔 목록을 stale로 내보낸다 — 받은 적이 없으면 빈 목록이고, 화면은 확률 막대만 뺀다.
 */

const GAMMA_URL = "https://gamma-api.polymarket.com/events";
const GAMMA_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TTL_MS = 10 * 60_000;
const CACHE_KEY = "polymarket:macro:v1";

/** 태그마다 받을 사건 수 — economy만 50건, 나머지 태그는 사건 수가 적어 20건이면 넉넉하다 */
const TAGS: ReadonlyArray<{ slug: string; limit: number }> = [
  { slug: "economy", limit: 50 },
  { slug: "inflation", limit: 20 },
  { slug: "fed", limit: 20 },
  { slug: "ecb", limit: 20 },
  { slug: "boj", limit: 20 },
  { slug: "pce", limit: 20 },
  { slug: "cpi", limit: 20 },
  { slug: "jobs-report", limit: 20 },
];

export type MacroMarketSource = "gamma" | "cache" | "stale";

let lastGood: MacroMarketEvent[] | null = null;

async function fetchTag(slug: string, limit: number): Promise<GammaEvent[] | null> {
  try {
    const url = `${GAMMA_URL}?limit=${limit}&active=true&closed=false&tag_slug=${encodeURIComponent(slug)}&order=volume24hr&ascending=false`;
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

export async function loadMacroMarketEvents(): Promise<{
  events: MacroMarketEvent[];
  source: MacroMarketSource;
  notes: string[];
}> {
  const hit = getCached<MacroMarketEvent[]>(CACHE_KEY);
  if (hit) return { events: hit, source: "cache", notes: [] };

  const batches = await Promise.all(TAGS.map((tag) => fetchTag(tag.slug, tag.limit)));
  const merged = mergeEvents(batches);
  const events = toMacroEvents(merged);
  if (events.length > 0) {
    const missing = TAGS.filter((_, i) => batches[i] == null).map((tag) => tag.slug);
    const notes = missing.length > 0 ? [`일부 태그 응답이 비었습니다: ${missing.join(", ")}`] : [];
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
  return { events: [], source: "stale", notes: ["매크로 예측 시장을 받지 못했습니다."] };
}
