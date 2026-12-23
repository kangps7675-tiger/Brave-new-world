/**
 * 경량 SVG 터미널 스파크라인 기하 — 2026-12-21 지시("그래프 같이").
 *
 * 실제 시세/예측시장 히스토리 값이 2개 이상 있을 때만 선을 그린다.
 * 히스토리가 없으면 null을 돌려주고, 화면은 가짜 그래프 대신 「차트 대기」로 정직하게 둔다.
 */

export type SparklineDirection = "up" | "down" | "flat";

export type SparklineGeometry = {
  /** polyline points "x,y x,y …" */
  points: string;
  /** 영역 채움 path */
  area: string;
  width: number;
  height: number;
  min: number;
  max: number;
  first: number;
  last: number;
  direction: SparklineDirection;
  count: number;
};

export type SparklineOptions = {
  width?: number;
  height?: number;
  padX?: number;
  padY?: number;
  /** 최근 N점만 쓴다 — 기본 40 */
  maxPoints?: number;
};

export function sparklineGeometry(
  values: readonly (number | null | undefined)[],
  options: SparklineOptions = {},
): SparklineGeometry | null {
  const width = options.width ?? 64;
  const height = options.height ?? 18;
  const padX = options.padX ?? 1;
  const padY = options.padY ?? 2;
  const maxPoints = Math.max(2, options.maxPoints ?? 40);
  const clean = values
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    .slice(-maxPoints);
  if (clean.length < 2) return null;

  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);
  const coords = clean.map((v, i) => {
    const x = padX + (i / (clean.length - 1)) * innerW;
    // 값이 모두 같으면 가운데 선으로 둔다 — 0으로 나누지 않는다
    const y = span > 0 ? padY + (1 - (v - min) / span) * innerH : padY + innerH / 2;
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });
  const points = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const first = clean[0]!;
  const last = clean[clean.length - 1]!;
  const base = height - padY / 2;
  const area = `M${coords[0]!.x},${base} L${coords.map((c) => `${c.x},${c.y}`).join(" L")} L${coords[coords.length - 1]!.x},${base} Z`;
  const direction: SparklineDirection =
    Math.abs(last - first) / (Math.abs(first) || 1) < 0.0005 ? "flat" : last > first ? "up" : "down";
  return { points, area, width, height, min, max, first, last, direction, count: clean.length };
}
