"use client";

import { useSyncExternalStore } from "react";
import { detectMobileAudioEnv, shouldBlockAudioForMobile } from "@/lib/mobileAudioBlock";

/**
 * 모바일 Flash 경보 차단 — 2026-12-21 사용자 지시 「1067에 flash 경보 빼주고」.
 *
 * 모바일(Compact·모바일 뷰포트 <=768px · 터치 모바일 · 모바일 UA · Capacitor 네이티브 앱)에서는
 * Flash 경보 팝업·배너·테두리·토스트를 아예 띄우지 않는다. 데스크톱 넓은 화면은 그대로다.
 *
 * 판별은 `lib/mobileAudioBlock`의 모바일 판별을 그대로 쓴다 — 이 PR에서 모바일 소리를 막은
 * 기준(<=768px · 거친 포인터 · hover 없음 · 모바일 UA · 네이티브)과 같은 경계라, 소리는 막혔는데
 * 팝업만 뜨는 어긋남이 없다.
 */

/** 지금 이 창이 모바일로 판별되는가 (SSR에서는 false) */
export function isMobileFlashBlocked(): boolean {
  if (typeof window === "undefined") return false;
  return shouldBlockAudioForMobile(detectMobileAudioEnv());
}

let blockedOverride: boolean | null = null;

/** 테스트 전용 — 모바일 판별을 강제로 켜고 끈다 */
export function __setMobileFlashBlockedForTests(value: boolean | null): void {
  blockedOverride = value;
}

function snapshot(): boolean {
  if (blockedOverride != null) return blockedOverride;
  return isMobileFlashBlocked();
}

function subscribe(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const queries = [
    "(max-width: 768px)",
    "(pointer: coarse)",
    "(hover: none)",
    "(pointer: coarse) and (max-width: 1024px)",
  ];
  const list: MediaQueryList[] = [];
  try {
    for (const q of queries) {
      if (typeof window.matchMedia !== "function") break;
      const mq = window.matchMedia(q);
      mq.addEventListener?.("change", onStoreChange);
      list.push(mq);
    }
  } catch {
    /* matchMedia를 못 쓰는 환경 — resize 리스너만으로도 따라간다 */
  }
  window.addEventListener("resize", onStoreChange, { passive: true });
  window.addEventListener("orientationchange", onStoreChange);
  return () => {
    for (const mq of list) mq.removeEventListener?.("change", onStoreChange);
    window.removeEventListener("resize", onStoreChange);
    window.removeEventListener("orientationchange", onStoreChange);
  };
}

/** 모바일이면 true — Flash 경보를 그리고 세우는 자리는 모두 이 값을 확인한다 */
export function useMobileFlashBlocked(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
