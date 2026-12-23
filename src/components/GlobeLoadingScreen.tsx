"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { VerdictGlobeEmblemSymbol } from "@/components/VerdictGlobeEmblem";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { betaNoticeText } from "@/lib/betaNotice";

/**
 * 환영 편지와 같은 이름 설명.
 * 한 문장씩 나타났다가 사라진다.
 */
const NAME_LINES = {
  ko: [
    "여기 있는 데이터들은 가상이 아닌 현실입니다.",
    "속보는 빠르게, 근거는 직접 확인하세요.",
    "소식마다 출처와 확인 상태가 붙어 있습니다.",
  ],
  en: [
    "The data here is real, not simulated.",
    "News arrives fast. Check the evidence yourself.",
    "Every item carries its source and a check status.",
  ],
} as const;

/** 두 언어의 줄 수는 같아야 한다 — 순환 인덱스를 한쪽 길이로 돌린다 */
export const NAME_LINE_COUNT = NAME_LINES.ko.length;

/** 로딩 화면의 짧은 안내 — 언어는 랜딩에서 고른 값을 따른다 */
const LOADING_STATUS = {
  ko: {
    map: "지도를 그리고 있습니다…",
    wait: "잠시만 기다려 주세요",
    stages: ["지도 자료를 받고 있습니다…", "속보와 사건을 불러오고 있습니다…", "선박·항공기 위치를 붙이고 있습니다…"],
    aria: (pct: number) => `로딩 중, ${pct}퍼센트`,
  },
  en: {
    map: "Drawing the map…",
    wait: "One moment, please",
    stages: ["Fetching map data…", "Loading breaking news and incidents…", "Placing ships and aircraft…"],
    aria: (pct: number) => `Loading, ${pct} percent`,
  },
} as const;

const NAME_LINE_HOLD_MS = 3400;
const NAME_LINE_FADE_MS = 480;
/** 상황실 고딕. 모노·네온은 점수판처럼 보인다. */
const LOADING_PROSE_FONT =
  'var(--font-wanted), var(--font-ui), "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const LOADING_FIGURE_FONT =
  'var(--font-wanted), var(--font-ui), "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

/**
 * 배경은 정적이다. 예전에는 WebGL 셰이더 지구를 깔았지만, 로딩 중에 GPU를 쓰면
 * 약한 기기에서 지도 컨텍스트 생성이 밀렸다. 지금은 엠블럼이 그 자리를 맡는다.
 * 앰버는 가운데 엠블럼 뒤의 아주 옅은 번짐 한 곳에만 둔다.
 */
const BACKDROP: CSSProperties = {
  backgroundColor: "#06070a",
  backgroundImage:
    "radial-gradient(1px 1px at 18% 26%, rgba(255,255,255,.5) 50%, transparent 50%)," +
    "radial-gradient(1px 1px at 72% 18%, rgba(255,255,255,.38) 50%, transparent 50%)," +
    "radial-gradient(1px 1px at 41% 74%, rgba(255,255,255,.45) 50%, transparent 50%)," +
    "radial-gradient(ellipse 46% 38% at 50% 40%, rgba(217, 119, 6, 0.07) 0%, transparent 70%)",
  backgroundSize: "240px 240px, 320px 320px, 400px 400px, 100% 100%",
};

/** 엠블럼 숨쉬기. 모션 줄이기에서는 멈춘다. */
const EMBLEM_STYLE = `
@keyframes vg-loading-emblem {
  0%, 100% { opacity: 0.86; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.018); }
}
[data-loading-emblem] { animation: vg-loading-emblem 3.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  [data-loading-emblem] { animation: none; }
}
`;

type GlobeLoadingScreenProps = {
  progress: number;
  fading?: boolean;
  /**
   * 대시보드(MapLibre)가 이미 마운트됨. 예전에는 이때 로딩 셰이더를 멈췄다.
   * 지금은 로딩 화면이 GPU를 쓰지 않아 받기만 하고 쓰지 않는다.
   */
  yieldGpu?: boolean;
  /** 데이터는 끝났고 지도만 그리는 중 — 안내 문구만 바꿈 (경고·Ultra-Lite 없음) */
  waitingForMap?: boolean;
};

