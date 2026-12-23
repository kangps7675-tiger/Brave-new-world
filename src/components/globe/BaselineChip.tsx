"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  baselineChipTone,
  formatBaselineChip,
  normalizeSignalBaseline,
  type BaselineChipTone,
  type SignalBaseline,
} from "@/lib/signalBaseline";

/**
 * 평시 대비 이상 배수 칩 — 「평시 대비 ×2.8 · Z +3.1 · 14일 기준」.
 *
 * Flash 배너·GPS 재밍 권역 카드·에너지 시설 열점 줄·예측시장 급등 카드·선행신호 레이더가
 * 같은 모양으로 쓴다. 표본이 모자라면 숫자 없이 「기준선 수집 중 · 3/7일」,
 * 기준선이 0이거나 분산이 없으면 「표본 부족 · 미확인」을 보여 준다.
 *
 * 색은 강조 수준(extreme/elevated/normal/muted)만 바꾼다 — 단정이 아니라 «얼마나 튀었나»다.
 */

export type BaselineChipVariant = "terminal" | "paper" | "orange";

const TONE_STYLE: Record<
  BaselineChipTone,
  { border: string; color: string; background: string }
> = {
  extreme: { border: "rgba(244,63,94,0.55)", color: "#fb7185", background: "rgba(244,63,94,0.12)" },
  elevated: { border: "rgba(245,158,11,0.55)", color: "#fbbf24", background: "rgba(245,158,11,0.12)" },
  normal: { border: "rgba(148,163,184,0.4)", color: "#94a3b8", background: "rgba(148,163,184,0.08)" },
  muted: { border: "rgba(148,163,184,0.3)", color: "#94a3b8", background: "transparent" },
};

const ORANGE_TONE_STYLE: Record<
  BaselineChipTone,
  { border: string; color: string; background: string }
> = {
  extreme: { border: "rgba(251,146,60,0.75)", color: "#fed7aa", background: "rgba(251,146,60,0.2)" },
  elevated: { border: "rgba(251,146,60,0.6)", color: "#fdba74", background: "rgba(251,146,60,0.14)" },
  normal: { border: "rgba(251,146,60,0.4)", color: "#fdba74", background: "rgba(251,146,60,0.08)" },
  muted: { border: "rgba(251,146,60,0.28)", color: "#fdba74", background: "transparent" },
};

const PAPER_TONE_STYLE: Record<
  BaselineChipTone,
  { border: string; color: string; background: string }
> = {
  extreme: { border: "#B91C1C", color: "#8E2A20", background: "rgba(185,28,28,0.08)" },
  elevated: { border: "#B45309", color: "#7C4A0B", background: "rgba(180,83,9,0.08)" },
  normal: { border: "rgba(91,79,61,0.4)", color: "#5B4F3D", background: "transparent" },
  muted: { border: "rgba(91,79,61,0.3)", color: "#665E50", background: "transparent" },
};

export function baselineChipText(
  baseline: SignalBaseline | null | undefined | unknown,
  lang: LabelLanguage,
): string | null {
  return formatBaselineChip(normalizeSignalBaseline(baseline), lang === "en" ? "en" : "ko");
}

export function BaselineChip({
  baseline,
  lang,
  variant = "terminal",
  className = "",
}: {
  baseline: SignalBaseline | null | undefined | unknown;
  lang: LabelLanguage;
  variant?: BaselineChipVariant;
  className?: string;
}) {
  const normalized = normalizeSignalBaseline(baseline);
  const text = formatBaselineChip(normalized, lang === "en" ? "en" : "ko");
  if (!text) return null;
  const level = baselineChipTone(normalized);
  const table = variant === "orange" ? ORANGE_TONE_STYLE : variant === "paper" ? PAPER_TONE_STYLE : TONE_STYLE;
  const style = table[level];
  return (
    <span
      data-signal-baseline={level}
      className={`inline-block border px-1 font-mono text-micro leading-[1.45] tabular-nums ${className}`}
      style={{ borderColor: style.border, color: style.color, background: style.background }}
    >
      {text}
    </span>
  );
}
