import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadEvidenceContext } from "@/lib/polymarket/context";
import { countMarketEvidence } from "@/lib/polymarket/evidence";
import { loadGeopoliticsEvents } from "@/lib/polymarket/gammaEvents";
import { buildListPayload } from "@/lib/polymarket/markets";
import type { PolymarketTopic } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/polymarket?topic=all&limit=18
 *
 * Polymarket gamma API에서 지정학 태그가 붙은 활성 사건을 받아, 사건마다 지금 움직이는
 * 마켓 하나씩만 골라 준다. 외부 LLM은 부르지 않는다(비용 0원).
 * 사건을 읽는 캐시는 `gammaEvents` 한 곳에 있다 — 전체 고래 테이프도 같은 묶음을 본다.
 */
const TOPICS: PolymarketTopic[] = ["maritime", "conflict", "leadership", "other"];

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const topicRaw = searchParams.get("topic");
    const topic: PolymarketTopic | "all" =
      topicRaw && (TOPICS as string[]).includes(topicRaw) ? (topicRaw as PolymarketTopic) : "all";
    const limitParam = Number(searchParams.get("limit"));
    const limit = Number.isFinite(limitParam) ? Math.min(20, Math.max(5, Math.round(limitParam))) : 18;

    const [{ events, source, notes, fetchedAt }, ctx] = await Promise.all([loadGeopoliticsEvents(), loadEvidenceContext()]);
    const now = Date.now();

    const payload = buildListPayload({
      events,
      now,
      limit,
      topic,
      source: events.length === 0 ? "error" : source,
      notes,
      fetchedAt,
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
