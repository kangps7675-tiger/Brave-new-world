import { NextResponse } from "next/server";
import { enforceIpRateLimit, type RateLimitConfig } from "@/lib/apiRateLimit";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { unavailableConvergenceAccuracy } from "@/lib/convergenceScoring";
import { bearerToken, verifySecretAttempt } from "@/lib/auth/cronAuth";
import { loadConvergenceAccuracy } from "@/lib/convergenceScoringStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** 누구에게나 같은 표 — 60초 기억·CDN 60초(s-maxage=60, swr=120) */
const CONVERGENCE_ACCURACY_CDN = publicCacheHeaders({ sMaxAge: 60, swr: 120 });
const READ_RATE: RateLimitConfig = { key: "convergence-accuracy-read", limit: 30, windowMs: 60_000 };
const WRITE_RATE: RateLimitConfig = { key: "convergence-accuracy-write", limit: 30, windowMs: 60_000 };

/**
 * GET /api/convergence-accuracy — 수렴 경보 72시간 적중률 (공개 읽기)
 *
 * 서버가 직접 판정해 기록한 경보(`convergence_server_alert_records`)와 이미 모아 둔 무료 사건
 * (UKMTO 공식 피습 사건 · 좌표가 붙은 확인 뉴스)만으로 「경보 뒤 72시간 안에, 경보가 가리킨 권역 안에서
 * 실제 사건이 있었나」를 채점해 누적 적중률을 돌려준다(규칙 v2, 상자 밖은 세지 않는다).
 *
 *  - 추가 유료 API 0원. 읽을 때 아직 채점 전인 경보를 채점하고 확정 결과만 표에 처음 한 번 적는다.
 *  - 경보 기록이 0건이면 200 · status "collecting" · hitRate null 이다(비율을 지어내지 않는다).
 *  - 채점 완료가 10건 미만이면 sampleStatus "insufficient" · hitRate null · 「표본 N건 · 수집 중」.
 *  - 저장소를 못 읽었으면 「0건」과 섞지 않도록 503 · ok:false 로 답하고 캐시하지 않는다.
 *  - 한 IP 분당 30회를 넘기면 429.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, READ_RATE);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const rawLimit = searchParams.get("limit");

  try {
    const payload = await loadConvergenceAccuracy({ limit: rawLimit });
    if (!payload.ok) {
      return NextResponse.json(payload, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(payload, { headers: CONVERGENCE_ACCURACY_CDN });
  } catch {
    return NextResponse.json(unavailableConvergenceAccuracy(), {
      status: 503,
      headers: NO_STORE_HEADERS,
    });
  }
}

/**
 * POST /api/convergence-accuracy — 인증된 내부 크론이 서버 판정을 시작한다.
 * 요청 본문의 경보 내용은 사용하지 않는다.
 */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, WRITE_RATE);
  if (limited) return limited;

  const secret = process.env.INGEST_CRON_SECRET?.trim();
  if (!secret || !verifySecretAttempt(request, "convergence-accuracy-write", bearerToken(request), secret)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  try {
    const { recordServerConvergence } = await import("@/lib/serverConvergenceRecorder");
    const result = await recordServerConvergence(new URL(request.url).origin);
    if (result.failed > 0) {
      return NextResponse.json({ ...result, ok: false, error: "store_unavailable" }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: true, ...result }, { status: 200, headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ ok: false, error: "recording_unavailable" }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
