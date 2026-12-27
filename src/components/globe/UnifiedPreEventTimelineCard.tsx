"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  preEventAxisLabel,
  preEventConfirmationLabel,
  type PreEventConfirmation,
  type UnifiedPreEventTimeline,
  type UnifiedPreEventTimelineEntry,
} from "@/lib/unifiedPreEventTimeline";

/**
 * D-Day 역순 통합 징후 타임라인 카드 — `buildUnifiedPreEventTimeline` 결과를
 * 다크 터미널 세로 타임라인으로 그린다.
 *
 *  - 실제 관측 이벤트만 그린다. 이벤트가 없는 축·시간대는 빈칸으로 둔다(억지로 채우지 않는다).
 *  - 라벨은 D-72h → D-0h 시간 순. 각 줄에 축 · 확인 상태 · UTC 시각 · 사실 1줄 · 출처.
 *  - 값이 없거나 깨진 타임라인(null)이면 아무것도 그리지 않는다.
 */

export type UnifiedPreEventTimelineCardProps = {
  timeline: UnifiedPreEventTimeline | null | undefined;
  lang?: LabelLanguage;
  /** 카드 머리 제목을 바꾼다(선택) */
  title?: string;
  className?: string;
};

const CONFIRMATION_CLASS: Record<PreEventConfirmation, string> = {
  confirmed: "border-cv-ok/60 text-cv-ok",
  reported: "border-cv-amber/50 text-cv-amber",
  unconfirmed: "border-cv-termLine text-cv-termMuted",
};

function axisLabelFor(entry: UnifiedPreEventTimelineEntry, lang: LabelLanguage): string {
  return lang === "en" ? entry.axisLabelEn : entry.axisLabelKo;
}

/** UTC 기준 짧은 표기 — 「12-24 14:20 UTC」. 시간대에 따라 흔들리지 않는다. */
export function timelineUtcStamp(ms: number): string {
  const iso = new Date(ms).toISOString();
  return `${iso.slice(5, 10)} ${iso.slice(11, 16)} UTC`;
}

