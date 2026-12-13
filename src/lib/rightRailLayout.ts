/**
 * 데스크톱 오른쪽 한 줄 — 속보 수신함과 지도 도크(전선·육상 / 해양 / 동향)가 같은 자리를 쓴다.
 *
 * 도크는 언제나 제자리(상단 바 아래, 오른쪽 끝)에 있다. 수신함이 열리면 그 위에 같은 자리,
 * 같은 폭으로 겹쳐 서서 도크를 가리고, 닫으면 밑에 있던 도크가 그대로 보인다.
 * 수신함을 열고 닫아도 도크는 위로도, 옆으로도 움직이지 않는다.
 *
 * 예전 두 방식은 둘 다 도크를 움직였다. 처음에는 수신함 폭만큼 왼쪽(지구본 쪽)으로 밀었고,
 * PR #681에서는 수신함을 위에 두고 도크를 그 아래로 내렸다(2026-12-13 되돌림).
 */

/** 오른쪽 끝에서 띄우는 거리 — 수신함과 도크가 같은 값을 쓴다 */
export const RIGHT_RAIL_INSET = "0.75rem";
/** 화면 아래에서 띄우는 거리 */
export const RIGHT_RAIL_BOTTOM = "0.75rem";
/** 오른쪽 한 줄의 폭 — 도크 이름표가 한 줄에 앉는 폭(데스크톱 패널과 같은 값) */
export const RIGHT_RAIL_WIDTH = "min(26rem, 92vw)";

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

export type InboxStackBox = {
  top: string;
  left: string;
  right: string;
  bottom: string;
  height: string;
  width: string;
};

/**
 * 수신함 창이 앉는 자리 — 도크 기둥과 똑같은 상자다(위·아래·오른쪽 끝·폭).
 * 수신함이 도크보다 위 층(z)에 서므로 도크를 통째로 덮는다.
 */
export function inboxStackBox(compact: boolean): InboxStackBox {
  return {
    top: rightRailTop(compact),
    left: "auto",
    right: RIGHT_RAIL_INSET,
    bottom: RIGHT_RAIL_BOTTOM,
    height: "auto",
    width: RIGHT_RAIL_WIDTH,
  };
}
