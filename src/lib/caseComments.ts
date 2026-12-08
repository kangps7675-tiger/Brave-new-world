/**
 * 사안 하단 토론의 저장소 — D1 `case_comments`(drizzle/0048).
 *
 * 검사·한도 규칙은 `caseCommentRules.ts`가 맡고, 이 파일은 DB 읽기·쓰기만 한다.
 * - 브라우저 토큰과 접속 IP는 원문을 저장하지 않고 SHA-256 해시만 남긴다.
 * - 삭제는 행을 지우지 않고 deleted_at만 채운다. 답글이 달린 댓글이 사라지면 대화가 끊긴다.
 * - 도배 상한은 인메모리 rate limit과 별개로, 최근 작성 기록을 DB에서 세어 정한다.
 */
import { and, desc, eq, gte, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { caseComments } from "@/db/schema";
import {
  buildCommentThreads,
  COMMENT_LIMITS,
  decideWriteLimit,
  type CaseComment,
  type CaseCommentRow,
  type CaseCommentThread,
  type CommentErrorCode,
} from "@/lib/caseCommentRules";

export {
  buildCommentThreads,
  COMMENT_LIMITS,
  COMMENT_READ_LIMIT,
  COMMENT_WRITE_LIMIT,
  countLinks,
  decideWriteLimit,
  hashClientIp,
  hashClientToken,
  isCaseId,
  isCommentId,
  normalizeClientToken,
  sha256Hex,
  validateCommentInput,
  cleanBody,
  cleanNickname,
  type CaseComment,
  type CaseCommentThread,
  type CommentErrorCode,
} from "@/lib/caseCommentRules";

export class CommentWriteError extends Error {
  readonly code: CommentErrorCode;
  constructor(code: CommentErrorCode) {
    super(code);
    this.name = "CommentWriteError";
    this.code = code;
  }
}

let tableReady: Promise<void> | null = null;

/**
 * 마이그레이션(0048)이 아직 안 붙은 D1에서도 첫 댓글이 터지지 않게 표를 한 번 만들고 간다.
 * 컬럼 정의는 `drizzle/0048_case_comments.sql`과 같아야 한다.
 */
async function ensureTable(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      const db = await getDb();
      await db.run(
        sql.raw(`CREATE TABLE IF NOT EXISTS case_comments (
          id TEXT PRIMARY KEY NOT NULL,
          case_id TEXT NOT NULL,
          parent_id TEXT,
          nickname TEXT NOT NULL,
          body TEXT NOT NULL,
          client_token_hash TEXT NOT NULL,
          client_ip_hash TEXT NOT NULL,
          created_at TEXT NOT NULL,
          deleted_at TEXT
        )`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_case_comments_case ON case_comments (case_id, created_at)`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_case_comments_parent ON case_comments (parent_id, created_at)`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_case_comments_token ON case_comments (client_token_hash, created_at)`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_case_comments_ip ON case_comments (client_ip_hash, created_at)`),
      );
    })().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  await tableReady;
}

const SELECT_COLUMNS = {
  id: caseComments.id,
  caseId: caseComments.caseId,
  parentId: caseComments.parentId,
  nickname: caseComments.nickname,
  body: caseComments.body,
  clientTokenHash: caseComments.clientTokenHash,
  createdAt: caseComments.createdAt,
  deletedAt: caseComments.deletedAt,
};

/** 사안 하나의 댓글·답글 — 시간순(오래된 것부터)으로 내려 준다 */
export async function listCaseComments(
  caseId: string,
  viewerTokenHash: string | null,
): Promise<CaseCommentThread[]> {
  await ensureTable();
  const db = await getDb();
  const rows = await db
    .select(SELECT_COLUMNS)
    .from(caseComments)
    .where(eq(caseComments.caseId, caseId))
    .orderBy(desc(caseComments.createdAt))
    .limit(COMMENT_LIMITS.listLimit);

  // 최신 N개를 가져와 다시 시간순으로 뒤집는다 — 상한이 걸려도 최근 대화가 남는다
  return buildCommentThreads(rows.slice().reverse(), viewerTokenHash);
}

