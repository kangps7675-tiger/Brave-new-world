"use client";

import type { ReactNode } from "react";
import { zc } from "@/lib/uiStack";

const PAPER = "#F5EFE4";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

export type MobileSubScreenProps = {
  title: string;
  backLabel: string;
  onBack: () => void;
  children: ReactNode;
  /** "terminal"이면 증시 화면처럼 검은 터미널 바탕(#02040a)으로 머리말을 맞춘다 */
  tone?: "paper" | "terminal";
};

/**
 * 앱 안에서 한 단계 더 들어간 화면 (사건 지도·공식 문서·증시·전선 상황판).
 * 하단 탭 위를 덮고, 위에는 돌아가기 한 줄만 둔다.
 */
export function MobileSubScreen({ title, backLabel, onBack, children, tone = "paper" }: MobileSubScreenProps) {
  const terminal = tone === "terminal";
  const headBg = terminal ? "#0f172a" : PAPER;
  const headInk = terminal ? "#f1f5f9" : INK;
  const headMuted = terminal ? "#94a3b8" : MUTED;
  const headRule = terminal ? "#334155" : RULE;
  return (
    <div
      className={`${zc("panel")} absolute inset-0 flex flex-col`}
      style={{
        background: terminal ? "#02040a" : PAPER,
        color: headInk,
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
      data-mobile-sub-screen
      data-mobile-sub-tone={tone}
    >
      <header
        className="flex shrink-0 items-center gap-2 border-b px-2 py-1.5"
        style={{ borderColor: headRule, background: headBg }}
      >
        <button
          type="button"
          onClick={onBack}
          className="tap-target flex min-h-[2.5rem] items-center gap-1 rounded-sm px-2 text-caption font-semibold"
          style={{ color: headInk }}
        >
          <span aria-hidden>←</span>
          <span>{backLabel}</span>
        </button>
        <p className="min-w-0 truncate text-micro font-bold uppercase tracking-wider" style={{ color: headMuted }}>
          {title}
        </p>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

export default MobileSubScreen;
