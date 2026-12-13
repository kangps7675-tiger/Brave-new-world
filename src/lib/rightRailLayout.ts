/**
 * 데스크톱 오른쪽 한 줄 — 속보 수신함과 지도 도크(전선·육상 / 해양 / 동향)가
 * 같은 세로줄을 위아래로 나눠 쓴다.
 *
 * 예전에는 수신함이 열리면 도크를 수신함 폭만큼 왼쪽으로 밀어냈다. 그래서 수신함을 열고 닫을
 * 때마다 도크가 지구본 쪽으로 툭 튀어나왔다가 돌아왔고, 같은 자리에 있던 창이 화면을 가로질러
 * 움직이는 것처럼 보였다. 이제 오른쪽 끝(`right`)은 고정하고 위아래로만 나눈다 —
 * 수신함이 위, 도크가 아래. 수신함을 열고 닫아도 도크의 x좌표는 변하지 않는다.
 *
 * 높이는 CSS가 정한다. 화면이 낮으면 수신함이 먼저 줄어들고, 도크 몫은 남겨 둔다.
 */

/** 오른쪽 끝에서 띄우는 거리 — 수신함과 도크가 같은 값을 쓴다. 열고 닫아도 x는 그대로다 */
export const RIGHT_RAIL_INSET = "0.75rem";
/** 화면 아래에서 띄우는 거리 */
export const RIGHT_RAIL_BOTTOM = "0.75rem";
/** 수신함과 그 아래 도크 사이 */
export const RIGHT_RAIL_GAP = "0.5rem";
/** 오른쪽 한 줄의 폭 — 도크 이름표가 한 줄에 앉는 폭(데스크톱 패널과 같은 값) */
export const RIGHT_RAIL_WIDTH = "min(26rem, 92vw)";
/** 수신함이 차지해도 되는 최대 높이(화면 높이 대비 %) */
export const INBOX_STACK_MAX_VH = 44;
/** 화면이 낮을 때도 도크에 남겨 두는 높이 (이름표 줄 + 펼친 칸 몇 줄) */
export const DOCK_MIN_ROOM_REM = 16;
/** rem → px. CSS가 실제로 쓰는 값과 같은 기준(브라우저 기본 16px) */
const REM_PX = 16;

/**
 * 오른쪽 한 줄이 시작하는 높이.
 * 상단 바(검색·시계)의 실제 높이와 우상단 지표 칩이 재어 둔 하단 중 더 낮은 쪽 아래에서 시작한다.
 * 예전엔 `--mode-index-chip-bottom`만 봐서, 칩이 숨겨져 0px이 되면 시계 위로 올라탔다(2026-12-08).
 * 좁은 화면(compact)에서는 우상단 미니 버튼 줄(알림·신뢰도·출처)도 비켜 줘야 한다.
 */
export function rightRailTop(compact: boolean): string {
  return `calc(max(var(--hover-nav-base-height, 0px), var(--mode-index-chip-bottom, 0px), ${
    compact ? "13rem" : "3.25rem"
  }) + 0.5rem)`;
}

/**
 * 수신함이 도크 위에 설 때의 높이 — 44vh를 넘지 않고, 그 아래에 도크 몫을 남긴다.
 * 시작선(상단 바 아래)은 실행 중에 정해지므로 같은 식 안에서 함께 뺀다 — 높이와 도크 시작선이
 * 언제나 정확히 맞물린다.
 */
export function inboxStackHeight(compact: boolean): string {
  return `min(${INBOX_STACK_MAX_VH}vh, calc(100dvh - (${rightRailTop(compact)}) - ${
    DOCK_MIN_ROOM_REM
  }rem - ${RIGHT_RAIL_GAP} - ${RIGHT_RAIL_BOTTOM}))`;
}

/** 수신함이 도크 위에 서 있을 때 도크가 시작하는 높이 — 수신함 높이 + 사이 여백만큼 내려온다 */
export function rightRailTopWhenStacked(compact: boolean): string {
  return `calc(${rightRailTop(compact)} + ${inboxStackHeight(compact)} + ${RIGHT_RAIL_GAP})`;
}

export type InboxStackBox = {
  top: string;
  left: string;
  right: string;
  bottom: string;
  height: string;
  width: string;
};

/** 수신함 창이 앉는 자리 — 오른쪽 끝은 도크와 같은 선, 아래는 도크 자리를 비운다 */
export function inboxStackBox(compact: boolean): InboxStackBox {
  return {
    top: rightRailTop(compact),
    left: "auto",
    right: RIGHT_RAIL_INSET,
    bottom: "auto",
    height: inboxStackHeight(compact),
    width: RIGHT_RAIL_WIDTH,
  };
}

/**
 * 화면 높이(px)에서 수신함과 도크가 실제로 앉는 자리.
 *
 * 위의 CSS 문자열(min·vh·rem·calc)을 브라우저 없이 같은 숫자로 계산한 것이다.
 * 겹치지 않는지, 낮은 화면에서도 도크 몫이 남는지를 테스트가 이 함수로 확인한다.
 * 가로 위치는 보지 않는다 — 오른쪽 끝은 두 창 모두 RIGHT_RAIL_INSET 하나뿐이라 변할 수 없다.
 */
export function railStackGeometry(options: {
  /** 화면 높이(px) — 100dvh */
  viewportH: number;
  /** 상단 바 아래 시작 높이(px) */
  railTopPx: number;
  /** 수신함과 도크 사이(px) */
  gapPx?: number;
  /** 화면 아래 여백(px) */
  bottomPx?: number;
}): {
  inboxTopPx: number;
  inboxHeightPx: number;
  inboxBottomPx: number;
  dockTopPx: number;
  dockHeightPx: number;
  /** 두 창이 세로로 겹치는가 — 배치가 맞으면 언제나 false */
  overlaps: boolean;
} {
  const { viewportH, railTopPx } = options;
  const gapPx = options.gapPx ?? 8;
  const bottomPx = options.bottomPx ?? 12;
  const inboxHeightPx = Math.max(
    0,
    Math.min(
      (viewportH * INBOX_STACK_MAX_VH) / 100,
      viewportH - railTopPx - DOCK_MIN_ROOM_REM * REM_PX - gapPx - bottomPx,
    ),
  );
  const inboxTopPx = railTopPx;
  const inboxBottomPx = inboxTopPx + inboxHeightPx;
  const dockTopPx = inboxBottomPx + gapPx;
  return {
    inboxTopPx,
    inboxHeightPx,
    inboxBottomPx,
    dockTopPx,
    dockHeightPx: viewportH - bottomPx - dockTopPx,
    overlaps: dockTopPx < inboxBottomPx,
  };
}
