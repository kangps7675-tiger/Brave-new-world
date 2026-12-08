"use client";

import { useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";

type Props = {
  open: boolean;
  lang: LabelLanguage;
};

/**
 * 등불·주간 회고 양피지가 뜨기 전의 로딩 표시.
 *
 * 전에는 화면 한가운데 큰 원형 스피너와 암막이 지구본을 덮었다.
 * 지금은 상단 바 바로 아래에 붙는 작은 배지 하나만 둔다 — 기다리는 동안에도
 * 지구본을 그대로 보며 다른 곳을 눌러 볼 수 있다.
 */
export function LampPreparingOverlay({ open, lang }: Props) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      return;
    }
    const t = window.setTimeout(() => setVisible(true), 280);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open || !visible) return null;

  const title = lang === "en" ? "Buffering…" : "버퍼링 중…";
  const hint = lang === "en" ? "Loading today’s lamp" : "오늘의 등불 불러오는 중";

  return (
    <div
      className={`pointer-events-none fixed left-1/2 flex -translate-x-1/2 flex-col items-center ${zc("alert")}`}
      style={{
        top: "calc(max(var(--hover-nav-base-height, 0px), var(--mode-index-chip-bottom, 0px), 3.25rem) + 0.5rem)",
      }}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={title}
    >
      <div className="flex items-center gap-2 rounded-full border border-amber-400/30 bg-[#0d0a06]/92 px-3 py-1 shadow-lg backdrop-blur-md">
        <span
          className="h-3.5 w-3.5 animate-spin rounded-full border-[2px] border-amber-200/25 border-t-amber-200/90 motion-reduce:animate-none"
          aria-hidden
        />
        <span className="text-micro font-medium tracking-wide text-amber-100/90">{title}</span>
        <span className="hidden text-micro text-amber-200/50 sm:inline">{hint}</span>
      </div>
    </div>
  );
}
