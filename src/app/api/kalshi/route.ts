import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadKalshiEvents } from "@/lib/kalshi/client";
import { attachKalshiEvidence } from "@/lib/kalshi/evidence";
import { buildKalshiList, countByTopic } from "@/lib/kalshi/parse";
import { matchPolymarketToKalshi } from "@/lib/kalshi/match";
import type { KalshiPayload } from "@/lib/kalshi/types";
import { loadEvidenceContext } from "@/lib/polymarket/context";
import { loadGeopoliticsEvents } from "@/lib/polymarket/gammaEvents";
import { buildMarketList } from "@/lib/polymarket/markets";
import type { PolymarketTopic } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/kalshi?topic=all&limit=20
 *
 * Kalshi의 지정학·거시 마켓 목록과, Polymarket과 짝이 맞은 마켓의 확률 차이(%p)를 함께 준다.
 * 짝은 Polymarket 목록을 같은 규칙으로 다시 세워 맞춘다 — 화면에 뜬 그 마켓과 비교해야
 * 같은 순간의 두 숫자가 된다.
 *
 * Kalshi가 실패해도 이 응답만 비고, Polymarket 목록(`/api/polymarket`)은 영향을 받지 않는다.
 */
const TOPICS: PolymarketTopic[] = ["maritime", "conflict", "leadership", "other"];

/** 짝을 찾을 때 보는 Polymarket 마켓 수 — 화면에 뜨는 20줄보다 넉넉히 본다 */
const MATCH_POOL = 40;

function emptyPayload(): KalshiPayload {
  return {
    ok: false,
    fetchedAt: new Date().toISOString(),
    source: "error",
    markets: [],
    matches: [],
    counts: { events: 0, liveMarkets: 0, shown: 0, matched: 0, byTopic: { maritime: 0, conflict: 0, leadership: 0, other: 0 } },
    notes: [],
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const topicRaw = searchParams.get("topic");
    const topic: PolymarketTopic | "all" =
      topicRaw && (TOPICS as string[]).includes(topicRaw) ? (topicRaw as PolymarketTopic) : "all";
    const limitParam = Number(searchParams.get("limit"));
    const limit = Number.isFinite(limitParam) ? Math.min(20, Math.max(5, Math.round(limitParam))) : 20;

    const [{ events, source, notes, fetchedAt: kalshiFetchedAt }, polymarket, ctx] = await Promise.all([
      loadKalshiEvents(),
      loadGeopoliticsEvents().catch(() => ({ events: [], source: "stale" as const, notes: [], fetchedAt: null })),
      // Polymarket 보고서 창과 같은 근거 묶음 — 5분 캐시라 함께 쓴다
      loadEvidenceContext().catch(() => null),
    ]);
    const now = Date.now();

    const all = buildKalshiList({ events, now, limit: Number.MAX_SAFE_INTEGER, topic: "all" });
    const markets = ctx
      ? attachKalshiEvidence(buildKalshiList({ events, now, limit, topic }), ctx, now)
      : buildKalshiList({ events, now, limit, topic }).map((market) => ({ ...market, evidence: null }));

    // Polymarket 쪽은 근거 건수를 세지 않는다 — 짝을 맞추는 데는 질문과 마감만 있으면 된다
    const polymarketMarkets = buildMarketList({
      events: polymarket.events,
      now,
      limit: MATCH_POOL,
      topic: "all",
    });
    const matches = matchPolymarketToKalshi(
      polymarketMarkets.map((market) => ({
        id: market.id,
        question: market.question,
        probability: market.probability,
        endDate: market.endDate,
      })),
      events,
      { polymarketAsOf: polymarket.fetchedAt ?? null, kalshiAsOf: kalshiFetchedAt ?? null },
    );

    const payload: KalshiPayload = {
      ok: markets.length > 0,
      // 실제 수집 시각 — 캐시·스테일이면 응답해 준 순간이 아니라 받아 둔 시각
      fetchedAt: kalshiFetchedAt ?? new Date(now).toISOString(),
      source,
      markets,
      matches,
      counts: {
        events: events.length,
        liveMarkets: all.length,
        shown: markets.length,
        matched: matches.length,
        byTopic: countByTopic(all),
      },
      notes,
      error: markets.length === 0 ? "kalshi_unavailable" : undefined,
    };

    const headers: HeadersInit =
      source === "stale" || source === "error"
        ? NO_STORE_HEADERS
        : publicCacheHeaders({ sMaxAge: 120, swr: 300 });
    return NextResponse.json(payload, { headers });
  } catch (error) {
    const message = publicErrorMessage(error, "Kalshi 마켓 로드 실패");
    return NextResponse.json({ ...emptyPayload(), error: message }, { status: 200, headers: NO_STORE_HEADERS });
  }
}
