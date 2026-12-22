"use client";

import { useEffect, useState } from "react";
import { MT } from "@/components/mobile/mobileTerminal";
import {
  MOBILE_INTRO_TEXT,
  dismissMobileIntro,
  isMobileIntroDismissed,
} from "@/lib/mobileApp/firstVisitIntro";

/**
 * 모바일 첫 화면 맨 위 한 줄 소개 배너 (2026-12-22 유저 시점 감사 #4).
 *
 * 처음 온 사람에게 이 화면이 무엇인지 1~2줄로 알려 주고, 닫기(×)를 누르면
 * localStorage에 기록해 다시 띄우지 않는다. 모달이 아니다 — 흐름을 막지 않고
 * 아래 내용을 밀지도 않는다. 소리·Flash 팝업 없음.
 *
 * 서버 렌더에서는 비워 두었다가 마운트 뒤에만 localStorage를 읽는다(하이드레이션 불일치 방지).
 */
export function MobileFirstVisitIntroView({ en, onDismiss }: { en: boolean; onDismiss: () => void }) {
  return (
    <div
      role="note"
      data-mobile-first-visit-intro
      className="mx-3 mt-2 flex items-center gap-1 rounded-[2px] border pl-2.5"
      style={{ borderColor: "rgba(245,158,11,0.45)", background: MT.amberWash }}
    >
      <p className="min-w-0 flex-1 py-1.5 text-micro leading-snug break-keep" style={{ color: MT.text2 }}>
        {en ? MOBILE_INTRO_TEXT.en : MOBILE_INTRO_TEXT.ko}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={en ? "Dismiss intro" : "소개 닫기"}
        data-mobile-first-visit-intro-close
        className="tap-target flex shrink-0 items-center justify-center rounded-[2px] font-mono text-caption leading-none active:bg-cv-termLine/40 motion-reduce:transition-none"
        style={{ color: MT.text3 }}
      >
        ×
      </button>
    </div>
  );
}

export function MobileFirstVisitIntro({ en }: { en: boolean }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      setShow(!isMobileIntroDismissed(window.localStorage));
    } catch {
      setShow(false);
    }
  }, []);

  if (!show) return null;
  return (
    <MobileFirstVisitIntroView
      en={en}
      onDismiss={() => {
        try {
          dismissMobileIntro(window.localStorage);
        } catch {
          /* 저장소에 못 써도 이번 화면은 닫는다 */
        }
        setShow(false);
      }}
    />
  );
}

export default MobileFirstVisitIntro;
