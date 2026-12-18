"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import {
  closeThinkTankReader,
  getThinkTankReaderState,
  subscribeThinkTankReader,
  type ThinkTankReaderTarget,
} from "@/lib/thinkTankReaderStore";

// 양피지 사건 파일(ParchmentDossier)·심층 보고서(DeepReportSidebar)·A4 전보와 같은 색
const PAPER = "#F5EFE4";
const PAPER_HEAD = "#F1E8D5";
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const WELL = "#E4DACA";
const QUOTE_BORDER = "#C8B995";

export type ThinkTankBodyState =
  | { kind: "loading" }
  | { kind: "ready"; paragraphs: string[]; words: number | null }
  | { kind: "unavailable"; reason: string | null };

/**
 * `/api/deep-report-sources/body` 응답을 리더가 그릴 상태로 바꾼다.
 * 문단이 하나라도 있으면 그 문단만 싣는다. 없으면(차단·유료·실패) 「못 불러옴」이고,
 * 여기서 문장을 지어내지 않는다.
 */
export function parseBodyResponse(json: unknown): ThinkTankBodyState {
  const payload = json && typeof json === "object" ? (json as { paragraphs?: unknown; words?: unknown; error?: unknown }) : null;
  const paragraphs = Array.isArray(payload?.paragraphs)
    ? payload.paragraphs.filter((p): p is string => typeof p === "string" && p.trim().length > 0).map((p) => p.trim())
    : [];
  if (paragraphs.length > 0) {
    return { kind: "ready", paragraphs, words: typeof payload?.words === "number" ? payload.words : null };
  }
  const reason = typeof payload?.error === "string" && payload.error.trim() ? payload.error.trim() : null;
  return { kind: "unavailable", reason };
}

/** 발행 시각을 머리말에 쓸 한 줄로. 못 읽으면 빈 문자열 */
export function publishedLabel(value: string | number | null | undefined): string {
  if (value == null || value === "") return "";
  const ms = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(ms)) return typeof value === "string" ? value.trim().slice(0, 24) : "";
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/**
 * 양피지 「싱크탱크 분석 읽기」 창 — 종이와 잉크만으로 짠 한 장.
 *
 * 본문은 `/api/deep-report-sources/body`가 읽어 온 발행처 문단 그대로다. 본문을 불러오지
 * 못하면(발행처 차단·유료·목록에 없는 호스트) 피드가 보낸 요약만 싣고, 원문 링크를 단다.
 * 본문이 없는데 있는 것처럼 쓰지 않는다.
 */
