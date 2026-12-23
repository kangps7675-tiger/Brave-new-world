/**
 * iOS Safari 「홈 화면에 추가」 1줄 안내 판별.
 *
 * - iPhone·iPad(iPadOS 데스크톱 UA 포함)의 Safari 에서만 보인다.
 * - 이미 홈 화면 앱(standalone)으로 열었거나 스토어 앱(Capacitor) 안이면 숨긴다.
 * - Chrome·Firefox·인앱 브라우저(CriOS·FxiOS·Instagram·Threads 등)는
 *   공유 메뉴 경로가 Safari 와 달라 Safari 로 보지 않는다.
 */

const IOS_SAFARI_TOKEN_RE = /Safari\//i;
const IOS_SAFARI_VERSION_RE = /Version\//i;
const IOS_DEVICE_RE = /iPhone|iPad|iPod/i;
/** iPadOS Safari 는 Macintosh UA 를 쓰므로 터치 점 수로 데스크톱 Mac 과 가른다 */
const MACINTOSH_RE = /Macintosh/i;
/** iOS 에서 Safari 가 아닌 브라우저·인앱 웹뷰 */
const NON_SAFARI_IOS_RE =
  /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|FBAN|FBAV|FB_IAB|Instagram|Threads|Barcelona|Line\/|Twitter|LinkedInApp|TikTok|musical_ly|Telegram|KAKAOTALK|NAVER|DaumApps|Whale/i;

/** iOS Safari 의 사용자 에이전트인가 (순수 판별) */
export function isIosSafari(userAgent: string | null | undefined, maxTouchPoints = 0): boolean {
  const ua = (userAgent ?? "").trim();
  if (!ua) return false;
  if (!IOS_SAFARI_TOKEN_RE.test(ua) || !IOS_SAFARI_VERSION_RE.test(ua)) return false;
  const iosDevice = IOS_DEVICE_RE.test(ua) || (MACINTOSH_RE.test(ua) && maxTouchPoints > 1);
  if (!iosDevice) return false;
  return !NON_SAFARI_IOS_RE.test(ua);
}

export type IosHomeGuideEnv = {
  userAgent?: string | null;
  maxTouchPoints?: number;
  /** iOS Safari 의 navigator.standalone */
  navigatorStandalone?: boolean;
  /** matchMedia("(display-mode: standalone)").matches */
  displayModeStandalone?: boolean;
  /** Capacitor 등 스토어 앱 안 */
  nativeApp?: boolean;
};

/** 지금 화면에 iOS Safari 「홈 화면에 추가」 안내를 보여야 하는가 */
export function shouldShowIosHomeGuide(env: IosHomeGuideEnv): boolean {
  if (env.nativeApp === true) return false;
  if (env.navigatorStandalone === true || env.displayModeStandalone === true) return false;
  return isIosSafari(env.userAgent, env.maxTouchPoints ?? 0);
}
