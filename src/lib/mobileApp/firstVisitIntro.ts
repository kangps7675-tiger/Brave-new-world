/**
 * 모바일 첫 방문 1~2줄 소개 배너 — 2026-12-22 유저 시점 감사(#4).
 *
 * 폰 첫 화면(알림 탭)에 처음 온 사람은 빈 상태(「…없음」·「…모으는 중」)만 보고
 * 이 서비스가 무엇인지 알 길이 없었다. 그래서 첫 화면 맨 위에 이 한 줄을 띄우고,
 * 닫기(×)를 누르면 이 기기에 저장해 다시 띄우지 않는다.
 *
 * 저장은 기기 안(localStorage)에만 한다. 계정이 없으므로 이 폰에서만 맞는 상태다.
 * 막는 모달·소리·Flash 가 아니다 — 화면을 밀어내지 않는 한 줄 안내다.
 */
export const MOBILE_INTRO_DISMISSED_KEY = "straitdesk-mobile-intro-dismissed-v1";

/** 1~2줄 소개 문구 — 한국어·영어 */
export const MOBILE_INTRO_TEXT = {
  ko: "지정학 × 예측시장 팩트 터미널 — 1차 원문·실물 신호로 검증",
  en: "Geopolitics × prediction-market fact terminal — verified with primary sources and physical signals",
} as const;

/** 닫기를 누른 적이 있는지 — 저장소를 못 읽으면 「안 닫음」으로 본다 */
export function isMobileIntroDismissed(storage: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(MOBILE_INTRO_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/** 닫기 기록 — 저장하지 못해도 이번 화면은 그대로 닫는다 */
export function dismissMobileIntro(storage: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(MOBILE_INTRO_DISMISSED_KEY, "1");
  } catch {
    /* 저장 못 해도 이번 화면은 닫는다 */
  }
}
