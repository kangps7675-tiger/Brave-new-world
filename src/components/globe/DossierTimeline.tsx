"use client";

import { useMemo } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import {
  buildDossierTimeline,
  timelineDayOnlyNote,
  timelineStepClock,
  timelineStepLabel,
  timelineStepOffset,
  timelineSummaryLine,
  TIMELINE_ATTRIBUTION,
} from "@/lib/dossierTimeline";

/**
 * 사건 전파 타임라인 — 최초 발신 → 외신·교차 → 공식 발표.
 *
 * 한 사건에 붙은 시각만 시간순으로 놓는다. 시각이 하나뿐이거나 시간차가 없으면
 * `buildDossierTimeline`이 null을 돌려주고 이 카드는 통째로 사라진다.
 * 없는 단계를 채우지 않고, 정부 문서처럼 날짜만 아는 단계는 "날짜만"이라고 적는다.
 */

const INK = "#141310";
const MUTED = "#5B4F3D";
const BODY = "#3A3327";
const RULE = "#DDD4C3";

export type DossierTimelineProps = {
  en: boolean;
  item: StackItem;
  articles?: readonly RelatedArticle[];
  docs?: readonly OfficialDocMeta[];
};

export function DossierTimeline({ en, item, articles = [], docs = [] }: DossierTimelineProps) {
  const timeline = useMemo(
    () => buildDossierTimeline({ item, articles, docs, en }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.at, item.times?.publishedAt, articles, docs, en],
  );

  if (!timeline) return null;

  const summary = timelineSummaryLine(timeline, en);
  const omittedLine =
    timeline.omitted > 0
      ? en
        ? `${timeline.omitted} more step(s) not shown.`
        : `${timeline.omitted}단계는 접었습니다.`
      : null;

  return (
    <section aria-label={en ? "How this event spread" : "사건 전파"} data-dossier-timeline>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
          {en ? "How it spread" : "사건 전파"}
        </h3>
        <span className="text-micro" style={{ color: MUTED }}>
          UTC
        </span>
      </div>

      <p className="mt-1 text-meta font-semibold leading-snug" style={{ color: INK }} data-dossier-timeline-summary>
        {summary}
      </p>

      <ol className="mt-1">
        {timeline.steps.map((step, i) => {
          const label = timelineStepLabel(i, step.kind, en);
          const offset = timelineStepOffset(step, en);
          const dayOnly = timelineDayOnlyNote(step, en);
          const last = i === timeline.steps.length - 1;
          return (
            <li
              key={step.id}
              className="flex gap-2"
              data-dossier-timeline-step={step.kind}
              data-dossier-timeline-precision={step.precision}
            >
              {/* 왼쪽 레일 — 점과 점을 잇는 선. 마지막 줄은 선을 긋지 않는다. */}
              <span aria-hidden className="relative flex w-2 shrink-0 justify-center">
                {last ? null : <span className="absolute inset-y-0 w-px" style={{ background: RULE }} />}
                <span
                  className={`relative mt-1.5 h-1.5 w-1.5 ${step.precision === "day" ? "" : "rounded-full"}`}
                  style={{ background: i === 0 ? INK : MUTED }}
                />
              </span>

              <div className="min-w-0 flex-1 pb-2">
                <p className="flex flex-wrap items-baseline gap-x-1.5 text-micro leading-snug">
                  <span className="font-semibold" style={{ color: INK }}>
                    {label}
                  </span>
                  <span style={{ color: MUTED }}>{step.source}</span>
                  <span className="ml-auto shrink-0 font-mono tabular-nums" style={{ color: MUTED }}>
                    {timelineStepClock(step)}
                    {offset ? ` · ${offset}` : ""}
                    {dayOnly ? ` · ${dayOnly}` : ""}
                  </span>
                </p>
                {step.label ? (
                  step.url ? (
                    <a
                      href={step.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 line-clamp-2 block text-micro leading-snug underline decoration-1 underline-offset-2"
                      style={{ color: BODY }}
                    >
                      {step.label}
                    </a>
                  ) : (
                    <p className="mt-0.5 line-clamp-2 text-micro leading-snug" style={{ color: BODY }}>
                      {step.label}
                    </p>
                  )
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED, opacity: 0.85 }}>
        {en ? TIMELINE_ATTRIBUTION.en : TIMELINE_ATTRIBUTION.ko}
        {omittedLine ? ` ${omittedLine}` : ""}
      </p>
    </section>
  );
}
