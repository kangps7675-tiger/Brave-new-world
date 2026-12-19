"use client";

import {
  escalationAxisText,
  type EscalationAssessment,
} from "@/lib/intel/escalationAssessment";

/**
 * 속보 등급 배지 — 정보기관식 2축 분리.
 *
 * 왼쪽 아이콘은 축 1(확전 계단)을, 오른쪽 숫자는 축 2(동시 점등)를 말한다.
 *  - 일반: 삼각형 느낌표. 1단계는 아이콘 없이 잉크 톤, 2단계는 황토, 3단계는 불꽃 주황과 은은한 광.
 *  - 핵·전략: 두개골 하나. 수사는 연한 로즈, 시설/훈련은 붉은색, 태세 변화는 진홍색과 붉은 광.
 *
 * 색은 양피지 위에서 읽히는 선으로만 쓴다. 네온은 테두리·아이콘에 얇게만 걸고 글자는 진한 잉크로 둔다.
 */

type Palette = {
  fg: string;
  bg: string;
  border: string;
  icon: string;
  glow?: string;
};

const LEVEL_STYLE: Record<1 | 2 | 3, Palette> = {
  1: { fg: "#5B4F3D", bg: "transparent", border: "#C9BFA9", icon: "#5B4F3D" },
  2: { fg: "#8A5A12", bg: "#F7EAD2", border: "#C79A4B", icon: "#B45309" },
  3: {
    fg: "#C2410C",
    bg: "#FCEBDD",
    border: "#EA580C",
    icon: "#EA580C",
    glow: "0 0 0 1px rgba(234,88,12,0.14), 0 0 7px rgba(249,115,22,0.34)",
  },
};

const NUCLEAR_STYLE: Record<"rhetoric" | "facility" | "posture", Palette> = {
  rhetoric: { fg: "#8A6A6A", bg: "#F3EAE8", border: "#C9AFA9", icon: "#9A7B78" },
  facility: { fg: "#B91C1C", bg: "#FBE9E7", border: "#C2403A", icon: "#DC2626" },
  posture: {
    fg: "#7F1D1D",
    bg: "#F7DEDB",
    border: "#991B1B",
    icon: "#991B1B",
    glow: "0 0 0 1px rgba(153,27,27,0.16), 0 0 8px rgba(153,27,27,0.34)",
  },
};

/** 터미널 수신함(흑요석) 위에서 읽히는 같은 단계의 색 — 종이 바탕(ParchmentDossier·모바일)은 위 팔레트를 그대로 쓴다 */
const LEVEL_STYLE_TERMINAL: Record<1 | 2 | 3, Palette> = {
  1: { fg: "#e2e8f0", bg: "transparent", border: "#334155", icon: "#64748b" },
  2: { fg: "#f59e0b", bg: "rgba(245,158,11,0.14)", border: "rgba(245,158,11,0.60)", icon: "#f59e0b" },
  3: {
    fg: "#fb923c",
    bg: "rgba(251,146,60,0.12)",
    border: "rgba(251,146,60,0.6)",
    icon: "#fb923c",
    glow: "0 0 0 1px rgba(249,115,22,0.18), 0 0 8px rgba(249,115,22,0.32)",
  },
};

const NUCLEAR_STYLE_TERMINAL: Record<"rhetoric" | "facility" | "posture", Palette> = {
  rhetoric: { fg: "#d4a5a5", bg: "rgba(212,165,165,0.08)", border: "rgba(212,165,165,0.4)", icon: "#c9a6a6" },
  facility: { fg: "#ef4444", bg: "rgba(239,68,68,0.10)", border: "rgba(239,68,68,0.55)", icon: "#ef4444" },
  posture: {
    fg: "#fca5a5",
    bg: "rgba(239,68,68,0.16)",
    border: "rgba(239,68,68,0.7)",
    icon: "#ef4444",
    glow: "0 0 0 1px rgba(239,68,68,0.2), 0 0 8px rgba(239,68,68,0.35)",
  },
};

/** 삼각형 안 느낌표 — 일반 확전 경보 */
function AlertTriangleIcon({ color, size }: { color: string; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false" style={{ color }}>
      <path
        d="M10.6 3.9 2.1 18.2A1.9 1.9 0 0 0 3.8 21h16.4a1.9 1.9 0 0 0 1.7-2.8L13.4 3.9a1.6 1.6 0 0 0-2.8 0Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M12 8.3v5.1" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="17.2" r="1.05" fill="currentColor" />
    </svg>
  );
}

