/**
 * 사안 하단 토론의 규칙 — 화면(브라우저)과 서버가 같이 쓰는 순수 함수만 모은 곳.
 *
 * 이 파일은 DB를 모른다. 컴포넌트가 한도·검사 규칙을 그대로 가져다 써도
 * 서버 코드(getDb·drizzle)가 브라우저 번들로 끌려가지 않게 하려고 나눠 두었다.
 */

/** 화면·서버가 같이 보는 한도 — 문구와 검사를 한 곳에서 맞춘다 */
export const COMMENT_LIMITS = {
  nicknameMin: 2,
  nicknameMax: 20,
  bodyMin: 2,
  bodyMax: 500,
  /** 본문에 넣을 수 있는 링크 수. 넘으면 스팸으로 본다 */
  maxLinks: 1,
  /** 같은 토큰/IP의 연속 작성 간격 */
  cooldownMs: 30_000,
  /** 같은 토큰/IP의 시간당 작성 수 */
  perHour: 12,
  /** 같은 IP의 하루 작성 수 */
  perDay: 60,
  /** 한 사안에서 한 번에 내려 주는 댓글 수(최신 것부터) */
  listLimit: 300,
} as const;

/** 라우트 인메모리 rate limit — 1차 방어선. 실제 상한은 DB가 센다 */
export const COMMENT_READ_LIMIT = { key: "case-comments-read", limit: 90, windowMs: 60_000 } as const;
export const COMMENT_WRITE_LIMIT = { key: "case-comments-write", limit: 8, windowMs: 60_000 } as const;

export type CommentErrorCode =
  | "case"
  | "parent"
  | "nickname"
  | "body"
  | "links"
  | "token"
  | "cooldown"
  | "hourly"
  | "daily";

export type CaseComment = {
  id: string;
  parentId: string | null;
  nickname: string;
  body: string;
  /** ISO */
  createdAt: string;
  deleted: boolean;
  /** 이 브라우저에서 쓴 글 — 삭제 버튼을 연다 */
  mine: boolean;
};

export type CaseCommentThread = CaseComment & { replies: CaseComment[] };

const CASE_ID = /^[A-Za-z0-9_.:-]{3,120}$/;
const COMMENT_ID = /^[A-Za-z0-9_-]{6,80}$/;
const CLIENT_TOKEN = /^[A-Za-z0-9_-]{16,100}$/;
/** http(s):// · www. 로 시작하는 덩어리 — 링크 수를 셀 때만 쓴다 */
const LINK_TOKEN = /(?:https?:\/\/|www\.)[^\s]+/gi;
/** 태그처럼 보이는 덩어리 — 저장 전에 걷어낸다(React가 한 번 더 이스케이프한다) */
const TAG_TOKEN = /<\/?[a-zA-Z][^>]*>/g;
/** 제어문자·제로폭 — 줄바꿈과 탭은 살린다 */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\uFEFF]/g;

export function isCaseId(value: string): boolean {
  return CASE_ID.test(value);
}

export function isCommentId(value: string): boolean {
  return COMMENT_ID.test(value);
}

/** 헤더로 온 브라우저 토큰 — 형식이 안 맞으면 없는 것으로 본다 */
export function normalizeClientToken(raw: string | null | undefined): string | null {
  const token = (raw ?? "").trim();
  return CLIENT_TOKEN.test(token) ? token : null;
}

/** 닉네임 — 공백 정리·태그 제거·길이 상한. 부족하면 화면에서 다시 받는다 */
export function cleanNickname(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const flat = raw
    .replace(CONTROL_CHARS, "")
    .replace(TAG_TOKEN, "")
    .replace(/\s+/g, " ")
    .trim();
  return [...flat].slice(0, COMMENT_LIMITS.nicknameMax).join("").trim();
}

/** 본문 — 줄바꿈은 살리고 태그·제어문자·끝 공백은 걷어낸다 */
export function cleanBody(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const lines = raw
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS, "")
    .replace(TAG_TOKEN, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, "").trimStart());

  // 빈 줄이 두 줄 넘게 이어지면 한 줄로 — 문단은 살리고 종이만 길어지지 않게
  const kept: string[] = [];
  let blanks = 0;
  for (const line of lines) {
    if (line.length === 0) {
      blanks += 1;
      if (blanks > 1) continue;
    } else {
      blanks = 0;
    }
    kept.push(line);
  }
  const text = kept.join("\n").trim();
  return [...text].slice(0, COMMENT_LIMITS.bodyMax).join("").trim();
}

export function countLinks(text: string): number {
  const found = text.match(LINK_TOKEN);
  return found ? found.length : 0;
}

