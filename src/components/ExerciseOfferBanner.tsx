"use client";

import type { MilitaryExercise } from "@/lib/militaryExercises";
import { EXERCISE_CONFIDENCE_LABEL } from "@/lib/militaryExercises";
import type { LabelLanguage } from "@/lib/layerPrefs";

export type ExerciseOffer = {
  key: string;
  exercise: MilitaryExercise;
  title: string;
};

type Props = {
  offer: ExerciseOffer;
  lang: LabelLanguage;
  onDismiss: () => void;
};

/**
 * 위쪽 가운데 군사 훈련 경보.
 * 바탕은 불투명한 `cv-layer`다(2026-12-25, 필성 지시). 예전 `#041016`/92는 지도 선이 비쳐 글이 흐려 보였다.
 * 위치는 해상·공습 경보 배너와 같은 줄(상단 띠 높이 + 0.75rem)에 맞춘다.
 */
export function ExerciseOfferBanner({ offer, lang, onDismiss }: Props) {
  const en = lang === "en";
  const conf = EXERCISE_CONFIDENCE_LABEL[offer.exercise.confidence];

  return (
    <div
      role="status"
      data-exercise-offer-banner
      className="pointer-events-auto fixed left-1/2 top-[calc(max(var(--hover-nav-height,4.5rem),3.5rem)+0.75rem)] z-[800] w-[min(92vw,26rem)] -translate-x-1/2"
    >
      <div className="relative flex items-stretch overflow-hidden rounded-md border border-cv-line bg-cv-layer shadow-[0_18px_48px_rgba(0,0,0,0.6)]">
        <span aria-hidden="true" className="w-[3px] shrink-0 bg-cv-info" />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-cv-text/10"
        />
        <div className="flex min-w-0 flex-1 items-start gap-3 px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-micro font-semibold uppercase tracking-[0.18em] text-cv-info">
              {en ? "Military exercise" : "군사 훈련 경보"}
            </p>
            <p className="mt-1 truncate text-sm font-medium text-cv-text">{offer.title}</p>
            <p className="mt-0.5 text-meta text-cv-text3">{en ? conf.en : conf.ko}</p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 rounded-[2px] border border-cv-line bg-cv-layer2 px-2.5 py-1 text-meta text-cv-text2 transition-colors hover:border-cv-lineStrong hover:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus motion-reduce:transition-none"
          >
            {en ? "Hide" : "닫기"}
          </button>
        </div>
      </div>
    </div>
  );
}
