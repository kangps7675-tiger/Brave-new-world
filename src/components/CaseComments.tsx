"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COMMENT_LIMITS, type CaseComment, type CaseCommentThread } from "@/lib/caseCommentRules";

/**
 * 사안 보고서 하단 토론 — 로그인 없이 닉네임만으로 댓글·답글.
 *
 * 종이 아래에 붙는 각주 같은 칸이다. 둥근 상자·그림자 없이 얇은 선과 여백만 쓴다.
 * 닉네임과 브라우저 토큰은 localStorage에 남겨 다시 치지 않게 하고,
 * 토큰은 서버에서 해시로 바꿔 저장하므로 이 칸은 자기 글만 지울 수 있다.
 */

type Props = {
  /** 사안 id — StackItem.id 그대로 */
  caseId: string;
  en: boolean;
};

const INK = "#141310";
const BODY_INK = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const ALERT_INK = "#8E2A20";

const NICK_KEY = "cv:comment:nick";
const TOKEN_KEY = "cv:comment:token";
const NICK_MAX = COMMENT_LIMITS.nicknameMax;
const BODY_MAX = COMMENT_LIMITS.bodyMax;

function readStorage(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 저장이 막힌 브라우저 — 이번 방문에서만 기억한다
  }
}

function makeToken(): string {
  try {
    const id = crypto.randomUUID();
    if (id) return id.replace(/-/g, "");
  } catch {
    // randomUUID가 없는 브라우저는 아래로
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function ago(iso: string, now: number, en: boolean): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 1) return en ? "just now" : "방금";
  if (min < 60) return en ? `${min}m ago` : `${min}분 전`;
  const hours = Math.round(min / 60);
  if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  const days = Math.round(hours / 24);
  if (days < 7) return en ? `${days}d ago` : `${days}일 전`;
  return iso.slice(0, 10);
}

const ERROR_TEXT: Record<string, { ko: string; en: string }> = {
  nickname: { ko: "닉네임은 2~20자로 적어 주세요.", en: "Nickname needs 2 to 20 characters." },
  body: { ko: "댓글은 2~500자로 적어 주세요.", en: "Comment needs 2 to 500 characters." },
  links: { ko: "링크는 하나까지만 넣을 수 있습니다.", en: "Only one link per comment." },
  cooldown: { ko: "방금 남기셨습니다. 30초 뒤에 다시 써 주세요.", en: "You just posted. Try again in 30 seconds." },
  hourly: { ko: "한 시간에 12개까지 쓸 수 있습니다. 조금 뒤에 다시 써 주세요.", en: "Up to 12 comments an hour. Try again later." },
  daily: { ko: "하루 60개까지 쓸 수 있습니다. 내일 다시 써 주세요.", en: "Up to 60 comments a day. Try again tomorrow." },
  parent: { ko: "답글을 달 댓글이 사라졌습니다. 새로고침해 주세요.", en: "That comment is gone. Refresh the page." },
  token: { ko: "브라우저 저장이 막혀 있습니다. 새로고침해 주세요.", en: "Browser storage is blocked. Refresh the page." },
  forbidden: { ko: "내가 쓴 댓글만 지울 수 있습니다.", en: "You can only delete your own comments." },
  notfound: { ko: "이미 지워진 댓글입니다.", en: "That comment is already gone." },
  unavailable: { ko: "지금은 댓글을 저장하지 못했습니다. 잠시 뒤 다시 써 주세요.", en: "Could not save the comment. Try again shortly." },
  rate_limited: { ko: "잠시 뒤에 다시 시도해 주세요.", en: "Please try again in a moment." },
};

function errorLine(code: string | undefined, en: boolean): string {
  const entry = code ? ERROR_TEXT[code] : undefined;
  if (!entry) return en ? "Something went wrong. Try again." : "문제가 생겼습니다. 다시 시도해 주세요.";
  return en ? entry.en : entry.ko;
}

