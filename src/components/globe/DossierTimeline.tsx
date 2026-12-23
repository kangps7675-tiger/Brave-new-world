"use client";

import { useMemo } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import { stripRawUrls } from "@/lib/parchmentText";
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
 *
 * 카드의 「같은 날의 확인 순서」처럼 넓은 화면에서는 한 줄 가로 레일로,
 * 좁은 화면에서는 세로 점+레일로 놓는다. 둘 다 같은 단계·같은 시각을 쓴다.
 */

const INK = "#141310";
const MUTED = "#5B4F3D";
const BODY = "#3A362E";
const FAINT = "#665E50";
const PAPER = "#F5EFE4";
const RULE = "#DDD4C3";

export type DossierTimelineProps = {
  en: boolean;
  item: StackItem;
  articles?: readonly RelatedArticle[];
  docs?: readonly OfficialDocMeta[];
};

function sameUtcDay(steps: readonly { at: number }[]): boolean {
  if (steps.length === 0) return false;
  const day = new Date(steps[0]!.at).toISOString().slice(0, 10);
  return steps.every((step) => new Date(step.at).toISOString().slice(0, 10) === day);
}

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
  const heading =
    sameUtcDay(timeline.steps) && timeline.daySpanDays < 1
      ? en
        ? "Order of checks, same day"
        : "같은 날의 확인 순서"
      : en
        ? "Order of checks"
        : "확인 순서";

  return (
    <section aria-label={en ? "How this event spread" : "사건 전파"} data-dossier-timeline className="mt-5">
      <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {heading}
        </h3>
        <span className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
          {en ? "times UTC" : "시각 UTC"}
        </span>
      </div>

      <p className="mt-1.5 text-meta leading-snug" style={{ color: MUTED }} data-dossier-timeline-summary>
        {summary}
      </p>

      {/* 넓은 화면 — 카드처럼 한 줄 가로 레일, 시각은 레일 위에 끊어 적는다 */}
      <div className="relative mt-3 hidden pb-1 lg:flex">
        <span aria-hidden className="absolute left-0 right-0 top-[4px] h-px" style={{ background: RULE }} />
        {timeline.steps.map((step, i) => {
          const offset = timelineStepOffset(step, en);
          const dayOnly = timelineDayOnlyNote(step, en);
          return (
            <div
              key={step.id}
              className="relative min-w-0 flex-1 pl-3.5 pr-5 last:pr-0"
              data-dossier-timeline-step={step.kind}
              data-dossier-timeline-precision={step.precision}
            >
              <span
                aria-hidden
                className={`absolute left-0 top-[1px] h-[7px] w-[7px] ${step.precision === "day" ? "" : "rounded-full"}`}
                style={{ background: i === 0 ? INK : MUTED }}
              />
              <p className="relative z-[1] inline-block pr-2 font-mono text-micro tabular-nums leading-none" style={{ background: PAPER, color: INK }}>
                {timelineStepClock(step)}
              </p>
              <p className="mt-2 text-micro leading-[1.45]" style={{ color: BODY }}>
                <span className="font-semibold" style={{ color: INK }}>
                  {step.source}
                </span>
                {step.label ? <span style={{ color: BODY }}> · {stripRawUrls(step.label)}</span> : null}
              </p>
              <p className="mt-0.5 font-mono text-micro leading-[1.4]" style={{ color: FAINT }}>
                {timelineStepLabel(i, step.kind, en)}
                {offset ? ` · ${offset}` : ""}
                {dayOnly ? ` · ${dayOnly}` : ""}
              </p>
            </div>
          );
        })}
      </div>

      {/* 좁은 화면 — 세로 점+레일 */}
      <ol className="mt-2 lg:hidden">
        {timeline.steps.map((step, i) => {
          const label = timelineStepLabel(i, step.kind, en);
          const offset = timelineStepOffset(step, en);
          const dayOnly = timelineDayOnlyNote(step, en);
          const last = i === timeline.steps.length - 1;
          return (
            <li
              key={step.id}
              className="flex gap-2.5"
              data-dossier-timeline-step={step.kind}
              data-dossier-timeline-precision={step.precision}
            >
              <span aria-hidden className="relative flex w-2 shrink-0 justify-center">
                {last ? null : <span className="absolute inset-y-0 w-px" style={{ background: RULE }} />}
                <span
                  className={`relative mt-[7px] h-[7px] w-[7px] ${step.precision === "day" ? "" : "rounded-full"}`}
                  style={{ background: i === 0 ? INK : MUTED }}
                />
              </span>

              <div className="min-w-0 flex-1 pb-2.5">
                <p className="flex flex-wrap items-baseline gap-x-1.5 text-micro leading-snug">
                  <span className="font-mono tabular-nums font-semibold" style={{ color: INK }}>
                    {timelineStepClock(step)}
                  </span>
                  <span className="font-semibold" style={{ color: BODY }}>
                    {step.source}
                  </span>
                  <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                    {label}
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
                      {stripRawUrls(step.label)}
                    </a>
                  ) : (
                    <p className="mt-0.5 line-clamp-2 text-micro leading-snug" style={{ color: BODY }}>
                      {stripRawUrls(step.label)}
                    </p>
                  )
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <p className="mt-2 border-t pt-1.5 text-micro leading-relaxed" style={{ borderColor: RULE, color: FAINT, opacity: 0.85 }}>
        {en ? TIMELINE_ATTRIBUTION.en : TIMELINE_ATTRIBUTION.ko}
        {omittedLine ? ` ${omittedLine}` : ""}
      </p>
    </section>
  );
}
