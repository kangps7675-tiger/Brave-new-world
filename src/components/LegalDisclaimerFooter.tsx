"use client";

import { BRAND_NAME } from "@/lib/brand";
import type { LabelLanguage } from "@/lib/layerPrefs";

/** 출처·방법론 패널 「면책」 칸의 본문 */
const DISCLAIMER_EN = `${BRAND_NAME.en} gathers public-source reporting and data and shows it on a map and in tables. It is not an official release of any intelligence agency, and it is not investment advice. Prices and indicators can arrive late from their sources.`;

const DISCLAIMER_KO = `${BRAND_NAME.ko}는 누구나 볼 수 있는 공개 출처의 보도와 자료를 모아 지도와 표로 보여 줍니다. 어느 정보 기관의 공식 발표가 아니고, 투자 조언도 아닙니다. 시세와 지표는 출처 사정으로 늦게 들어올 수 있습니다.`;

/** 화면 아래 상시 한 줄 — 터미널 표기처럼 가운뎃점으로 끊는다 */
const DISCLAIMER_LINE_EN =
  "Public-source data · not an official intelligence release · not investment advice · quotes may be delayed";

const DISCLAIMER_LINE_KO = "공개 출처 자료 · 정보 기관 공식 발표 아님 · 투자 조언 아님 · 시세는 늦을 수 있음";

/**
 * 상시 면책 한 줄. 지구본 아래 체크박스 줄 바로 밑에 붙는다(`DashboardOverlayHost`의 아래 가운데 기둥).
 * 따로 fixed로 띄우지 않으므로 오른쪽 도크·왼쪽 서랍을 피해 움직이는 그 기둥을 그대로 따라간다.
 */
export function LegalDisclaimerFooter({ lang }: { lang: LabelLanguage }) {
  return (
    <p
      className="pointer-events-auto max-w-full select-none rounded-[2px] border border-cv-line bg-cv-bg px-2 py-0.5 text-center font-mono text-micro leading-snug tracking-[0.02em] text-cv-text3"
      role="note"
      aria-label={lang === "en" ? "Disclaimer" : "면책"}
      data-legal-disclaimer
    >
      {lang === "en" ? DISCLAIMER_LINE_EN : DISCLAIMER_LINE_KO}
    </p>
  );
}

export { DISCLAIMER_EN, DISCLAIMER_KO, DISCLAIMER_LINE_EN, DISCLAIMER_LINE_KO };
