"use client";

import { useEffect, useState } from "react";
import { useDialog } from "@/hooks/useDialog";
import {
  KEYBOARD_GUIDE_MIN_WIDTH,
  KEYBOARD_GUIDE_ROWS,
  disarmKeyboardGuide,
  markKeyboardGuideSeen,
  readKeyboardGuideSeen,
  remainingGuideDelay,
  setKeyboardGuideOpen,
  shouldAutoOpenKeyboardGuide,
  useKeyboardGuideArmedAt,
  useKeyboardGuideOpen,
} from "@/lib/keyboardGuide";
import { isLandingCurtainActive, useLandingCurtainActive } from "@/lib/landingCurtainState";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { z } from "@/lib/uiStack";

/**
 * 키보드 조작 안내 창 (`@/lib/keyboardGuide`가 규칙).
 * GlobeBootLoader에 상시 마운트되어, 랜딩 막이 걷힌 뒤에도 남아 `?` 키를 받는다.
 */
export function KeyboardGuide() {
  const open = useKeyboardGuideOpen();
  const curtainActive = useLandingCurtainActive();
  const lang = useLandingLanguage();
  const en = lang === "en";
  /** 지구본 열기를 누른 지 2초가 지났다 */
  const [due, setDue] = useState(false);
  const armedAt = useKeyboardGuideArmedAt();

  // 랜딩에서 누른 시각이 적히면 남은 시간만큼 기다린다.
  // 눌린 시각은 모듈 값이라, 막이 사라진 뒤에도 이 컴포넌트가 이어서 센다.
  useEffect(() => {
    if (armedAt === null) return;
    const timer = window.setTimeout(() => setDue(true), remainingGuideDelay(armedAt, Date.now()));
    return () => window.clearTimeout(timer);
  }, [armedAt]);

  // 2초가 지났고 막도 걷혔을 때 한 번만 자동으로 연다
  useEffect(() => {
    if (!due || curtainActive) return;
    disarmKeyboardGuide();
    setDue(false);
    const ok = shouldAutoOpenKeyboardGuide({
      seen: readKeyboardGuideSeen(),
      finePointer: window.matchMedia?.("(pointer: fine)").matches ?? false,
      width: window.innerWidth,
    });
    if (ok) {
      markKeyboardGuideSeen();
      setKeyboardGuideOpen(true);
    }
  }, [due, curtainActive]);

  // `?`는 어디서든 다시 연다. 입력 중이거나 막이 덮고 있으면 건드리지 않는다.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.key !== "?") return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (typing || isLandingCurtainActive() || window.innerWidth < KEYBOARD_GUIDE_MIN_WIDTH) return;
      event.preventDefault();
      setKeyboardGuideOpen(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const dialogRef = useDialog<HTMLDivElement>({
    open,
    onClose: () => setKeyboardGuideOpen(false),
    initialFocus: "[data-keyboard-guide-close]",
  });

  if (!open || curtainActive) return null;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/55 px-4"
      style={{ zIndex: z("gate") }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setKeyboardGuideOpen(false);
      }}
      data-keyboard-guide
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={en ? "Keyboard guide" : "키보드 조작 안내"}
        className="w-full max-w-md border border-cv-line/40 bg-cv-layer p-5 text-cv-text shadow-2xl"
      >
        <h2 className="text-base font-semibold">{en ? "Keyboard guide" : "키보드 조작 안내"}</h2>
        <ul className="mt-4 space-y-3">
          {KEYBOARD_GUIDE_ROWS.map((row) => (
            <li key={row.keys.join("+")} className="flex items-start gap-3">
              <span className="flex w-[7.5rem] shrink-0 flex-wrap items-center gap-1">
                {row.keys.map((k) => (
                  <kbd
                    key={k}
                    className="border border-cv-line/60 bg-cv-layer2 px-1.5 py-0.5 font-mono text-meta text-cv-text"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
              <span className="text-sm text-cv-text2">{en ? row.en : row.ko}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex items-center justify-between">
          <p className="text-meta text-cv-text2">
            {en ? "Opens once. Press ? to see it again." : "처음 한 번만 뜹니다. ? 키로 다시 볼 수 있습니다."}
          </p>
          <button
            type="button"
            data-keyboard-guide-close
            onClick={() => setKeyboardGuideOpen(false)}
            className="border border-cv-line/60 px-3 py-1.5 text-sm hover:bg-cv-layer2"
          >
            {en ? "Close" : "닫기"}
          </button>
        </div>
      </div>
    </div>
  );
}
