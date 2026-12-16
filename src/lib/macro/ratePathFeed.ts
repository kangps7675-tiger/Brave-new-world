import { getCached, setCached } from "@/lib/apiCache";
import { loadPolicyRateAnchor } from "@/lib/macro/fredSpread";
import { toRatePathWindows, type RateGammaEvent } from "@/lib/macro/ratePath";
import type { RatePathFeed } from "@/lib/macro/types";
import { mergeEvents, type GammaEvent } from "@/lib/polymarket/markets";

/**
 * 폴리마켓 gamma에서 연준 회의 시장을 받아 둔다.
 *
 * 지정학 목록(`/api/polymarket`)은 geopolitics·ukraine·middle-east 태그만 보므로 연준 회의가
 * 빠진다. 여기서는 `fed`·`fomc` 태그를 따로 받는다. gamma는 태그 하나에 수백 KB를 돌려주니
 * 10분 메모리 캐시를 두고, 실패하면 마지막 정상 목록을 stale로 다시 쓴다.
 *
 * limit은 50을 넘기지 않는다. gamma가 50 초과 페이지는 gzip을 요구하고, 그러면 응답이
 * `{"error":"gzip_required"}`로 바뀐다(2026-12-16 확인).
 */

const GAMMA_URL = "https://gamma-api.polymarket.com/events";
const GAMMA_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TTL_MS = 10 * 60_000;
const CACHE_KEY = "macro:ratepath:v1";
const TAGS = ["fed", "fomc"] as const;
const PAGE_LIMIT = 50;
const MAX_WINDOWS = 8;

let lastGood: RatePathFeed["windows"] | null = null;

async function fetchTag(tag: string): Promise<RateGammaEvent[] | null> {
  try {
    const params = new URLSearchParams({
      limit: String(PAGE_LIMIT),
      active: "true",
      closed: "false",
      tag_slug: tag,
      order: "volume24hr",
      ascending: "false",
    });
    const res = await fetch(`${GAMMA_URL}?${params.toString()}`, {
      headers: { "User-Agent": GAMMA_UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    return Array.isArray(json) ? (json as RateGammaEvent[]) : null;
  } catch {
    return null;
  }
}

export function resetRatePathCacheForTest(): void {
  lastGood = null;
}

/** 다가오는 연준 회의별 시장 확률 분포. 붙는 시장이 없으면 빈 목록 */
export async function loadRatePath(now: number = Date.now()): Promise<RatePathFeed> {
  const hit = getCached<RatePathFeed>(CACHE_KEY);
  if (hit) return hit;

  const batches = await Promise.all(TAGS.map((tag) => fetchTag(tag)));
  const merged = mergeEvents(batches as Array<GammaEvent[] | null>);
  const windows = toRatePathWindows(merged, { now, limit: MAX_WINDOWS });
  const missing = TAGS.filter((_, index) => batches[index] == null);
  const notes: string[] = [];
  if (missing.length > 0) notes.push(`일부 태그 응답이 비었습니다: ${missing.join(", ")}`);

  const anchor = await loadPolicyRateAnchor();

  if (windows.length > 0) {
    const feed: RatePathFeed = { ok: true, source: "gamma", notes, windows, anchor };
    setCached(CACHE_KEY, feed, TTL_MS);
    lastGood = windows;
    return feed;
  }
  if (lastGood && lastGood.length > 0) {
    return {
      ok: true,
      source: "stale",
      notes: [...notes, "Polymarket 응답이 없어 마지막으로 받은 회의 시장을 보여 줍니다."],
      windows: lastGood,
      anchor,
    };
  }
  return {
    ok: false,
    source: "empty",
    notes: [...notes, "연준 회의 시장을 받지 못했습니다."],
    windows: [],
    anchor,
  };
}
