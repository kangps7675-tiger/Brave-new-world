"use client";

import { useEffect, useMemo, useState } from "react";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { MT } from "@/components/mobile/mobileTerminal";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import {
  TRACK_HORIZONS,
  checkpointText,
  formatPp,
  statusLabel,
  trackRecordHeadline,
  verdictLabel,
  type TrackHorizonHours,
  type VerdictKind,
} from "@/lib/polymarket/trackRecord";
import type {
  PolymarketTrackCheckpoint,
  PolymarketTrackHorizonSummary,
  PolymarketTrackRecordPayload,
  PolymarketTrackRecordRow,
} from "@/lib/polymarket/types";

/**
 * 폰 「증시·물류」의 선행 적중 기록(Track Record) 카드 — IBM 터미널 톤.
 *
 * 데스크톱 `PolymarketTrackRecord`와 같은 `/api/polymarket/track-record`를 읽는다.
 * 알림이 울린 순간의 확률을 적어 두고, 24시간·7일 뒤 Polymarket 시계열에서 그 시각의
 * 값을 다시 읽어 채점한 표를 요약 한 줄 + 펼침 목록으로 보여 준다.
 *
 * 지키는 선
 *  - 기록이 0건이거나 채점이 모자라면 비율을 지어내지 않고 「실측 누적 중」으로 적는다.
 *  - 대기 중·미확인은 적중으로 세지 않는다.
 *  - 읽기 전용이다. 매매를 권하지 않는다.
 */

export type MobileTrackRecordLoadState = "loading" | "ready" | "failed";

function kindTone(kind: VerdictKind): string {
  if (kind === "news") return MT.up;
  if (kind === "whale") return MT.amber;
  return MT.muted;
}

