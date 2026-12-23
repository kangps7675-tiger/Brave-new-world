"use client";

import { useEffect, useState } from "react";
import { isNativeApp } from "@/lib/native/nativeApp";
import { shouldShowIosHomeGuide } from "@/lib/mobileApp/iosHomeGuide";
import { MT } from "@/components/mobile/mobileTerminal";

const GUIDE_TEXT = {
  ko: "공유(□↑) → 홈 화면에 추가 · 전체화면 & 알림",
  en: "Share(□↑) → Add to Home Screen · full-screen & alerts",
} as const;

/**
 * iOS Safari 사용자에게만 보이는 「홈 화면에 추가」 1줄 안내.
 * 서버 렌더에서는 UA 를 읽지 않고 비워 두었다가 마운트 뒤에만 판별한다(하이드레이션 불일치 방지).
 * standalone(이미 홈 화면 앱) · 스토어 앱 안이면 숨긴다.
 */
export function MobileIosHomeGuideView({ en }: { en: boolean }) {
  return (
    <div
      role="note"
      data-mobile-ios-home-guide
      className="mx-3 mt-2 flex items-center gap-2 rounded-[2px] border px-2.5 py-1.5"
      style={{ borderColor: "rgba(56,189,248,0.45)", background: MT.infoWash }}
    >
      <p className="min-w-0 text-micro leading-snug" style={{ color: MT.text2 }}>
        {en ? GUIDE_TEXT.en : GUIDE_TEXT.ko}
      </p>
    </div>
  );
}

export function MobileIosHomeGuide({ en }: { en: boolean }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let displayModeStandalone = false;
    try {
      displayModeStandalone =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(display-mode: standalone)").matches;
    } catch {
      displayModeStandalone = false;
    }
    const nav = window.navigator as Navigator & { standalone?: boolean };
    setShow(
      shouldShowIosHomeGuide({
        userAgent: nav.userAgent,
        maxTouchPoints: nav.maxTouchPoints,
        navigatorStandalone: nav.standalone === true,
        displayModeStandalone,
        nativeApp: isNativeApp(),
      }),
    );
  }, []);

  if (!show) return null;
  return <MobileIosHomeGuideView en={en} />;
}

export default MobileIosHomeGuide;
