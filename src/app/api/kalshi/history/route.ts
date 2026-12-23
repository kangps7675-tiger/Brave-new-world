import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  emptyKalshiHistoryPayload,
  isKalshiInterval,
  loadKalshiHistory,
  normalizeKalshiSeries,
  normalizeKalshiTicker,
} from "@/lib/kalshi/history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

/**
 * GET /api/kalshi/history?ticker=KXHORMUZWEEKLY-26DEC20-T5&series=KXHORMUZWEEKLY&interval=1m
 *
 * Kalshi 공개 캔들 API에서 마켓 하나의 실제 체결 종가 시계열을 읽는다(인증 없음).
 * 화면의 스파크라인은 이 응답의 점이 2개 이상일 때만 그린다 — 적으면 `ok:false`로
 * 「차트 대기」가 되고, 호가로 점을 지어내지 않는다.
 *
 *  - `interval`: 1d(시간 캔들 24시간) · 1w(일 캔들 7일) · 1m(일 캔들 30일, 기본값)
 *  - 메모리 10분 캐시 + 실패 시 마지막 정상 응답(stale)
 *  - 상류 호출은 200ms 간격으로 내보낸다(20줄을 열어도 Kalshi 코스트 한도 안에 남게)
 *  - 정상 응답은 엣지 5분 캐시, stale·error는 캐시하지 않는다
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ticker = normalizeKalshiTicker(searchParams.get("ticker"));
    if (!ticker) {
      return NextResponse.json(
        emptyKalshiHistoryPayload({ error: "invalid_ticker", notes: ["마켓 티커가 없거나 형식이 어긋났습니다."] }),
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const seriesTicker = normalizeKalshiSeries(searchParams.get("series"), ticker);
    if (!seriesTicker) {
      return NextResponse.json(
        emptyKalshiHistoryPayload({ ticker, error: "invalid_series", notes: ["시리즈 코드 형식이 어긋났습니다."] }),
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const intervalRaw = searchParams.get("interval");
    const interval = isKalshiInterval(intervalRaw) ? intervalRaw : "1m";

    const payload = await loadKalshiHistory({ ticker, seriesTicker, interval });
    const headers: HeadersInit =
      payload.source === "live" || payload.source === "cache"
        ? publicCacheHeaders({ sMaxAge: 300, swr: 600 })
        : NO_STORE_HEADERS;
    return NextResponse.json(payload, { headers });
  } catch (error) {
    const message = publicErrorMessage(error, "Kalshi 시계열 로드 실패");
    return NextResponse.json(
      emptyKalshiHistoryPayload({ error: message, notes: ["Kalshi 시계열을 읽는 중 문제가 생겼습니다."] }),
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
