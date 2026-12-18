/**
 * 사건 파일 D1 저장.
 * - case_revisions: 추가만
 * - cases: 현재 스냅샷 캐시
 * - 동시 수정은 expectedRev로 거부
 */

import { and, asc, count, desc, eq } from "drizzle-orm";
import type { AppDb } from "@/db/client";
import { caseRevisions, cases } from "@/db/schema";
import {
  sanitizeCaseFile,
  type SanitizeNote,
} from "@/lib/caseFile/sanitizeEvidence";
import { refreshCaseVerdicts } from "@/lib/caseFile/verdict";
import type {
  CaseFile,
  CaseRevisionOp,
  CaseRevisionRecord,
} from "@/lib/caseFile/types";
import { emptyIncident } from "@/lib/caseFile/types";

export class CaseRevConflictError extends Error {
  readonly currentRev: number;
  constructor(currentRev: number) {
    super(`case rev conflict: expected older, current=${currentRev}`);
    this.name = "CaseRevConflictError";
    this.currentRev = currentRev;
  }
}

export class CaseNotFoundError extends Error {
  constructor(caseId: string) {
    super(`case not found: ${caseId}`);
    this.name = "CaseNotFoundError";
  }
}

function revisionRowId(caseId: string, rev: number): string {
  return `${caseId}|${rev}`;
}

function newCaseId(): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `case_${rand.slice(0, 22)}`;
}

function parseSnapshot(json: string): CaseFile {
  const raw = JSON.parse(json) as CaseFile;
  return {
    ...raw,
    incident: raw.incident ?? emptyIncident(),
  };
}

export async function getCaseFile(
  db: AppDb,
  caseId: string,
): Promise<{ caseFile: CaseFile; revisions: CaseRevisionRecord[] } | null> {
  const row = await db.select().from(cases).where(eq(cases.id, caseId)).limit(1);
  if (!row[0]) return null;
  const caseFile = parseSnapshot(row[0].snapshotJson);
  const revRows = await db
    .select()
    .from(caseRevisions)
    .where(eq(caseRevisions.caseId, caseId))
    .orderBy(asc(caseRevisions.rev));
  const revisions: CaseRevisionRecord[] = revRows.map((r) => ({
    caseId: r.caseId,
    rev: r.rev,
    at: r.at,
    op: r.op as CaseRevisionOp,
    payload: JSON.parse(r.payloadJson) as unknown,
    reason: r.reason ?? undefined,
  }));
  return { caseFile, revisions };
}

export type CreateCaseFileResult = {
  caseFile: CaseFile;
  sanitizeNotes: SanitizeNote[];
};

/** 초안을 rev=1로 저장 (근거는 서버 상한표로 검증) */
export async function createCaseFile(
  db: AppDb,
  draft: Omit<CaseFile, "id" | "rev" | "verdict"> &
    Partial<Pick<CaseFile, "id" | "verdict">>,
): Promise<CreateCaseFileResult> {
  const now = new Date().toISOString();
  const id = draft.id?.trim() || newCaseId();
  const { caseFile: sanitized, notes } = sanitizeCaseFile(
    refreshCaseVerdicts({
      id,
      title: draft.title,
      article: draft.article,
      eventType: draft.eventType,
      incident: draft.incident ?? emptyIncident(),
      claims: draft.claims,
      verdict: draft.verdict ?? "unconfirmed",
      rev: 1,
      createdAt: now,
      updatedAt: now,
    }),
  );
  const base = { ...sanitized, id, rev: 1, createdAt: now, updatedAt: now };

  await db.batch([
    db
      .insert(cases)
      .values({
        id: base.id,
        title: base.title ?? null,
        eventType: base.eventType,
        verdict: base.verdict,
        rev: 1,
        snapshotJson: JSON.stringify(base),
        createdAt: now,
        updatedAt: now,
      }),
    db.insert(caseRevisions).values({
      id: revisionRowId(base.id, 1),
      caseId: base.id,
      rev: 1,
      at: now,
      op: "create",
      payloadJson: JSON.stringify({ caseFile: base, sanitizeNotes: notes }),
      reason: null,
    }),
  ]);

  return { caseFile: base, sanitizeNotes: notes };
}

export type ApplyCaseRevisionInput = {
  expectedRev: number;
  op: CaseRevisionOp;
  /** 전체 스냅샷을 넘기거나, 호출 전에 merge한 CaseFile */
  nextCase: CaseFile;
  reason?: string;
};

export type ApplyCaseRevisionResult = {
  caseFile: CaseFile;
  sanitizeNotes: SanitizeNote[];
};

/**
 * 수정 한 건 추가. expectedRev가 DB 현재 rev와 다르면 CaseRevConflictError.
 * nextCase 근거는 서버 상한표로 검증한 뒤 저장한다.
 */
