"use client";

import { flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";

const MUTED = "#5B4F3D";
const PAPER = "#F5EFE4";

type Tone = {
  bg: string;
  fg: string;
  border: string;
  weight: number;
  dot: string | null;
  glow?: string;
};

/**
 * 네 칸의 세기 — 화면마다 다시 정하지 않는다.
 *
 * 양피지 위에서 일반 정보(확인·유력·자료 없음)는 눈에 걸리지 않게 눌러 두고,
 * 단독 보도만 진한 적갈로 세운다. 확전·핵 배지는 `IntelEscalationBadge`가 따로 맡는다.
 *  - 확인: 짙은 초록 한 덩어리. 판정 중 가장 차분한 바탕색이다.
 *  - 유력: 호박. 확인보다 한 단계 흐린 톤.
 *  - 단독 보도: 적갈 바탕 + 종이색 테두리 + 굵은 글자. 이 카드만 먼저 눈에 들어오게.
 *  - 자료 없음: 바탕 없이 옅은 테두리만. 정보가 아니라 빈칸이라는 표시다.
 */
const TONE: Record<FlashVerdict, Tone> = {
  confirmed: { bg: "#1F4630", fg: "#F2EFE6", border: "#1F4630", weight: 600, dot: "#9ED3B4" },
  likely: { bg: "#8A5A12", fg: "#FBF3E2", border: "#8A5A12", weight: 600, dot: "#F0C98A" },
  solo: {
    bg: "#8E2A20",
    fg: "#FCEEE1",
    border: "#5E1710",
    weight: 700,
    dot: "#F7C7AC",
    glow: "inset 0 0 0 1px rgba(252,238,225,0.28), 0 1px 2px rgba(94,23,16,0.28)",
  },
  nodata: { bg: "transparent", fg: MUTED, border: "#C9BFA9", weight: 500, dot: null },
};

/**
 * 터미널(흑요석) 위 배지 — 데스크톱 속보 수신함(LiveFlashDesk)과 같은 신호색.
 * 확인 #34d399 · 유력 #f59e0b · 단독 보도 #ef4444 바탕에 검정 글자 · 자료 없음 슬레이트 테두리.
 */
const TONE_TERMINAL: Record<FlashVerdict, Tone> = {
  confirmed: {
    bg: "rgba(52,211,153,0.12)",
    fg: "#34d399",
    border: "rgba(52,211,153,0.55)",
    weight: 600,
    dot: "#34d399",
  },
  likely: {
    bg: "rgba(245,158,11,0.14)",
    fg: "#f59e0b",
    border: "rgba(245,158,11,0.60)",
    weight: 600,
    dot: "#f59e0b",
  },
  solo: {
    bg: "#ef4444",
    fg: "#02040a",
    border: "#ef4444",
    weight: 700,
    dot: "#02040a",
    glow: "0 0 0 1px rgba(239,68,68,0.35)",
  },
  nodata: { bg: "transparent", fg: "#94a3b8", border: "#334155", weight: 500, dot: null },
};

/**
 * 폰 카드의 확인 상태 배지.
 *
 * 글자는 항상 바탕 위에서 읽히게 두고, 세기는 바탕·테두리·굵기로만 준다.
 * 「단독 보도」는 앞에 점을 하나 찍어 다른 배지와 모양부터 구분되게 했다.
 */
export function MobileVerdictBadge({
  verdict,
  count,
  en,
  size = "sm",
  className = "",
  place,
  tone = "paper",
}: {
  verdict: FlashVerdict;
  /** 독립 매체 수 — 자료 없음에는 붙이지 않는다 */
  count?: number;
  en: boolean;
  size?: "sm" | "md";
  className?: string;
  /** 어느 화면의 배지인지 — 검사·e2e가 찾는 표식 */
  place?: "feed" | "today";
  /** paper — 사건 파일(종이). terminal — 앱 껍데기(흑요석) */
  tone?: "paper" | "terminal";
}) {
  const palette = tone === "terminal" ? TONE_TERMINAL : TONE;
  const t = palette[verdict];
  const label = flashVerdictLabel(verdict, en ? "en" : "ko");
  const showCount = verdict !== "nodata" && typeof count === "number" && count > 0;

  return (
    <span
      data-mobile-verdict={verdict}
      data-mobile-verdict-tone={tone}
      {...(place === "feed" ? { "data-mobile-feed-status": verdict } : {})}
      {...(place === "today" ? { "data-mobile-today-status": verdict } : {})}
      className={`inline-flex shrink-0 items-center whitespace-nowrap border font-mono leading-none ${
        size === "md" ? "gap-1 px-2 py-[3px]" : "gap-1 px-1.5 py-0.5"
      } text-micro ${className}`}
      style={{
        background: t.bg,
        color: t.fg,
        borderColor: t.border,
        fontWeight: t.weight,
        boxShadow: t.glow,
        letterSpacing: verdict === "solo" ? "0.02em" : undefined,
      }}
    >
      {t.dot ? (
        <span
          aria-hidden
          className="h-1.5 w-1.5 rounded-full"
          style={{
            background: t.dot,
            boxShadow: tone === "paper" && verdict === "solo" ? `0 0 0 2px ${PAPER}22` : undefined,
          }}
        />
      ) : null}
      <span>{label}</span>
      {showCount ? <span className="tabular-nums opacity-90">· {count}</span> : null}
    </span>
  );
}

export default MobileVerdictBadge;
