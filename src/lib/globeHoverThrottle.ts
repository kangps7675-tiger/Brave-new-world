/**
 * 지도 마우스 이동 처리(좌표 발행·호버 피킹)를 어떤 프레임에 실행할지 정하는 판정.
 *
 * mousemove는 60~120Hz로 들어오는데, 그때마다 queryRenderedFeatures(피킹)를 돌리고
 * 상위 컴포넌트 state를 바꾸면 드래그·줌이 그대로 끌린다. 그래서
 *
 * - 드래그·줌 중(moving)에는 호버 피킹을 아예 하지 않는다. 화면이 움직이는 동안에는
 *   "무엇 위에 커서가 있는지"가 의미가 없고, 비용만 크다.
 * - 탭이 숨겨져 있으면(hidden) 하지 않는다.
 * - 그 밖에는 최소 간격(HOVER_PICK_MIN_INTERVAL_MS)을 두고 실행한다. 50ms면 초당 20회로,
 *   눈에는 연속으로 보이면서 프레임 예산은 거의 쓰지 않는다.
 */
export const HOVER_PICK_MIN_INTERVAL_MS = 50;

export function shouldRunHoverPick(args: {
  now: number;
  /** 직전에 실제로 실행한 시각. 아직 없으면 0(또는 음수)을 넣는다. */
  lastAt: number;
  moving: boolean;
  hidden: boolean;
  minIntervalMs?: number;
}): boolean {
  const { now, lastAt, moving, hidden, minIntervalMs = HOVER_PICK_MIN_INTERVAL_MS } = args;
  if (moving || hidden) return false;
  if (!Number.isFinite(now)) return false;
  if (lastAt > 0 && now - lastAt < minIntervalMs) return false;
  return true;
}
