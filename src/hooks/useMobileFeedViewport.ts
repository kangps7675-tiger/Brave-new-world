"use client";

import { useSyncExternalStore } from "react";

/**
 * 모바일 사건 카드 피드 게이트 — 폭 768px 미만.
 *
 * `useCompactUi`(max-width 768 · 거친 포인터 1024까지)와 일부러 다르다.
 * 768px 이상은 지금 화면(3D 지구본 + 양피지 사이드 패널)을 그대로 두고,
 * 그 아래에서만 카드 피드를 첫 화면으로 쓴다.
 */
export const MOBILE_FEED_QUERY = "(max-width: 767px)";

function readMobileFeedMatch(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia(MOBILE_FEED_QUERY).matches;
  } catch {
    return false;
  }
}

function subscribeMobileFeed(onStoreChange: () => void) {
  const mq = window.matchMedia(MOBILE_FEED_QUERY);
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

/** 모바일 카드 피드 폭인가 — SSR에서는 false(지구본 화면 그대로) */
export function useMobileFeedViewport(): boolean {
  return useSyncExternalStore(subscribeMobileFeed, readMobileFeedMatch, () => false);
}

/** 이벤트 핸들러에서 한 번만 확인할 때 */
export function isMobileFeedViewportMatch(): boolean {
  return readMobileFeedMatch();
}
