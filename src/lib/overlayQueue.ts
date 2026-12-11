/**
 * 동시 모달/배너/코치 — 한 번에 하나만.
 * 우선순위 정본: `@/config/straitdesk.config` overlay.bannerPriority
 *
 * 순서: 위험·사건 고지 → 사용자가 시작한 안내(coach) → 제안형(긴장 컷·핫 전장·순회 소개·투어 초대·Ultra-Lite).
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
  | "tickerSpike"
  | "tensionCut"
  | "hotTheater"
  /** 사용자가 시작한 안내: 화면 투어·첫 방문 투어·마찰·공습·레이어 코치 */
  | "coach"
  /** 묻지 않았는데 뜨는 소개(자동 순회) */
  | "intro"
  /** 화면 투어 다시 보기 권유 */
  | "tourInvite"
  | "ultraLite";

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
  /** Databento 선물 SPIKE 오퍼 */
  tickerSpikeOffer: boolean;
  tensionSpike: boolean;
  hotTheaterOffer: boolean;
  coachActive: boolean;
  /** 자동 순회 소개가 열려 있음 */
  introOpen?: boolean;
  /** 투어 초대를 띄우려 함 */
  tourInviteOffer?: boolean;
  /** FPS 프로브 Ultra-Lite 제안 (강제 아님) */
  ultraLiteOffer: boolean;
  isEconomyViewer: boolean;
  entryGateOpen: boolean;
  modePickerOpen: boolean;
};

/**
 * Host/대시보드 공통 — 배너 후보 플래그 조립.
 * 브리핑 busy면 코치를 뺀 나머지를 억제한다. 긴장컷·핫지역·코치·소개는 게이트/피커와도 충돌 방지.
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
    tickerSpikeOffer,
    tensionSpike,
    hotTheaterOffer,
    coachActive,
    introOpen = false,
    tourInviteOffer = false,
    ultraLiteOffer,
    isEconomyViewer,
    entryGateOpen,
    modePickerOpen,
  } = input;

  const gateClear = !entryGateOpen && !modePickerOpen;

  return {
    airRaid: airRaidOffer && !briefingBusy,
    adsbEmergency: adsbEmergencyOffer && !briefingBusy,
    // 확전 신호는 게이트·피커가 열려 있으면 억제한다 (첫 화면 방해 금지)
    escalation: escalationOffer && !briefingBusy && gateClear,
    exercise: exerciseOffer && !briefingBusy,
    maritime: maritimeOffer && !briefingBusy,
    tickerSpike: tickerSpikeOffer && !briefingBusy && gateClear,
    tensionCut: tensionSpike && !briefingBusy && !isEconomyViewer && gateClear,
    hotTheater: hotTheaterOffer && !briefingBusy && gateClear,
    coach: coachActive && gateClear,
    intro: introOpen && !briefingBusy && gateClear,
    tourInvite: tourInviteOffer && !briefingBusy && gateClear,
    ultraLite: ultraLiteOffer && !briefingBusy && gateClear,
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
