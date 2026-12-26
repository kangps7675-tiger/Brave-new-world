import { NextResponse } from "next/server";
import { enforceIpRateLimit, type RateLimitConfig } from "@/lib/apiRateLimit";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  buildTravelAdvisoryPayload,
  fetchTravelAdvisoryFeeds,
  unavailableTravelAdvisories,
  type TravelAdvisoryPayload,
} from "@/lib/travelAdvisorySignal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 같은 응답을 모든 방문자가 받는다 — 서버 10분 기억·엣지 CDN 5분(s-maxage=300, swr=600) */
export const TRAVEL_ADVISORY_CACHE_TTL_MS = 10 * 60_000;
const TRAVEL_ADVISORY_CDN = publicCacheHeaders({ sMaxAge: 300, swr: 600 });
const TRAVEL_ADVISORY_RATE: RateLimitConfig = { key: "travel-advisories", limit: 30, windowMs: 60_000 };

let cache: { payload: TravelAdvisoryPayload; expiresAt: number } | null = null;
let inflight: Promise<TravelAdvisoryPayload> | null = null;

/** 테스트 전용 — 모듈 기억을 비운다 */
export function __resetTravelAdvisoryRouteCacheForTests(): void {
  cache = null;
  inflight = null;
}

async function loadFresh(now: number): Promise<TravelAdvisoryPayload> {
  if (inflight) return inflight;
  const job = fetchTravelAdvisoryFeeds({ now })
    .then((feeds) => buildTravelAdvisoryPayload(feeds, now))
    .finally(() => {
      inflight = null;
    });
  inflight = job;
  return job;
}

/**
 * GET /api/travel-advisories — 외교부·국무부·영국 FCDO 여행경보 급상향 (공개 읽기)
 *
 * 공식 공개 피드 3곳(미 국무부 RSS · 영국 FCDO Atom · 외교부 해외안전여행 목록)만 읽어
 * **위험 급상향**(철수·대피 권고 · Level 4 여행금지 · Level 3 고위험) 건만 최신순으로 돌려준다.
 *
 *  - 추가 유료 API 0원. 외부 호출은 허용 목록(공식 호스트)의 https 주소로만, 8초 타임아웃·리다이렉트 금지.
 *  - 한 소스가 죽어도 나머지로 답하고, 죽은 소스는 `sources[].ok=false`·`unavailableSources`에 그대로 적는다.
 *  - 세 소스가 모두 실패하면 「0건」과 섞지 않도록 503 · ok:false · status "unavailable" · no-store 로 답한다.
 *    실패한 응답은 캐시하지 않는다.
 *  - 급상향이 없으면 200 · items [] · counts 0 그대로(지어내지 않는다).
 *  - 한 IP 분당 30회를 넘기면 429.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, TRAVEL_ADVISORY_RATE);
  if (limited) return limited;

  const now = Date.now();
  try {
    if (cache && cache.expiresAt > now) {
      return NextResponse.json(cache.payload, { headers: TRAVEL_ADVISORY_CDN });
    }
    const payload = await loadFresh(now);
    if (!payload.ok) {
      return NextResponse.json(payload, { status: 503, headers: NO_STORE_HEADERS });
    }
    cache = { payload, expiresAt: Date.now() + TRAVEL_ADVISORY_CACHE_TTL_MS };
    return NextResponse.json(payload, { headers: TRAVEL_ADVISORY_CDN });
  } catch {
    return NextResponse.json(unavailableTravelAdvisories(now), {
      status: 503,
      headers: NO_STORE_HEADERS,
    });
  }
}
