"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";

const DISCLAIMER_EN =
  "Disclaimer: this site is a working concept, an OSINT dashboard for education and visualization. Everything on screen is gathered from public open-source feeds. It is not an official intelligence agency.";

const DISCLAIMER_KO =
  "면책: 이 사이트는 공개 정보를 교육·시각화용으로 보여 주는 실험 화면입니다. 화면의 데이터는 누구나 볼 수 있는 공개 출처에서 모은 것이고, 어느 정보 기관의 공식 발표도 아닙니다.";

/**
 * 상시 노출 법적 면책 — UI 언어에 맞춰 한 줄만 표시.
 */
export function LegalDisclaimerFooter({ lang }: { lang: LabelLanguage }) {
  return (
    <footer className="legal-disclaimer-footer" role="contentinfo">
      <p className="legal-disclaimer-footer__text">
        {lang === "en" ? DISCLAIMER_EN : DISCLAIMER_KO}
      </p>
    </footer>
  );
}

export { DISCLAIMER_EN, DISCLAIMER_KO };