export async function applyCaseRevision(
  db: AppDb,
  caseId: string,
  input: ApplyCaseRevisionInput,
): Promise<ApplyCaseRevisionResult> {
  const existing = await db.select().from(cases).where(eq(cases.id, caseId)).limit(1);
  const row = existing[0];
  if (!row) throw new CaseNotFoundError(caseId);
  if (row.rev !== input.expectedRev) {
    throw new CaseRevConflictError(row.rev);
  }

  const now = new Date().toISOString();
  const nextRev = row.rev + 1;
  const { caseFile: sanitized, notes } = sanitizeCaseFile({
    ...input.nextCase,
    id: caseId,
    incident: input.nextCase.incident ?? emptyIncident(),
    rev: nextRev,
    createdAt: input.nextCase.createdAt ?? row.createdAt,
    updatedAt: now,
  });
  const next = sanitized;

  await db.batch([
    db.insert(caseRevisions).values({
      id: revisionRowId(caseId, nextRev),
      caseId,
      rev: nextRev,
      at: now,
      op: input.op,
      payloadJson: JSON.stringify({
        op: input.op,
        caseFile: next,
        sanitizeNotes: notes,
      }),
      reason: input.reason ?? null,
    }),
    db
      .update(cases)
      .set({
        title: next.title ?? null,
        eventType: next.eventType,
        verdict: next.verdict,
        rev: nextRev,
        snapshotJson: JSON.stringify(next),
        updatedAt: now,
      })
      .where(and(eq(cases.id, caseId), eq(cases.rev, input.expectedRev))),
  ]);

  // batch 후 rev가 안 바뀌었으면 경쟁 조건
  const after = await db.select().from(cases).where(eq(cases.id, caseId)).limit(1);
  if (!after[0] || after[0].rev !== nextRev) {
    throw new CaseRevConflictError(after[0]?.rev ?? row.rev);
  }

  return { caseFile: next, sanitizeNotes: notes };
}

export type PublicCaseRow = {
  id: string;
  title: string | null;
  verdict: string;
  eventType: string;
  updatedAt: string;
};

/** 검색에 나오는 사건만. 비공개 사건은 이 함수로 읽히지 않는다. */
export async function listPublicCases(db: AppDb, limit = 200): Promise<PublicCaseRow[]> {
  const rows = await db
    .select({
      id: cases.id,
      title: cases.title,
      verdict: cases.verdict,
      eventType: cases.eventType,
      updatedAt: cases.updatedAt,
    })
    .from(cases)
    .where(eq(cases.isPublic, 1))
    .orderBy(desc(cases.updatedAt))
    .limit(limit);
  return rows;
}

/** 공개 표시를 켜거나 끈다. 근거·판정이 아니라 노출 설정이라 수정 기록은 남기지 않는다. */
export async function setCasePublic(
  db: AppDb,
  caseId: string,
  isPublic: boolean,
): Promise<void> {
  const existing = await db.select({ id: cases.id }).from(cases).where(eq(cases.id, caseId)).limit(1);
  if (!existing[0]) throw new CaseNotFoundError(caseId);
  await db.update(cases).set({ isPublic: isPublic ? 1 : 0 }).where(eq(cases.id, caseId));
}

export const EDITOR_CASE_LIST_DEFAULT_LIMIT = 100;
export const EDITOR_CASE_LIST_MAX_LIMIT = 200;

export type EditorCaseListItem = {
  id: string;
  title: string | null;
  verdict: string;
  eventType: string;
  isPublic: boolean;
  rev: number;
  createdAt: string;
  updatedAt: string;
};

export type EditorCaseListPage = {
  items: EditorCaseListItem[];
  total: number;
};

/**
 * 편집자용 전체 사건 목록 — 공개·비공개를 모두 읽는다.
 * 근거·본문(snapshotJson)은 싣지 않는다. 인증은 라우트가 먼저 맡는다.
 */
export async function listAllCaseFilesForEditor(
  db: AppDb,
  opts: { limit?: number; offset?: number } = {},
): Promise<EditorCaseListPage> {
  const rawLimit = opts.limit ?? EDITOR_CASE_LIST_DEFAULT_LIMIT;
  const rawOffset = opts.offset ?? 0;
  const limit = Math.min(
    Math.max(Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : EDITOR_CASE_LIST_DEFAULT_LIMIT, 1),
    EDITOR_CASE_LIST_MAX_LIMIT,
  );
  const offset = Math.max(Number.isFinite(rawOffset) ? Math.trunc(rawOffset) : 0, 0);

  const rows = await db
    .select({
      id: cases.id,
      title: cases.title,
      verdict: cases.verdict,
      eventType: cases.eventType,
      isPublic: cases.isPublic,
      rev: cases.rev,
      createdAt: cases.createdAt,
      updatedAt: cases.updatedAt,
    })
    .from(cases)
    .orderBy(desc(cases.updatedAt), desc(cases.id))
    .limit(limit)
    .offset(offset);

  const totalRows = await db.select({ value: count() }).from(cases);
  const total = Number(totalRows[0]?.value ?? 0);

  return {
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      verdict: row.verdict,
      eventType: row.eventType,
      isPublic: row.isPublic === 1,
      rev: row.rev,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
    total,
  };
}
