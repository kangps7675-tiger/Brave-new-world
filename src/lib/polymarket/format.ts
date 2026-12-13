/**
 * 확률·변동 글자 — 상단 칩, 목록 한 줄, 보고서 창이 같은 값을 같은 모양으로 쓴다.
 *
 * 화면마다 따로 만들면 같은 마켓이 28%와 28.0%로 갈라져 보인다.
 * 숫자를 만드는 곳을 여기 하나로 두고, 화면은 이 함수만 부른다.
 */

/** 0~1 → "25.4%" — 끝의 .0은 떼어 "28%"로 쓴다(칸 폭이 들쭉날쭉하지 않게) */
export function formatProbabilityPercent(probability: number | null | undefined): string {
  if (probability == null || !Number.isFinite(probability)) return "—";
  const pct = Math.min(1, Math.max(0, probability)) * 100;
  return `${pct.toFixed(1).replace(/\.0$/, "")}%`;
}

/**
 * 24시간 변동(0~1 비율) → "+2.3%p" · "-36%p" · "0.0%p" · "—".
 *
 * 0.05%p 아래는 "0.0%p"로 둔다 — 반올림 자리에서 움직인 것을 변동으로 읽지 않게.
 */
export function formatChangePoints(change: number | null | undefined): string {
  if (change == null || !Number.isFinite(change)) return "—";
  const pct = change * 100;
  if (Math.abs(pct) < 0.05) return "0.0%p";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1).replace(/\.0$/, "")}%p`;
}

/** 변동 방향 — 오르면 초록, 내리면 붉은색 */
export function changeTone(change: number | null | undefined): "up" | "down" | "flat" {
  if (change == null || !Number.isFinite(change)) return "flat";
  if (Math.abs(change * 100) < 0.05) return "flat";
  return change > 0 ? "up" : "down";
}
