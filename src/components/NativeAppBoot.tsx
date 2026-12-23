"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { registerPlugin, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { nativePlatform } from "@/lib/native/nativeApp";
import { ensureNativePushToken, listenNativePush } from "@/lib/native/nativePush";
import { safeNotificationPath } from "@/lib/native/pushToken";
import { readPushLang } from "@/lib/pushClient";
import { trackEvent } from "@/lib/trackClient";

/** @capacitor/splash-screen 네이티브 플러그인. 웹 번들에는 이름으로만 부른다. */
const SplashScreen = registerPlugin<{ hide(options?: { fadeOutDuration?: number }): Promise<void> }>(
  "SplashScreen",
);

/**
 * 스토어 앱(Capacitor)에서만 도는 부팅.
 * - html[data-native-app]: 앱에서만 다르게 보일 CSS 훅
 * - 시스템 바 글자색을 밝게(배경이 늘 어둡다)
 * - 첫 화면이 그려지면 스플래시를 닫는다
 * - 이미 알림을 허용했으면 FCM 토큰을 조용히 다시 저장하고, 알림을 누르면 그 화면으로 보낸다
 * 브라우저에서는 아무것도 하지 않는다.
 */
export function NativeAppBoot() {
  const router = useRouter();

  useEffect(() => {
    const platform = nativePlatform();
    if (!platform) return;

    document.documentElement.setAttribute("data-native-app", platform);
    void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {});

    const hideSplash = () => {
      void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {});
    };
    // 하이드레이션 직후 한 프레임을 더 기다려 빈 화면이 비치지 않게 한다.
    const raf = window.requestAnimationFrame(() => window.requestAnimationFrame(hideSplash));

    void ensureNativePushToken({ lang: readPushLang(), requestIfNeeded: false }).then((result) => {
      if (result.ok) trackEvent("push_subscribed", { quiet: true, source: "native" });
    });

    const stop = listenNativePush({
      lang: readPushLang,
      onOpen: (rawUrl) => {
        const path = safeNotificationPath(rawUrl, window.location.origin);
        trackEvent("push_opened", { source: "native" });
        const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (path !== here) router.push(path);
      },
    });

    return () => {
      window.cancelAnimationFrame(raf);
      stop();
    };
  }, [router]);

  return null;
}
