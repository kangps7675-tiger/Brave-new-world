import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { resolveMarketKeywords } from "@/lib/polymarket/keywords";
import { loadEvidenceContext } from "@/lib/polymarket/context";
import { buildHistoryPayload, isPolymarketInterval } from "@/lib/polymarket/history";
import type { PolymarketInterval } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/polymarket/history?tokenId=…&interval=1d|1w|1m&q=…&title=…&tags=…
 *
 * Data API의 시계열(확률 이력)을 받아 급변 구간을 찾고, 그 시각에 맞는 뉴스·공식문서를
 * 핀으로 붙인다. 질문·사건 제목·태그는 마켓 핵심어를 다시 뽑는 데 쓴다.
 * `pins=0`을 주면 핀을 붙이지 않고 가격 점만 돌려준다.
 */
const DATA_API = "https://data-api.polymarket.com/v2/prices-history";
const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TTL_MS = 3 * 60_000;

const lastGood = new Map<string, { raw: unknown; fetchedAt: string }>();

function cacheKeyOf(tokenId: string, interval: PolymarketInterval): string {
  return `polymarket:history:v3:${tokenId}:${interval}`;
}

async function fetchSeries(
  tokenId: string,
  interval: PolymarketInterval,
): Promise<{ raw: unknown; fetchedAt: string } | null> {
  const key = cacheKeyOf(tokenId, interval);
  const hit = getCached<{ raw: unknown; fetchedAt: string }>(key);
  if (hit) return hit;
  try {
    const res = await fetch(`${DATA_API}?interval=${interval}&tokenId=${encodeURIComponent(tokenId)}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    if (json == null) return null;
    const entry = { raw: json, fetchedAt: new Date().toISOString() };
    setCached(key, entry, TTL_MS);
    lastGood.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tokenId = (searchParams.get("tokenId") ?? "").trim();
    if (!/^\d{20,90}$/.test(tokenId)) {
      return NextResponse.json(
        { ok: false, error: "invalid_token", points: [], inflections: [], pins: [] },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const intervalRaw = searchParams.get("interval");
    const interval: PolymarketInterval = isPolymarketInterval(intervalRaw) ? intervalRaw : "1w";
    const question = searchParams.get("q") ?? "";
    const title = searchParams.get("title") ?? "";
    const tags = searchParams.get("tags") ?? "";

    const kw = resolveMarketKeywords([question, title, tags]);

    // pins=0이면 뉴스·문서 핀을 붙이지 않는다. 가격 점만 필요한 호출(잠잠한 사안의 시점 읽기)이 쓴다.
    const wantPins = searchParams.get("pins") !== "0";
    const fetched = await Promise.all([
      fetchSeries(tokenId, interval),
      wantPins ? loadEvidenceContext() : Promise.resolve({ news: [], docs: [] }),
    ]);
    const raw = fetched[0];
    const ctx = fetched[1];
    const fallback = lastGood.get(cacheKeyOf(tokenId, interval)) ?? null;
    const source = raw ? "data-api" : fallback ? "stale" : "error";
    const payload = buildHistoryPayload({
      interval,
      tokenId,
      raw: raw?.raw ?? fallback?.raw ?? null,
      market: { keywordIds: kw.ids, subjectIds: kw.subjectIds, theater: kw.theater },
      news: ctx.news,
      docs: ctx.docs,
      source,
      // 실제로 상류에서 받아 둔 시각 — 캐시·스테일이어도 요청 시각으로 덮지 않는다
      fetchedAt: raw?.fetchedAt ?? fallback?.fetchedAt ?? null,
      notes: raw == null && fallback != null ? ["시계열 응답이 없어 마지막으로 받아 둔 값을 보여 줍니다."] : [],
      error: raw == null && fallback == null ? "history_unavailable" : undefined,
    });

    const headers: HeadersInit =
      source === "data-api" ? publicCacheHeaders({ sMaxAge: 120, swr: 300 }) : NO_STORE_HEADERS;
    return NextResponse.json(payload, { headers });
  } catch (error) {
    const message = publicErrorMessage(error, "예측 시장 시계열 로드 실패");
    return NextResponse.json(
      {
        ok: false,
        interval: "1w",
        tokenId: "",
        points: [],
        inflections: [],
        pins: [],
        windowHours: 6,
        source: "error",
        fetchedAt: new Date().toISOString(),
        notes: [],
        error: message,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
