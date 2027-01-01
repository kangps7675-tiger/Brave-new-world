"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { globeModeHud, type GlobeModeId } from "@/lib/globeModes";
import { zc } from "@/lib/uiStack";

/**
 * 모드 전환 1.3초 HUD 토스트 (2027-01-01 필성 지시).
 *
 * `1 / 2 / 3 / 4` 단축키나 모드 버튼으로 모드가 실제로 바뀔 때만 상단 중앙에 얇은 다크 글라스
 * 한 줄이 떴다 사라진다: `MODE 03 · 전황  교전·사건 교차검증` + 그 모드 점 색의 얇은 언더라인.
 *  - 첫 로드에는 뜨지 않는다(마운트 때의 `mode` 는 「전환」이 아니다).
 *  - 연속 전환하면 쌓이지 않고 새 내용으로 바로 교체된다(key·타이머 리셋).
 *  - `pointer-events: none` — 지도·버튼 클릭을 절대 막지 않는다.
 *  - 애니메이션은 opacity·transform 만 쓴다(블러·레이아웃 애니메이션 없음). prefers-reduced-motion 이면
 *    움직임 없이 같은 시간만 보여 준다.
 */
export const MODE_HUD_TIMING = {
  fadeInMs: 150,
  holdMs: 800,
  fadeOutMs: 350,
  totalMs: 1300,
} as const;

export type ModeHudPhase = "in" | "hold" | "out";

/** 전환 시각에 맞춰 opacity·transform 만 움직인다 — 문구·색은 globeModeHud 한 곳에서 온다 */
export function ModeHudToast({
  mode,
  lang,
  phase,
  reducedMotion = false,
}: {
  mode: GlobeModeId;
  lang: LabelLanguage;
  phase: ModeHudPhase;
  reducedMotion?: boolean;
}) {
  const hud = globeModeHud(mode, lang);
  const shown = phase !== "in";
  const style = reducedMotion
    ? undefined
    : ({
        opacity: shown ? 1 : 0,
        transform: shown ? "translateY(0)" : "translateY(-6px)",
        transitionProperty: "opacity, transform",
        transitionDuration:
          phase === "in"
            ? `${MODE_HUD_TIMING.fadeInMs}ms`
            : phase === "out"
              ? `${MODE_HUD_TIMING.fadeOutMs}ms`
              : "0ms",
        transitionTimingFunction: "ease-out",
      } satisfies CSSProperties);

  return (
    <div
      role="status"
      aria-live="polite"
      data-mode-hud={mode}
      data-mode-hud-phase={phase}
      className={`pointer-events-none fixed left-1/2 ${zc("toast")} -translate-x-1/2`}
      style={{ top: "calc(var(--hover-nav-visible-height, 4.5rem) + 0.75rem)", ...style }}
    >
      <div className="ccg-glass-flat pointer-events-none flex select-none items-stretch overflow-hidden rounded-[2px] border border-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.55)]">
        <span aria-hidden data-mode-hud-bar className={`w-[3px] shrink-0 ${hud.dotClass}`} />
        <span className="flex items-baseline gap-1.5 whitespace-nowrap px-2.5 py-1.5">
          <span className="font-mono text-micro font-bold uppercase tracking-[0.16em] text-cv-termText">
            {hud.code}
          </span>
          <span aria-hidden className="text-cv-termMuted">
            ·
          </span>
          <span className="text-meta font-semibold tracking-tight text-cv-termText">{hud.label}</span>
          <span className="ml-1 hidden text-micro text-cv-termMuted sm:inline">{hud.hint}</span>
        </span>
      </div>
    </div>
  );
}

/**
 * `mode` 가 바뀐 순간에만 HUD 를 띄운다 — 마운트 첫 모드는 조용히 지나간다.
 * 움직임을 줄이는 설정이면 phase 를 바로 hold 로 두고 같은 시간만 보여 준다.
 */
export function ModeTransitionHud({ mode, lang }: { mode: GlobeModeId; lang: LabelLanguage }) {
  const prevModeRef = useRef<GlobeModeId | null>(null);
  const nonceRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const [entry, setEntry] = useState<{ mode: GlobeModeId; nonce: number; phase: ModeHudPhase } | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (prevModeRef.current === null) {
      prevModeRef.current = mode;
      return;
    }
    if (prevModeRef.current === mode) return;
    prevModeRef.current = mode;

    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReducedMotion(reduce);

    // 연속 전환 — 이전 토스트의 타이머를 모두 버리고 새 내용으로 즉시 교체한다
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current = [];
    nonceRef.current += 1;
    const nonce = nonceRef.current;
    setEntry({ mode, nonce, phase: reduce ? "hold" : "in" });

    const raf = window.requestAnimationFrame(() => {
      setEntry((cur) => (cur && cur.nonce === nonce ? { ...cur, phase: "hold" } : cur));
    });
    const outAt = window.setTimeout(() => {
      setEntry((cur) => (cur && cur.nonce === nonce ? { ...cur, phase: "out" } : cur));
    }, reduce ? MODE_HUD_TIMING.holdMs : MODE_HUD_TIMING.fadeInMs + MODE_HUD_TIMING.holdMs);
    const doneAt = window.setTimeout(() => {
      setEntry((cur) => (cur && cur.nonce === nonce ? null : cur));
    }, MODE_HUD_TIMING.totalMs);
    timersRef.current = [outAt, doneAt];
    return () => {
      window.cancelAnimationFrame(raf);
      for (const timer of timersRef.current) window.clearTimeout(timer);
      timersRef.current = [];
    };
  }, [mode]);

  if (!entry) return null;
  return (
    <ModeHudToast
      key={entry.nonce}
      mode={entry.mode}
      lang={lang}
      phase={entry.phase}
      reducedMotion={reducedMotion}
    />
  );
}
