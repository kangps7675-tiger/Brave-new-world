/**
 * 증시 장 시작·마감 전달 분기 — 데스크톱은 황금 Flash, 모바일·앱은 푸시 + 앱 안 기록.
 *
 *  - 데스크톱 웹: `pushFlashAlert`로 황금색(gold) Flash 팝업(테두리·배지·글로우)을 세운다.
 *    소리는 기존 FlashAlertOverlay가 데스크톱 설정(`cv-sound-enabled`)을 따르며 울린다.
 *  - 모바일·앱: Flash 팝업을 세우지 않는다(소리도 없다). 브라우저/PWA 알림을 권한 있을 때만
 *    띄우고, 어떤 경우에도 앱 안 알림 목록(`marketSessionInbox`)에 기록을 남긴다.
 *
 * 분기 판별과 전달 함수를 한 곳에 두어 단위 테스트에서 대체 구현을 끼워 넣을 수 있게 한다.
 */

import { pushFlashAlert } from "@/lib/flashAlert";
import { buildMarketSessionFlashInput, type MarketSessionAlertEvent } from "@/lib/marketSessionAlert";
import { recordMarketSessionInbox } from "@/lib/marketSessionInbox";
import { showMarketSessionNotification, type MarketSessionPushResult } from "@/lib/marketSessionNotify";
import { detectMobileAudioEnv, shouldBlockAudioForMobile } from "@/lib/mobileAudioBlock";
import { isNativeApp } from "@/lib/native/nativeApp";

export type MarketSessionDeliveryChannel = "desktop-flash" | "mobile-push" | "mobile-inbox";

export type MarketSessionDeliveryResult = {
  /** 알림이 실제로 전달됐는가 — 데스크톱은 Flash가 섰을 때만 true */
  delivered: boolean;
  channel: MarketSessionDeliveryChannel;
  /** 모바일에서 시스템 알림을 띄웠는가 */
  notified: boolean;
  /** 모바일 알림 기록에 남겼는가 */
  recorded: boolean;
  /** 모바일 알림 시도 결과(진단용) */
  notification?: MarketSessionPushResult;
};

export type MarketSessionDeliveryDeps = {
  /** true면 모바일·앱 경로(Flash 없음), false면 데스크톱 Flash */
  mobile?: boolean;
  lang?: "ko" | "en";
  now?: number;
  pushFlash?: typeof pushFlashAlert;
  recordInbox?: typeof recordMarketSessionInbox;
  notify?: typeof showMarketSessionNotification;
};

/**
 * 지금 클라이언트가 모바일인가 — 폰 기기·768px 이하 화면·터치 모바일·모바일 UA 또는
 * Capacitor 스토어 앱. 모바일 Flash 경보 차단(`lib/mobileAudioBlock`)과 같은 경계다.
 * 이 경계를 같이 쓰기 때문에 「Flash는 막혔는데 푸시로도 안 온」 어긋남이 생기지 않는다.
 * SSR에서는 false.
 */
export function isMobileMarketSessionClient(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return isNativeApp() || shouldBlockAudioForMobile(detectMobileAudioEnv());
  } catch {
    return false;
  }
}

/** 이벤트 하나를 지금 클라이언트에 맞는 갈래로 전달한다 */
export async function deliverMarketSessionEvent(
  event: MarketSessionAlertEvent,
  deps: MarketSessionDeliveryDeps = {},
): Promise<MarketSessionDeliveryResult> {
  const now = deps.now ?? Date.now();
  const lang = deps.lang ?? "ko";
  const mobile = deps.mobile ?? isMobileMarketSessionClient();

  if (mobile) {
    const notify = deps.notify ?? showMarketSessionNotification;
    let notification: MarketSessionPushResult = "error";
    try {
      notification = await notify(event, lang);
    } catch {
      notification = "error";
    }
    const notified = notification === "service-worker" || notification === "notification";
    // 권한이 없거나 앱에서 알림을 못 띄워도 조용히 기록만 남긴다
    (deps.recordInbox ?? recordMarketSessionInbox)(event, notified ? "push" : "inbox", now);
    return {
      delivered: true,
      channel: notified ? "mobile-push" : "mobile-inbox",
      notified,
      recorded: true,
      notification,
    };
  }

  const push = deps.pushFlash ?? pushFlashAlert;
  const alert = push(buildMarketSessionFlashInput(event), now);
  return {
    delivered: alert != null,
    channel: "desktop-flash",
    notified: false,
    recorded: false,
  };
}