export type CommentInput = { nickname: string; body: string };

export type ValidateCommentResult =
  | { ok: true; value: CommentInput }
  | { ok: false; error: CommentErrorCode };

/**
 * 저장 전 검사 — 형식은 서버가 정한다(화면 값을 믿지 않는다).
 * 링크가 여럿이거나 링크만 덩그러니 있는 글은 토론이 아니라 광고로 본다.
 */
export function validateCommentInput(raw: { nickname?: unknown; body?: unknown }): ValidateCommentResult {
  const nickname = cleanNickname(raw.nickname);
  if ([...nickname].length < COMMENT_LIMITS.nicknameMin) return { ok: false, error: "nickname" };

  const body = cleanBody(raw.body);
  if ([...body].length < COMMENT_LIMITS.bodyMin) return { ok: false, error: "body" };

  const links = countLinks(body);
  if (links > COMMENT_LIMITS.maxLinks) return { ok: false, error: "links" };
  if (links > 0) {
    const withoutLinks = body.replace(LINK_TOKEN, " ").replace(/\s+/g, " ").trim();
    if ([...withoutLinks].length < COMMENT_LIMITS.bodyMin) return { ok: false, error: "body" };
  }

  return { ok: true, value: { nickname, body } };
}

export type WriteLimitDecision = "ok" | "cooldown" | "hourly" | "daily";

/** 도배 판정 — DB에서 센 값만 받아 계산만 한다(테스트 대상) */
export function decideWriteLimit(input: {
  nowMs: number;
  lastAtMs: number | null;
  hourCount: number;
  dayCount: number;
}): WriteLimitDecision {
  if (input.lastAtMs != null && input.nowMs - input.lastAtMs < COMMENT_LIMITS.cooldownMs) return "cooldown";
  if (input.hourCount >= COMMENT_LIMITS.perHour) return "hourly";
  if (input.dayCount >= COMMENT_LIMITS.perDay) return "daily";
  return "ok";
}

const textEncoder = new TextEncoder();

/** SHA-256 16진 문자열 — 토큰·IP를 원문 대신 남길 때 쓴다 */
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** 브라우저 토큰 → 저장용 해시. 토큰 원문은 어디에도 남기지 않는다 */
export function hashClientToken(token: string): Promise<string> {
  return sha256Hex(`case-comments:token:${token.trim()}`);
}

/** 접속 IP → 저장용 해시. 같은 IP인지만 비교하면 되므로 원문은 필요 없다 */
export function hashClientIp(ip: string): Promise<string> {
  return sha256Hex(`case-comments:ip:${ip.trim() || "unknown"}`);
}

export type CaseCommentRow = {
  id: string;
  caseId: string;
  parentId: string | null;
  nickname: string;
  body: string;
  clientTokenHash: string;
  createdAt: string;
  deletedAt: string | null;
};

function toComment(row: CaseCommentRow, viewerTokenHash: string | null): CaseComment {
  const deleted = Boolean(row.deletedAt);
  return {
    id: row.id,
    parentId: row.parentId,
    // 지운 글은 내용을 내려 보내지 않는다. 흔적만 남겨 답글 위치를 지킨다.
    nickname: deleted ? "" : row.nickname,
    body: deleted ? "" : row.body,
    createdAt: row.createdAt,
    deleted,
    mine: !deleted && viewerTokenHash != null && row.clientTokenHash === viewerTokenHash,
  };
}

/**
 * 납작한 행 → 사안별 스레드. 부모가 상한(300)에 걸려 빠진 답글도 버리지 않고
 * 맨 뒤에 따로 세운다 — 답글이 사라지는 것보다 위치가 어긋나는 편이 낫다.
 */
export function buildCommentThreads(
  rows: readonly CaseCommentRow[],
  viewerTokenHash: string | null,
): CaseCommentThread[] {
  const threads = new Map<string, CaseCommentThread>();
  const ordered: CaseCommentThread[] = [];
  const loose: CaseComment[] = [];

  for (const row of rows) {
    if (row.parentId != null) continue;
    const thread: CaseCommentThread = { ...toComment(row, viewerTokenHash), replies: [] };
    threads.set(row.id, thread);
    ordered.push(thread);
  }

  for (const row of rows) {
    if (row.parentId == null) continue;
    const parent = threads.get(row.parentId);
    const reply = toComment(row, viewerTokenHash);
    if (parent) parent.replies.push(reply);
    else loose.push(reply);
  }

  for (const reply of loose) {
    ordered.push({ ...reply, replies: [] });
  }

  return ordered;
}
