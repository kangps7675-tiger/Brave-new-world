import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadMacroMarketEvents } from "@/lib/polymarket/macroGamma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/polymarket/macro
 *
 * 매크로 일정(연준·ECB·BOJ 결정, CPI·고용·PCE)과 마감일이 맞는 Polymarket 사건을 돌려준다.
 * 사건마다 결과를 확률 높은 순으로 싣는다 — 화면은 맨 앞 결과를 대표 확률로 쓰고,
 * 실시간 호가는 클라이언트의 CLOB 구독(`usePolymarketBatchLive`)이 따로 얹는다.
 * 받은 시장이 없으면 ok:false와 빈 목록을 준다. 확률을 지어내지 않는다.
 */
export async function GET() {
  try {
    const { events, source, notes } = await loadMacroMarketEvents();
    const headers: HeadersInit =
      source === "stale" || events.length === 0
        ? NO_STORE_HEADERS
        : publicCacheHeaders({ sMaxAge: 300, swr: 600 });
    return NextResponse.json(
      {
        ok: events.length > 0,
        fetchedAt: new Date().toISOString(),
        source,
        events,
        notes,
      },
      { headers },
    );
  } catch (error) {
    const message = publicErrorMessage(error, "매크로 예측 시장 로드 실패");
    return NextResponse.json(
      {
        ok: false,
        fetchedAt: new Date().toISOString(),
        source: "error",
        events: [],
        notes: [],
        error: message,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
