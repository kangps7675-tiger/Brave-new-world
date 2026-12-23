/**
 * Beta 속도 안내 — 첫 진입·로딩 화면에 한 줄로 솔직하게 적는다.
 *
 * 이 서비스는 여러 실시간 신호(시세·해협·위성·지진·라우팅)를 교차 계산하느라 첫 응답이
 * 느릴 수 있다. 방문자가 느린 로딩을 «고장»으로 읽지 않도록, 로딩 화면에 같은 안내를
 * 한국어·영어로 함께 둔다.
 */
export const BETA_NOTICE = {
  ko: "Beta · 다중 실시간 신호를 교차 계산 중이라 초기 응답이 다소 느릴 수 있습니다",
  en: "Beta · Cross-checking live signals; initial load may take a moment",
} as const;

export type BetaNoticeLang = keyof typeof BETA_NOTICE;

export function betaNoticeText(lang: string | null | undefined): string {
  return lang === "en" ? BETA_NOTICE.en : BETA_NOTICE.ko;
}
