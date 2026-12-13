import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadEvidenceContext } from "@/lib/polymarket/context";
import { countMarketEvidence } from "@/lib/polymarket/evidence";
import { buildListPayload, mergeEvents, type GammaEvent } from "@/lib/polymarket/markets";
import type { PolymarketTopic } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/polymarket?topic=all&limit=18
 *
 * Polymarket gamma API에서 지정학 태그가 붙은 활성 사건을 받아, 사건마다 지금 움직이는
 * 마켓 하나씩만 골라 준다. 외부 LLM은 부르지 않는다(비용 0원).
 *
 * gamma는 태그 하나에 3MB 넘게 돌려준다. 10분 메모리 캐시를 두고, 실패하면 마지막으로
 * 받아 둔 목록을 stale로 내보낸다.
 */
const GAMMA_URL = "https://gamma-api.polymarket.com/events";
const GAMMA_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TAGS = ["geopolitics", "ukraine", "middle-east"] as const;
const TTL_MS = 10 * 60_000;
const CACHE_KEY = "polymarket:events:v2";
const TOPICS: PolymarketTopic[] = ["maritime", "conflict", "leadership", "other"];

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

async function loadEvents(): Promise<{ events: GammaEvent[]; source: "gamma" | "cache" | "stale"; notes: string[] }> {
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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const topicRaw = searchParams.get("topic");
    const topic: PolymarketTopic | "all" =
      topicRaw && (TOPICS as string[]).includes(topicRaw) ? (topicRaw as PolymarketTopic) : "all";
    const limitParam = Number(searchParams.get("limit"));
    const limit = Number.isFinite(limitParam) ? Math.min(20, Math.max(5, Math.round(limitParam))) : 18;

    const [{ events, source, notes }, ctx] = await Promise.all([loadEvents(), loadEvidenceContext()]);
    const now = Date.now();

    const payload = buildListPayload({
      events,
      now,
      limit,
      topic,
      source: events.length === 0 ? "error" : source,
      notes,
      countEvidence: (market) =>
        countMarketEvidence(
          {
            keywordIds: market.keywordIds,
            subjectIds: market.subjectIds,
            entityIds: market.entityIds,
            theater: market.theater,
            question: market.question,
            topic: market.topic,
          },
          ctx,
          now,
        ),
      error: events.length === 0 ? "polymarket_unavailable" : undefined,
    });

    const headers: HeadersInit =
      source === "stale" || events.length === 0
        ? NO_STORE_HEADERS
        : publicCacheHeaders({ sMaxAge: 600, swr: 1_200 });
    return NextResponse.json(payload, { headers });
  } catch (error) {
    const message = publicErrorMessage(error, "예측 시장 목록 로드 실패");
    return NextResponse.json(
      {
        ok: false,
        fetchedAt: new Date().toISOString(),
        source: "error",
        markets: [],
        counts: { events: 0, liveMarkets: 0, shown: 0, byTopic: { maritime: 0, conflict: 0, leadership: 0, other: 0 } },
        notes: [],
        error: message,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