/**
 * 두개골 하나 — 핵·전략 전용.
 *
 * 옆에 뼈를 엇갈리게 두지 않는다. 정면 두개골만 그린다.
 * 광대뼈에서 턱으로 좁아지는 윤곽, 눈구멍 두 개, 코구멍, 윗니 사이 홈을 넣어
 * 14px에서도 두개골로 읽히게 했다.
 */
function SkullIcon({ color, size }: { color: string; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false" style={{ color }}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 1.9c-4.5 0-8.3 3.3-8.3 7.9 0 1.9.5 3.4 1.4 4.7.6.9 1.1 1.8 1.1 2.9v.8c0 .8.5 1.4 1.2 1.6v2.3c0 .6.4 1 1 1h.6v-2.2h1.7v2.2h1.2v-2.2h1.7v2.2h.6c.6 0 1-.4 1-1v-2.3c.7-.2 1.2-.8 1.2-1.6v-.8c0-1.1.5-2 1.1-2.9.9-1.3 1.4-2.8 1.4-4.7 0-4.6-3.8-7.9-8.3-7.9Zm-3.1 6.2c-1.2 0-2.2 1.1-2.2 2.4s1 2.4 2.2 2.4 2.2-1.1 2.2-2.4-1-2.4-2.2-2.4Zm6.2 0c-1.2 0-2.2 1.1-2.2 2.4s1 2.4 2.2 2.4 2.2-1.1 2.2-2.4-1-2.4-2.2-2.4ZM12 12.3c-.3 0-.5.1-.7.3-.9.9-1.5 2-1.4 2.9 0 .5.4.9.9.9h2.4c.5 0 .9-.4.9-.9.1-.9-.5-2-1.4-2.9-.2-.2-.4-.3-.7-.3Zm-2.8 5.1h5.6v.6H9.2Z"
      />
    </svg>
  );
}

export function IntelEscalationBadge({
  assessment,
  en,
  iconSize = "sm",
  showAxes = true,
  tone = "paper",
}: {
  assessment: EscalationAssessment;
  en: boolean;
  /** sm 14px, md 16px */
  iconSize?: "sm" | "md";
  showAxes?: boolean;
  /** paper — 종이 바탕(사건 파일·모바일). terminal — 흑요석 수신함 */
  tone?: "paper" | "terminal";
}) {
  const lang = en ? "en" : "ko";
  const palette =
    assessment.kind === "nuclear"
      ? (tone === "terminal" ? NUCLEAR_STYLE_TERMINAL : NUCLEAR_STYLE)[assessment.nuclearStage ?? "rhetoric"]
      : (tone === "terminal" ? LEVEL_STYLE_TERMINAL : LEVEL_STYLE)[assessment.level];
  const iconSizePx = iconSize === "md" ? 16 : 14;
  const icon =
    assessment.kind === "nuclear" ? (
      <SkullIcon color={palette.icon} size={iconSizePx} />
    ) : assessment.level >= 2 ? (
      <AlertTriangleIcon color={palette.icon} size={iconSizePx} />
    ) : null;
  const axis = showAxes ? escalationAxisText(assessment.lit, assessment.checked, lang) : "";
  const title = `${assessment.label[lang]} · ${axis} — ${assessment.basis[lang]}`;

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
      style={{
        borderColor: palette.border,
        color: palette.fg,
        background: palette.bg,
        boxShadow: palette.glow,
      }}
      title={title}
      aria-label={title}
      data-intel-badge={assessment.kind}
      data-intel-level={assessment.level}
      data-intel-stage={assessment.nuclearStage ?? assessment.tier ?? undefined}
      data-intel-lit={assessment.lit}
      data-intel-checked={assessment.checked}
      data-intel-icon={assessment.kind === "nuclear" ? "skull" : assessment.level >= 2 ? "triangle" : "none"}
    >
      {icon ? (
        <span className="flex items-center" data-intel-icon-size={iconSize}>
          {icon}
        </span>
      ) : (
        <span aria-hidden className="h-1 w-1 rounded-full" style={{ background: palette.fg, opacity: 0.7 }} />
      )}
      <span>{assessment.label[lang]}</span>
      {axis ? <span className="opacity-85">{axis}</span> : null}
    </span>
  );
}

export default IntelEscalationBadge;
