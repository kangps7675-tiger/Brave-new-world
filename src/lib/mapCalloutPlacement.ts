/**
 * 지도 위 말풍선 콜아웃 자리 — 호버로 칩을 열 때 화면 밖으로 잘리지 않게 편을 바꾼다.
 *
 * 군사훈련·에너지 이상 콜아웃 칩은 핀 오른쪽에 붙는다. 핀이 화면 오른쪽 끝(시그널 데스크
 * 앞 등)에 있으면 칩이 잘려 나갔다(2026-12-26 스크린샷 — `해상 훈련 NAVAREA HYDROPAC …`
 * 이 오른쪽에서 잘림). 오른쪽 자리가 모자라면 핀 왼쪽으로, 위가 좁으면 핀 아래로 내린다.
 */

export type CalloutAnchorRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type CalloutChipSize = {
  width: number;
  height: number;
};

export type CalloutViewport = {
  width: number;
  height: number;
};

export type CalloutPlacement = {
  side: "right" | "left";
  vertical: "middle" | "below";
};

/** 핀과 칩 사이 간격(px) — 칩 인라인 스타일의 left:20px와 같은 값 */
export const CALLOUT_PIN_GAP = 20;
/** 화면 가장자리 최소 여백(px) */
export const CALLOUT_VIEWPORT_MARGIN = 8;

export function placeCallout(input: {
  anchor: CalloutAnchorRect;
  chip: CalloutChipSize;
  viewport: CalloutViewport;
  gap?: number;
  margin?: number;
}): CalloutPlacement {
  const gap = input.gap ?? CALLOUT_PIN_GAP;
  const margin = input.margin ?? CALLOUT_VIEWPORT_MARGIN;
  const { anchor, chip, viewport } = input;

  const roomRight = viewport.width - margin - anchor.right - gap;
  const roomLeft = anchor.left - gap - margin;
  const fitsRight = chip.width <= roomRight;
  const fitsLeft = chip.width <= roomLeft;

  let side: "right" | "left";
  if (fitsRight) side = "right";
  else if (fitsLeft) side = "left";
  else side = roomRight >= roomLeft ? "right" : "left";

  const centerY = (anchor.top + anchor.bottom) / 2;
  const fitsMiddle = centerY - chip.height / 2 >= margin;
  const vertical: "middle" | "below" = fitsMiddle ? "middle" : "below";

  return { side, vertical };
}

/** 칩의 현재 자리를 DOM에 반영한다 — 순수 계산은 placeCallout이 맡는다 */
export function applyCalloutPlacement(
  chip: HTMLElement,
  placement: CalloutPlacement,
  gap = CALLOUT_PIN_GAP,
): void {
  if (placement.side === "left") {
    chip.style.left = "auto";
    chip.style.right = `${gap}px`;
  } else {
    chip.style.left = `${gap}px`;
    chip.style.right = "auto";
  }
  if (placement.vertical === "below") {
    chip.style.top = "18px";
    chip.style.transform = "none";
  } else {
    chip.style.top = "50%";
    chip.style.transform = "translateY(-50%)";
  }
}
