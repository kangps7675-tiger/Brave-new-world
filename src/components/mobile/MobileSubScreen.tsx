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
};

/**
 * 앱 안에서 한 단계 더 들어간 화면 (사건 지도·공식 문서·증시·전선 상황판).
 * 하단 탭 위를 덮고, 위에는 돌아가기 한 줄만 둔다.
 */
export function MobileSubScreen({ title, backLabel, onBack, children }: MobileSubScreenProps) {
  return (
    <div
      className={`${zc("panel")} absolute inset-0 flex flex-col`}
      style={{
        background: PAPER,
        color: INK,
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
      data-mobile-sub-screen
    >
      <header
        className="flex shrink-0 items-center gap-2 border-b px-2 py-1.5"
        style={{ borderColor: RULE }}
      >
        <button
          type="button"
          onClick={onBack}
          className="tap-target flex min-h-[2.5rem] items-center gap-1 rounded-sm px-2 text-caption font-semibold"
          style={{ color: INK }}
        >
          <span aria-hidden>←</span>
          <span>{backLabel}</span>
        </button>
        <p className="min-w-0 truncate text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
          {title}
        </p>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

export default MobileSubScreen;
