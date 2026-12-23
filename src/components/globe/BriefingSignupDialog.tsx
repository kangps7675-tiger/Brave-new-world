"use client";

import { useDialog } from "@/hooks/useDialog";
import { LandingSignup } from "@/components/landing/LandingSignup";
import { zc } from "@/lib/uiStack";

/**
 * 지구본 화면에서 「매일 아침 메일로 받기」를 누르면 바로 뜨는 신청 창.
 *
 * 랜딩 하단과 같은 폼(`LandingSignup`)을 그대로 띄운다 — 같은 `/api/email/subscribe`,
 * 같은 동의 문구, 같은 이중 동의(확인 링크)다. 지구본을 구경하다 나가는 사람이
 * 랜딩까지 되돌아가지 않고 한 번에 신청할 수 있게 하는 것이 목적이다.
 *
 * Escape·닫기 버튼·초점 가둠은 `useDialog`가 맡는다.
 */
export function BriefingSignupDialog({
  open,
  onClose,
  en,
}: {
  open: boolean;
  onClose: () => void;
  en: boolean;
}) {
  const ref = useDialog<HTMLDivElement>({ open, onClose });
  if (!open) return null;

  /*
   * 레이어는 toast(z 1000) — 속보 수신함(panel 600)을 포함해 화면 위의 모든 창을 덮는다.
   * 신청 창이 열린 동안 뒤에 남은 창이 어두운 막 위로 튀어나오면 안 된다.
   *
   * items-start를 유지한다 — sm:items-center로 세로 가운데를 잡으면, 폼이 화면보다 길 때
   * 넘친 위쪽(× 버튼·제목)이 스크롤 영역 밖으로 잘려 올라간다(2026-12-14 신고).
   * 대신 안쪽 래퍼의 my-auto가 남는 공간을 먹어, 짧을 때는 가운데, 길 때는 위에서부터 보인다.
   */
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={`pointer-events-auto fixed inset-0 flex items-start justify-center overflow-y-auto bg-[#05080d]/80 px-3 py-6 outline-none ${zc("toast")}`}
      role="dialog"
      aria-modal="true"
      aria-label={en ? "Get the morning briefing by email" : "매일 아침 브리핑 메일 받기"}
      data-briefing-signup-dialog
    >
      <div className="relative my-auto w-full max-w-[36rem]">
        <div
          className="flex flex-wrap items-center gap-x-2 border border-b-0 border-cv-line bg-[#02040a] px-3 py-2 font-mono text-micro uppercase tracking-[0.12em] text-cv-text"
          data-briefing-signup-band
        >
          <span className="border border-cv-line px-1 font-bold">CROSSCHECKGLOBE</span>
          <span aria-hidden className="text-[#22d3ee]">
            {"//"}
          </span>
          <span className="font-bold tracking-[0.14em] text-cv-warn">MORNING BRIEF</span>
          <span className="ml-auto normal-case tracking-[0.04em] text-cv-text3">
            {en ? "Trader intelligence" : "매일 아침 브리핑"}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={en ? "Close the sign-up" : "신청 창 닫기"}
          className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-[2px] border border-cv-line/70 bg-cv-bg text-base leading-none text-cv-text2 hover:border-cv-focus hover:bg-cv-focus/15 hover:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          ×
        </button>
        <LandingSignup />
      </div>
    </div>
  );
}

export default BriefingSignupDialog;
