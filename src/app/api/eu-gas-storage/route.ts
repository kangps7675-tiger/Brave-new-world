import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  emptyEuGasStoragePayload,
  loadEuGasStorage,
  type EuGasStoragePayload,
} from "@/lib/euGasStorage";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/eu-gas-storage
 *
 * GIE AGSI+에서 EU 전체와 주요국(DE·IT·FR·NL) 가스 저장고 충전율·하루 변화·순유입/인출을 읽는다.
 * `GIE_API_KEY` 가 있으면 키 헤더로, 없으면 AGSI+ 공개 화면과 같은 브라우저 요청으로 읽는다.
 * 키 없이도 거부되면 값을 지어내지 않고 `available:false`, `needsKey:"GIE_API_KEY"` 로 답한다.
 *
 * AGSI+는 하루 두 번(19:30·23:00 CET) 갱신되므로 30분 메모리 캐시와 CDN 30분(s-maxage) 캐시로 충분하다.
 * 받은 자료가 없으면 CDN에 붙이지 않는다(no-store).
 */

const CACHE_KEY = "eu-gas-storage:v1";
const CACHE_TTL_MS = 30 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 1800, swr: 3600 });

type EuGasStorageRouteResponse = EuGasStoragePayload & { cached: boolean };

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.euGasStorage);
  if (limited) return limited;

  try {
    const hit = getCached<EuGasStoragePayload>(CACHE_KEY);
    if (hit) {
      const payload: EuGasStorageRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await loadEuGasStorage();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    else logApiRoute("/api/eu-gas-storage", "error", "upstream_failed", { message: feed.error ?? "unknown" });

    const payload: EuGasStorageRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "유럽 가스 저장고 자료를 불러오지 못했습니다");
    logApiRoute("/api/eu-gas-storage", "error", "build_failed", { message });
    const payload: EuGasStorageRouteResponse = {
      ...emptyEuGasStoragePayload(message),
      cached: false,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
