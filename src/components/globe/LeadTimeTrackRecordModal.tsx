"use client";

import { useEffect, useState } from "react";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { RETRO_COPY, retroKindLabel } from "@/lib/retroactiveFollowup";
import {
  LEAD_TIME_COLLECTING,
  formatAverageLeadTime,
  formatLeadTimeLabel,
  type LeadTimeCase,
  type LeadTimeRecordPayload,
} from "@/lib/leadTimeRecord";

/**
 * 공개 선행 적중 기록(Track Record) 창 — 선행신호가 후속 속보보다 얼마나 먼저였는지.
 *
 * 재료는 서버의 `GET /api/lead-time-record` 하나다. 발동 기록이 0건이면 숫자를 지어내지 않고
 * 「실측 매칭 수집 중 (0건)」으로 적는다. 저장소를 못 읽었으면 「0건」과 섞지 않고
 * 「기록을 받지 못했습니다」로 적는다.
 *
 * 인과를 단정하지 않는다 — 모든 줄에 「연관 가능성 (미확인)」과 「평시 가동·별개 사안일 가능성」이
 * 붙는다(`RETRO_COPY` · 후속 교차확인 배너와 같은 문구). 읽기 전용이다.
 */

function formatClock(epochMs: number, en: boolean): string {
  if (!Number.isFinite(epochMs)) return "—";
  return new Date(epochMs).toLocaleString(en ? "en-GB" : "ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function LeadTimeRow({ item, en }: { item: LeadTimeCase; en: boolean }) {
  const copyLang = en ? "en" : "ko";
  const newsUrl = safeHttpUrl(item.newsUrl);
  const signalUrl = safeHttpUrl(item.signalUrl);
  const title = en ? item.titleEn : item.titleKo;
  const insight = en ? item.insightEn : item.insightKo;
  const leadLabel = formatLeadTimeLabel(item.leadMinutes, en);
  return (
    <li
      data-lead-time-item={item.id}
      data-lead-time-lead={item.leadMinutes}
      className="border-b border-cv-termLine/70 px-3 py-2.5"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-[2px] border border-cv-amber/50 bg-cv-amber/10 px-1.5 py-0.5 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText">
          {retroKindLabel(item, en)}
        </span>
        {item.provider ? (
          <span className="font-mono text-micro text-cv-termMuted">{item.provider}</span>
        ) : null}
        <span
          data-lead-time-lead-label
          className={`ml-auto font-mono text-micro font-semibold tabular-nums ${
            item.ahead ? "text-cv-ok" : "text-cv-termMuted"
          }`}
        >
          {leadLabel}
        </span>
      </div>

      <p className="mt-1 text-body font-semibold leading-snug text-cv-termText">{title}</p>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-micro text-cv-termText2">
        <span data-lead-time-signal-at>
          {RETRO_COPY.signalLabel[copyLang]} {formatClock(item.signalAt, en)}
        </span>
        <span aria-hidden className="text-cv-amberText">
          →
        </span>
        <span data-lead-time-news-at>
          {RETRO_COPY.newsLabel[copyLang]} {formatClock(item.matchedNewsAt, en)}
        </span>
        <span
          className={`rounded-[2px] border px-1.5 py-0.5 font-semibold tabular-nums ${
            item.ahead
              ? "border-cv-ok/50 bg-cv-ok/10 text-cv-ok"
              : "border-cv-termLine bg-cv-termBg text-cv-termMuted"
          }`}
        >
          {leadLabel}
        </span>
      </div>

      <p className="mt-1.5 text-caption leading-snug text-cv-termText2">
        <span className="text-cv-termMuted">{RETRO_COPY.newsLabel[copyLang]}: </span>
        {item.newsTitle}
        {item.newsSource ? (
          <span className="font-mono text-micro text-cv-termMuted"> ({item.newsSource})</span>
        ) : null}
      </p>

      <p className="mt-1 text-caption leading-snug text-cv-termText">{insight}</p>

      <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
        {RETRO_COPY.relation[item.relation][copyLang]} · {RETRO_COPY.caveat[copyLang]}
      </p>

      {(newsUrl || signalUrl) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-micro">
          {newsUrl ? (
            <a
              href={newsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 text-cv-info transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              {en ? "Open article ↗" : "원문 열기 ↗"}
            </a>
          ) : null}
          {signalUrl ? (
            <a
              href={signalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              {en ? "Signal source ↗" : "선행신호 출처 ↗"}
            </a>
          ) : null}
        </div>
      )}
    </li>
  );
}

export type LeadTimeRecordBoardProps = {
  data: LeadTimeRecordPayload | null;
  loading: boolean;
  failed: boolean;
  en: boolean;
  onRetry?: () => void;
};

/**
 * 창 안쪽 — 순수 표시부(값은 밖에서 온다). 0건·실패·목록 세 상태를 정직하게 가른다.
 * 테스트가 이 컴포넌트를 그대로 그려 확인한다.
 */
export function LeadTimeRecordBoard({ data, loading, failed, en, onRetry }: LeadTimeRecordBoardProps) {
  if (loading) {
    return (
      <div data-lead-time-loading className="px-4 py-6 text-caption text-cv-termText2">
        {en ? "Reading the measured record…" : "실측 기록을 읽는 중…"}
      </div>
    );
  }

  if (failed || !data || data.ok !== true) {
    return (
      <div data-lead-time-failed className="px-4 py-6">
        <p className="text-caption font-semibold text-cv-danger">
          {en
            ? "Could not load the record. This is not the same as zero cases."
            : "기록을 받지 못했습니다. 「0건」과는 다릅니다."}
        </p>
        <p className="mt-1 text-micro leading-snug text-cv-termMuted">
          {en
            ? "The record store did not answer. Try again in a moment."
            : "저장소가 응답하지 않았습니다. 잠시 뒤 다시 열어 주세요."}
        </p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "Try again" : "다시 읽기"}
          </button>
        ) : null}
      </div>
    );
  }

  const summary = data.summary;
  const zero = data.total === 0 || data.status === "collecting";

  return (
    <div data-lead-time-board data-lead-time-status={data.status}>
      <div
        data-lead-time-summary
        className="grid grid-cols-1 gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2.5 sm:grid-cols-3"
      >
        <div className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-2">
          <p className="font-mono text-micro uppercase tracking-[0.08em] text-cv-termMuted">
            {en ? "Verified cases" : "누적 검증 건수"}
          </p>
          <p data-lead-time-verified className="mt-0.5 font-mono text-body font-semibold tabular-nums text-cv-termText">
            {en ? `${summary.verifiedCount}` : `${summary.verifiedCount}건`}
          </p>
        </div>
        <div className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-2">
          <p className="font-mono text-micro uppercase tracking-[0.08em] text-cv-termMuted">
            {en ? "Avg. lead time" : "평균 선행 시간"}
          </p>
          <p data-lead-time-average className="mt-0.5 font-mono text-body font-semibold tabular-nums text-cv-ok">
            {formatAverageLeadTime(summary.averageLeadMinutes, en)}
          </p>
        </div>
        <div className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-2">
          <p className="font-mono text-micro uppercase tracking-[0.08em] text-cv-termMuted">
            {en ? "Ahead by 1m+" : "1분 이상 선행"}
          </p>
          <p data-lead-time-ahead className="mt-0.5 font-mono text-body font-semibold tabular-nums text-cv-termText">
            {en ? `${summary.aheadCount}` : `${summary.aheadCount}건`}
          </p>
        </div>
      </div>

      {zero ? (
        <div data-lead-time-zero className="px-4 py-6">
          <p className="text-body font-semibold text-cv-termText">
            {LEAD_TIME_COLLECTING[en ? "en" : "ko"]}
          </p>
          <p className="mt-1 text-caption leading-snug text-cv-termText2">
            {en
              ? "A row appears here when an earlier signal is actually matched to a follow-up report. No matched records yet."
              : "선행신호가 후속 속보와 실제로 매칭되면 여기에 한 줄씩 쌓입니다. 지금은 아직 매칭된 기록이 없습니다."}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-2 border-b border-cv-termLine/70 bg-cv-termBg px-3 py-1.5">
            <span className="font-mono text-micro uppercase tracking-[0.08em] text-cv-termMuted">
              {en ? "Measured timeline · newest first" : "실측 타임라인 · 최신순"}
            </span>
            <span className="font-mono text-micro text-cv-termMuted">
              {en ? `${data.cases.length} of ${data.total}` : `${data.total}건 중 ${data.cases.length}건`}
            </span>
          </div>
          <ul>
            {data.cases.map((item) => (
              <LeadTimeRow key={item.id} item={item} en={en} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export type LeadTimeTrackRecordModalProps = {
  open: boolean;
  onClose: () => void;
  lang: LabelLanguage;
};

/**
 * 선행 적중 기록 창 — 왼쪽 독 「적중」 칸과 시차 레이더 띠의 「적중 기록」 단추가 연다.
 */
export function LeadTimeTrackRecordModal({ open, onClose, lang }: LeadTimeTrackRecordModalProps) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocus: "[data-lead-time-close]",
  });
  const [state, setState] = useState<{
    loading: boolean;
    failed: boolean;
    data: LeadTimeRecordPayload | null;
    forNonce: number;
  }>({ loading: true, failed: false, data: null, forNonce: -1 });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    const requestNonce = nonce;
    setState({ loading: true, failed: false, data: null, forNonce: requestNonce });
    fetch("/api/lead-time-record?limit=50", { cache: "no-store" })
      .then((res) => res.json() as Promise<LeadTimeRecordPayload>)
      .then((payload) => {
        if (!alive) return;
        const ok = Boolean(payload && payload.ok === true && payload.status !== "unavailable");
        setState({
          loading: false,
          failed: !ok,
          data: payload && typeof payload === "object" ? payload : null,
          forNonce: requestNonce,
        });
      })
      .catch(() => {
        if (!alive) return;
        setState({ loading: false, failed: true, data: null, forNonce: requestNonce });
      });
    return () => {
      alive = false;
    };
  }, [open, nonce]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/75 p-2 sm:p-3 md:p-4 ${zc("gate")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-lead-time-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-time-modal-title"
        tabIndex={-1}
        data-lead-time-modal
        className="flex max-h-[94dvh] w-full max-w-[52rem] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_24px_64px_rgba(0,0,0,0.75)] outline-none"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-cv-termLine bg-cv-termPanel px-4 py-3">
          <div className="min-w-0">
            <p className="font-mono text-micro uppercase tracking-wide text-cv-amberText">
              {en ? "LEAD-TIME TRACK RECORD · MEASURED LOG" : "선행 적중 기록 · 실측 로그"}
            </p>
            <h2
              id="lead-time-modal-title"
              className="mt-0.5 text-lg font-semibold leading-tight text-cv-termText md:text-xl"
            >
              {en ? "How far ahead of the news did the early signal fire?" : "뉴스보다 먼저 튄 신호, 실제로 얼마나 앞섰나"}
            </h2>
            <p className="mt-1 text-micro leading-snug text-cv-termMuted">
              {en
                ? "Each row is an earlier signal matched later to a follow-up report. A possible link, not proven causation."
                : "선행신호가 나중에 붙은 후속 속보와 실제로 매칭된 기록입니다. 인과의 증명이 아니라 「연관 가능성」입니다."}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-lead-time-refresh
              onClick={() => setNonce((n) => n + 1)}
              className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-1 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              {en ? "Refresh" : "새로고침"}
            </button>
            <button
              type="button"
              data-lead-time-close
              onClick={onClose}
              aria-label={en ? "Close the lead-time track record" : "선행 적중 기록 창 닫기"}
              className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-1 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              {en ? "ESC · Close" : "ESC · 닫기"}
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <LeadTimeRecordBoard
            data={state.forNonce === nonce ? state.data : null}
            loading={state.forNonce !== nonce || state.loading}
            failed={state.forNonce === nonce && state.failed}
            en={en}
            onRetry={() => setNonce((n) => n + 1)}
          />
          <p className="border-t border-cv-termLine px-4 py-2.5 text-micro leading-relaxed text-cv-termMuted">
            {en
              ? "Lead time = the follow-up report's published time minus the earlier signal's alert time. Rows are de-duplicated by signal; subscriber identifiers and push endpoints are never exposed. Read-only — this is not investment advice."
              : "선행 시차 = 후속 속보의 발행 시각 − 선행신호가 알림으로 뜬 시각. 같은 신호는 한 건으로 세고, 구독자 식별자·푸시 주소 같은 개인정보는 저장·노출하지 않습니다. 읽기 전용이며 투자 조언이 아닙니다."}
          </p>
        </div>
      </div>
    </div>
  );
}
