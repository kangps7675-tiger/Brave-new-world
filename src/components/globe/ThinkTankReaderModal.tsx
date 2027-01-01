"use client";

import { OrgVideoStrip } from "@/components/globe/OrgVideoStrip";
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

/** 리더가 보여 줄 번역 상태. loading은 청한 뒤 아직 응답이 없는 동안 */
export type ThinkTankTranslationState = {
  status: "loading" | "ok" | "partial" | "failed";
  /** 번역된 제목. 없으면 null(원문 제목을 쓴다) */
  title: string | null;
  /** 원문 문단과 1:1로 맞춘 번역. null 자리는 원문을 그대로 쓴다 */
  paragraphs: Array<string | null>;
};

/**
 * `/api/deep-report-sources/body?...&translate=1` 응답에서 번역 칸만 꺼낸다.
 * 번역 칸이 없거나 모양이 깨졌으면 null — 부르는 쪽은 번역 실패로 보고 원문을 보여 준다.
 */
export function parseTranslationResponse(json: unknown): ThinkTankTranslationState | null {
  const payload = json && typeof json === "object" ? (json as { translation?: unknown }) : null;
  const raw = payload?.translation;
  if (!raw || typeof raw !== "object") return null;
  const t = raw as { status?: unknown; title?: unknown; paragraphs?: unknown };
  const status = t.status === "ok" || t.status === "partial" ? t.status : "failed";
  const title = typeof t.title === "string" && t.title.trim() ? t.title.trim() : null;
  const paragraphs: Array<string | null> = Array.isArray(t.paragraphs)
    ? t.paragraphs.map((p) => (typeof p === "string" && p.trim() ? p.trim() : null))
    : [];
  return { status, title, paragraphs };
}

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
  translation = null,
  onClose,
}: {
  lang: LabelLanguage;
  target: ThinkTankReaderTarget;
  body: ThinkTankBodyState;
  /** 한국어 모드에서 서버가 채워 준 번역. null이면 아직 번역 중이다 */
  translation?: ThinkTankTranslationState | null;
  onClose: () => void;
}) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  // 한국어 화면에서는 번역을 먼저 보여 주고, 「원문 보기」로 영어 원문을 그대로 볼 수 있다(A4 원문 창과 같은 토글)
  const [showOriginal, setShowOriginal] = useState(false);
  const ko = !en;
  const translatedTitle = ko && !showOriginal ? (translation?.title ?? null) : null;
  const displayTitle = translatedTitle ?? target.title;
  const paragraphText = (index: number, original: string): string => {
    if (!ko || showOriginal) return original;
    const out = translation?.paragraphs?.[index];
    return out && out.trim() ? out : original;
  };
  let translationHint = "";
  if (ko && !showOriginal) {
    if (!translation || translation.status === "loading") translationHint = "번역 중…";
    else if (translation.status === "ok") translationHint = "자동 번역 · 원문은 원문 보기";
    else if (translation.status === "partial") translationHint = "일부 문단만 번역했습니다 · 나머지는 원문";
    else translationHint = "번역을 가져오지 못해 원문을 보여 줍니다";
  }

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
        aria-label={en ? `Think tank reader: ${displayTitle}` : `싱크탱크 분석 읽기: ${displayTitle}`}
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
                {displayTitle}
              </h2>
              {ko ? (
                <div
                  className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-micro"
                  style={{ color: MUTED }}
                  data-thinktank-reader-view-toggle
                >
                  <span className="font-bold uppercase tracking-[0.14em]">본문 언어</span>
                  <button
                    type="button"
                    onClick={() => setShowOriginal(false)}
                    aria-pressed={!showOriginal}
                    data-thinktank-reader-view="translated"
                    className="border px-1.5 py-0.5 font-bold leading-none"
                    style={{
                      borderColor: !showOriginal ? INK : RULE,
                      color: !showOriginal ? INK : MUTED,
                      background: !showOriginal ? PAPER : "transparent",
                    }}
                  >
                    번역 보기
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOriginal(true)}
                    aria-pressed={showOriginal}
                    data-thinktank-reader-view="original"
                    className="border px-1.5 py-0.5 font-bold leading-none"
                    style={{
                      borderColor: showOriginal ? INK : RULE,
                      color: showOriginal ? INK : MUTED,
                      background: showOriginal ? PAPER : "transparent",
                    }}
                  >
                    원문 보기
                  </button>
                  {translationHint ? (
                    <span style={{ color: FAINT }} data-thinktank-reader-translation-hint>
                      {translationHint}
                    </span>
                  ) : null}
                </div>
              ) : null}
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

        <OrgVideoStrip
          org={target.org}
          title={target.title}
          at={typeof target.publishedAt === "number" ? target.publishedAt : target.publishedAt ? Date.parse(target.publishedAt) : null}
          en={en}
          className="shrink-0 border-b px-4 py-2 sm:px-6"
        />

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
            <article data-thinktank-reader-body data-thinktank-reader-view-mode={ko && !showOriginal ? "translated" : "original"}>
              {body.paragraphs.map((paragraph, index) => (
                <p
                  key={index}
                  className="mt-3 font-parchment text-meta leading-[1.8] first:mt-0"
                  style={{ color: BODY }}
                >
                  {paragraphText(index, paragraph)}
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
  const [translated, setTranslated] = useState<{ url: string; at: number; state: ThinkTankTranslationState } | null>(null);
  const url = state?.target.url ?? null;
  const at = state?.at ?? 0;
  const title = state?.target.title ?? "";
  // 본문 응답이 이 글·이 열림 차례에 대해 왔는가
  const bodyLoaded = Boolean(loaded && loaded.url === url && loaded.at === at);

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

  /**
   * 한국어 모드에서 리더를 연 그 글 하나만 번역을 청한다. 본문 응답이 온 뒤에 이어서 부른다.
   * 서버가 D1 번역 캐시(30일)와 하루 글자 상한을 타고, 같은 글을 다시 열면 캐시에서 꺼낸다.
   * 목록·probe와는 무관하다 — 이 요청은 사용자가 리더를 열었을 때만 난다.
   */
  useEffect(() => {
    if (!url || lang !== "ko" || !bodyLoaded) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    // 번역이 오래 걸려도 화면이 영원히 기다리지 않게 — 끊기면 원문과 안내 문구로 남는다
    const timer = setTimeout(() => controller.abort(), 50_000);
    const requestAt = at;
    setTranslated({ url, at: requestAt, state: { status: "loading", title: null, paragraphs: [] } });
    const query = new URLSearchParams({ url, translate: "1", lang: "ko", title });
    void fetch(`/api/deep-report-sources/body?${query.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const json: unknown = await res.json().catch(() => null);
        if (cancelled) return;
        setTranslated({
          url,
          at: requestAt,
          state: parseTranslationResponse(json) ?? { status: "failed", title: null, paragraphs: [] },
        });
      })
      .catch(() => {
        if (!cancelled) setTranslated({ url, at: requestAt, state: { status: "failed", title: null, paragraphs: [] } });
      })
      .finally(() => clearTimeout(timer));
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, at, lang, bodyLoaded, title]);

  if (!mounted || typeof document === "undefined" || !state) return null;
  // 새 글을 열면 받아 둔 본문이 섞이지 않게 그 전까지는 «불러오는 중»으로 그린다
  const body: ThinkTankBodyState = bodyLoaded && loaded ? loaded.body : { kind: "loading" };
  const translation: ThinkTankTranslationState | null =
    translated && translated.url === url && translated.at === at ? translated.state : null;

  return createPortal(
    <ThinkTankReaderSheet
      key={`${state.target.url}:${state.at}`}
      lang={lang}
      target={state.target}
      body={body}
      translation={translation}
      onClose={closeThinkTankReader}
    />,
    document.body,
  );
}
