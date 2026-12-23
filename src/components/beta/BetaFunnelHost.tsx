"use client";

import { useSyncExternalStore } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  closeProEarlyBirdModal,
  getBetaFunnelServerSnapshot,
  getBetaFunnelSnapshot,
  subscribeBetaFunnel,
} from "@/lib/betaFunnel";
import { EmailLeadModal } from "@/components/beta/EmailLeadModal";
import { ProEarlyBirdModal } from "@/components/beta/ProEarlyBirdModal";

/**
 * 베타 퍼널의 화면 자리 하나 — 지구본 전역에 한 번만 둔다(GlobeDashboard).
 *  - 2단: 사건 파일을 보고 난 뒤 가운데 이메일 창
 *  - 3·4단: 얼리버드·Pro 비교 창(잠금 줄과 상단 PRO 배지가 같은 창을 연다)
 */
export function BetaFunnelHost({ lang }: { lang: LabelLanguage }) {
  const snapshot = useSyncExternalStore(
    subscribeBetaFunnel,
    getBetaFunnelSnapshot,
    getBetaFunnelServerSnapshot,
  );
  return (
    <>
      <EmailLeadModal lang={lang} />
      {snapshot.proModalOpen ? (
        <ProEarlyBirdModal open lang={lang} onClose={closeProEarlyBirdModal} />
      ) : null}
    </>
  );
}

export default BetaFunnelHost;