export function UnifiedPreEventTimelineCard({
  timeline,
  lang = "ko",
  title,
  className = "",
}: UnifiedPreEventTimelineCardProps) {
  if (!timeline || !Array.isArray(timeline.entries) || !Array.isArray(timeline.buckets)) {
    return null;
  }
  const en = lang === "en";
  const heading = title ?? (en ? "D-DAY UNIFIED PRE-EVENT TIMELINE" : "D-DAY 역순 통합 징후 타임라인");
  const state = timeline.totalEvents > 0 ? "live" : "empty";

  return (
    <section
      data-unified-timeline
      data-unified-timeline-state={state}
      data-distinct-axes={timeline.distinctAxesCount}
      data-window-hours={timeline.windowHours}
      className={`rounded-[2px] border border-cv-termLine bg-cv-termPanel/95 p-3 font-mono text-cv-termText ${className}`.trim()}
    >
      <header>
        <p className="text-micro uppercase tracking-[0.12em] text-cv-termMuted">{heading}</p>
        <h3
          data-timeline-headline
          className="mt-0.5 text-meta font-semibold leading-tight text-cv-termText"
        >
          {`D-${timeline.windowHours}h → D-0h · `}
          {en
            ? `${timeline.distinctAxesCount} axes · ${timeline.totalEvents} observed`
            : `독립 축 ${timeline.distinctAxesCount}개 · 관측 ${timeline.totalEvents}건`}
        </h3>
        <p data-timeline-summary className="mt-1 text-micro leading-snug text-cv-termText2">
          {en ? timeline.summary.en : timeline.summary.ko}
        </p>
      </header>

      {timeline.axes.length > 0 ? (
        <ul data-timeline-axis-summary className="mt-2 space-y-1 border-t border-cv-termLine/60 pt-2">
          {timeline.axes.map((axis) => (
            <li
              key={axis.axis}
              data-timeline-axis-summary-item={axis.axis}
              className="text-micro leading-snug text-cv-termText2"
            >
              <span className="font-semibold text-cv-termText">
                {en ? axis.axisLabelEn : axis.axisLabelKo}
              </span>
              <span className="text-cv-amber">{` · ${axis.representative.relativeLabel} · `}</span>
              <span>{axis.representative.title}</span>
              {axis.representative.source ? (
                <span className="text-cv-termMuted">{` · ${axis.representative.source}`}</span>
              ) : null}
              <span className="text-cv-termMuted">
                {` · ${preEventConfirmationLabel(axis.representative.confirmation, lang)}`}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {timeline.buckets.length > 0 ? (
        <ol data-timeline-list className="mt-3 space-y-2">
          {timeline.buckets.map((bucket) => (
            <li
              key={bucket.relativeLabel}
              data-timeline-bucket={bucket.relativeLabel}
              className="grid grid-cols-[3.25rem_1fr] gap-2"
            >
              <span
                data-timeline-bucket-label
                className="pt-0.5 text-micro font-bold leading-none text-cv-amber"
              >
                {bucket.relativeLabel}
              </span>
              <div className="space-y-1.5 border-l border-cv-termLine pl-2.5">
                {bucket.entries.map((entry, idx) => (
                  <article
                    key={`${entry.axis}:${entry.at}:${entry.id ?? idx}`}
                    data-timeline-event
                    data-axis={entry.axis}
                    data-confirmation={entry.confirmation}
                    data-axis-latest={entry.isAxisLatest ? "true" : "false"}
                    className="min-w-0"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        data-timeline-axis
                        className="rounded-[2px] border border-cv-termLine bg-cv-termRaised px-1.5 py-0.5 text-micro font-semibold leading-none text-cv-termText"
                      >
                        {axisLabelFor(entry, lang)}
                      </span>
                      <span
                        data-timeline-confirmation
                        className={`rounded-[2px] border px-1.5 py-0.5 text-micro leading-none ${
                          CONFIRMATION_CLASS[entry.confirmation] ?? CONFIRMATION_CLASS.unconfirmed
                        }`}
                      >
                        {preEventConfirmationLabel(entry.confirmation, lang)}
                      </span>
                      <span className="text-micro text-cv-termMuted">{timelineUtcStamp(entry.at)}</span>
                      {entry.isAxisLatest ? (
                        <span className="text-micro text-cv-termMuted">
                          {en ? "latest for axis" : "축 최신"}
                        </span>
                      ) : null}
                    </div>
                    <p
                      data-timeline-title
                      className="mt-0.5 text-micro leading-snug text-cv-termText"
                    >
                      {entry.title}
                    </p>
                    {entry.source || entry.url ? (
                      <p data-timeline-source className="text-micro leading-snug text-cv-termMuted">
                        {entry.source ? <span>{entry.source}</span> : null}
                        {entry.source && entry.url ? " · " : null}
                        {entry.url ? (
                          <a
                            href={entry.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="underline decoration-cv-termLine underline-offset-2 hover:text-cv-termText"
                          >
                            {en ? "source link" : "원문"}
                          </a>
                        ) : null}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p data-timeline-empty className="mt-3 text-micro leading-snug text-cv-termMuted">
          {en
            ? "No observed event in this window. Nothing is filled in."
            : "이 창에 관측된 이벤트가 없습니다. 빈칸을 채우지 않습니다."}
        </p>
      )}

      {timeline.axesWithoutEvents.length > 0 ? (
        <p data-timeline-absent-axes className="mt-3 text-micro leading-snug text-cv-termMuted">
          {en ? "Axes with no observed event: " : "관측 이벤트가 없는 축: "}
          {timeline.axesWithoutEvents
            .map((axis) => {
              const label = preEventAxisLabel(axis);
              return en ? label.en : label.ko;
            })
            .join(" · ")}
        </p>
      ) : null}

      <p
        data-timeline-note
        className="mt-2 border-t border-cv-termLine/60 pt-1.5 text-micro leading-snug text-cv-termMuted"
      >
        {en ? timeline.note.en : timeline.note.ko}
      </p>
    </section>
  );
}

export default UnifiedPreEventTimelineCard;