export function GlobeLoadingScreen({
  progress,
  fading = false,
  waitingForMap = false,
}: GlobeLoadingScreenProps) {
  const progressRef = useRef(progress);
  const displayRef = useRef(progress);
  const [displayProgress, setDisplayProgress] = useState(progress);
  progressRef.current = progress;
  const lang = useLandingLanguage();
  const lines = NAME_LINES[lang];
  const status = LOADING_STATUS[lang];
  const [nameLineIndex, setNameLineIndex] = useState(0);
  const [nameLineOn, setNameLineOn] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const reduced = prefersReducedMotion();
    setReduceMotion(reduced);
    const fadeMs = reduced ? 0 : NAME_LINE_FADE_MS;

    const loop = () => {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        setNameLineOn(false);
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setNameLineIndex((index) => (index + 1) % NAME_LINES.ko.length);
          setNameLineOn(true);
          loop();
        }, fadeMs);
      }, NAME_LINE_HOLD_MS);
    };
    loop();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const target = progressRef.current;
      const current = displayRef.current;
      if (Math.abs(target - current) < 0.2) {
        if (current !== target) {
          displayRef.current = target;
          setDisplayProgress(target);
        }
        return;
      }
      const next = current + (target - current) * 0.12;
      displayRef.current = next;
      setDisplayProgress(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progress]);

  const clamped = Math.min(100, Math.max(0, Math.round(displayProgress)));
  const nameLine = lines[nameLineIndex] ?? lines[0];

  return (
    <div
      // duration-200은 GlobeBootLoader의 LOADING_FADE_MS(250)와 맞춘 값이다.
      // CSS가 더 길면 페이드 도중 언마운트돼 화면이 뚝 끊긴다 (P1-2)
      // 배치·배경은 인라인이다. Tailwind 청크가 늦거나 빠지면
      // 문장이 왼쪽 아래로 흘러내린다.
      className="transition-opacity duration-200 ease-out"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 700,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        opacity: fading ? 0 : 1,
        pointerEvents: fading ? "none" : "auto",
        ...BACKDROP,
      }}
      aria-live="polite"
      aria-busy={!fading}
      aria-label={status.aria(clamped)}
    >
      <style>{EMBLEM_STYLE}</style>

      <div
        style={{
          pointerEvents: "none",
          position: "relative",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "min(36rem, calc(100% - 2rem))",
          padding: "0 1rem 4rem",
          boxSizing: "border-box",
        }}
      >
        <div
          data-loading-emblem
          style={{
            width: "min(52vw, 34vh, 15rem)",
            height: "min(52vw, 34vh, 15rem)",
            flexShrink: 0,
            filter: "drop-shadow(0 0 28px rgba(217, 119, 6, 0.18))",
          }}
        >
          <VerdictGlobeEmblemSymbol variant="compact" className="h-full w-full" />
        </div>

        <p
          aria-hidden
          style={{
            margin: "1.75rem 0 0",
            minHeight: "4.8rem",
            width: "100%",
            textAlign: "center",
            fontFamily: LOADING_PROSE_FONT,
            fontSize: "clamp(0.95rem, 2.4vw, 1.125rem)",
            fontWeight: 400,
            lineHeight: 1.65,
            color: "#fff",
            opacity: nameLineOn ? 1 : 0,
            transitionProperty: "opacity",
            transitionTimingFunction: "ease-out",
            transitionDuration: reduceMotion ? "0ms" : `${NAME_LINE_FADE_MS}ms`,
            textShadow: "0 2px 12px rgba(0,0,0,0.8)",
          }}
        >
          {nameLine}
        </p>
        <p
          style={{
            margin: "0.75rem 0 0",
            textAlign: "center",
            fontFamily: LOADING_PROSE_FONT,
            fontSize: "0.95rem",
            fontWeight: 400,
            letterSpacing: "0",
            color: "#cbd5e1",
            textShadow: "0 1px 8px rgba(0,0,0,0.85)",
          }}
        >
          {waitingForMap ? status.map : (status.stages[clamped < 35 ? 0 : clamped < 75 ? 1 : 2] ?? status.wait)}
        </p>
        {/* Beta 속도 안내 — 첫 응답이 느린 이유를 솔직하게 적어 방문자가 고장으로 읽지 않게 한다 */}
        <p
          data-beta-speed-notice
          style={{
            margin: "1.25rem 0 0",
            padding: "0.35rem 0.85rem",
            borderRadius: "9999px",
            border: "1px solid rgba(251, 191, 36, 0.38)",
            background: "rgba(251, 191, 36, 0.08)",
            textAlign: "center",
            fontFamily: LOADING_PROSE_FONT,
            fontSize: "0.8125rem",
            fontWeight: 500,
            lineHeight: 1.5,
            letterSpacing: "0",
            color: "#fde68a",
            textShadow: "0 1px 8px rgba(0,0,0,0.85)",
          }}
        >
          {betaNoticeText(lang)}
        </p>
      </div>

      {/* 퍼센트는 왼쪽 아래 모서리에 크고 가볍게 둔다. 화면 아래 끝의 가는 선이 같은 값으로 찬다. */}
      <div
        data-loading-percent
        style={{
          pointerEvents: "none",
          position: "absolute",
          left: "clamp(1.25rem, 4vw, 3rem)",
          bottom: "clamp(1.25rem, 4vh, 2.5rem)",
          zIndex: 10,
          color: "#fff",
          fontFamily: LOADING_FIGURE_FONT,
          fontWeight: 300,
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-0.04em",
          lineHeight: 1,
          fontSize: "clamp(3.25rem, 9vw, 6rem)",
          textShadow: "0 2px 16px rgba(0,0,0,0.75)",
        }}
      >
        {clamped}
        <span style={{ marginLeft: "0.15em", fontSize: "0.38em", fontWeight: 500, color: "#cbd5e1" }}>%</span>
      </div>
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 2,
          background: "rgba(203, 213, 225, 0.14)",
          zIndex: 10,
        }}
      >
        <div
          style={{
            height: "100%",
            background: "#d97706",
            transformOrigin: "left center",
            transform: `scaleX(${clamped / 100})`,
          }}
        />
      </div>
    </div>
  );
}
