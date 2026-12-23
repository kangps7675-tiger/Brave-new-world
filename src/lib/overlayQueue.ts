/**
 * 동시 모달/배너/코치 — 한 번에 하나만.
 * 우선순위 정본: `@/config/straitdesk.config` overlay.bannerPriority
 *
 * 순서: 위험·사건 고지 → 사용자가 시작한 안내(coach) → 제안형(긴장 컷).
 * 코치와 소개도 이 큐의 결과를 보고 뜬다. 큐 밖에서 따로 뜨면 배너와 겹친다.
 *
 * 브리핑(양피지)·진입 게이트는 이 큐보다 상위(화면 점유)로 취급한다.
 */

import { STRAITDESK_CONFIG } from "@/config/straitdesk.config";

export type OverlayBannerKind =
  | "airRaid"
  | "adsbEmergency"
  /** 확전 신호 — 임계선을 넘은 사건 보도 (escalationSignals) */
  | "escalation"
  | "exercise"
  | "maritime"
  | "tensionCut"
  /** 사용자가 시작한 안내: 화면 투어·첫 방문 투어·마찰·공습·레이어 코치 */
  | "coach"
  /** 묻지 않았는데 뜨는 소개. 지금 이걸 켜는 화면은 없다(자동 순회는 2026-12-15에 삭제) */
  | "intro";

/** 낮을수록 우선 — SSOT */
export const OVERLAY_BANNER_PRIORITY: Record<OverlayBannerKind, number> = {
  ...STRAITDESK_CONFIG.overlay.bannerPriority,
};

export type OverlayBannerCandidates = Partial<Record<OverlayBannerKind, boolean>>;

export type BuildOverlayBannerCandidatesInput = {
  briefingBusy: boolean;
  airRaidOffer: boolean;
  adsbEmergencyOffer: boolean;
  /** 확전 신호가 노출 임계를 넘었는가 (escalationFeed) */
  escalationOffer: boolean;
  exerciseOffer: boolean;
  maritimeOffer: boolean;
  tensionSpike: boolean;
  coachActive: boolean;
  /** 소개 안내가 열려 있음 */
  introOpen?: boolean;
  isEconomyViewer: boolean;
  entryGateOpen: boolean;
  modePickerOpen: boolean;
  /** 첫 진입 「무엇을 볼까요?」 안내가 열려 있음 — 어떤 자동 배너도 그 위에 겹쳐 띄우지 않는다 */
  onboardingOpen?: boolean;
};

/**
 * Host/대시보드 공통 — 배너 후보 플래그 조립.
 * 브리핑 busy면 코치를 뺀 나머지를 억제한다. 긴장컷·코치·소개는 게이트/피커와도 충돌 방지.
 */
export function buildOverlayBannerCandidates(
  input: BuildOverlayBannerCandidatesInput,
): OverlayBannerCandidates {
  const {
    briefingBusy,
    airRaidOffer,
    adsbEmergencyOffer,
    escalationOffer,
    exerciseOffer,
    maritimeOffer,
    tensionSpike,
    coachActive,
    introOpen = false,
    isEconomyViewer,
    entryGateOpen,
    modePickerOpen,
    onboardingOpen = false,
  } = input;

  const gateClear = !entryGateOpen && !modePickerOpen && !onboardingOpen;

  return {
    airRaid: airRaidOffer && !briefingBusy && !onboardingOpen,
    adsbEmergency: adsbEmergencyOffer && !briefingBusy && !onboardingOpen,
    // 확전 신호는 게이트·피커가 열려 있으면 억제한다 (첫 화면 방해 금지)
    escalation: escalationOffer && !briefingBusy && gateClear,
    exercise: exerciseOffer && !briefingBusy && !onboardingOpen,
    maritime: maritimeOffer && !briefingBusy && !onboardingOpen,
    tensionCut: tensionSpike && !briefingBusy && !isEconomyViewer && gateClear,
    coach: coachActive && gateClear,
    intro: introOpen && !briefingBusy && gateClear,
  };
}

/**
 * 후보 중 최상위 1개만 반환. 없으면 null.
 * 예: airRaid + maritime 동시 → "airRaid"
 */
export function resolveTopOverlayBanner(
  candidates: OverlayBannerCandidates,
): OverlayBannerKind | null {
  let best: OverlayBannerKind | null = null;
  let bestPri = Number.POSITIVE_INFINITY;
  for (const key of Object.keys(OVERLAY_BANNER_PRIORITY) as OverlayBannerKind[]) {
    if (!candidates[key]) continue;
    const pri = OVERLAY_BANNER_PRIORITY[key];
    if (pri < bestPri) {
      bestPri = pri;
      best = key;
    }
  }
  return best;
}

export function canShowOverlayBanner(
  kind: OverlayBannerKind,
  candidates: OverlayBannerCandidates,
): boolean {
  return resolveTopOverlayBanner(candidates) === kind;
}