export function ThinkTankReaderSheet({
  lang,
  target,
  body,
  onClose,
}: {
  lang: LabelLanguage;
  target: ThinkTankReaderTarget;
  body: ThinkTankBodyState;
  onClose: () => void;
}) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });

  /**
   * 사건 파일(ParchmentDossier)의 Escape도 document 캡처에서 듣는다.
   * 그보다 먼저(window 캡처) 닫아야 리더 창만 닫히고 사건 파일은 남는다.
   */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const href = safeHttpUrl(target.url);
  const org = target.org?.trim() ?? "";
  const dateText = publishedLabel(target.publishedAt);
  const summary = target.summary?.trim() ?? "";

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/70 p-3 ${zc("toast")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-thinktank-reader-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={en ? `Think tank reader: ${target.title}` : `싱크탱크 분석 읽기: ${target.title}`}
        tabIndex={-1}
        data-thinktank-reader
        className="flex max-h-[88vh] w-full max-w-[46rem] flex-col overflow-hidden border shadow-2xl outline-none"
        style={{
          background: PAPER,
          backgroundColor: PAPER,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(20,19,16,0.022) 0px, rgba(20,19,16,0.022) 1px, transparent 1px, transparent 4px)",
          color: INK,
          borderColor: QUOTE_BORDER,
        }}
      >
        {/* 머리 — 기관·발행 시각·제목, 원문 링크, 닫기 */}
        <div className="shrink-0 border-b px-4 py-3 sm:px-6" style={{ borderColor: RULE, background: PAPER_HEAD }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-micro font-bold uppercase tracking-[0.16em]" style={{ color: MUTED }}>
                THINK TANK READER // {en ? "ANALYSIS" : "싱크탱크 분석"}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                {org ? (
                  <span
                    className="inline-block max-w-full truncate border px-1.5 py-0.5 font-mono text-micro font-bold leading-tight"
                    style={{ borderColor: INK, color: INK }}
                    data-thinktank-reader-org
                  >
                    {org}
                  </span>
                ) : null}
                {dateText ? (
                  <span className="font-mono text-micro tabular-nums leading-tight" style={{ color: MUTED }}>
                    {dateText}
                  </span>
                ) : null}
                {body.kind === "ready" ? (
                  <span className="font-mono text-micro tabular-nums leading-tight" style={{ color: FAINT }}>
                    {en ? `${body.paragraphs.length} paragraphs` : `${body.paragraphs.length}문단`}
                  </span>
                ) : null}
              </div>
              <h2
                className="mt-1.5 font-parchment text-base font-semibold leading-snug sm:text-lg"
                style={{ color: INK }}
                data-thinktank-reader-title
              >
                {target.title}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border px-2 py-1 font-mono text-micro font-bold uppercase leading-tight tracking-[0.06em]"
                  style={{ borderColor: INK, color: INK, background: PAPER }}
                  data-thinktank-reader-source-link
                >
                  {en ? "OPEN ORIGINAL ↗" : "원문 열기 ↗"}
                </a>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                aria-label={en ? "Close think tank reader" : "싱크탱크 리더 닫기"}
                className="flex h-7 w-7 items-center justify-center border font-mono text-caption leading-none"
                style={{ borderColor: INK, color: INK }}
                data-thinktank-reader-close
              >
                ×
              </button>
            </div>
          </div>
        </div>

        {/* 본문 — 불러온 문단 그대로, 아니면 솔직한 안내와 피드 요약 */}
        <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6" data-thinktank-reader-scroll>
          {body.kind === "loading" ? (
            <div data-thinktank-reader-loading>
              <p className="font-mono text-micro uppercase tracking-[0.12em]" style={{ color: MUTED }}>
                {en ? "Loading the original text…" : "원문 본문을 불러오는 중…"}
              </p>
              <div className="mt-3 space-y-2" aria-hidden>
                <div className="h-3 w-[92%]" style={{ background: WELL }} />
                <div className="h-3 w-full" style={{ background: WELL }} />
                <div className="h-3 w-[86%]" style={{ background: WELL }} />
                <div className="h-3 w-[70%]" style={{ background: WELL }} />
              </div>
            </div>
          ) : body.kind === "ready" ? (
            <article data-thinktank-reader-body>
              {body.paragraphs.map((paragraph, index) => (
                <p
                  key={index}
                  className="mt-3 font-parchment text-meta leading-[1.8] first:mt-0"
                  style={{ color: BODY }}
                >
                  {paragraph}
                </p>
              ))}
            </article>
          ) : (
            <div data-thinktank-reader-fallback>
              <div className="border px-3 py-2.5" style={{ borderColor: QUOTE_BORDER, background: WELL }}>
                <p className="font-mono text-micro font-bold leading-snug" style={{ color: INK }}>
                  {en ? "Could not load the original text" : "원문 본문을 직접 불러오지 못했습니다"}
                </p>
                <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
                  {en
                    ? "The publisher blocked automatic reading (paywall or bot wall) or the page could not be read. Nothing is rewritten here."
                    : "발행처가 자동 읽기를 막았거나(유료·차단) 페이지를 읽지 못했습니다. 없는 본문을 지어내지 않습니다."}
                </p>
              </div>

              {summary ? (
                <section className="mt-4" data-thinktank-reader-summary>
                  <p className="font-mono text-micro font-bold uppercase tracking-[0.12em]" style={{ color: FAINT }}>
                    {en ? "Summary from the feed" : "피드가 보낸 요약"}
                  </p>
                  <blockquote
                    className="mt-1 border-l-2 pl-3 font-parchment text-meta leading-relaxed"
                    style={{ borderColor: QUOTE_BORDER, color: BODY }}
                  >
                    {summary}
                  </blockquote>
                </section>
              ) : (
                <p className="mt-3 text-micro" style={{ color: FAINT }} data-thinktank-reader-nosummary>
                  {en ? "The feed carried no summary either." : "피드가 보낸 요약도 없습니다."}
                </p>
              )}

              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-1 border-2 px-3 py-1.5 font-mono text-micro font-bold uppercase leading-tight tracking-[0.08em]"
                  style={{ borderColor: INK, color: INK, background: PAPER }}
                  data-thinktank-reader-open-link
                >
                  {en ? "OPEN ORIGINAL ↗" : "원문 열기 ↗"}
                </a>
              ) : null}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t px-4 py-2 font-mono text-micro leading-snug sm:px-6" style={{ borderColor: RULE, color: FAINT }}>
          {en
            ? "Collected automatically from the publisher's public page, not reviewed. The text belongs to the publisher."
            : "발행처가 공개한 글을 자동으로 읽은 것이며 검수 전입니다. 글의 권리는 발행처에 있습니다."}
        </div>
      </div>
    </div>
  );
}

/**
 * 전역 리더 호스트 — 지구본 화면 맨 위에 한 번 마운트한다.
 * 저장소 상태가 바뀌면 그때 본문을 받아 포털로 양피지 창을 띄운다.
 */
export function ThinkTankReaderModal({ lang }: { lang: LabelLanguage }) {
  const state = useSyncExternalStore(subscribeThinkTankReader, getThinkTankReaderState, getThinkTankReaderState);
  const [mounted, setMounted] = useState(false);
  const [loaded, setLoaded] = useState<{ url: string; at: number; body: ThinkTankBodyState } | null>(null);
  const url = state?.target.url ?? null;
  const at = state?.at ?? 0;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!url) return undefined;
    const controller = new AbortController();
    const requestAt = at;
    void fetch(`/api/deep-report-sources/body?url=${encodeURIComponent(url)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const json: unknown = await res.json().catch(() => null);
        if (!controller.signal.aborted) setLoaded({ url, at: requestAt, body: parseBodyResponse(json) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ url, at: requestAt, body: { kind: "unavailable", reason: "fetch_failed" } });
      });
    return () => controller.abort();
  }, [url, at]);

  if (!mounted || typeof document === "undefined" || !state) return null;
  // 새 글을 열면 받아 둔 본문이 섞이지 않게 그 전까지는 «불러오는 중»으로 그린다
  const body: ThinkTankBodyState =
    loaded && loaded.url === url && loaded.at === at ? loaded.body : { kind: "loading" };

  return createPortal(
    <ThinkTankReaderSheet
      key={`${state.target.url}:${state.at}`}
      lang={lang}
      target={state.target}
      body={body}
      onClose={closeThinkTankReader}
    />,
    document.body,
  );
}
