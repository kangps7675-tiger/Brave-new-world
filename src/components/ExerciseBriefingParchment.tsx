"use client";

import { ParchmentLetter } from "@/components/ParchmentLetter";
import { ParchmentSourceButton } from "@/components/ParchmentSourceButton";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  EXERCISE_ACTOR_LABEL,
  EXERCISE_CONFIDENCE_LABEL,
  exerciseDomain,
  type MilitaryExercise,
} from "@/lib/militaryExercises";
import {
  exerciseActorsText,
  exerciseApproxNote,
  exerciseBriefSummaryLine,
  exerciseConfidenceLabel,
  exerciseDomainLabel,
  exerciseSourcesLine,
  formatExercisePeriod,
  type MilitaryExerciseRow,
} from "@/lib/militaryExerciseDisplay";
import { pickPhotoSource } from "@/lib/exercisePhoto";
import { exerciseAnchor } from "@/lib/militaryExerciseHatch";

export type ExerciseBriefingContent = {
  exerciseId: string;
  title: string;
  paragraphs: string[];
  /** 첫 번째 http(s) 출처 주소 — 양피지의 「원문 열기」 버튼으로만 쓴다 */
  sourceUrl?: string | null;
  lat: number;
  lng: number;
  /** 제목 위 작은 딱지 — 구분(육상·해상·공중 훈련) */
  kicker: string;
  /** 딱지를 뺀 제목 */
  headline: string;
  /** 본문 첫 단락 — 공개 요약이 없으면 null (지어내지 않는다) */
  lede: string | null;
  /** 사실표 — 확실도·참여국·위치·기간·출처 */
  facts: MilitaryExerciseRow[];
  /** 본문 아래 작은 주의 문구 */
  notes: string[];
  /** 출처 기사의 대표 사진. 이 훈련의 현장 사진이라는 보장은 없다 */
  photo: { url: string; credit: string } | null;
};

export function buildExerciseBriefingContent(
  ex: MilitaryExercise,
  lang: LabelLanguage,
): ExerciseBriefingContent | null {
  const anchor = exerciseAnchor(ex);
  if (!anchor) return null;
  const lat = anchor.lat;
  const lng = anchor.lng;

  const en = lang === "en";
  const conf = EXERCISE_CONFIDENCE_LABEL[ex.confidence];
  const actors = ex.actors
    .map((a) => (en ? EXERCISE_ACTOR_LABEL[a].en : EXERCISE_ACTOR_LABEL[a].ko))
    .join(en ? ", " : "·");
  const sources = exerciseSourcesLine(ex, 4) || (en ? "—" : "—");
  const sourceUrl = ex.sources.map((s) => safeHttpUrl(s.url)).find((url): url is string => Boolean(url)) ?? null;
  const domainLabel = exerciseDomainLabel(exerciseDomain(ex), lang === "en" ? "en" : "ko");

  const paragraphs = [
    en
      ? `How sure: ${conf.en}. This is not a perfect live track of hostile forces.`
      : `얼마나 확실한가: ${conf.ko}. 적성국을 실시간으로 완벽히 추적한다는 뜻이 아닙니다.`,
    en
      ? `Who: ${actors || "unknown"}${ex.coalition ? ` (${ex.coalition})` : ""}.`
      : `누가: ${actors || "미상"}${ex.coalition ? ` (${ex.coalition})` : ""}.`,
    exerciseBriefSummaryLine(ex, lang === "en" ? "en" : "ko"),
    ex.summary
      ? ex.summary.slice(0, 900)
      : en
        ? "Official or open-source summary unavailable."
        : "공시나 공개 요약이 없습니다.",
    sources ? (en ? `Sources: ${sources}` : `출처: ${sources}`) : en ? "Sources: —" : "출처: —",
    exerciseApproxNote(lang === "en" ? "en" : "ko"),
    ex.rfGapNote ||
      (en
        ? "North Korea, China, Russia, and Iran often hide radio tracks — treat any track as a bonus signal only."
        : "북한·중국·러시아·이란은 항적 신호를 자주 숨깁니다. 항적이 잡혀도 참고용으로만 보십시오."),
  ];

  const photoSource = pickPhotoSource(ex.sources);
  const photoUrl = safeHttpUrl(photoSource?.imageUrl);
  const periodText = formatExercisePeriod(ex, en ? "en" : "ko");
  const facts: MilitaryExerciseRow[] = [
    { label: en ? "Basis" : "확실도", value: exerciseConfidenceLabel(ex, en ? "en" : "ko") },
    { label: en ? "Actors" : "참여국", value: `${exerciseActorsText(ex, en ? "en" : "ko")}${ex.coalition ? ` (${ex.coalition})` : ""}` },
    { label: en ? "Place" : "위치", value: ex.locationLabel?.trim() || (en ? "Unknown" : "미상") },
    { label: en ? "Period" : "기간", value: periodText },
    { label: en ? "Source" : "출처", value: sources },
  ];
  const lede = ex.summary?.trim() ? ex.summary.trim().slice(0, 900) : null;
  const notes = [
    exerciseApproxNote(lang === "en" ? "en" : "ko"),
    ex.rfGapNote ||
      (en
        ? "North Korea, China, Russia, and Iran often hide radio tracks — treat any track as a bonus signal only."
        : "북한·중국·러시아·이란은 항적 신호를 자주 숨깁니다. 항적이 잡혀도 참고용으로만 보십시오."),
  ];

  return {
    exerciseId: ex.id,
    title: `${domainLabel} · ${ex.title}`,
    paragraphs,
    sourceUrl,
    lat,
    lng,
    kicker: domainLabel,
    headline: ex.title,
    lede,
    facts,
    notes,
    photo: photoUrl && photoSource ? { url: photoUrl, credit: photoSource.name } : null,
  };
}

