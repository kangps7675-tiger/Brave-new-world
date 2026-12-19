"use client";

import { useSyncExternalStore } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  closeProEarlyBirdModal,
  getBetaFunnelServerSnapshot,
  getBetaFunnelSnapshot,
  subscribeBetaFunnel,
} from "@/lib/betaFunnel";
import { EmailLeadBanner } from "@/components/beta/EmailLeadBanner";
import { ProEarlyBirdModal } from "@/components/beta/ProEarlyBirdModal";

/**
 * 베타 퍼널의 화면 자리 하나 — 지구본 전역에 한 번만 둔다(GlobeDashboard).
 *  - 2단: 한 줄 이메일 리드 배너
 *  - 3·4단: 얼리버드·Pro 비교 창(잠금 줄과 상단 PRO 배지가 같은 창을 연다)
 */
export function BetaFunnelHost({
  lang,
  onOpenBriefingSignup,
}: {
  lang: LabelLanguage;
  onOpenBriefingSignup: () => void;
}) {
  const snapshot = useSyncExternalStore(
    subscribeBetaFunnel,
    getBetaFunnelSnapshot,
    getBetaFunnelServerSnapshot,
  );
  return (
    <>
      <EmailLeadBanner lang={lang} onOpenSignup={onOpenBriefingSignup} />
      {snapshot.proModalOpen ? (
        <ProEarlyBirdModal open lang={lang} onClose={closeProEarlyBirdModal} />
      ) : null}
    </>
  );
}

export default BetaFunnelHost;
