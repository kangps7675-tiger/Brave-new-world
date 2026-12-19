"use client";

import type { ReactNode } from "react";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";

const INK = "#141310";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";

/**
 * 속보 창에서 문서나 외교 가닥을 눌렀을 때 여는 전체 화면 양피지 창.
 *
 * 사건 브리핑(data-desk-briefing)과 같은 형식이다. 화면을 덮고, 안쪽은 max-w-[96rem] 종이 한 장이며,
 * Escape·닫기 버튼·초점 가둠을 useDialog가 맡는다. 좁은 사이드 창과 달리 본문을 넓게 읽을 수 있다.
 *
 * 속보 데스크 창 자체는 panel(600)이지만, 이 창은 화면을 막는 전체 화면 모달이므로 게이트(800) 위
 * alert(900)에 둔다 — 데스크에서 연 문서·외교 가닥 창은 게이트 위에서 화면을 덮는다.
 */
export function DeskFullscreenSheet({
  open,
  onClose,
  eyebrow,
  title,
  meta,
  en,
  children,
  testId,
}: {
  open: boolean;
  onClose: () => void;
  /** 창 위쪽 작은 분류 (신규 공식 문서 / 외교·협상) */
  eyebrow: string;
  title: string;
  meta?: string;
  en: boolean;
  children: ReactNode;
  testId?: string;
}) {
  const ref = useDialog<HTMLDivElement>({ open, onClose });
  if (!open) return null;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={`pointer-events-auto fixed inset-0 flex items-stretch bg-[#0b0a08]/60 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] outline-none sm:p-3 ${zc("alert")}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-desk-fullscreen={testId ?? ""}
    >
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[96rem] flex-col overflow-hidden border border-[#DDD4C3] bg-[#F5EFE4] shadow-2xl">
        <header
          className="flex shrink-0 items-start gap-3 border-b px-3 py-2 sm:px-4"
          style={{ borderColor: "rgba(20,19,16,0.45)" }}
        >
          <div className="min-w-0 flex-1">
            <p className="font-mono text-micro uppercase leading-none tracking-[0.16em]" style={{ color: FAINT }}>
              {eyebrow}
            </p>
            <h2 className="mt-1 font-sans text-caption font-bold leading-snug sm:text-base" style={{ color: INK }}>
              {title}
            </h2>
            {meta ? (
              <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }}>
                {meta}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hidden shrink-0 rounded-sm border px-2 py-0.5 text-micro sm:block"
            style={{ borderColor: "rgba(107,74,34,0.4)", color: MUTED, background: "rgba(239,224,188,0.95)" }}
          >
            {en ? "← Back to the desk" : "← 속보 목록으로"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close the full screen" : "전체 화면 닫기"}
            className="flex h-7 w-7 shrink-0 items-center justify-center text-caption leading-none"
            style={{ color: MUTED }}
          >
            ×
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[80rem] px-3 py-3 sm:px-5 sm:py-4">{children}</div>
        </div>
      </div>
    </div>
  );
}
