"use client";

import { useEffect } from "react";
import {
  detectMobileAudioEnv,
  installMobileAudioBlock,
  isMobileAudioBlocked,
  shouldBlockAudioForMobile,
  silenceDomAudio,
} from "@/lib/mobileAudioBlock";
import { CV_SOUND_PREF_EVENT } from "@/lib/soundPrefs";

/**
 * 모바일 웹 소리 100% 차단 감시자 — 2026-12-21.
 *
 * 부팅 스크립트가 하이드레이션 전에 첫 차단을 걸지만, 창 크기를 바꿔 모바일 폭(<=768px)이 되거나
 * 터치 모바일로 판별되는 순간에도 소리를 멈춰야 한다. 여기서 마운트·리사이즈·미디어쿼리 변화를
 * 감시해 html 속성을 맞추고, 이미 재생 중인 audio/video를 즉시 멈춘다.
 * 화면에는 아무것도 그리지 않는다.
 */
export function MobileAudioGuard() {
  useEffect(() => {
    const sync = () => {
      const blocked = isMobileAudioBlocked();
      try {
        if (blocked) document.documentElement.setAttribute("data-mobile-audio-blocked", "1");
      } catch {
        /* ignore */
      }
      if (blocked) {
        silenceDomAudio();
        // 화면의 음소거 표시도 꺼짐으로 맞춘다 — 저장된 선호는 건드리지 않고 이벤트만 알린다
        try {
          window.dispatchEvent(
            new CustomEvent(CV_SOUND_PREF_EVENT, { detail: { enabled: false } }),
          );
        } catch {
          /* ignore */
        }
      }
    };
    sync();
    installMobileAudioBlock();

    const queries = [
      "(max-width: 768px)",
      "(pointer: coarse)",
      "(hover: none)",
      "(pointer: coarse) and (max-width: 1024px)",
    ];
    const list: MediaQueryList[] = [];
    try {
      for (const q of queries) {
        const mq = window.matchMedia(q);
        mq.addEventListener?.("change", sync);
        list.push(mq);
      }
    } catch {
      /* ignore */
    }
    window.addEventListener("resize", sync, { passive: true });
    window.addEventListener("orientationchange", sync, { passive: true });
    return () => {
      for (const mq of list) mq.removeEventListener?.("change", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
    };
  }, []);

  return null;
}

export default MobileAudioGuard;

/** 테스트가 같은 판별을 다시 쓸 수 있게 내보낸다 */
export { detectMobileAudioEnv, shouldBlockAudioForMobile };
