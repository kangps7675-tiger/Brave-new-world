import { NextResponse } from "next/server";
import { rejectCrossSiteApiRequest } from "@/lib/apiOriginGuard";
import { authorizeCronRequest, unauthorizedResponse } from "@/lib/auth/cronAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";
import { applyNavalPositionDrafts } from "@/lib/navalPositions/store";
import {
  validateNavalPositionOverride,
  type NavalPositionOverrideDraft,
  type NavalPositionRejectReason,
} from "@/lib/navalPositions/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** 한 요청에 넣을 수 있는 최대 업데이트 수 */
const NAVAL_POSITION_UPDATES_MAX = 24;
/** 요청 본문 상한(바이트) */
const MAX_BODY_BYTES = 64 * 1024;

type Rejection = { shipId: string; reasons: NavalPositionRejectReason[] };

function pickUpdates(body: unknown): unknown[] | null {
  if (Array.isArray(body)) return body;
  if (!body || typeof body !== "object") return null;
  const rec = body as Record<string, unknown>;
  if (Array.isArray(rec.updates)) return rec.updates;
  if ("shipId" in rec || "ship_id" in rec) return [rec];
  return null;
}

/**
 * 주요국 항모·키로프급 기함 위치 D1 오버라이드 갱신 (내부 전용).
 *
 * 인증: `Authorization: Bearer <INGEST_CRON_SECRET>` (fail-closed, 상수 시간 비교).
 * 교차 출처 브라우저 요청은 `apiAccessGuard`와 같은 규칙으로 403으로 끊는다.
 *
 * 본문: `{ "updates": [ ... ] }` 또는 배열 또는 단일 항목.
 * 각 항목은 `shipId`(또는 `ship_id`) · `status` · `lat` · `lng` · `locationKo`/`location_ko` ·
 * `locationEn`/`location_en` · `statusLabelKo`/`status_label_ko` · `statusLabelEn`/`status_label_en` ·
 * `asOf`/`as_of` · `evidenceUrl`/`evidence_url` · 선택 `noteKo`/`note_ko` · 선택 `sourceTier`/`source_tier`.
 *
 * 3요소(HTTPS 출처 URL · 유효 asOf · 유효 좌표, (0,0) 제외)와 출처 등급(tier1~3, unverified 제외)을
 * 통과한 항목만 D1에 upsert한다. 하나라도 어긋나면 시드를 건드리지 않고 이유를 돌려준다.
 */
export async function POST(request: Request) {
  const crossSite = rejectCrossSiteApiRequest(request);
  if (crossSite) return crossSite;

  if (!authorizeCronRequest(request, ["INGEST_CRON_SECRET"])) {
    return unauthorizedResponse();
  }

  const contentLength = Number(request.headers.get("content-length") || "");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "payload_too_large", maxBytes: MAX_BODY_BYTES },
      { status: 413, headers: NO_STORE_HEADERS },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_json" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const rawUpdates = pickUpdates(body);
  if (!rawUpdates || rawUpdates.length === 0) {
    return NextResponse.json(
      { error: "updates_required" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  if (rawUpdates.length > NAVAL_POSITION_UPDATES_MAX) {
    return NextResponse.json(
      { error: "too_many_updates", max: NAVAL_POSITION_UPDATES_MAX },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const now = Date.now();
  const drafts: NavalPositionOverrideDraft[] = [];
  const rejected: Rejection[] = [];
  for (const raw of rawUpdates) {
    const result = validateNavalPositionOverride(raw, now);
    if (result.ok) drafts.push(result.value);
    else rejected.push({ shipId: result.shipId, reasons: result.reasons });
  }

  if (drafts.length === 0) {
    return NextResponse.json(
      { ok: false, received: rawUpdates.length, applied: [], rejected },
      { status: 422, headers: NO_STORE_HEADERS },
    );
  }

  const appliedResult = await applyNavalPositionDrafts(drafts);
  if (appliedResult.dbUnavailable) {
    return NextResponse.json(
      {
        ok: false,
        dbUnavailable: true,
        error: "d1_unavailable",
        received: rawUpdates.length,
        applied: [],
        rejected: [...rejected, ...appliedResult.rejected],
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const allRejected = [...rejected, ...appliedResult.rejected];
  const ok = appliedResult.applied.length > 0;
  const status = ok ? 200 : appliedResult.storageErrors > 0 ? 500 : 422;
  return NextResponse.json(
    {
      ok,
      received: rawUpdates.length,
      applied: appliedResult.applied,
      rejected: allRejected,
      updatedAt: new Date().toISOString(),
    },
    { status, headers: NO_STORE_HEADERS },
  );
}