type Props = {
  briefing: ExerciseBriefingContent;
  lang: LabelLanguage;
  onDismiss: () => void;
  /** "위치 보기" 보조 CTA — 누를 때만 그 훈련 좌표로 fly-to. 자동 이동 없음. */
  onFlyTo: () => void;
};

/** 훈련 경보 양피지 — 전보음 + 즉시 전문 (공습과 동일 패턴, 사이렌 없음) */
export function ExerciseBriefingParchment({ briefing, lang, onDismiss, onFlyTo }: Props) {
  const en = lang === "en";
  return (
    <ParchmentLetter
      lang={lang}
      title={`${briefing.kicker}\n${briefing.headline}`}
      paragraphs={briefing.lede ? [briefing.lede] : []}
      ctaLabel={en ? "Understood" : "확인"}
      onContinue={onDismiss}
      secondaryCtaLabel={en ? "View location" : "위치 보기"}
      onSecondaryCta={onFlyTo}
      playBreakingDispatch
      typewriter={false}
      newsFlashFont
      blackInk
      titleId="exercise-briefing-title"
      zIndexClass="z-[900]"
      topExtra={
        briefing.photo ? (
          <figure className="-mt-1 space-y-1.5" data-exercise-photo>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={briefing.photo.url}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="max-h-48 w-full rounded-sm border border-[#6b4a22]/35 bg-black/5 object-cover"
              onError={(e) => {
                (e.currentTarget.parentElement as HTMLElement | null)?.setAttribute("hidden", "");
              }}
            />
            <figcaption className="text-micro leading-snug text-[#5c4020]">
              {en
                ? `Photo: lead image of the ${briefing.photo.credit} article. It may not show this exercise.`
                : `사진: ${briefing.photo.credit} 기사의 대표 이미지입니다. 이 훈련의 현장 사진이 아닐 수 있습니다.`}
            </figcaption>
          </figure>
        ) : null
      }
      bodyExtra={
        <div className="space-y-4">
          {briefing.lede ? null : (
            <p className="text-meta text-[#5c4020]">
              {en ? "No official or open-source summary is available." : "공시나 공개 요약이 없습니다."}
            </p>
          )}
          <dl className="border-t border-[#6b4a22]/30" data-exercise-facts>
            {briefing.facts.map((row) => (
              <div
                key={row.label}
                className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 border-b border-[#6b4a22]/20 py-2 text-meta leading-snug sm:grid-cols-[5.5rem_minmax(0,1fr)]"
              >
                <dt className="font-medium text-[#5c4020]">{row.label}</dt>
                <dd className="min-w-0 break-words font-medium text-black">{row.value}</dd>
              </div>
            ))}
          </dl>
          <ul className="space-y-1 text-micro leading-snug text-[#5c4020]">
            {briefing.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          {briefing.sourceUrl ? (
            <div>
              <ParchmentSourceButton href={briefing.sourceUrl} en={en} tone="parchment" source="exercise" />
            </div>
          ) : null}
        </div>
      }
    />
  );
}
