import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { isD1Unavailable } from "@/db";
import { insertSnapshot, loadTrackRecord } from "@/lib/polymarket/trackRecordStore";
import { MAX_ROWS, validateSnapshotInput } from "@/lib/polymarket/trackRecord";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { jsonWithContentEtag } from "@/lib/pollingEtag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET  /api/polymarket/track-record?limit=40 — 적중 기록표 한 벌
 * POST /api/polymarket/track-record — 급변 알림이 울린 순간의 판정을 남긴다
 *
 * 읽을 때 24시간·7일이 지난 발화의 채점을 몇 칸 채운다. 크론을 따로 두지 않는 이유는,
 * 이 표를 보는 순간이 곧 채점이 필요한 순간이라서다. 한 요청에서 채우는 칸 수는
 * `MAX_EVALUATIONS_PER_REQUEST`로 묶어 응답이 느려지지 않게 한다.
 *
 * 화면이 보낸 판정 글자는 읽지 않는다. 판정의 입력(보도·큰손 사실)만 받고 글자는 서버가 뽑는다.
 * 값이 없거나 아직 때가 안 됐으면 «미확인» «대기 중»으로 남는다 — 0이나 적중으로 채우지 않는다.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.polymarketTrackRecordRead);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const rawLimit = Number(searchParams.get("limit"));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(MAX_ROWS, Math.floor(rawLimit)) : MAX_ROWS;

  try {
    const payload = await loadTrackRecord({ limit });
    // 누구에게나 같은 표다 — 읽을 때 채우는 채점 칸이 있어 요청마다 함수가 돌지 않게 엣지 60초.
    // 내용이 같으면 ETag로 304. fetchedAt은 응답마다 달라 지문에서 뺀다.
    return jsonWithContentEtag(request, payload, {
      headers:
        payload.ok === true
          ? publicCacheHeaders(CDN_CACHE.trackRecord)
          : NO_STORE_HEADERS,
      omitKeys: ["fetchedAt"],
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        fetchedAt: new Date().toISOString(),
        rows: [],
        summary: [],
        error: "unavailable",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}

export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.polymarketTrackRecordWrite);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "json" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const validated = validateSnapshotInput(raw, Date.now());
  if (!validated.ok) {
    return NextResponse.json({ ok: false, error: validated.error }, { status: 400, headers: NO_STORE_HEADERS });
  }

  try {
    const saved = await insertSnapshot(validated.value);
    return NextResponse.json(
      { ok: true, recorded: saved.recorded, id: saved.id, verdictKind: validated.value.verdictKind },
      { status: saved.recorded ? 201 : 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isD1Unavailable(error)) {
      // 기록을 못 남긴 것과 «남길 일이 없었다»는 다르다 — 화면은 조용히 넘어간다
      return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
