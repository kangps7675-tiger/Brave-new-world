"use client";

import { useSyncExternalStore } from "react";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  dismissEmailLeadPrompt,
  getBetaFunnelServerSnapshot,
  getBetaFunnelSnapshot,
  markEmailLeadHandled,
  subscribeBetaFunnel,
} from "@/lib/betaFunnel";

/**
 * 2단 · 한 줄 이메일 리드 배너.
 *
 * A4 1차 원문을 3번 연 사람에게만(또는 「알림·브리핑 받기」 손잡이로) 지구본 아래에 한 줄로 뜬다.
 * 「받기」를 누르면 지구본을 떠나지 않고 기존 메일 신청 창(`BriefingSignupDialog`)을 연다.
 * ×로 닫으면 7일 동안 다시 묻지 않고, 받기까지 가면 다시 조르지 않는다.
 * 모달이 아니라 배너라 `aria-modal`은 쓰지 않는다 — Escape 닫기를 따로 요구하지 않는다.
 */
export function EmailLeadBanner({
  lang,
  onOpenSignup,
  forceOpen = false,
}: {
  lang: LabelLanguage;
  onOpenSignup: () => void;
  /** 테스트·시안용 — 저장소 상태와 상관없이 띄운다 */
  forceOpen?: boolean;
}) {
  const snapshot = useSyncExternalStore(
    subscribeBetaFunnel,
    getBetaFunnelSnapshot,
    getBetaFunnelServerSnapshot,
  );
  if (!snapshot.leadPromptOpen && !forceOpen) return null;
  const en = lang === "en";

  return (
    <div
      role="region"
      aria-label={en ? "Morning email briefing" : "매일 아침 브리핑 메일"}
      data-email-lead-banner
      className={`pointer-events-auto fixed bottom-3 left-1/2 w-[calc(100%-1.5rem)] max-w-[46rem] -translate-x-1/2 ${zc("alert")}`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-center gap-2 rounded-[2px] border border-cv-amber/45 bg-cv-termBg/95 px-2.5 py-2 font-mono text-micro shadow-[0_10px_28px_rgba(0,0,0,0.6)]">
        <span className="hidden shrink-0 border border-cv-amber/60 bg-cv-amber/10 px-1 font-bold uppercase tracking-[0.1em] text-cv-amberText sm:inline">
          {en ? "BRIEF" : "브리핑"}
        </span>
        <span aria-hidden className="hidden shrink-0 text-[#22d3ee] sm:inline">
          {"//"}
        </span>
        <p className="min-w-0 flex-1 text-meta leading-snug text-cv-termText">
          {en
            ? "Morning email: 3 Polymarket jumps + primary-source A4 dispatches"
            : "매일 아침 Polymarket 급변 3건 + 1차 원문 A4 브리핑 받기"}
        </p>
        <button
          type="button"
          data-email-lead-accept
          onClick={() => {
            markEmailLeadHandled();
            onOpenSignup();
          }}
          className="shrink-0 rounded-[2px] border border-cv-amber/70 bg-cv-amber/15 px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber hover:bg-cv-amber/25 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
        >
          {en ? "Get it →" : "받기 →"}
        </button>
        <button
          type="button"
          data-email-lead-dismiss
          onClick={() => dismissEmailLeadPrompt()}
          aria-label={en ? "Dismiss for 7 days" : "7일간 닫기"}
          title={en ? "Dismiss for 7 days" : "7일간 닫기"}
          className="shrink-0 rounded-[2px] border border-transparent px-1.5 py-1 font-mono text-meta leading-none text-cv-termMuted transition hover:border-cv-termLine hover:text-cv-termText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          ×
        </button>
      </div>
    </div>
  );
}

export default EmailLeadBanner;
