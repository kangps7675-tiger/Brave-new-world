"use client";

import type { ReactNode } from "react";
import { useSyncExternalStore } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  BETA_FUNNEL,
  getBetaFunnelServerSnapshot,
  getBetaFunnelSnapshot,
  openProEarlyBirdModal,
  polarCheckoutUrl,
  subscribeBetaFunnel,
  unlockProPreview,
} from "@/lib/betaFunnel";
import { trackProFreePreviewClick, trackProGateClick } from "@/lib/proFunnelClient";

/**
 * 3단 · Pro 신호 맛보기 잠금(Beta Pro Preview).
 *
 * 실제 상단 지표·요약(`preview`)은 그대로 보여 주고, 그 너머의 전체 이력·드릴다운(`children`)만
 * 터미널 잠금 줄 뒤에 둔다. 잠금 줄에서 갈 수 있는 곳은 둘 중 하나다.
 *  - Polar.sh 체크아웃 링크(`NEXT_PUBLIC_POLAR_CHECKOUT_URL`)가 있으면 → 얼리버드 결제 창
 *  - 아직 없으면 → 「베타 테스터 무료 열기」로 이 기기에서 바로 열거나, 얼리버드 $29 예약 창
 * 잠금 상태는 이 기기의 localStorage(`vg_pro_preview_unlocked`)에만 저장한다 — 서버에 저장하지 않는다.
 * 단추를 누르면 Pro 퍼널 계측(`pro_gate_click` · `pro_free_preview_click`, 익명)만 `/api/track`으로
 * fire-and-forget 전송한다 — 실패해도 화면 동작은 그대로다.
 */
export function ProFeatureGate({
  lang,
  feature,
  preview,
  children,
  unlocked: unlockedOverride,
}: {
  lang: LabelLanguage;
  /** 잠금 단위 이름 — data-pro-gate 값 */
  feature: string;
  /** 잠겨 있어도 보이는 실제 값(상단 지표·요약) */
  preview: ReactNode;
  /** 잠금 너머의 전체 이력·드릴다운 */
  children: ReactNode;
  /** 테스트·시안용 강제 상태 */
  unlocked?: boolean;
}) {
  const snapshot = useSyncExternalStore(
    subscribeBetaFunnel,
    getBetaFunnelSnapshot,
    getBetaFunnelServerSnapshot,
  );
  const unlocked = unlockedOverride ?? snapshot.previewUnlocked;
  const en = lang === "en";
  const labelLang = en ? "en" : "ko";
  const polarConfigured = polarCheckoutUrl() !== null;

  if (unlocked) {
    return (
      <div data-pro-gate={feature} data-pro-gate-state="open" className="space-y-2">
        {preview}
        {children}
      </div>
    );
  }

  return (
    <div data-pro-gate={feature} data-pro-gate-state="locked" className="space-y-1.5">
      {preview}
      <div
        data-pro-lock-footer={feature}
        className="flex flex-col gap-1.5 rounded-[2px] border border-cv-amber/40 bg-cv-termBg/90 px-2.5 py-2"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-micro uppercase tracking-[0.12em]">
          <span className="border border-cv-amber/60 bg-cv-amber/10 px-1 font-bold text-cv-amberText">
            PRO
          </span>
          <span className="font-semibold text-cv-termText">
            {en ? "Full history · drill-down locked" : "전체 이력 · 상세 보기 잠금"}
          </span>
          <span aria-hidden className="text-[#22d3ee]">
            {"//"}
          </span>
          <span className="text-cv-termMuted">{en ? "BETA PRO PREVIEW" : "베타 Pro 미리보기"}</span>
        </div>
        <p className="text-micro leading-snug text-cv-termMuted">
          {en
            ? "The summary above stays free. Full history and the drill-down below are part of the beta Pro signal."
            : "위 요약은 무료입니다. 아래 전체 이력과 상세 보기는 베타 Pro 기능입니다."}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {polarConfigured ? (
            <button
              type="button"
              data-pro-earlybird-open={feature}
              onClick={() => {
                trackProGateClick(feature, labelLang);
                openProEarlyBirdModal();
              }}
              className="rounded-[2px] border border-cv-amber/70 bg-cv-amber/15 px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber hover:bg-cv-amber/25 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              {en ? `EARLY BIRD $${BETA_FUNNEL.earlyBirdPriceUsd}/mo →` : `얼리버드 $${BETA_FUNNEL.earlyBirdPriceUsd}/월 →`}
            </button>
          ) : (
            <>
              <button
                type="button"
                data-pro-beta-unlock={feature}
                onClick={() => {
                  trackProFreePreviewClick(feature, labelLang);
                  unlockProPreview();
                }}
                className="rounded-[2px] border border-cv-amber/70 bg-cv-amber/15 px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber hover:bg-cv-amber/25 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
              >
                {en ? "Open free as a beta tester" : "베타 테스터 무료 열기"}
              </button>
              <button
                type="button"
                data-pro-earlybird-open={feature}
                onClick={() => {
                  trackProGateClick(feature, labelLang);
                  openProEarlyBirdModal();
                }}
                className="rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1 font-mono text-micro uppercase tracking-[0.06em] text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
              >
                {en
                  ? `Reserve Early Bird $${BETA_FUNNEL.earlyBirdPriceUsd}`
                  : `얼리버드 $${BETA_FUNNEL.earlyBirdPriceUsd} 예약`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default ProFeatureGate;
