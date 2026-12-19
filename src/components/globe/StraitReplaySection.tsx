"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { sr, type StraitReplayI18nKey } from "@/lib/straitReplay/i18n";
import { FRED_SERIES_MAP } from "@/lib/straitReplay/fredSeriesMap";
import {
  PRICE_HORIZONS,
  TRAFFIC_HORIZONS,
  type EventKind,
  type OutcomeHorizon,
  type OutcomeRow,
  type StraitEvent,
  type StraitId,
  type StraitReplayResponse,
} from "@/lib/straitReplay/types";

/**
 * 해협 통과량 패널의 해협 줄 안에 붙는 「과거 유사 사건 리플레이」.
 *
 * 접힌 채로 처음 그려지고, 줄을 펼칠 때만 `/api/strait-replay?straitId=...`를
 * 불러온다(첫 화면 부팅 비용 0). 받은 값은 사건별 통행량 변화와 유가·달러·VIX
 * 반응을 표본과 함께 보여 준다. 자료가 없거나 표본이 모자라면 수치를 지어내지 않고
 * 「표본 부족」·미확인으로 둔다.
 */

/** 통과량 패널의 해협 id → 리플레이 API의 해협 id */
const TRANSIT_TO_REPLAY: Record<string, StraitId> = {
  hormuz: "hormuz",
  "bab-el-mandeb": "red_sea_suez",
  suez: "red_sea_suez",
  malacca: "malacca",
};

export function replayStraitIdForTransit(transitId: string): StraitId | null {
  return TRANSIT_TO_REPLAY[transitId] ?? null;
}

const KIND_KEY: Record<EventKind, StraitReplayI18nKey> = {
  attack: "kindAttack",
  seizure: "kindSeizure",
  closure: "kindClosure",
  accident: "kindAccident",
  sanction: "kindSanction",
  drill: "kindDrill",
};

function kindLabel(kind: EventKind, lang: LabelLanguage): string {
  const key = KIND_KEY[kind];
  return key ? sr(key, lang) : kind;
}

function metricLabel(metric: string, lang: LabelLanguage): string {
  if (metric === "traffic_total") return sr("metricTraffic", lang);
  if (metric === "BZ") return sr("metricBrent", lang);
  if (metric === "DXY") return sr("metricDxy", lang);
  if (metric === "VIX") return sr("metricVix", lang);
  return metric;
}

function attributionLabel(
  attribution: { id: string; label: string },
  lang: LabelLanguage,
): string {
  if (attribution.id === "portwatch") return sr("attributionPortwatch", lang);
  if (attribution.id === "fred") return sr("attributionFed", lang);
  return attribution.label;
}

function fmtPct(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return "—";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

function pctClass(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct) || pct === 0) return "text-cv-termMuted";
  return pct > 0 ? "text-cv-up" : "text-cv-down";
}

function eventTitle(event: StraitEvent, en: boolean): string {
  return en ? event.titleEn || event.titleKo : event.titleKo;
}

function outcomeFor(
  outcomes: readonly OutcomeRow[],
  eventId: string,
  metric: string,
  horizon: OutcomeHorizon,
): OutcomeRow | undefined {
  return outcomes.find(
    (o) => o.eventId === eventId && o.metric === metric && o.horizon === horizon,
  );
}

