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
  exerciseApproxNote,
  exerciseBriefSummaryLine,
  exerciseDomainLabel,
  exerciseSourcesLine,
} from "@/lib/militaryExerciseDisplay";
import { exerciseAnchor } from "@/lib/militaryExerciseHatch";

export type ExerciseBriefingContent = {
  exerciseId: string;
  title: string;
  paragraphs: string[];
  /** 첫 번째 http(s) 출처 주소 — 양피지의 「원문 열기」 버튼으로만 쓴다 */
  sourceUrl?: string | null;
  lat: number;
  lng: number;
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

  return {
    exerciseId: ex.id,
    title: en ? `${domainLabel} · ${ex.title}` : `${domainLabel} · ${ex.title}`,
    paragraphs,
    sourceUrl,
    lat,
    lng,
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
  return (
    <ParchmentLetter
      lang={lang}
      title={briefing.title}
      paragraphs={briefing.paragraphs}
      ctaLabel={lang === "en" ? "Understood" : "확인"}
      onContinue={onDismiss}
      secondaryCtaLabel={lang === "en" ? "View location" : "위치 보기"}
      onSecondaryCta={onFlyTo}
      playBreakingDispatch
      typewriter={false}
      titleId="exercise-briefing-title"
      zIndexClass="z-[900]"
      bodyExtra={
        briefing.sourceUrl ? (
          <div className="mb-2">
            <ParchmentSourceButton
              href={briefing.sourceUrl}
              en={lang === "en"}
              tone="parchment"
              source="exercise"
            />
          </div>
        ) : undefined
      }
    />
  );
}
