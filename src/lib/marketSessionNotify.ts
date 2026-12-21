/**
 * 모바일 알림 푸시 — 증시 장 시작·마감을 브라우저/PWA 알림으로 띄운다.
 *
 * 모바일에서는 Flash 팝업을 띄우지 않고 이 알림(권한 허용 시)과 앱 안 기록(`marketSessionInbox`)으로
 * 전달한다. 원칙
 *  - 권한은 스스로 묻지 않는다. 알림 목록의 「알림 허용」 단추처럼 사용자가 누를 때만 묻는다
 *    (`requestMarketSessionAlertPermission`). 권한이 없으면 조용히 아무것도 띄우지 않는다.
 *  - Service Worker가 등록돼 있으면 `registration.showNotification`(PWA 표준)을 먼저 쓰고,
 *    없으면 `new Notification`으로 내려간다.
 *  - Capacitor 스토어 앱의 WebView는 Web Notification을 쓰지 않는다. 서버 푸시는 FCM이 맡고,
 *    여기서는 안전하게 건너뛰어 앱 안 기록만 남긴다.
 */

import { isNativeApp } from "@/lib/native/nativeApp";
import { ensureNativePushToken } from "@/lib/native/nativePush";
import { ensurePushSubscription } from "@/lib/pushClient";
import type { MarketSessionAlertEvent } from "@/lib/marketSessionAlert";

export type MarketSessionNotificationCopy = {
  title: string;
  body: string;
  tag: string;
  url: string;
};

export function buildMarketSessionNotification(
  event: MarketSessionAlertEvent,
  lang: "ko" | "en" = "ko",
): MarketSessionNotificationCopy {
  const en = lang === "en";
  return {
    title: en ? event.headlineEn : event.headlineKo,
    body: en ? event.detailEn : event.detailKo,
    tag: `market-session:${event.id}`,
    url: "/",
  };
}

export type MarketSessionPushResult =
  /** Service Worker의 showNotification으로 띄웠다 */
  | "service-worker"
  /** new Notification으로 띄웠다 */
  | "notification"
  /** 권한이 없거나 아직 묻지 않았다 — 스스로 묻지 않는다 */
  | "not-granted"
  /** Capacitor 앱 — Web Notification을 쓰지 않고 앱 안 기록으로만 남긴다 */
  | "native-skipped"
  /** Notification API가 없다 */
  | "unsupported"
  | "error";

type NotificationLikeCtor = {
  permission: string;
  new (title: string, options?: NotificationOptions): unknown;
};

type ServiceWorkerLike = {
  getRegistration?: () => Promise<
    { showNotification?: (title: string, options?: NotificationOptions) => Promise<void> } | undefined
  >;
};

export type MarketSessionNotifyDeps = {
  isNative?: () => boolean;
  notification?: NotificationLikeCtor;
  serviceWorker?: ServiceWorkerLike | null;
};

function defaultNotificationCtor(): NotificationLikeCtor | undefined {
  if (typeof Notification === "undefined") return undefined;
  return Notification as unknown as NotificationLikeCtor;
}

function defaultServiceWorker(): ServiceWorkerLike | null {
  try {
    if (typeof navigator === "undefined") return null;
    if (!("serviceWorker" in navigator)) return null;
    return navigator.serviceWorker as unknown as ServiceWorkerLike;
  } catch {
    return null;
  }
}

/**
 * 알림 하나를 띄운다. 실패해도 예외를 던지지 않고 결과만 돌려준다 — 기록은 부르는 쪽이 항상 남긴다.
 */
export async function showMarketSessionNotification(
  event: MarketSessionAlertEvent,
  lang: "ko" | "en" = "ko",
  deps: MarketSessionNotifyDeps = {},
): Promise<MarketSessionPushResult> {
  const native = (deps.isNative ?? isNativeApp)();
  if (native) return "native-skipped";

  const Ctor = "notification" in deps ? deps.notification : defaultNotificationCtor();
  if (!Ctor) return "unsupported";

  let permission = "";
  try {
    permission = Ctor.permission;
  } catch {
    return "unsupported";
  }
  if (permission !== "granted") return "not-granted";

  const copy = buildMarketSessionNotification(event, lang);
  const options: NotificationOptions = {
    body: copy.body,
    tag: copy.tag,
    icon: "/brand/icon-512.png",
    badge: "/brand/icon-512.png",
    data: { url: copy.url },
  };

  const sw = "serviceWorker" in deps ? deps.serviceWorker : defaultServiceWorker();
  if (sw && typeof sw.getRegistration === "function") {
    try {
      const reg = await sw.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(copy.title, options);
        return "service-worker";
      }
    } catch {
      // Service Worker가 막혀 있으면 new Notification으로 내려간다
    }
  }

  try {
    new Ctor(copy.title, options);
    return "notification";
  } catch {
    return "error";
  }
}

export type MarketSessionPermissionState = "granted" | "denied" | "default" | "unsupported" | "native";

/** 지금 알림 권한 상태 — 화면 단추 표시용. 권한을 묻지 않는다 */
export function readMarketSessionNotificationPermission(): MarketSessionPermissionState {
  try {
    if (isNativeApp()) return "native";
    if (typeof Notification === "undefined") return "unsupported";
    const p = Notification.permission;
    return p === "granted" || p === "denied" ? p : "default";
  } catch {
    return "unsupported";
  }
}

/**
 * 사용자가 「알림 허용」을 누른 순간에만 부른다(사용자 제스처).
 * 브라우저는 Notification 권한을 요청하고, 서버 웹 푸시 구독이 가능하면 조용히 함께 등록한다.
 * 스토어 앱은 기존 FCM 토큰 흐름(`ensureNativePushToken`)을 그대로 쓴다.
 */
export async function requestMarketSessionAlertPermission(
  lang: "ko" | "en" = "ko",
): Promise<MarketSessionPermissionState> {
  if (typeof window === "undefined") return "unsupported";
  try {
    if (isNativeApp()) {
      const result = await ensureNativePushToken({ requestIfNeeded: true, lang });
      return result.ok ? "granted" : "denied";
    }
    if (typeof Notification === "undefined") return "unsupported";
    if (Notification.permission === "granted") {
      void ensurePushSubscription({ requestIfNeeded: false, lang });
      return "granted";
    }
    if (Notification.permission === "denied") return "denied";
    const result = await Notification.requestPermission();
    if (result === "granted") {
      void ensurePushSubscription({ requestIfNeeded: false, lang });
      return "granted";
    }
    return result === "denied" ? "denied" : "default";
  } catch {
    return "unsupported";
  }
}
