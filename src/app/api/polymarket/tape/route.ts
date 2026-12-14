import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadGeopoliticsMarkets } from "@/lib/polymarket/gammaEvents";
import { emptyTapePayload, fetchWhaleTape, TAPE_LIMIT, TAPE_MAX_MARKETS, TAPE_MIN_USD } from "@/lib/polymarket/tape";
import type { PolymarketWhaleTapePayload } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/polymarket/tape?min=5000&limit=20
 *
 * 지정학 마켓 여러 곳의 최근 큰손 체결을 한 줄기로 모은다. 마켓 목록은 `/api/polymarket`과
 * 같은 gamma 사건 묶음에서 뽑으므로, 테이프 한 줄을 누르면 그 마켓 보고서가 바로 열린다.
 * 응답이 하나도 없으면 0건이 아니라 `ok:false` — 「체결 없음」과 「못 받음」은 다르다.
 * 읽기만 한다. 주문·서명·지갑 연결은 이 라우트에 없다.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const minRaw = Number(searchParams.get("min"));
    const minUsd = Number.isFinite(minRaw) && minRaw >= 100 ? Math.min(minRaw, 1_000_000) : TAPE_MIN_USD;
    const limitRaw = Number(searchParams.get("limit"));
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.round(limitRaw), 5), 40) : TAPE_LIMIT;

    const key = `polymarket:tape:${minUsd}:${limit}`;
    const cached = getCached<PolymarketWhaleTapePayload>(key);
    if (cached) {
      return NextResponse.json(cached, { headers: publicCacheHeaders({ sMaxAge: 30, swr: 60 }) });
    }

    const { markets, notes: listNotes } = await loadGeopoliticsMarkets({ now: Date.now(), limit: 18 });
    const payload = await fetchWhaleTape({ markets, minUsd, limit, maxMarkets: TAPE_MAX_MARKETS });
    if (listNotes.length > 0) payload.notes = [...payload.notes, ...listNotes];
    if (payload.ok) setCached(key, payload, 30_000);
    return NextResponse.json(payload, {
      headers: payload.ok ? publicCacheHeaders({ sMaxAge: 30, swr: 60 }) : NO_STORE_HEADERS,
    });
  } catch (error) {
    const message = publicErrorMessage(error, "전체 고래 테이프 로드 실패");
    return NextResponse.json({ ...emptyTapePayload(TAPE_MIN_USD, message) }, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  }
}
