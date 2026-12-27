/**
 * 첫 화면(3초) 레이아웃 기본값 — 화면 크기별로 처음에 무엇을 펼칠지 정하는 순수 판단.
 *
 * 배경(2026-12-20): Vercel Analytics 실측에서 모바일 78% · 바운스율 69%가 나왔다.
 * 새 방문자가 들어오자마자 지구본과 핵심 시그널 히어로가 먼저 보이고, 부차 패널(속보 데스크·지표 서랍)은
 * 넓은 데스크톱에서만 처음부터 펼친다. 좁은 화면에서는 접어 두고 기존 버튼(오른쪽 「속보」 토글,
 * 왼쪽 「속보」 독 칸, 지표 peep)으로 언제든 바로 펼칠 수 있다.
 *
 * 지키는 것
 *  - 넓은 데스크톱(컴팩트·태블릿 아님)의 기본값은 그대로다 — e2e 「수신함이 도크를 덮는다」가 이 모양을 본다.
 *  - 기능을 지우는 게 아니라 «처음 열림»만 바꾼다. 여는 길은 그대로 남는다.
 */

export type DeskInboxDefaultViewport = {
  /** 폰 — 3D 지구본을 mount하지 않는다 */
  isPhoneUi: boolean;
  /** 좁은 화면·터치 태블릿급(≤768px 또는 거친 포인터 ≤1024px) */
  isCompactUi: boolean;
  /** 기기 프로파일 tablet(터치 641~1366px 또는 641~1023px 창) */
  isTabletUi: boolean;
  /** 폭 768px 미만 — 지구본 위에 사건 카드 피드를 덮는다 */
  isMobileFeedViewport: boolean;
  /** `?enter=1` — 소개 막을 건너뛰고 바로 들어온 첫 화면(랜딩 「지구본 보기」·메일 링크·보조 페이지 출구) */
  directEntry?: boolean;
  /**
   * 관측창(관측 모드 + 인텔 다크 지도)인가 — 2026-12-27 최종 시안.
   * 관측창 우측은 뉴스 속보창이 아니라 11개 토글 범례가 선다. 속보창은 지형·전술창 몫.
   */
  observeView?: boolean;
};

/** 주소에 `?enter=1`이 붙었나 — 첫 화면 바로 진입 표식 */
export function isDirectEntrySearch(search: string): boolean {
  try {
    return new URLSearchParams(search).get("enter") === "1";
  } catch {
    return false;
  }
}

/**
 * 속보 수신함(실시간 속보 데스크)을 처음부터 펼칠 것인가.
 * 넓은 데스크톱의 일반 방문에서만 펼친다 — 좁은 화면에서는 데스크가 지구본·히어로를 덮고(폭 640px 미만은 화면 전체를 덮는다),
 * `?enter=1` 바로 진입은 소개 없이 곧바로 지구본을 보여 주는 길이라 접어 둔다.
 * 어느 쪽이든 오른쪽 「속보」 토글과 왼쪽 「속보」 독 칸으로 한 번에 연다.
 */
export function initialDeskInboxOpen(v: DeskInboxDefaultViewport): boolean {
  if (v.directEntry) return false;
  if (v.isPhoneUi || v.isCompactUi || v.isTabletUi || v.isMobileFeedViewport) return false;
  // 관측창 우측은 토글 범례 자리 — 뉴스 속보창은 지형·전술창에서 연다 (2026-12-27)
  if (v.observeView) return false;
  return true;
}

/**
 * 우측 지표 서랍을 호버 없이 상시 펼칠 것인가.
 * 순수 데스크톱에서만 — 태블릿 가로 화면에서도 접힌 손잡이(peep)로 두어 지구본이 숨 쉴 자리를 남긴다.
 */
export function rightMetricsAlwaysOpen(v: Pick<DeskInboxDefaultViewport, "isCompactUi" | "isTabletUi">): boolean {
  return !v.isCompactUi && !v.isTabletUi;
}

/**
 * 지구본 첫 화면 위에 「핵심 선행 신호 히어로」를 올릴 것인가.
 * 폰(앱 화면)과 768px 미만(사건 카드 피드가 지구본을 덮는 화면)은 지구본 히어로 자리가 없으므로 뺀다.
 */
export function showGlobeFirstSignalHero(state: {
  entryGate: unknown;
  showModePicker: boolean;
  intelSheetOpen: boolean;
  showLeftPanel: boolean;
  landingCurtainActive: boolean;
  isPhoneUi: boolean;
  isMobileFeedViewport: boolean;
}): boolean {
  if (state.entryGate !== null) return false;
  if (state.showModePicker || state.intelSheetOpen || state.showLeftPanel) return false;
  if (state.landingCurtainActive) return false;
  if (state.isPhoneUi || state.isMobileFeedViewport) return false;
  return true;
}

/** 폰 앱 첫 화면(사건 탭) 맨 위에 「핵심 선행 신호 히어로」를 올릴 것인가 */
export function showMobileFirstSignalHero(state: {
  isPhoneUi: boolean;
  tab: string;
}): boolean {
  return state.isPhoneUi && state.tab === "events";
}
