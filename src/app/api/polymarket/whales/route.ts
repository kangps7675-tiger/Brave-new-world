import { NextResponse } from "next/server";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { getCached, setCached } from "@/lib/apiCache";
import { fetchWhales, WHALE_LIMIT, WHALE_MIN_USD } from "@/lib/polymarket/whales";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/polymarket/whales?conditionId=0x…&min=5000&limit=5
 *
 * 마켓 하나의 최근 큰손 체결. Polymarket 공개 Data API v2(`/v2/trades`)를 그대로 읽는다.
 * 응답이 없으면 0건이 아니라 `ok:false`로 돌려준다 — 「체결 없음」과 「못 받음」은 다르다.
 * 읽기만 한다. 주문·지갑·서명은 이 라우트에 없다.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const conditionId = (searchParams.get("conditionId") ?? "").trim();
  if (!conditionId) {
    return NextResponse.json({ ok: false, error: "invalid_condition" }, { status: 400, headers: NO_STORE_HEADERS });
  }
  const minRaw = Number(searchParams.get("min"));
  const minUsd = Number.isFinite(minRaw) && minRaw >= 100 ? Math.min(minRaw, 1_000_000) : WHALE_MIN_USD;
  const limitRaw = Number(searchParams.get("limit"));
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.round(limitRaw), 1), 10) : WHALE_LIMIT;

  const cacheKey = `polymarket:whales:${conditionId}:${minUsd}:${limit}`;
  const cached = getCached<Awaited<ReturnType<typeof fetchWhales>>>(cacheKey);
  if (cached) {
    return NextResponse.json(cached, { headers: publicCacheHeaders({ sMaxAge: 60, swr: 180 }) });
  }
  const payload = await fetchWhales({ conditionId, minUsd, limit });
  if (payload.ok) setCached(cacheKey, payload, 45_000);
  return NextResponse.json(payload, {
    status: payload.error === "invalid_condition" ? 400 : 200,
    headers: payload.ok ? publicCacheHeaders({ sMaxAge: 60, swr: 180 }) : NO_STORE_HEADERS,
  });
}
