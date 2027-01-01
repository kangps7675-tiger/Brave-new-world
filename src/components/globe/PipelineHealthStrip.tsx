"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { visibleInterval } from "@/lib/visibleInterval";
import type {
  PipelineHealthPayload,
  PipelineHealthStatus,
  PipelineSourceHealth,
} from "@/lib/pipelineHealth";
import type { DataFreshnessCheck, FreshnessStatus } from "@/lib/dataFreshness";
import type {
  PolymarketTrackHorizonSummary,
  PolymarketTrackRecordPayload,
} from "@/lib/polymarket/types";
import { TRACK_HORIZONS, heldShareText, tallyText } from "@/lib/polymarket/trackRecord";
import { DESK_LABEL } from "@/components/globe/desk/DeskPanel";
import type { VerdictAccuracyPayload } from "@/lib/verdictAccuracy";
import {
  outcomeLabel,
  verdictAccuracyCountsText,
  verdictAccuracyHeadline,
  verdictAccuracyNote,
  verdictAccuracyReasonLine,
  verdictAccuracyTheaterLine,
  verdictAccuracyVerdictLine,
} from "@/lib/verdictAccuracy";
import { flashVerdictLabel } from "@/lib/news/flashVerdict";

/**
 * 1차 출처 생존 상태줄 + 원천 영수증·정직성 패널.
 *
 * 지구본 아래 가운데 기둥(실시간 수신 띠 아래)에 작은 알약으로 앉는다.
 *  - 알약 한 줄: 「1차 출처 5/5 정상 · 방금 확인 · 가짜 데이터 0건」
 *  - 누르면 펼쳐지는 패널: 출처별 실시간 상태·지연·확인 시각·갱신 주기·원문 API 직통 링크,
 *    「자료가 없으면 미확인으로 비움」 원칙, 그리고 적중·오탐·미확인 투명성 블록.
 *
 * 지키는 선
 *  - 상태를 만들어 내지 않는다. `/api/pipeline-health`가 실패하면 「확인 불가」로 적는다.
 *  - 적중률을 지어내지 않는다. 기존 적중 기록표(`/api/polymarket/track-record`)의 실측 셈만 옮기고,
 *    기록이 없으면 「실측 누적 중」으로 둔다. 되돌림(오탐)과 미확인은 숨기지 않는다.
 *  - 한/영 모두 같은 정보를 보여 준다.
 */

export type PipelineHealthViewState = "loading" | "ready" | "failed";
export type TrackTransparencyState = "idle" | "loading" | "ready" | "failed";

const HEALTH_POLL_MS = 5 * 60_000;
const CLOCK_TICK_MS = 30_000;

const STATUS_LABEL: Record<PipelineHealthStatus, { ko: string; en: string }> = {
  ok: { ko: "정상", en: "Live" },
  degraded: { ko: "저하", en: "Degraded" },
  down: { ko: "중단", en: "Down" },
};

function statusLabel(status: PipelineHealthStatus, en: boolean): string {
  return STATUS_LABEL[status][en ? "en" : "ko"];
}

function statusDotClass(status: PipelineHealthStatus): string {
  if (status === "ok") return "bg-cv-ok";
  if (status === "degraded") return "bg-cv-warn";
  return "bg-cv-danger";
}

/** 확인 시각 → 「방금 확인 · 3분 전 · 2시간 전 · 1일 전」. 시각을 못 읽으면 null */
export function formatCheckedAge(checkedAtIso: string, nowMs: number, en: boolean): string | null {
  const at = Date.parse(checkedAtIso);
  if (!Number.isFinite(at)) return null;
  const sec = Math.max(0, Math.floor((nowMs - at) / 1000));
  if (sec < 60) return en ? "just now" : "방금 확인";
  const min = Math.floor(sec / 60);
  if (min < 60) return en ? `${min}m ago` : `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return en ? `${hr}h ago` : `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  return en ? `${day}d ago` : `${day}일 전`;
}

