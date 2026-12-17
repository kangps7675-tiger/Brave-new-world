import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { authorizeCaseEditor, unauthorizedResponse } from "@/lib/caseFile/auth";
import { CaseNotFoundError, setCasePublic } from "@/lib/caseFile/store";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/cases/[id]/public   body: { public: boolean }
 * Authorization: Bearer CASE_EDITOR_SECRET
 * 검색에 나오게 하거나 내린다. 기본은 비공개다.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!authorizeCaseEditor(request)) return unauthorizedResponse();

  const { id } = await context.params;
  const caseId = (id || "").trim();
  if (!caseId) {
    return NextResponse.json({ error: "missing id" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  let body: { public?: unknown };
  try {
    body = (await request.json()) as { public?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (typeof body.public !== "boolean") {
    return NextResponse.json(
      { error: "public must be boolean" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const db = await getDb();
    await setCasePublic(db, caseId, body.public);
    return NextResponse.json({ id: caseId, public: body.public }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof CaseNotFoundError) {
      return NextResponse.json({ error: "not found" }, { status: 404, headers: NO_STORE_HEADERS });
    }
    const message = error instanceof Error ? error.message : "write failed";
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