function TrafficSparkline({
  series,
  eventOn,
  lang,
}: {
  series: StraitReplayResponse["trafficSeries"];
  eventOn: string;
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  if (series.length < 2) return null;
  const values = series.map((p) => p.vesselCount);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const W = 120;
  const H = 28;
  const PAD = 2;
  const x = (i: number) => PAD + (i / (series.length - 1)) * (W - PAD * 2);
  const y = (v: number) => PAD + (1 - (v - min) / span) * (H - PAD * 2);
  const points = series
    .map((p, i) => `${x(i).toFixed(1)},${y(p.vesselCount).toFixed(1)}`)
    .join(" ");
  const eventIndex = series.findIndex((p) => p.date === eventOn);

  return (
    <figure
      data-strait-replay-traffic
      className="rounded-[2px] border border-cv-termLine/50 bg-cv-termPanel/60 px-1.5 py-1"
    >
      <figcaption className="flex items-baseline justify-between gap-2 text-micro text-cv-termMuted">
        <span className="min-w-0 truncate">{sr("trafficChart", lang)}</span>
        <span className={`${DESK_NUM} shrink-0`}>
          {min}–{max} {en ? "ships/day" : "척/일"}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={sr("timelineAria", lang)}
        className="mt-0.5 block h-8 w-full text-cv-info"
      >
        {eventIndex >= 0 ? (
          <line
            x1={x(eventIndex)}
            y1={0}
            x2={x(eventIndex)}
            y2={H}
            stroke="currentColor"
            strokeOpacity="0.4"
            strokeDasharray="2 2"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <p className={`${DESK_NUM} mt-0.5 flex justify-between text-micro text-cv-termMuted`}>
        <span>{series[0]!.date}</span>
        <span>{eventOn}</span>
        <span>{series[series.length - 1]!.date}</span>
      </p>
    </figure>
  );
}

function DistributionList({
  lang,
  distributions,
  metric,
  horizons,
}: {
  lang: LabelLanguage;
  distributions: StraitReplayResponse["distributions"];
  metric: string;
  horizons: readonly OutcomeHorizon[];
}) {
  const rows = horizons
    .map((h) => distributions.find((d) => d.metric === metric && d.horizon === h))
    .filter((d): d is NonNullable<typeof d> => Boolean(d));
  if (rows.length === 0) return null;

  return (
    <li data-strait-replay-metric={metric} className="py-0.5">
      <p className="text-micro font-semibold text-cv-text2">
        {metricLabel(metric, lang)}
      </p>
      <ul className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
        {rows.map((d) => (
          <li
            key={d.horizon}
            data-strait-replay-dist={`${d.metric}:${d.horizon}`}
            className="text-micro text-cv-termMuted"
          >
            <span className={`${DESK_NUM} text-cv-termText3`}>{d.horizon}</span>{" "}
            {d.insufficient ? (
              <span data-strait-replay-insufficient>
                {sr("insufficient", lang, { n: d.sampleSize })}
              </span>
            ) : (
              <span className={DESK_NUM}>
                <span className={`font-semibold ${pctClass(d.median)}`}>
                  {fmtPct(d.median)}
                </span>{" "}
                <span className="text-cv-termMuted">
                  [{fmtPct(d.min)}~{fmtPct(d.max)}] n={d.sampleSize}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}

export type StraitReplayBodyProps = {
  lang: LabelLanguage;
  data: StraitReplayResponse;
  onSelectEvent?: (eventId: string) => void;
};

/**
 * 리플레이 응답을 그리는 순수 본체 — 상태 없이 받은 자료만 그린다(테스트·SSR용).
 */
export function StraitReplayBody({ lang, data, onSelectEvent }: StraitReplayBodyProps) {
  const en = lang === "en";

  if (!data.event) {
    return (
      <div
        data-strait-replay-body
        data-strait-replay-empty
        className="mt-1 rounded-[2px] border border-cv-termLine/50 bg-cv-termBg/80 px-1.5 py-1"
      >
        <p className="text-micro leading-snug text-cv-termMuted">{sr("empty", lang)}</p>
      </div>
    );
  }

  const focus = data.event;
  const events = [focus, ...data.similarEvents];
  const hasTraffic = data.distributions.some((d) => d.metric === "traffic_total");
  const priceEntries = FRED_SERIES_MAP.filter((entry) =>
    data.distributions.some((d) => d.metric === entry.metric),
  );

  return (
    <div
      data-strait-replay-body
      className="mt-1 space-y-1.5 rounded-[2px] border border-cv-termLine/50 bg-cv-termBg/80 px-1.5 py-1.5"
    >
      <p
        data-strait-replay-banner
        className="flex flex-wrap items-center gap-1 text-micro leading-snug text-cv-termMuted"
      >
        <span>{sr("historyBanner", lang, { n: data.sampleSize })}</span>
        {data.isSynthetic ? (
          <span
            data-strait-replay-sample
            className="rounded-[2px] border border-cv-warn/40 bg-cv-warn/15 px-1 font-semibold text-cv-warn"
          >
            {sr("sampleBadge", lang)}
          </span>
        ) : null}
      </p>

      {data.calmNote && data.lastEventOn ? (
        <p data-strait-replay-calm className="text-micro text-cv-termMuted">
          {sr("calm", lang, { date: data.lastEventOn })}
        </p>
      ) : null}

      <label className="block">
        <span className="block text-micro text-cv-termMuted">
          {sr("selectEvent", lang)}
        </span>
        <select
          data-strait-replay-event-select
          value={focus.id}
          onChange={(e) => onSelectEvent?.(e.target.value)}
          className={`${DESK_NUM} mt-0.5 block w-full rounded-[2px] border border-cv-termLine/70 bg-cv-termPanel px-1 py-0.5 text-micro text-cv-termText outline-none focus-visible:border-cv-info`}
        >
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.occurredOn} · {kindLabel(e.kind, lang)} · {eventTitle(e, en)}
            </option>
          ))}
        </select>
      </label>

      <div
        data-strait-replay-event={focus.id}
        className="rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel/70 px-1.5 py-1"
      >
        <p className="flex flex-wrap items-baseline gap-1.5 text-micro text-cv-termMuted">
          <span className={`${DESK_NUM} text-cv-text2`}>{focus.occurredOn}</span>
          <span className="rounded-[2px] border border-cv-termLine/70 bg-cv-termRaised px-1 text-cv-text2">
            {kindLabel(focus.kind, lang)}
          </span>
          {focus.isSynthetic ? (
            <span className="text-cv-warn">{sr("sampleBadge", lang)}</span>
          ) : null}
        </p>
        <p className="mt-0.5 text-meta font-semibold leading-snug text-cv-termText">
          {eventTitle(focus, en)}
        </p>
        {focus.sourceUrls.length > 0 ? (
          <p className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-micro">
            {focus.sourceUrls.map((s, i) => (
              <a
                key={`${s.url}-${i}`}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
              >
                {s.label} ↗
              </a>
            ))}
          </p>
        ) : null}
      </div>

      {data.trafficSeries.length >= 2 ? (
        <TrafficSparkline
          series={data.trafficSeries}
          eventOn={focus.occurredOn}
          lang={lang}
        />
      ) : null}

      {hasTraffic || priceEntries.length > 0 ? (
        <div data-strait-replay-distributions className="rounded-[2px] border border-cv-termLine/50 bg-cv-termPanel/40 px-1.5 py-1">
          {hasTraffic ? (
            <>
              <p className="text-micro font-semibold uppercase tracking-[0.08em] text-cv-amberText">
                {sr("trafficChart", lang)}
              </p>
              <ul className="mt-0.5">
                <DistributionList
                  lang={lang}
                  distributions={data.distributions}
                  metric="traffic_total"
                  horizons={TRAFFIC_HORIZONS}
                />
              </ul>
            </>
          ) : null}
          {priceEntries.length > 0 ? (
            <>
              <p className="mt-1 border-t border-cv-termLine/40 pt-1 text-micro font-semibold uppercase tracking-[0.08em] text-cv-amberText">
                {sr("priceChart", lang)}
              </p>
              <ul className="mt-0.5">
                {priceEntries.map((entry) => (
                  <DistributionList
                    key={entry.metric}
                    lang={lang}
                    distributions={data.distributions}
                    metric={entry.metric}
                    horizons={PRICE_HORIZONS}
                  />
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}

      <div data-strait-replay-similar className="rounded-[2px] border border-cv-termLine/50 bg-cv-termPanel/40 px-1.5 py-1">
        <p className="text-micro font-semibold uppercase tracking-[0.08em] text-cv-amberText">
          {sr("similar", lang)} ({data.similarEvents.length})
        </p>
        {data.similarEvents.length === 0 ? (
          <p className="mt-0.5 text-micro text-cv-termMuted">
            {sr("similarEmpty", lang)}
          </p>
        ) : (
          <ul className="mt-0.5">
            {data.similarEvents.map((e) => {
              const traffic5 = outcomeFor(data.outcomes, e.id, "traffic_total", "D+5");
              const brent1 = outcomeFor(data.outcomes, e.id, "BZ", "D+1");
              const brent5 = outcomeFor(data.outcomes, e.id, "BZ", "D+5");
              return (
                <li
                  key={e.id}
                  className="border-t border-cv-termLine/40 py-1 first:border-t-0 first:pt-0"
                >
                  <button
                    type="button"
                    data-strait-replay-similar-event={e.id}
                    onClick={() => onSelectEvent?.(e.id)}
                    className="block w-full rounded-[2px] text-left hover:bg-cv-termRaised/50 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-info"
                    aria-label={
                      en
                        ? `${e.occurredOn} ${kindLabel(e.kind, lang)} — load this event`
                        : `${e.occurredOn} ${kindLabel(e.kind, lang)} — 이 사건으로 불러오기`
                    }
                  >
                    <span className="flex items-baseline gap-1.5">
                      <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
                        {e.occurredOn}
                      </span>
                      <span className="shrink-0 rounded-[2px] border border-cv-termLine/70 bg-cv-termRaised px-1 text-micro text-cv-text2">
                        {kindLabel(e.kind, lang)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-micro text-cv-termText">
                        {eventTitle(e, en)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap gap-x-2 text-micro text-cv-termMuted">
                      <span>
                        {sr("metricTraffic", lang)} D+5{" "}
                        <span className={`${DESK_NUM} ${pctClass(traffic5?.deltaPct)}`}>
                          {fmtPct(traffic5?.deltaPct)}
                        </span>
                      </span>
                      <span>
                        {sr("metricBrent", lang)} D+1{" "}
                        <span className={`${DESK_NUM} ${pctClass(brent1?.deltaPct)}`}>
                          {fmtPct(brent1?.deltaPct)}
                        </span>
                      </span>
                      <span>
                        {sr("metricBrent", lang)} D+5{" "}
                        <span className={`${DESK_NUM} ${pctClass(brent5?.deltaPct)}`}>
                          {fmtPct(brent5?.deltaPct)}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {data.dataThrough ? (
        <p className={`${DESK_NUM} text-micro text-cv-termMuted`} data-strait-replay-through>
          {sr("dataThrough", lang, { date: data.dataThrough })}
        </p>
      ) : null}

      {data.attributions.length > 0 ? (
        <p
          data-strait-replay-attributions
          className="flex flex-wrap gap-x-2 gap-y-0.5 text-micro text-cv-termMuted"
        >
          <span>{sr("attribution", lang)}:</span>
          {data.attributions.map((a) => (
            <a
              key={a.id}
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              title={a.note}
              className="text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
            >
              {attributionLabel(a, lang)} ↗
            </a>
          ))}
        </p>
      ) : null}

      <p className="text-micro leading-snug text-cv-termMuted">
        {sr("disclaimer", lang)}
      </p>
    </div>
  );
}

type LoadState =
  | { status: "idle"; data: null }
  | { status: "loading"; data: null }
  | { status: "error"; data: null }
  | { status: "ok"; data: StraitReplayResponse };

export type StraitReplaySectionProps = {
  lang: LabelLanguage;
  replayStraitId: StraitId;
  /** 펼쳐졌는지 — 접힌 동안에는 아무 요청도 보내지 않는다 */
  open: boolean;
  onToggle: () => void;
};

export function StraitReplaySection({
  lang,
  replayStraitId,
  open,
  onToggle,
}: StraitReplaySectionProps) {
  const [state, setState] = useState<LoadState>({ status: "idle", data: null });
  const requestSeq = useRef(0);
  const askedRef = useRef(false);
  const eventIdRef = useRef<string | null>(null);

  const load = useCallback(
    (eventId: string | null) => {
      const seq = ++requestSeq.current;
      eventIdRef.current = eventId;
      setState({ status: "loading", data: null });
      const query = new URLSearchParams({ straitId: replayStraitId });
      if (eventId) query.set("eventId", eventId);
      fetch(`/api/strait-replay?${query.toString()}`)
        .then((res) => {
          if (!res.ok) throw new Error(`strait-replay ${res.status}`);
          return res.json() as Promise<StraitReplayResponse>;
        })
        .then((data) => {
          if (requestSeq.current !== seq) return;
          setState({ status: "ok", data });
        })
        .catch(() => {
          if (requestSeq.current !== seq) return;
          setState({ status: "error", data: null });
        });
    },
    [replayStraitId],
  );

  // 처음 펼쳐질 때 한 번만 — 접힌 채로는 부팅·렌더 어느 쪽에서도 요청하지 않는다
  useEffect(() => {
    if (!open || askedRef.current) return;
    askedRef.current = true;
    load(null);
  }, [open, load]);

  return (
    <div
      data-strait-replay={replayStraitId}
      data-strait-replay-open={open ? "true" : "false"}
      className="mt-1 border-t border-cv-termLine/40 pt-1"
    >
      <button
        type="button"
        data-strait-replay-toggle={replayStraitId}
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-1.5 rounded-[2px] px-0.5 py-0.5 text-left hover:bg-cv-termRaised/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-info"
      >
        <span className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-amberText">
          {sr("toggle", lang)}
        </span>
        <span aria-hidden className="shrink-0 font-mono text-micro text-cv-termMuted">
          {open ? "▾" : "▸"}
        </span>
      </button>

      {open ? (
        state.status === "error" ? (
          <div
            data-strait-replay-error
            className="mt-1 flex items-center justify-between gap-2 rounded-[2px] border border-cv-termLine/50 bg-cv-termPanel/60 px-1.5 py-1"
          >
            <p className="min-w-0 text-micro leading-snug text-cv-termMuted">
              {sr("error", lang)}
            </p>
            <button
              type="button"
              onClick={() => load(eventIdRef.current)}
              className="shrink-0 rounded-[2px] border border-cv-termLine/70 px-1.5 py-0.5 text-micro text-cv-text2 hover:bg-cv-termRaised hover:text-cv-termText"
            >
              {sr("retry", lang)}
            </button>
          </div>
        ) : state.status === "ok" && state.data ? (
          <StraitReplayBody
            lang={lang}
            data={state.data}
            onSelectEvent={(id) => load(id)}
          />
        ) : (
          <p
            data-strait-replay-loading
            className="mt-1 px-0.5 text-micro text-cv-termMuted"
          >
            {sr("loading", lang)}
          </p>
        )
      ) : null}
    </div>
  );
}
