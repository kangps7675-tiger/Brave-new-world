import { NextResponse } from "next/server";
import { enforceIpRateLimit, type RateLimitConfig } from "@/lib/apiRateLimit";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { unavailableConvergenceAccuracy, type ConvergenceAccuracyPayload } from "@/lib/convergenceScoring";
import { parseConvergenceAlertReports } from "@/lib/convergenceAlertReport";
import { loadConvergenceAccuracy, recordConvergenceAlerts } from "@/lib/convergenceScoringStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 누구에게나 같은 표 — 60초 기억·CDN 60초(s-maxage=60, swr=120) */
const CONVERGENCE_ACCURACY_CDN = publicCacheHeaders({ sMaxAge: 60, swr: 120 });
const READ_RATE: RateLimitConfig = { key: "convergence-accuracy-read", limit: 30, windowMs: 60_000 };
const WRITE_RATE: RateLimitConfig = { key: "convergence-accuracy-write", limit: 30, windowMs: 60_000 };

/**
 * GET /api/convergence-accuracy — 수렴 경보 72시간 적중률 (공개 읽기)
 *
 * 전선 수렴 Flash 감시자가 보고한 경보(`convergence_alert_records`)와 이미 모아 둔 무료 사건
 * (UKMTO 공식 해안 사건 · 좌표가 붙은 확인 뉴스)만으로 「경보 뒤 72시간·600km 안에 실제 사건이
 * 있었나」를 채점해 누적 적중률을 돌려준다.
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
 * POST /api/convergence-accuracy — 수렴 경보 발화 보고 (전선 수렴 Flash 감시자 전용)
 *
 * 본문: `{ alerts: [{ flashpointId, triggeredAt, axes, axisCount, tier }, ...] }` 또는 단일 객체.
 *  - flashpointId 는 알려진 화약고 id 여야 한다. 중심·범위는 서버가 화약고 정의에서 채운다.
 *  - 같은 화약고·같은 6시간 버킷은 `INSERT OR IGNORE` 로 한 건이다(브라우저 수만큼 쌓이지 않는다).
 *  - 잡힌 항목은 `rejected` 에 이유와 함께 돌려준다 — 조용히 버리지 않는다.
 */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, WRITE_RATE);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const now = Date.now();
  const { records, rejected } = parseConvergenceAlertReports(body, now);
  if (records.length === 0) {
    return NextResponse.json(
      { ok: false, error: rejected.length > 0 ? "invalid_report" : "no_alerts", rejected },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const result = await recordConvergenceAlerts(records, now);
    if (result.inserted === 0 && result.skipped === 0 && result.failed > 0) {
      return NextResponse.json(
        { ok: false, error: "store_unavailable", received: records.length, rejected },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      {
        ok: true,
        received: records.length,
        inserted: result.inserted,
        skipped: result.skipped,
        failed: result.failed,
        rejected,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "store_unavailable", received: records.length, rejected },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}

/** 응답 타입 재수출 — 컴포넌트·테스트가 같은 모양을 본다 */
export type { ConvergenceAccuracyPayload };
