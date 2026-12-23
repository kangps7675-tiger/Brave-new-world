/**
 * 앱 푸시(FCM) 토큰 규칙. 웹 API 라우트와 인제스트 워커가 같이 쓴다.
 */

export type NativePushPlatform = "android" | "ios";

/** 안드로이드 알림 채널 id. android/app/src/main/res/values/strings.xml의 push_channel_id와 같다. */
export const NATIVE_PUSH_CHANNEL_ID = "alerts";

/** FCM 등록 토큰은 영문·숫자와 `_` `-` `:`로만 된 긴 문자열이다(보통 150자 안팎). */
const FCM_TOKEN_RE = /^[A-Za-z0-9_:-]{32,4096}$/;

export function isValidFcmToken(raw: unknown): raw is string {
  return typeof raw === "string" && FCM_TOKEN_RE.test(raw);
}

export function isNativePushPlatform(raw: unknown): raw is NativePushPlatform {
  return raw === "android" || raw === "ios";
}

/** 구독 언어. 영어만 따로 두고 나머지는 한국어 본문을 받는다(웹 푸시와 같은 기준). */
export function normalizePushLang(raw: unknown): "ko" | "en" | null {
  if (typeof raw !== "string") return null;
  const lang = raw.trim().toLowerCase();
  if (!lang) return null;
  return lang.startsWith("en") ? "en" : "ko";
}

/**
 * 알림을 눌렀을 때 열 경로. 같은 사이트 안의 경로만 받는다.
 * 서버가 보내는 url은 "/strikes" 같은 경로지만, 전체 주소가 오면 경로만 남긴다.
 */
export function safeNotificationPath(raw: unknown, siteOrigin?: string): string {
  if (typeof raw !== "string") return "/";
  const value = raw.trim();
  if (!value) return "/";
  if (value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) {
    return value.slice(0, 500);
  }
  if (!siteOrigin) return "/";
  try {
    const url = new URL(value);
    const origin = new URL(siteOrigin);
    if (url.origin !== origin.origin) return "/";
    return `${url.pathname}${url.search}${url.hash}`.slice(0, 500) || "/";
  } catch {
    return "/";
  }
}
