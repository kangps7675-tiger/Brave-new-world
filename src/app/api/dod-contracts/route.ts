import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  DOD_CONTRACTS_GUARD_NOTE,
  SAM_GOV_API_KEY_ENV,
  loadDodContractsFeed,
  type DodContractsFeedPayload,
} from "@/lib/dodContracts";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/dod-contracts
 *
 * 미 국방부(war.gov, 옛 defense.gov) 일일 계약 공고 + USAspending.gov 공식 조달 계약(키 불필요) +
 * SAM.gov 입찰 공고(선택: `SAM_GOV_API_KEY`).
 *  - war.gov: RSS(`ContentType=400`)로 일자별 공고를 받고, 최신 1~2일 본문이 열리면 소단위 계약 문단을 뽑는다.
 *    본문이 403 등으로 막히면 `items`는 비고 `days`에 일자 공고 제목만 남는다(`articleStatus: "blocked"`).
 *  - USAspending: `spending_by_award`에 미 국방부의 최근 신규 대형 계약(5천만 달러 이상·국방 PSC 품목)을
 *    묻는다. 30일 창이 비면 90·180·365일로 넓히고 실제 창을 `usaspending.windowDays`에 남긴다.
 *  - SAM.gov: `SAM_GOV_API_KEY`가 없으면 `samGov: { available: false, reason: "api_key_missing" }`만 적는다.
 * 10분 메모리 캐시 + CDN 캐시(5분, stale-while-revalidate 10분). 모든 출처가 실패하면 `ok:false`·no-store다.
 * 남용 방지: IP당 분당 30회(서버 캐시 뒤의 보조 방어).
 */

const CACHE_KEY = "dod-contracts:v2";
const CACHE_TTL_MS = 10 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

type DodContractsRouteResponse = DodContractsFeedPayload & {
  cached: boolean;
  error?: string;
};

export async function GET(request?: Request) {
  if (request) {
    const limited = enforceIpRateLimit(request, RATE_PRESETS.dodContracts);
    if (limited) return limited;
  }
  try {
    const hit = getCached<DodContractsFeedPayload>(CACHE_KEY);
    if (hit) {
      const payload: DodContractsRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await loadDodContractsFeed();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: DodContractsRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "국방부 계약 공고를 불러오지 못했습니다");
    logApiRoute("/api/dod-contracts", "error", "build_failed", { message });
    const payload: DodContractsRouteResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      items: [],
      days: [],
      articleStatus: "none",
      sources: [],
      usaspending: {
        available: true,
        ok: false,
        count: 0,
        httpStatus: null,
        windowDays: 0,
        windowStart: "",
        windowEnd: "",
        widened: false,
        error: message,
      },
      samGov: {
        available: Boolean((process.env[SAM_GOV_API_KEY_ENV] ?? "").trim()),
        ok: false,
        reason: (process.env[SAM_GOV_API_KEY_ENV] ?? "").trim() ? "fetch_failed" : "api_key_missing",
        count: 0,
        items: [],
      },
      guardNote: DOD_CONTRACTS_GUARD_NOTE,
      cached: false,
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