function formatClock(checkedAtIso: string): string | null {
  const at = new Date(checkedAtIso);
  if (Number.isNaN(at.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`;
}

const FRESHNESS_LABEL: Record<FreshnessStatus, { ko: string; en: string }> = {
  ok: { ko: "정상", en: "Live" },
  degraded: { ko: "저하", en: "Degraded" },
  down: { ko: "비었거나 묵음", en: "Empty or stale" },
  unknown: { ko: "확인 불가", en: "Unknown" },
};

function freshnessDotClass(status: FreshnessStatus): string {
  if (status === "ok") return "bg-cv-ok";
  if (status === "down") return "bg-cv-danger";
  return "bg-cv-warn";
}

function pillToneClass(payload: PipelineHealthPayload | null, state: PipelineHealthViewState): string {
  if (state === "loading") return "bg-cv-termMuted/60";
  if (state !== "ready" || !payload || payload.ok !== true) return "bg-cv-danger";
  if (payload.summary.down > 0) return "bg-cv-danger";
  if ((payload.freshnessSummary?.down ?? 0) > 0) return "bg-cv-danger";
  if (payload.summary.degraded > 0) return "bg-cv-warn";
  const fresh = payload.freshnessSummary;
  if (fresh && fresh.ok < fresh.total) return "bg-cv-warn";
  if (payload.summary.total === 0) return "bg-cv-termMuted/60";
  return "bg-cv-ok";
}

export type PipelineHealthStripViewProps = {
  lang: LabelLanguage;
  payload: PipelineHealthPayload | null;
  state: PipelineHealthViewState;
  open: boolean;
  nowMs: number;
  onToggle: () => void;
  onClose?: () => void;
  onRefresh?: () => void;
  track?: PolymarketTrackRecordPayload | null;
  trackState?: TrackTransparencyState;
  accuracy?: VerdictAccuracyPayload | null;
  accuracyState?: TrackTransparencyState;
};

/**
 * 사건 배지 판정 적중률 — 폴리마켓 적중률 바로 아래에 붙는 실측 블록.
 * 기록이 없거나 채점이 모자라면 비율을 지어내지 않고 「실측 누적 중 (N건 기록 · 채점 대기)」로 둔다.
 */
function VerdictAccuracyBlock({
  en,
  lang,
  accuracy,
  accuracyState,
}: {
  en: boolean;
  lang: LabelLanguage;
  accuracy: VerdictAccuracyPayload | null;
  accuracyState: TrackTransparencyState;
}) {
  let body: ReactNode;

  if (accuracyState === "idle" || accuracyState === "loading") {
    body = (
      <p className="mt-1 text-cv-termMuted">
        {en ? "Reading measured badge verdicts…" : "실측 배지 판정 기록을 읽는 중…"}
      </p>
    );
  } else if (accuracyState === "failed" || !accuracy || accuracy.ok !== true) {
    body = (
      <p className="mt-1 text-cv-termMuted" data-pipeline-verdict-accuracy-unavailable>
        {en
          ? "Badge verdict accuracy could not be loaded. This is not the same as «no records yet»."
          : "판정 적중률을 받지 못했습니다. 「기록 없음」과는 다릅니다."}
      </p>
    );
  } else {
    const summary = accuracy.summary;
    const collecting = summary.totalRecords === 0 || summary.hitRate == null;
    const lines: Array<{ verdict: string; line: string }> = [];
    for (const entry of summary.byVerdict) {
      const line = verdictAccuracyVerdictLine(entry, lang);
      if (line) lines.push({ verdict: entry.verdict, line });
    }
    const reasonLine = verdictAccuracyReasonLine(summary, lang);
    const theaterLines: Array<{ theater: string; line: string }> = [];
    for (const entry of summary.byTheater) {
      const line = verdictAccuracyTheaterLine(entry, lang);
      if (line) theaterLines.push({ theater: entry.theater, line });
    }
    const recent = accuracy.recent.slice(0, 3);

    body = (
      <>
        <p
          className="mt-1 text-cv-termText"
          data-pipeline-verdict-accuracy-collecting={collecting ? "1" : undefined}
          data-pipeline-verdict-accuracy-rate={collecting ? undefined : "1"}
        >
          {verdictAccuracyHeadline(summary, lang)}
        </p>
        <p className="mt-0.5 text-cv-termMuted" data-pipeline-verdict-accuracy-counts>
          {verdictAccuracyCountsText(summary, lang)}
        </p>
        {lines.map(({ verdict, line }) => (
          <p
            key={verdict}
            className="mt-0.5 text-cv-termText2"
            data-pipeline-verdict-accuracy-line={verdict}
          >
            {line}
          </p>
        ))}
        {reasonLine ? (
          <p className="mt-0.5 text-cv-termMuted" data-pipeline-verdict-accuracy-reasons>
            {reasonLine}
          </p>
        ) : null}
        {theaterLines.map(({ theater, line }) => (
          <p
            key={theater}
            className="mt-0.5 text-cv-termText2"
            data-pipeline-verdict-accuracy-theater={theater}
          >
            {line}
          </p>
        ))}
        {recent.length > 0 ? (
          <div className="mt-1" data-pipeline-verdict-accuracy-recent-list>
            {recent.map((row) => (
              <p
                key={row.id}
                className="mt-0.5 truncate text-cv-termMuted"
                data-pipeline-verdict-accuracy-recent
                title={row.title}
              >
                {`${flashVerdictLabel(row.verdict, lang === "en" ? "en" : "ko")} → ${outcomeLabel(row.outcome, lang)} · ${row.title}`}
              </p>
            ))}
          </div>
        ) : null}
        <p className="mt-1 text-cv-termMuted leading-snug">{verdictAccuracyNote(lang)}</p>
        <a
          href={`/api/og/daily-result?lang=${en ? "en" : "ko"}`}
          target="_blank"
          rel="noopener noreferrer"
          data-daily-result-link
          className="mt-1 inline-block text-cv-termText2 underline underline-offset-2 hover:text-cv-termText"
        >
          {en ? "Today's result card (image)" : "오늘 결과 카드 (이미지)"}
        </a>
      </>
    );
  }

  return (
    <div
      className="mt-2 border-t border-cv-termLine/60 pt-2"
      data-pipeline-verdict-accuracy
      data-pipeline-verdict-accuracy-state={accuracyState}
    >
      <p className="text-cv-termText2">{en ? "Case badge verdict accuracy" : "사건 배지 판정 적중률"}</p>
      {body}
    </div>
  );
}

function TransparencyBlock({
  en,
  lang,
  track,
  trackState,
  accuracy,
  accuracyState,
}: {
  en: boolean;
  lang: LabelLanguage;
  track: PolymarketTrackRecordPayload | null;
  trackState: TrackTransparencyState;
  accuracy: VerdictAccuracyPayload | null;
  accuracyState: TrackTransparencyState;
}) {
  let body: ReactNode;

  if (trackState === "idle" || trackState === "loading") {
    body = (
      <p className="mt-1 text-cv-termMuted">
        {en ? "Reading the measured track record…" : "실측 적중 기록을 읽는 중…"}
      </p>
    );
  } else if (trackState === "failed" || !track || track.ok !== true) {
    body = (
      <p className="mt-1 text-cv-termMuted" data-pipeline-track-unavailable>
        {en
          ? "The track record could not be loaded. This is not the same as «no records yet»."
          : "적중 기록을 받지 못했습니다. 「기록 없음」과는 다릅니다."}
      </p>
    );
  } else {
    const entries: Array<{ hours: number; summary: PolymarketTrackHorizonSummary }> = [];
    for (const hours of TRACK_HORIZONS) {
      const summary = track.summary.find((entry) => entry.horizonHours === hours);
      if (summary && summary.overall.total > 0) entries.push({ hours, summary });
    }

    if (entries.length === 0) {
      body = (
        <p className="mt-1 text-cv-termMuted" data-pipeline-track-collecting>
          {en
            ? "Collecting live measurements — no scored records yet. No hit rate is shown until there is one."
            : "실측 누적 중 — 아직 채점된 기록이 없습니다. 기록이 없을 때 적중률은 지어내지 않습니다."}
        </p>
      );
    } else {
      body = (
        <>
          {entries.map(({ hours, summary }) => {
            const tally = summary.overall;
            const share = heldShareText(tally, lang);
            return (
              <div key={hours} className="mt-1.5" data-pipeline-track-horizon={hours}>
                <p className="text-cv-termText2">
                  <span className="text-cv-termText">
                    {hours === 24 ? (en ? "24h" : "24시간") : en ? "7d" : "7일"}
                  </span>
                  {" · "}
                  <span>{tallyText(tally, lang)}</span>
                  {share ? <span className="text-cv-termText2">{` · ${share}`}</span> : null}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-2 text-cv-termMuted" data-pipeline-track-errors>
                  <span>{en ? `faded (false alarm) ${tally.reverted}` : `되돌림(오탐) ${tally.reverted}`}</span>
                  <span>{en ? `unconfirmed ${tally.unknown}` : `미확인 ${tally.unknown}`}</span>
                  <span>{en ? `waiting ${tally.waiting}` : `대기 ${tally.waiting}`}</span>
                </p>
              </div>
            );
          })}
          <p className="mt-1 text-cv-termMuted">
            {en
              ? "Faded calls and unconfirmed rows are counted, not hidden. The share uses only judged rows as the denominator."
              : "되돌림(오탐)과 미확인은 숨기지 않고 따로 셉니다. 비율은 판정이 끝난 건만 분모로 씁니다."}
          </p>
        </>
      );
    }
  }

  return (
    <div
      className="mt-3 border-t border-cv-termLine pt-2"
      data-pipeline-transparency
      data-pipeline-transparency-state={trackState}
    >
      <p className="text-cv-termText2">
        {en ? "Transparency · early calls, false alarms, unconfirmed" : "투명성 · 선행 포착과 오탐"}
      </p>
      {body}
      <VerdictAccuracyBlock en={en} lang={lang} accuracy={accuracy} accuracyState={accuracyState} />
    </div>
  );
}

function SourceRow({ source, en }: { source: PipelineSourceHealth; en: boolean }) {
  const clock = formatClock(source.checkedAt);
  return (
    <li
      className="border-t border-cv-termLine/60 py-1.5 first:border-t-0 first:pt-0"
      data-pipeline-source={source.id}
      data-pipeline-status={source.status}
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass(source.status)}`} />
        <span className="text-cv-termText">{en ? source.nameEn : source.nameKo}</span>
        <span className="text-cv-termText2">
          {statusLabel(source.status, en)}
          {source.ok ? "" : source.error ? ` · ${source.error}` : ""}
        </span>
        <span className="ml-auto text-cv-termMuted tabular-nums">
          {source.latencyMs != null ? `${source.latencyMs}ms` : "—"}
          {source.httpStatus != null ? ` · HTTP ${source.httpStatus}` : ""}
        </span>
      </div>
      <p className="mt-0.5 text-cv-termMuted">
        {en ? "Updates " : "갱신 "}
        {en ? source.cadenceEn : source.cadenceKo}
        {" · "}
        {en ? source.useEn : source.useKo}
      </p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-cv-termMuted">
        {clock ? <span className="tabular-nums">{en ? `Checked ${clock}` : `확인 ${clock}`}</span> : null}
        <a
          href={source.apiUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-cv-termText2 underline underline-offset-2 hover:text-cv-amberText"
          data-pipeline-api-link={source.id}
        >
          {en ? "Direct API ↗" : "원문 API 직통 ↗"}
        </a>
        <a
          href={source.siteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-cv-termText2 underline underline-offset-2 hover:text-cv-amberText"
          data-pipeline-site-link={source.id}
        >
          {en ? "Source site ↗" : "원천 사이트 ↗"}
        </a>
      </p>
    </li>
  );
}

function FreshnessRow({ check, en }: { check: DataFreshnessCheck; en: boolean }) {
  return (
    <li
      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 border-t border-cv-termLine/60 py-1 first:border-t-0 first:pt-0"
      data-pipeline-freshness={check.id}
      data-pipeline-freshness-status={check.status}
    >
      <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${freshnessDotClass(check.status)}`} />
      <span className="text-cv-termText">{en ? check.nameEn : check.nameKo}</span>
      <span className="text-cv-termText2">{FRESHNESS_LABEL[check.status][en ? "en" : "ko"]}</span>
      <span className="ml-auto text-cv-termMuted tabular-nums">{en ? check.detailEn : check.detailKo}</span>
    </li>
  );
}

/**
 * 서버 렌더로도 그릴 수 있는 순수 화면. 상태는 전부 props로 들어온다 —
 * 테스트가 한/영·정상/저하/실패·기록 없음을 그대로 그려 확인한다.
 */
export function PipelineHealthStripView({
  lang,
  payload,
  state,
  open,
  nowMs,
  onToggle,
  onClose,
  onRefresh,
  track = null,
  trackState = "idle",
  accuracy = null,
  accuracyState = "idle",
}: PipelineHealthStripViewProps) {
  const en = lang === "en";
  const title = en ? "Primary source health and receipts" : "1차 출처 생존 상태와 영수증";
  const ready = state === "ready" && payload != null && payload.ok === true;
  const summary = ready ? payload.summary : null;
  const age = ready ? formatCheckedAge(payload.checkedAt, nowMs, en) : null;
  const checkedClock = ready ? formatClock(payload.checkedAt) : null;
  const paidApi = ready ? payload.paidApi ?? null : null;
  const freshness = ready ? payload.freshness ?? [] : [];
  const freshSummary = ready && freshness.length > 0 ? payload.freshnessSummary ?? null : null;
  const cappedPaid = paidApi ? paidApi.sources.filter((source) => source.capped) : [];

  const head = !ready
    ? state === "loading"
      ? en
        ? "Checking primary sources…"
        : "1차 출처 확인 중…"
      : en
        ? "Primary source status unavailable"
        : "1차 출처 상태 확인 불가"
    : summary && summary.total > 0
      ? en
        ? `Primary sources ${summary.ok}/${summary.total} live`
        : `1차 출처 ${summary.ok}/${summary.total} 정상`
      : en
        ? "Primary source status unavailable"
        : "1차 출처 상태 확인 불가";

  return (
    <div
      className="relative flex justify-center"
      data-pipeline-health-strip
      data-pipeline-health-state={state}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls="pipeline-health-panel"
        aria-label={title}
        title={title}
        data-pipeline-health-toggle
        className={`pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-[2px] border px-2.5 py-1 font-mono text-micro tabular-nums text-cv-termText2 shadow-lg transition ${
          open
            ? "border-cv-amber/70 bg-cv-termBg"
            : "border-cv-termLine bg-cv-termBg hover:border-cv-amber/70 hover:bg-cv-termPanel"
        }`}
      >
        <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${pillToneClass(payload, state)}`} />
        <span className="whitespace-nowrap text-cv-termText">{head}</span>
        {ready && summary && summary.degraded > 0 ? (
          <span className="whitespace-nowrap text-cv-warn">
            {en ? `degraded ${summary.degraded}` : `저하 ${summary.degraded}`}
          </span>
        ) : null}
        {ready && summary && summary.down > 0 ? (
          <span className="whitespace-nowrap text-cv-danger">
            {en ? `down ${summary.down}` : `중단 ${summary.down}`}
          </span>
        ) : null}
        {freshSummary ? (
          <>
            <span aria-hidden className="text-cv-termMuted">
              ·
            </span>
            <span
              className={`whitespace-nowrap ${
                freshSummary.down > 0
                  ? "text-cv-danger"
                  : freshSummary.ok < freshSummary.total
                    ? "text-cv-warn"
                    : "text-cv-termText"
              }`}
              data-pipeline-freshness-pill
            >
              {en
                ? `Core data ${freshSummary.ok}/${freshSummary.total} live`
                : `핵심 데이터 ${freshSummary.ok}/${freshSummary.total} 정상`}
            </span>
          </>
        ) : null}
        {age ? (
          <>
            <span aria-hidden className="text-cv-termMuted">
              ·
            </span>
            <span className="whitespace-nowrap text-cv-termMuted">{age}</span>
          </>
        ) : null}
        {ready ? (
          <>
            <span aria-hidden className="text-cv-termMuted">
              ·
            </span>
            <span className="whitespace-nowrap text-cv-termText2">
              {en ? "0 synthetic records" : "가짜 데이터 0건"}
            </span>
          </>
        ) : null}
        {cappedPaid.length > 0 ? (
          <>
            <span aria-hidden className="text-cv-termMuted">
              ·
            </span>
            <span className="whitespace-nowrap text-cv-warn" data-pipeline-paid-cap>
              {en ? "Paid source cap reached (D1 cache shown)" : "유료 원천 상한 도달(D1 캐시 표시)"}
            </span>
          </>
        ) : null}
      </button>

      {open ? (
        <section
          id="pipeline-health-panel"
          role="region"
          aria-label={title}
          data-pipeline-health-panel
          className="pointer-events-auto absolute bottom-full left-1/2 z-20 mb-1.5 flex max-h-[min(68dvh,30rem)] w-[min(92vw,26rem)] -translate-x-1/2 flex-col overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3 font-mono text-micro tabular-nums text-cv-termText shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className={DESK_LABEL}>{title}</p>
              {ready && checkedClock ? (
                <p className="mt-0.5 text-cv-termMuted tabular-nums">
                  {en ? `Last checked ${checkedClock}` : `마지막 확인 ${checkedClock}`}
                  {payload.cached ? (en ? " · cached up to 5 min" : " · 최대 5분 캐시") : ""}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onRefresh ? (
                <button
                  type="button"
                  onClick={onRefresh}
                  className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText"
                  data-pipeline-health-refresh
                >
                  {en ? "Recheck" : "다시 확인"}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose ?? onToggle}
                aria-label={en ? "Close source health panel" : "출처 상태 패널 닫기"}
                className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText"
                data-pipeline-health-close
              >
                ✕
              </button>
            </div>
          </div>

          <p className="mt-2 rounded-[2px] border border-cv-termLine bg-cv-termRaised px-2 py-1.5 leading-snug text-cv-termText2" data-pipeline-principle>
            {en
              ? "When a source has no data, we leave it blank as unconfirmed. We never fill gaps with invented values or timestamps."
              : "자료가 없으면 미확인으로 비워 둡니다. 없는 값을 추정하거나 지어내 채우지 않습니다."}
          </p>

          {state === "failed" || (state === "ready" && (!payload || payload.ok !== true)) ? (
            <p className="mt-2 text-cv-danger" data-pipeline-health-failed>
              {en
                ? "The status check could not be loaded. This is not 「all live」 — nothing is shown as healthy without a response."
                : "상태 확인을 받지 못했습니다. 「모두 정상」이 아닙니다 — 응답 없이 정상으로 적지 않습니다."}
            </p>
          ) : null}

          {ready ? (
            <ul className="mt-2" data-pipeline-source-list>
              {payload.sources.map((source) => (
                <SourceRow key={source.id} source={source} en={en} />
              ))}
            </ul>
          ) : null}

          {freshness.length > 0 ? (
            <div className="mt-3 border-t border-cv-termLine pt-2" data-pipeline-freshness-list>
              <p className="text-cv-termText2">
                {en ? "Core data · straits and energy futures" : "핵심 데이터 · 해역 선박과 에너지 선물"}
              </p>
              <ul className="mt-1">
                {freshness.map((check) => (
                  <FreshnessRow key={check.id} check={check} en={en} />
                ))}
              </ul>
              <p className="mt-1 text-cv-termMuted leading-snug">
                {en
                  ? "Vessels count as live with a position in the last hour. A quote is stale after two weekdays without a new value."
                  : "선박은 최근 한 시간 안의 위치가 있어야 정상입니다. 시세는 평일 이틀 넘게 새 값이 없으면 묵은 값입니다."}
              </p>
            </div>
          ) : null}

          {paidApi ? (
            <div className="mt-3 border-t border-cv-termLine pt-2" data-pipeline-paid-api>
              <p className="text-cv-termText2">
                {en ? "Paid API daily cap (UTC)" : "유료 API 일일 상한(UTC)"}
                {" · "}
                <span className="tabular-nums text-cv-termMuted">{paidApi.day}</span>
              </p>
              <ul className="mt-1">
                {paidApi.sources.map((source) => (
                  <li
                    key={source.source}
                    className="flex items-center justify-between gap-2 py-0.5"
                    data-pipeline-paid-source={source.source}
                    data-capped={source.capped ? "1" : "0"}
                  >
                    <span className="text-cv-termText2">{en ? source.nameEn : source.nameKo}</span>
                    <span className={`tabular-nums ${source.capped ? "text-cv-warn" : "text-cv-termMuted"}`}>
                      {`${source.calls}/${source.cap}`}
                      {source.capped ? (en ? " · capped" : " · 상한 도달") : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <TransparencyBlock
            en={en}
            lang={lang}
            track={track}
            trackState={trackState}
            accuracy={accuracy}
            accuracyState={accuracyState}
          />

          <p className="mt-2 text-cv-termMuted leading-snug">
            {en
              ? "Status comes from live requests to each primary source (5-minute cache). No fake status is generated."
              : "상태는 각 1차 출처에 실제로 요청한 응답에서만 나옵니다(5분 캐시). 가짜 상태는 만들지 않습니다."}
          </p>
        </section>
      ) : null}
    </div>
  );
}

/**
 * 연결된 상태줄 — 마운트할 때와 5분마다 `/api/pipeline-health`를 읽고,
 * 패널을 열 때만 적중 기록표를 함께 읽는다.
 */
export function PipelineHealthStrip({ lang }: { lang: LabelLanguage }) {
  const [payload, setPayload] = useState<PipelineHealthPayload | null>(null);
  const [state, setState] = useState<PipelineHealthViewState>("loading");
  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [track, setTrack] = useState<PolymarketTrackRecordPayload | null>(null);
  const [trackState, setTrackState] = useState<TrackTransparencyState>("idle");
  const [accuracy, setAccuracy] = useState<VerdictAccuracyPayload | null>(null);
  const [accuracyState, setAccuracyState] = useState<TrackTransparencyState>("idle");

  const loadHealth = useCallback(async (): Promise<{
    payload: PipelineHealthPayload | null;
    state: PipelineHealthViewState;
  }> => {
    try {
      const res = await fetch("/api/pipeline-health", { cache: "no-store" });
      const data = (await res.json()) as PipelineHealthPayload | null;
      if (!res.ok || !data || data.ok !== true || !Array.isArray(data.sources)) {
        return { payload: null, state: "failed" };
      }
      return { payload: data, state: "ready" };
    } catch {
      return { payload: null, state: "failed" };
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const run = () => {
      void loadHealth().then((next) => {
        if (!alive) return;
        setPayload(next.payload);
        setState(next.state);
        setNowMs(Date.now());
      });
    };
    run();
    const stop = visibleInterval(run, HEALTH_POLL_MS, { immediateOnResume: false });
    return () => {
      alive = false;
      stop();
    };
  }, [loadHealth]);

  useEffect(
    () => visibleInterval(() => setNowMs(Date.now()), CLOCK_TICK_MS, { immediateOnResume: false }),
    [],
  );

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setTrackState("loading");
    fetch("/api/polymarket/track-record?limit=40", { cache: "no-store" })
      .then((res) => res.json() as Promise<PolymarketTrackRecordPayload>)
      .then((data) => {
        if (!alive) return;
        if (data && typeof data === "object" && data.ok === true) {
          setTrack(data);
          setTrackState("ready");
        } else {
          setTrack(null);
          setTrackState("failed");
        }
      })
      .catch(() => {
        if (!alive) return;
        setTrack(null);
        setTrackState("failed");
      });
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setAccuracyState("loading");
    fetch("/api/verdict-accuracy?limit=10", { cache: "no-store" })
      .then((res) => res.json() as Promise<VerdictAccuracyPayload>)
      .then((data) => {
        if (!alive) return;
        if (data && typeof data === "object" && data.ok === true) {
          setAccuracy(data);
          setAccuracyState("ready");
        } else {
          setAccuracy(null);
          setAccuracyState("failed");
        }
      })
      .catch(() => {
        if (!alive) return;
        setAccuracy(null);
        setAccuracyState("failed");
      });
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handleRefresh = useCallback(() => {
    void loadHealth().then((next) => {
      setPayload(next.payload);
      setState(next.state);
      setNowMs(Date.now());
    });
  }, [loadHealth]);

  return (
    <PipelineHealthStripView
      lang={lang}
      payload={payload}
      state={state}
      open={open}
      nowMs={nowMs}
      onToggle={() => setOpen((value) => !value)}
      onClose={() => setOpen(false)}
      onRefresh={handleRefresh}
      track={track}
      trackState={trackState}
      accuracy={accuracy}
      accuracyState={accuracyState}
    />
  );
}