function localTime(epochSec: number, en: boolean): string {
  const date = new Date(epochSec * 1000);
  if (!Number.isFinite(date.getTime())) return "—";
  return date.toLocaleString(en ? "en-GB" : "ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function checkpointOf(row: PolymarketTrackRecordRow, horizonHours: number): PolymarketTrackCheckpoint | null {
  return row.checkpoints.find((cp) => cp.horizonHours === horizonHours) ?? null;
}

function summaryOf(data: PolymarketTrackRecordPayload, horizonHours: number): PolymarketTrackHorizonSummary | null {
  return data.summary.find((entry) => entry.horizonHours === horizonHours) ?? null;
}

export function MobileTrackRecordCard({
  lang,
  data,
  state,
  horizon = TRACK_HORIZONS[0],
  onHorizonChange,
  expanded = false,
  onToggle,
  now,
}: {
  lang: LabelLanguage;
  data: PolymarketTrackRecordPayload | null;
  state: MobileTrackRecordLoadState;
  horizon?: TrackHorizonHours;
  onHorizonChange?: (horizon: TrackHorizonHours) => void;
  expanded?: boolean;
  onToggle?: () => void;
  /** 남은 시간 계산 기준(ms). 없으면 지금 시각 */
  now?: number;
}) {
  const en = lang === "en";
  const nowMs = now ?? Date.now();
  const rows = data?.rows ?? [];
  const summary = data && state === "ready" ? summaryOf(data, horizon) : null;
  const headline = summary ? trackRecordHeadline(summary.overall, lang) : null;
  const ready = state === "ready" && data?.ok === true;

  return (
    <section
      data-mobile-track-record
      data-mobile-track-record-state={state}
      data-mobile-track-record-ok={data?.ok === true ? "1" : "0"}
      className="overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
      aria-label={en ? "Verdict track record" : "선행 적중 기록"}
    >
      <div className="flex items-baseline gap-2 bg-cv-termPanel px-2.5 py-1.5">
        <h3 className={`min-w-0 truncate ${DESK_LABEL}`}>
          {en ? "Verdict track record" : "선행 적중 기록"}
        </h3>
        <span className="shrink-0 font-mono text-micro uppercase tracking-[0.08em] text-cv-termMuted">Polymarket</span>
        <span
          className={`${DESK_NUM} ml-auto shrink-0 text-micro font-normal normal-case tracking-normal text-cv-termMuted`}
          data-mobile-track-record-count
        >
          {state === "loading"
            ? en
              ? "reading…"
              : "읽는 중…"
            : ready
              ? en
                ? `${rows.length} alerts`
                : `${rows.length}건`
              : en
                ? "unconfirmed"
                : "미확인"}
        </span>
      </div>

      <div className="flex items-center gap-1 border-t border-cv-termLine/60 px-2.5 py-1.5" role="group" aria-label={en ? "Scoring horizon" : "채점 시점"}>
        <span className="font-mono text-micro uppercase tracking-[0.08em] text-cv-termMuted">
          {en ? "Horizon" : "채점 시점"}
        </span>
        {TRACK_HORIZONS.map((hours) => {
          const on = hours === horizon;
          return (
            <button
              key={hours}
              type="button"
              onClick={() => onHorizonChange?.(hours)}
              aria-pressed={on}
              data-mobile-track-horizon={hours}
              className={`min-h-[32px] shrink-0 rounded-[2px] border px-2 font-mono text-micro leading-none transition-colors motion-reduce:transition-none ${
                on
                  ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                  : "border-cv-termLine bg-transparent text-cv-text2"
              }`}
            >
              {hours === 24 ? (en ? "24h" : "24시간") : en ? "7d" : "7일"}
            </button>
          );
        })}
        {ready && rows.length > 0 && onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            data-mobile-track-record-toggle
            className="ml-auto min-h-[32px] shrink-0 rounded-[2px] border border-cv-termLine px-2 font-mono text-micro leading-none text-cv-text2 transition-colors active:bg-cv-termLine/40 motion-reduce:transition-none"
          >
            {expanded
              ? en
                ? "Hide rows"
                : "목록 접기"
              : en
                ? `Show ${rows.length} rows`
                : `${rows.length}건 펼치기`}
          </button>
        ) : null}
      </div>

      <div className="border-t border-cv-termLine/60 px-2.5 py-2">
        {state === "loading" ? (
          <p className="font-mono text-micro leading-snug text-cv-termMuted" data-mobile-track-record-loading>
            {en ? "Reading past verdicts…" : "지난 판정을 읽는 중…"}
          </p>
        ) : state === "failed" || !data ? (
          <p className="font-mono text-micro leading-snug text-cv-termMuted" data-mobile-track-record-failed>
            {en
              ? "The track record could not be loaded. This is not the same as «no alerts yet»."
              : "적중 기록을 받지 못했습니다. 「알림 없음」과는 다릅니다."}
          </p>
        ) : !data.ok ? (
          <p className="font-mono text-micro leading-snug text-cv-termMuted" data-mobile-track-record-failed>
            {en
              ? "The track record could not be loaded. This is not the same as «no alerts yet»."
              : "적중 기록을 받지 못했습니다. 「알림 없음」과는 다릅니다."}
          </p>
        ) : (
          <>
            <p
              className={`font-mono text-micro font-semibold leading-snug tabular-nums ${
                headline?.collecting ? "text-cv-text2" : "text-cv-termText"
              }`}
              data-mobile-track-record-headline
              data-mobile-track-record-collecting={headline?.collecting ? "1" : undefined}
              data-mobile-track-record-rate={headline && !headline.collecting ? "1" : undefined}
            >
              {headline ? headline.text : en ? "No summary yet." : "요약을 아직 읽지 못했습니다."}
            </p>

            {summary ? (
              <p className="mt-1 flex flex-wrap gap-x-2 font-mono text-micro leading-snug" data-mobile-track-record-kinds>
                {(["news", "whale", "unknown"] as const).map((kind) => {
                  const tally = summary.byKind[kind];
                  if (!tally || tally.total === 0) return null;
                  return (
                    <span key={kind} style={{ color: kindTone(kind) }} data-mobile-track-kind={kind}>
                      {verdictLabel(kind, lang)}{" "}
                      {tally.decided > 0
                        ? `${tally.held + tally.resolved}/${tally.decided}`
                        : en
                          ? `${tally.total} recorded · awaiting`
                          : `${tally.total}건 · 채점 대기`}
                    </span>
                  );
                })}
              </p>
            ) : null}

            {rows.length === 0 ? (
              <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted" data-mobile-track-record-empty>
                {en
                  ? "Nothing yet. A row appears when a spike alert fires and its 24h check falls due later."
                  : "아직 기록이 없습니다. 급변 알림이 울리면 한 줄이 생기고, 24시간이 지난 뒤에 채점됩니다."}
              </p>
            ) : expanded ? (
              <ul className="mt-1 divide-y divide-cv-termLine/50" data-mobile-track-record-rows>
                {rows.map((row) => {
                  const cp = checkpointOf(row, horizon);
                  const text = cp
                    ? checkpointText(
                        {
                          status: cp.status,
                          deltaPp: cp.deltaPp,
                          pAt: cp.pAt,
                          resolvedOutcome: cp.resolvedOutcome,
                          note: cp.note,
                        },
                        lang,
                        Math.max(0, cp.checkpointAt * 1000 - nowMs),
                      )
                    : statusLabel("unknown", lang);
                  const held = cp?.status === "held" || cp?.status === "resolved";
                  return (
                    <li key={row.id} className="py-1.5" data-mobile-track-record-row={cp?.status ?? "unknown"}>
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro">
                        <span style={{ color: kindTone(row.verdictKind) }}>{verdictLabel(row.verdictKind, lang)}</span>
                        <span className="text-cv-termMuted">{localTime(row.spikeAt, en)}</span>
                        <span className="tabular-nums text-cv-termText">
                          {formatProbabilityPercent(row.pFrom)} → {formatProbabilityPercent(row.pTo)}
                        </span>
                        <span className="tabular-nums" style={{ color: row.deltaPp > 0 ? MT.up : MT.down }}>
                          {formatPp(row.deltaPp)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        {row.url ? (
                          <a
                            href={row.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 flex-1 truncate text-micro text-cv-text2 underline decoration-dotted underline-offset-2"
                            title={row.question}
                          >
                            {row.question} ↗
                          </a>
                        ) : (
                          <span className="min-w-0 flex-1 truncate text-micro text-cv-text2" title={row.question}>
                            {row.question}
                          </span>
                        )}
                        <span className="shrink-0 font-mono text-micro" style={{ color: held ? MT.up : MT.muted }}>
                          {text}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted" data-mobile-track-record-collapsed>
                {en
                  ? "Rows are collapsed. Open the list to see each alert and its 24h / 7d check."
                  : "목록은 접혀 있습니다. 펼치면 알림마다 24시간·7일 채점 결과를 봅니다."}
              </p>
            )}
          </>
        )}
      </div>

      <p className="border-t border-cv-termLine/60 px-2.5 py-1.5 font-mono text-micro leading-snug text-cv-termMuted">
        {en
          ? "Each alert is recorded with the price at that moment. After 24h and 7d the price at that hour is read again from Polymarket's public history. Waiting and unconfirmed rows are not counted as hits."
          : "알림이 울린 순간의 확률을 적어 두고, 24시간·7일이 지나면 Polymarket 공개 시계열에서 그 시각의 값을 다시 읽어 채웁니다. 대기 중·미확인은 적중으로 세지 않습니다."}
      </p>
      <p className="px-2.5 pb-1.5 font-mono text-micro leading-snug text-cv-termMuted">
        {en
          ? "Read only. This is not a call to trade; it only says where the probability went."
          : "읽기 전용입니다. 매매를 권하지 않고 확률이 어디로 갔는지만 적습니다."}
      </p>
    </section>
  );
}

/** 실제 데이터를 받아 카드를 그리는 연결부 — 증시 탭과 더보기에서 함께 쓴다 */
export function MobileTrackRecordLive({ lang, defaultExpanded = false }: { lang: LabelLanguage; defaultExpanded?: boolean }) {
  const [horizon, setHorizon] = useState<TrackHorizonHours>(TRACK_HORIZONS[0]);
  const [data, setData] = useState<PolymarketTrackRecordPayload | null>(null);
  const [state, setState] = useState<MobileTrackRecordLoadState>("loading");
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    setState("loading");
    fetch("/api/polymarket/track-record?limit=40", { cache: "no-store" })
      .then((res) => res.json() as Promise<PolymarketTrackRecordPayload>)
      .then((payload) => {
        if (!alive) return;
        const ok = payload && typeof payload === "object";
        setData(ok ? payload : null);
        setState(ok && payload.ok === true ? "ready" : "failed");
      })
      .catch(() => {
        if (!alive) return;
        setData(null);
        setState("failed");
      });
    return () => {
      alive = false;
    };
  }, []);

  const props = useMemo(
    () => ({
      lang,
      data,
      state,
      horizon,
      onHorizonChange: setHorizon,
      expanded,
      onToggle: () => setExpanded((prev) => !prev),
      now,
    }),
    [lang, data, state, horizon, expanded, now],
  );

  return <MobileTrackRecordCard {...props} />;
}