export function CaseComments({ caseId, en }: Props) {
  const [threads, setThreads] = useState<CaseCommentThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [nickname, setNickname] = useState("");
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const tokenRef = useRef<string>("");

  // 토큰·닉네임은 이 브라우저에만. 토큰은 서버에서 해시로 바뀐다.
  useEffect(() => {
    if (!tokenRef.current) {
      const saved = readStorage(TOKEN_KEY);
      const token = /^[A-Za-z0-9_-]{16,100}$/.test(saved) ? saved : makeToken();
      if (token !== saved) writeStorage(TOKEN_KEY, token);
      tokenRef.current = token;
    }
    const savedNick = readStorage(NICK_KEY);
    if (savedNick) setNickname(savedNick.slice(0, NICK_MAX));
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/case-comments?caseId=${encodeURIComponent(caseId)}`, {
        headers: { "x-comment-token": tokenRef.current },
        cache: "no-store",
      });
      const data = (await res.json()) as { ok?: boolean; threads?: CaseCommentThread[] };
      if (!res.ok || !data.ok || !Array.isArray(data.threads)) {
        setLoadFailed(true);
        return;
      }
      setThreads(data.threads);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const total = useMemo(
    () => threads.reduce((sum, thread) => sum + 1 + thread.replies.length, 0),
    [threads],
  );

  const post = useCallback(
    async (parentId: string | null, text: string) => {
      if (busy) return;
      const nick = nickname.trim();
      if ([...nick].length < 2) {
        setNotice(errorLine("nickname", en));
        return;
      }
      if ([...text.trim()].length < 2) {
        setNotice(errorLine("body", en));
        return;
      }
      setBusy(true);
      setNotice(null);
      try {
        const res = await fetch("/api/case-comments", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-comment-token": tokenRef.current },
          body: JSON.stringify({ caseId, parentId, nickname: nick, body: text }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setNotice(errorLine(data.error ?? (res.status === 429 ? "rate_limited" : "unavailable"), en));
          return;
        }
        writeStorage(NICK_KEY, nick);
        if (parentId) {
          setReplyDraft("");
          setReplyTo(null);
        } else {
          setDraft("");
        }
        await load();
        setNow(Date.now());
      } catch {
        setNotice(errorLine("unavailable", en));
      } finally {
        setBusy(false);
      }
    },
    [busy, caseId, en, load, nickname],
  );

  const remove = useCallback(
    async (id: string) => {
      setBusy(true);
      setNotice(null);
      try {
        const res = await fetch(`/api/case-comments?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: { "x-comment-token": tokenRef.current },
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setNotice(errorLine(data.error ?? "unavailable", en));
          return;
        }
        setPendingDelete(null);
        setThreads((prev) =>
          prev.map((thread) => ({
            ...thread,
            replies: thread.replies.map((reply) =>
              reply.id === id
                ? { ...reply, body: "", nickname: "", deleted: true, mine: false }
                : reply,
            ),
            ...(thread.id === id
              ? { body: "", nickname: "", deleted: true, mine: false }
              : {}),
          })),
        );
      } catch {
        setNotice(errorLine("unavailable", en));
      } finally {
        setBusy(false);
      }
    },
    [en],
  );

  const t = {
    title: en ? "Discussion" : "댓글",
    intro: en ? "No sign-in. A nickname is enough." : "로그인 없이, 닉네임만 있으면 됩니다.",
    nickPlaceholder: en ? "Nickname (2-20)" : "닉네임 (2~20자)",
    bodyPlaceholder: en
      ? "What do you make of this? 2-500 characters."
      : "이 사건, 어떻게 보세요? 2~500자로 적어 주세요.",
    post: en ? "Post" : "남기기",
    posting: en ? "Posting…" : "남기는 중…",
    reply: en ? "Reply" : "답글",
    cancel: en ? "Cancel" : "취소",
    remove: en ? "Delete" : "삭제",
    removeConfirm: en ? "Delete for sure" : "정말 삭제",
    deleted: en ? "The writer deleted this." : "작성자가 지운 댓글입니다.",
    empty: en ? "No comments yet. Yours would be the first." : "아직 댓글이 없습니다. 첫 번째로 남겨 보세요.",
    loading: en ? "Loading comments…" : "댓글을 불러오는 중…",
    loadFailed: en ? "Comments did not load. Refresh to try again." : "댓글을 불러오지 못했습니다. 새로고침해 주세요.",
  };

  const writeForm = (parentId: string | null) => {
    const isReply = parentId != null;
    const value = isReply ? replyDraft : draft;
    const setValue = isReply ? setReplyDraft : setDraft;
    return (
      <div className={isReply ? "mt-2 border-l pl-3" : "mt-3"} style={isReply ? { borderColor: RULE } : undefined}>
        <label className="sr-only" htmlFor={`${caseId}-${parentId ?? "top"}-body`}>
          {isReply ? t.reply : t.title}
        </label>
        <textarea
          id={`${caseId}-${parentId ?? "top"}-body`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={BODY_MAX}
          rows={isReply ? 2 : 3}
          placeholder={t.bodyPlaceholder}
          className="w-full resize-none border px-2 py-1.5 text-body leading-relaxed outline-none"
          style={{ borderColor: RULE, background: "#FBF7EE", color: BODY_INK }}
        />
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
            {value.length}/{BODY_MAX}
          </span>
          <span className="flex items-center gap-2">
            {isReply ? (
              <button
                type="button"
                onClick={() => {
                  setReplyTo(null);
                  setReplyDraft("");
                }}
                className="text-micro underline decoration-1 underline-offset-2"
                style={{ color: MUTED }}
              >
                {t.cancel}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void post(parentId, value)}
              disabled={busy}
              className="border px-2.5 py-1 text-micro font-semibold disabled:opacity-40"
              style={{ borderColor: INK, background: INK, color: "#F5EFE4" }}
            >
              {busy ? t.posting : t.post}
            </button>
          </span>
        </div>
      </div>
    );
  };

  const commentHead = (comment: CaseComment, canReply: boolean) => (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="text-micro font-semibold" style={{ color: INK }}>
        {comment.deleted ? (en ? "deleted" : "지운 글") : comment.nickname}
      </span>
      <span className="font-mono text-micro" style={{ color: FAINT }}>
        {ago(comment.createdAt, now, en)}
      </span>
      {comment.deleted ? null : (
        <span className="ml-auto flex items-center gap-2">
          {comment.mine ? (
            <button
              type="button"
              onClick={() => (pendingDelete === comment.id ? void remove(comment.id) : setPendingDelete(comment.id))}
              disabled={busy}
              className="text-micro underline decoration-1 underline-offset-2 disabled:opacity-40"
              style={{ color: pendingDelete === comment.id ? ALERT_INK : MUTED }}
            >
              {pendingDelete === comment.id ? t.removeConfirm : t.remove}
            </button>
          ) : null}
          {canReply ? (
            <button
              type="button"
              onClick={() => {
                setReplyTo(replyTo === comment.id ? null : comment.id);
                setReplyDraft("");
                setNotice(null);
              }}
              className="text-micro underline decoration-1 underline-offset-2"
              style={{ color: MUTED }}
            >
              {t.reply}
            </button>
          ) : null}
        </span>
      )}
    </div>
  );

  return (
    <section
      aria-label={en ? "Discussion" : "댓글 토론"}
      data-case-comments=""
      className="mt-6 border-t pt-3"
      style={{ borderColor: RULE }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h2 className="font-serif text-caption font-semibold" style={{ color: INK }}>
          {t.title}
          <span className="ml-1.5 font-mono text-micro tabular-nums" style={{ color: FAINT }}>
            {total}
          </span>
        </h2>
        <span className="text-micro" style={{ color: FAINT }}>
          {t.intro}
        </span>
      </div>

      <label className="sr-only" htmlFor={`${caseId}-nick`}>
        {t.nickPlaceholder}
      </label>
      <input
        id={`${caseId}-nick`}
        value={nickname}
        onChange={(event) => setNickname(event.target.value)}
        maxLength={NICK_MAX}
        placeholder={t.nickPlaceholder}
        autoComplete="nickname"
        className="mt-2 w-full border px-2 py-1 text-micro outline-none sm:w-56"
        style={{ borderColor: RULE, background: "#FBF7EE", color: INK }}
      />

      {writeForm(null)}

      {notice ? (
        <p className="mt-1.5 text-micro" style={{ color: ALERT_INK }} role="status">
          {notice}
        </p>
      ) : null}

      <div className="mt-4 border-t pt-2" style={{ borderColor: RULE }}>
        {loading ? (
          <p className="text-micro" style={{ color: FAINT }}>
            {t.loading}
          </p>
        ) : loadFailed ? (
          <p className="text-micro" style={{ color: ALERT_INK }}>
            {t.loadFailed}
          </p>
        ) : threads.length === 0 ? (
          <p className="text-micro" style={{ color: FAINT }}>
            {t.empty}
          </p>
        ) : (
          <ul className="space-y-3">
            {threads.map((thread) => (
              <li key={thread.id} data-case-comment-thread>
                {commentHead(thread, true)}
                {thread.deleted ? (
                  <p className="mt-0.5 text-micro italic" style={{ color: FAINT }}>
                    {t.deleted}
                  </p>
                ) : (
                  <p className="mt-1 whitespace-pre-line text-body leading-relaxed" style={{ color: BODY_INK }}>
                    {thread.body}
                  </p>
                )}
                {replyTo === thread.id ? writeForm(thread.id) : null}
                {thread.replies.length > 0 ? (
                  <ul className="mt-2 space-y-2 border-l pl-3" style={{ borderColor: RULE }}>
                    {thread.replies.map((reply) => (
                      <li key={reply.id} data-case-comment-reply>
                        {commentHead(reply, false)}
                        {reply.deleted ? (
                          <p className="mt-0.5 text-micro italic" style={{ color: FAINT }}>
                            {t.deleted}
                          </p>
                        ) : (
                          <p className="mt-1 whitespace-pre-line text-body leading-relaxed" style={{ color: BODY_INK }}>
                            {reply.body}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-2 text-micro leading-snug" style={{ color: FAINT, opacity: 0.8 }}>
        {en
          ? "This is a reader thread on top of the evidence, not a verdict. Keep it to what you can show."
          : "근거 위에 얹는 독자 토론입니다. 판정이 아니라, 보여 줄 수 있는 것만 적어 주세요."}
      </p>
    </section>
  );
}
