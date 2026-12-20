import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";
import { computeFlashPhysicalBatch, sanitizeAnchors } from "@/lib/news/flashPhysical.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/flash-physical
 * body: { anchors: [{ id, lat, lng, at, kind: "strike" | "maritime", selfUkmto? }] }
 *
 * 속보 좌표·시각마다 사건 파일과 같은 자동 근거(위성 열점·공습 위협·공습경보·UKMTO)를 보고,
 * 「사건 발생」을 뒷받침한 근거만 돌려준다. 배지를 얼마나 올릴지는 화면이 `flashPhysical.ts`로 정한다.
 * 센서를 못 읽으면 빈 근거로 꾸미지 않고 `unavailable`에 이름을 남긴다.
 */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.flashPhysical);
  if (limited) return limited;

  let body: { anchors?: unknown };
  try {
    body = (await request.json()) as { anchors?: unknown };
  } catch {
    return NextResponse.json({ ok: false, reason: "invalid-json" }, { status: 400, headers: NO_STORE_HEADERS });
  }
  const anchors = sanitizeAnchors(body.anchors);
  if (anchors.length === 0) {
    return NextResponse.json({ ok: true, byId: {} }, { headers: NO_STORE_HEADERS });
  }
  try {
    const db = await getDb();
    const byId = await computeFlashPhysicalBatch(db, anchors);
    return NextResponse.json({ ok: true, byId }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ ok: false, reason: "sensor-unavailable" }, { status: 200, headers: NO_STORE_HEADERS });
  }
}
