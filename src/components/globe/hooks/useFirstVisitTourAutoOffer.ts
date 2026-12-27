"use client";

import { useEffect, type Dispatch, type SetStateAction } from "react";
import { shouldOfferFirstVisitTour } from "@/lib/firstVisitTour";

/** 같은 탭에서 한 번만 권한다 — 투어 도중 새로고침으로 같은 세션에 다시 뜨지 않게 */
export const FIRST_VISIT_TOUR_OFFERED_SESSION_KEY = "ccg-first-visit-tour-offered-v1";

/** 첫 인상 연출이 끝나고 화면이 가라앉은 뒤 이만큼 기다렸다 권한다 */
export const FIRST_VISIT_TOUR_OFFER_DELAY_MS = 1_200;

export type FirstVisitTourOfferGate = {
  /** 데스크톱 지구본 화면 — 좁은 화면·폰·트레이더창에는 투어 대상이 없다 */
  desktopGlobe: boolean;
  /** 첫 인상(부팅·긴장지수) 연출이 끝났는가 */
  onboardingReady: boolean;
  globeReady: boolean;
  isLoading: boolean;
  loadError: string | null;
  /** 랜딩·언어 막이 닫혔는가 */
  entryClear: boolean;
  /** 다른 안내·속보 연출이 화면을 쓰고 있는가 */
  otherOverlayOpen: boolean;
  tourOpen: boolean;
};

/** 투어를 자동으로 권해도 되는 순간인가 — 순수 함수로 두어 테스트한다 */
export function canAutoOfferFirstVisitTour(gate: FirstVisitTourOfferGate): boolean {
  if (!gate.desktopGlobe) return false;
  if (!gate.onboardingReady || !gate.globeReady) return false;
  if (gate.isLoading || gate.loadError) return false;
  if (!gate.entryClear) return false;
  if (gate.otherOverlayOpen || gate.tourOpen) return false;
  return true;
}

function offeredThisSession(): boolean {
  try {
    return sessionStorage.getItem(FIRST_VISIT_TOUR_OFFERED_SESSION_KEY) === "1";
  } catch {
    return true;
  }
}

function markOfferedThisSession(): void {
  try {
    sessionStorage.setItem(FIRST_VISIT_TOUR_OFFERED_SESSION_KEY, "1");
  } catch {
    /* ignore */
  }
}

/**
 * 첫 방문 투어 자동 권유 — 브라우저당 한 번(끝내거나 건너뛰면 localStorage에 남는다).
 * 다른 자동 안내는 `AUTO_ENTRY_UX_ALERTS`로 꺼 두었지만, 처음 온 사람이 화면에서 무엇을 볼지
 * 알 길이 없어서 이 투어 하나만 따로 권한다(2026-12-27 필성 승인). 투어 1단계가 곧 권유이고
 * 「투어 스킵」으로 바로 닫힌다.
 */
export function useFirstVisitTourAutoOffer(
  gate: FirstVisitTourOfferGate,
  setShowFirstVisitTour: Dispatch<SetStateAction<boolean>>,
): void {
  const ready = canAutoOfferFirstVisitTour(gate);

  useEffect(() => {
    if (!ready) return;
    if (!shouldOfferFirstVisitTour() || offeredThisSession()) return;
    const id = window.setTimeout(() => {
      if (!shouldOfferFirstVisitTour() || offeredThisSession()) return;
      markOfferedThisSession();
      setShowFirstVisitTour(true);
    }, FIRST_VISIT_TOUR_OFFER_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [ready, setShowFirstVisitTour]);
}
