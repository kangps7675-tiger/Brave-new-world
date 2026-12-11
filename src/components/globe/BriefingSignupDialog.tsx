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

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={`pointer-events-auto fixed inset-0 flex items-start justify-center overflow-y-auto bg-[#05080d]/80 px-3 py-6 outline-none sm:items-center ${zc("alert")}`}
      role="dialog"
      aria-modal="true"
      aria-label={en ? "Get the morning briefing by email" : "매일 아침 브리핑 메일 받기"}
      data-briefing-signup-dialog
    >
      <div className="relative w-full max-w-[36rem]">
        <button
          type="button"
          onClick={onClose}
          aria-label={en ? "Close the sign-up" : "신청 창 닫기"}
          className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[#05080d]/80 text-base leading-none text-[#d7e0e6] hover:border-white/60 hover:text-white"
        >
          ×
        </button>
        <LandingSignup />
      </div>
    </div>
  );
}

export default BriefingSignupDialog;
