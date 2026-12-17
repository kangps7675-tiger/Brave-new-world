import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { listPublicCases } from "@/lib/caseFile/store";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/cases/public — 편집자가 공개로 켠 사건의 제목·판정·유형만.
 * 근거·본문은 싣지 않는다. 비공개 사건은 이 목록에 나오지 않는다.
 */
export async function GET() {
  try {
    const db = await getDb();
    const items = await listPublicCases(db, 200);
    return NextResponse.json(
      { items, fetchedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "read failed";
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