export async function createCaseComment(options: {
  caseId: string;
  parentId: string | null;
  nickname: string;
  body: string;
  tokenHash: string;
  ipHash: string;
  nowMs?: number;
}): Promise<CaseComment> {
  const nowMs = options.nowMs ?? Date.now();
  await ensureTable();
  const db = await getDb();

  if (options.parentId) {
    const parent = await db
      .select({ id: caseComments.id, caseId: caseComments.caseId, parentId: caseComments.parentId })
      .from(caseComments)
      .where(eq(caseComments.id, options.parentId))
      .limit(1);
    const parentRow = parent[0];
    // 한 단계만 — 답글에 다시 답글을 달면 종이 위에서 읽기 어려워진다
    if (!parentRow || parentRow.caseId !== options.caseId || parentRow.parentId != null) {
      throw new CommentWriteError("parent");
    }
  }

  const sameWriter = or(
    eq(caseComments.clientTokenHash, options.tokenHash),
    eq(caseComments.clientIpHash, options.ipHash),
  );

  const recent = await db
    .select({ createdAt: caseComments.createdAt })
    .from(caseComments)
    .where(sameWriter)
    .orderBy(desc(caseComments.createdAt))
    .limit(1);

  const hourAgo = new Date(nowMs - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();

  const hourRows = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(caseComments)
    .where(and(sameWriter, gte(caseComments.createdAt, hourAgo)));

  const dayRows = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(caseComments)
    .where(and(eq(caseComments.clientIpHash, options.ipHash), gte(caseComments.createdAt, dayAgo)));

  const lastAtRaw = recent[0]?.createdAt ? Date.parse(recent[0].createdAt) : null;
  const decision = decideWriteLimit({
    nowMs,
    lastAtMs: lastAtRaw != null && Number.isFinite(lastAtRaw) ? lastAtRaw : null,
    hourCount: Number(hourRows[0]?.n ?? 0),
    dayCount: Number(dayRows[0]?.n ?? 0),
  });
  if (decision !== "ok") throw new CommentWriteError(decision);

  const row: CaseCommentRow = {
    id: `cm_${randomId()}`,
    caseId: options.caseId,
    parentId: options.parentId,
    nickname: options.nickname,
    body: options.body,
    clientTokenHash: options.tokenHash,
    createdAt: new Date(nowMs).toISOString(),
    deletedAt: null,
  };

  await db.insert(caseComments).values({
    id: row.id,
    caseId: row.caseId,
    parentId: row.parentId,
    nickname: row.nickname,
    body: row.body,
    clientTokenHash: row.clientTokenHash,
    clientIpHash: options.ipHash,
    createdAt: row.createdAt,
    deletedAt: null,
  });

  return {
    id: row.id,
    parentId: row.parentId,
    nickname: row.nickname,
    body: row.body,
    createdAt: row.createdAt,
    deleted: false,
    mine: true,
  };
}

/** 함수 안에서만 쓰는 짧은 id — 16진 16자(64비트)면 충돌 걱정은 없다 */
function randomId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type DeleteCommentResult = "deleted" | "forbidden" | "notfound";

/** 내가 쓴 글만 지울 수 있다 — 토큰 해시가 같은지 서버가 확인한다. force는 관리자 확인 뒤에만 */
export async function deleteCaseComment(options: {
  id: string;
  tokenHash: string;
  force?: boolean;
  nowMs?: number;
}): Promise<DeleteCommentResult> {
  await ensureTable();
  const db = await getDb();
  const rows = await db
    .select({ id: caseComments.id, tokenHash: caseComments.clientTokenHash, deletedAt: caseComments.deletedAt })
    .from(caseComments)
    .where(eq(caseComments.id, options.id))
    .limit(1);
  const row = rows[0];
  if (!row || row.deletedAt) return "notfound";
  if (!options.force && row.tokenHash !== options.tokenHash) return "forbidden";

  await db
    .update(caseComments)
    .set({ deletedAt: new Date(options.nowMs ?? Date.now()).toISOString() })
    .where(eq(caseComments.id, options.id));
  return "deleted";
}
