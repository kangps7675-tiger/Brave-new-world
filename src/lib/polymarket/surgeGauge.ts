/**
 * 예측시장 급변 게이지 — 급변 알림은 지도 위 좌표가 없으므로 카드 안에 막대 하나로 움직임의 폭을 보여 준다.
 *
 * 값은 알림이 들고 있는 실제 `move.delta`(확률 변화, 0.042 = +4.2%p)뿐이다. 3%p 문턱 표시와
 * 10%p에서 가득 차는 눈금은 시작값이다. 기준을 모르면 숫자를 지어내지 않고 0으로 둔다.
 */

export const SURGE_GAUGE_FULL_PP = 10;
export const SURGE_GAUGE_THRESHOLD_PP = 3;

/** |delta|(0~1 비율) → 게이지 채움 정도(0~1) */
export function surgeGaugeFraction(delta: number, fullPp: number = SURGE_GAUGE_FULL_PP): number {
  if (typeof delta !== "number" || !Number.isFinite(delta)) return 0;
  if (!Number.isFinite(fullPp) || fullPp <= 0) return 0;
  const pp = Math.abs(delta) * 100;
  return Math.min(1, Math.max(0, pp / fullPp));
}

/** 문턱 표시의 위치(0~1) */
export function surgeGaugeThresholdFraction(
  thresholdPp: number = SURGE_GAUGE_THRESHOLD_PP,
  fullPp: number = SURGE_GAUGE_FULL_PP,
): number {
  if (!Number.isFinite(thresholdPp) || !Number.isFinite(fullPp) || fullPp <= 0) return 0;
  return Math.min(1, Math.max(0, thresholdPp / fullPp));
}

/** 접근성 라벨 — 실제 폭(절댓값 %p)과 문턱을 적는다 */
export function surgeGaugeAria(delta: number, en: boolean): string {
  const pp = Number.isFinite(delta) ? Math.abs(delta) * 100 : 0;
  const text = pp.toFixed(1).replace(/\.0$/, "");
  return en
    ? `Move ${text} pp; alert threshold ${SURGE_GAUGE_THRESHOLD_PP} pp; gauge full at ${SURGE_GAUGE_FULL_PP} pp`
    : `움직임 ${text}%p · 알림 문턱 ${SURGE_GAUGE_THRESHOLD_PP}%p · 게이지 가득 ${SURGE_GAUGE_FULL_PP}%p`;
}
