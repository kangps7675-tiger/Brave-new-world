"use client";

import {
  ACH_STANCE_LABELS,
  type AchHypothesisMatrix as AchMatrix,
  type AchStance,
} from "@/lib/achHypothesisMatrix";

/**
 * 사건 파일 · 속보 양피지 위의 CIA ACH 3가설 대조 표.
 *
 * 가설마다 「현재 관측 팩트」와 「미관측 · 반박 근거」를 한 줄씩 놓고, 대조 결과를 배지로 단다.
 * 표는 얇은 가로선과 여백만 쓴다(양피지 사건 파일과 같은 결). 폰에서는 세로로 쌓인다.
 * 수치·확률·점수는 그리지 않는다. 모든 문장은 `lib/achHypothesisMatrix`가 만든 값이다.
 */

const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";

const STANCE_INK: Record<AchStance, string> = {
  supported: "#1F6B52",
  contradicted: "#8E2A20",
  pending: "#665E50",
};

export type AchHypothesisMatrixProps = {
  matrix: AchMatrix;
  en: boolean;
  className?: string;
};

export function AchHypothesisMatrix({ matrix, en, className = "" }: AchHypothesisMatrixProps) {
  const lang = en ? "en" : "ko";
  return (
    <section
      data-ach-matrix
      data-ach-basis={matrix.basis}
      aria-label={en ? "CIA ACH three-hypothesis comparison" : "CIA ACH 3가설 대조"}
      className={`rounded-[2px] border px-3 py-2.5 ${className}`}
      style={{ borderColor: RULE, background: "rgba(255,255,255,0.28)" }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b pb-1.5" style={{ borderColor: RULE }}>
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em]" style={{ color: MUTED }}>
          {matrix.title[lang]}
        </p>
        <p className="font-mono text-micro font-semibold" style={{ color: FAINT }} data-ach-note>
          {matrix.note[lang]}
        </p>
      </div>

      <div data-ach-rows>
        {matrix.hypotheses.map((row) => (
          <div
            key={row.id}
            data-ach-hypothesis={row.id}
            data-ach-stance={row.stance}
            className="grid gap-x-4 gap-y-1 border-b py-2 last:border-b-0 sm:grid-cols-[minmax(0,12.5rem)_minmax(0,1fr)_minmax(0,1fr)]"
            style={{ borderColor: RULE_ROW }}
          >
            <div className="min-w-0">
              <p className="font-mono text-micro font-semibold leading-snug" style={{ color: INK }}>
                {row.label[lang]}
              </p>
              <p
                className="mt-0.5 font-mono text-micro font-semibold leading-none"
                style={{ color: STANCE_INK[row.stance] }}
                data-ach-stance-label={row.stance}
              >
                {ACH_STANCE_LABELS[row.stance][lang]}
              </p>
            </div>
            <div className="min-w-0" data-ach-observed={row.id}>
              <p className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
                {en ? "Observed" : "현재 관측"}
              </p>
              <p className="mt-0.5 text-micro leading-relaxed" style={{ color: BODY }}>
                {row.observed[lang]}
              </p>
            </div>
            <div className="min-w-0" data-ach-counter={row.id}>
              <p className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
                {en ? "Not seen · counter" : "미관측 · 반박"}
              </p>
              <p className="mt-0.5 text-micro leading-relaxed" style={{ color: BODY }}>
                {row.counter[lang]}
              </p>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-1.5 text-micro leading-snug" style={{ color: FAINT }} data-ach-basis-note>
        {matrix.basisNote[lang]}
      </p>
    </section>
  );
}
