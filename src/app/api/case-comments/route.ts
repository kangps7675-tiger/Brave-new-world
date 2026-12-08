import { NextResponse } from "next/server";
import { clientIpFromRequest, enforceIpRateLimit } from "@/lib/apiRateLimit";
import {
  COMMENT_LIMITS,
  COMMENT_READ_LIMIT,
  COMMENT_WRITE_LIMIT,
  CommentWriteError,
  createCaseComment,
  deleteCaseComment,
  hashClientIp,
  hashClientToken,
  isCaseId,
  isCommentId,
  listCaseComments,
  normalizeClientToken,
  validateCommentInput,
} from "@/lib/caseComments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function tokenFrom(request: Request): string | null {
  return normalizeClientToken(request.headers.get("x-comment-token"));
}

/**
 * 관리자 지우기 — 환경변수 CASE_COMMENTS_ADMIN_TOKEN이 있을 때만 열린다.
 * 없으면 관리자 경로 자체가 없다(fail-closed).
 */
function hasAdminToken(request: Request): boolean {
  const secret = (process.env.CASE_COMMENTS_ADMIN_TOKEN ?? "").trim();
  if (!secret) return false;
  const given = (request.headers.get("x-admin-token") ?? "").trim();
  if (given.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i += 1) {
    diff |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  }
  return diff === 0;
}

/** GET ?caseId= — 사안 하나의 댓글·답글을 시간순으로 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, COMMENT_READ_LIMIT);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const caseId = (searchParams.get("caseId") ?? "").trim();
  if (!isCaseId(caseId)) {
    return NextResponse.json({ ok: false, error: "case" }, { status: 400 });
  }

  const token = tokenFrom(request);
  const viewerTokenHash = token ? await hashClientToken(token) : null;

  try {
    const threads = await listCaseComments(caseId, viewerTokenHash);
    return NextResponse.json(
      { ok: true, threads, count: threads.length },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}

/** POST — 댓글 또는 답글 하나. 닉네임·본문은 서버에서 다시 다듬는다 */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, COMMENT_WRITE_LIMIT);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "json" }, { status: 400 });
  }
  if (typeof raw !== "object" || raw === null) {
    return NextResponse.json({ ok: false, error: "json" }, { status: 400 });
  }
  const body = raw as Record<string, unknown>;

  const caseId = typeof body.caseId === "string" ? body.caseId.trim() : "";
  if (!isCaseId(caseId)) {
    return NextResponse.json({ ok: false, error: "case" }, { status: 400 });
  }

  const rawParent = typeof body.parentId === "string" ? body.parentId.trim() : "";
  const parentId = rawParent.length > 0 ? rawParent : null;
  if (parentId && !isCommentId(parentId)) {
    return NextResponse.json({ ok: false, error: "parent" }, { status: 400 });
  }

  const validated = validateCommentInput({ nickname: body.nickname, body: body.body });
  if (!validated.ok) {
    return NextResponse.json({ ok: false, error: validated.error }, { status: 400 });
  }

  const token = tokenFrom(request);
  if (!token) {
    return NextResponse.json({ ok: false, error: "token" }, { status: 400 });
  }

  try {
    const comment = await createCaseComment({
      caseId,
      parentId,
      nickname: validated.value.nickname,
      body: validated.value.body,
      tokenHash: await hashClientToken(token),
      ipHash: await hashClientIp(clientIpFromRequest(request)),
    });
    return NextResponse.json({ ok: true, comment }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof CommentWriteError) {
      if (error.code === "parent") {
        return NextResponse.json({ ok: false, error: "parent" }, { status: 400 });
      }
      if (error.code === "cooldown" || error.code === "hourly" || error.code === "daily") {
        return NextResponse.json(
          { ok: false, error: error.code },
          {
            status: 429,
            headers: {
              "Cache-Control": "no-store",
              "Retry-After": String(
                error.code === "cooldown" ? COMMENT_LIMITS.cooldownMs / 1000 : 3600,
              ),
            },
          },
        );
      }
      return NextResponse.json({ ok: false, error: error.code }, { status: 400 });
    }
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}

/** DELETE ?id= — 내 브라우저에서 쓴 글만. 서버가 토큰 해시로 확인한다 */
export async function DELETE(request: Request) {
  const limited = enforceIpRateLimit(request, COMMENT_WRITE_LIMIT);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") ?? "").trim();
  if (!isCommentId(id)) {
    return NextResponse.json({ ok: false, error: "id" }, { status: 400 });
  }

  const token = tokenFrom(request);
  const admin = hasAdminToken(request);
  if (!token && !admin) {
    return NextResponse.json({ ok: false, error: "token" }, { status: 400 });
  }

  try {
    const result = await deleteCaseComment({
      id,
      tokenHash: token ? await hashClientToken(token) : "",
      force: admin,
    });
    if (result === "deleted") {
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }
    if (result === "forbidden") {
      return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
    }
    return NextResponse.json({ ok: false, error: "notfound" }, { status: 404 });
  } catch {
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}
