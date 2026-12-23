"use client";

import { trackEvent } from "@/lib/trackClient";

/**
 * Pro 버튼 퍼널 클라이언트 계측 — 컴포넌트는 이 함수만 부른다.
 * 내부는 `trackEvent`(sendBeacon → fetch keepalive)라 실패해도 UI를 막지 않는다.
 * 개인정보는 보내지 않는다 — 고유 인원 해시는 서버 `/api/track`이 요청 헤더로 만든다.
 */

export function trackProGateClick(feature: string, lang?: string): void {
  trackEvent("pro_gate_click", { feature }, { lang });
}

export function trackProFreePreviewClick(feature: string, lang?: string): void {
  trackEvent("pro_free_preview_click", { feature }, { lang });
}

export function trackProEarlyBirdModalOpen(
  mode: "checkout" | "waitlist",
  lang?: string,
): void {
  trackEvent("pro_earlybird_modal_open", { mode }, { lang });
}

export function trackProCheckoutClick(lang?: string): void {
  trackEvent("pro_checkout_click", { mode: "checkout" }, { lang });
}

export function trackProWaitlistSubmit(lang?: string): void {
  trackEvent("pro_waitlist_submit", { mode: "waitlist" }, { lang });
}
