/**
 * 속보 발행 이후 핵심 자산 변동 — 순수 계산(React·네트워크 없음).
 *
 * 월이 이미 들고 있는 15분 봉으로만 잰다. 지키는 것:
 *  - 기준가는 발행 시각 전에 완전히 닫힌 마지막 봉의 종가, 끝값은 발행 뒤 닫힌 마지막 봉의 종가다.
 *  - 기준 봉이나 끝 봉이 없으면(휴장·이력 부족) 그 자산은 뺀다. 값을 채우지 않는다.
 *  - 발행 뒤 15분이 안 지났으면 계산하지 않고 「집계 중」이라고만 한다.
 *  - 원인은 따지지 않는다. 다른 발표가 같은 시간대에 겹쳐도 구분하지 못한다.
 */

import { toWallCandles } from "@/lib/wallCandles";
import type { WallHistoryPoint } from "@/lib/traderWall";

export const REACTION_BAR_MS = 15 * 60_000;
/** 발행이 이보다 오래되면 보이지 않는다 */
export const REACTION_MAX_AGE_MS = 6 * 60 * 60_000;
/** 기준 봉이 발행보다 이만큼 넘게 앞서 있으면 그 사이 휴장이 낀 것으로 보고 뺀다 */
export const REACTION_BASE_MAX_GAP_MS = 45 * 60_000;

export type ReactionKind = "pct" | "bp";

export type ReactionRow = {
  symbol: string;
  kind: ReactionKind;
  /** pct면 %, bp면 베이시스포인트 */
  value: number;
  /** 발행부터 끝 봉이 닫힌 때까지 분 */
  minutes: number;
};

export type ReactionSpec = { symbol: string; kind: ReactionKind };

/** 금리 계열(^TNX)은 퍼센트 값의 차를 bp로 적고, 나머지는 %로 적는다 */
export const REACTION_SPECS: readonly ReactionSpec[] = [
  { symbol: "NQ=F", kind: "pct" },
  { symbol: "DX-Y.NYB", kind: "pct" },
  { symbol: "^TNX", kind: "bp" },
  { symbol: "GC=F", kind: "pct" },
  { symbol: "CL=F", kind: "pct" },
];

export type FlashReaction =
  | { state: "pending" }
  | { state: "ready"; rows: ReactionRow[]; minutes: number }
  | { state: "none" };

export function computeReactionRow(
  spec: ReactionSpec,
  points: readonly WallHistoryPoint[] | null | undefined,
  publishedAt: number,
  now: number,
): ReactionRow | null {
  const candles = toWallCandles(points);
  let base: { t: number; c: number } | null = null;
  let end: { t: number; c: number } | null = null;
  for (const candle of candles) {
    const closedAt = candle.t + REACTION_BAR_MS;
    if (closedAt > now) continue;
    if (closedAt <= publishedAt) base = candle;
    else end = candle;
  }
  if (!base || !end) return null;
  if (publishedAt - (base.t + REACTION_BAR_MS) > REACTION_BASE_MAX_GAP_MS) return null;
  const value = spec.kind === "bp" ? (end.c - base.c) * 100 : ((end.c - base.c) / base.c) * 100;
  if (!Number.isFinite(value)) return null;
  const minutes = Math.round((end.t + REACTION_BAR_MS - publishedAt) / 60_000);
  return { symbol: spec.symbol, kind: spec.kind, value, minutes };
}

export function computeFlashReaction(
  publishedAt: number,
  historyBySymbol: ReadonlyMap<string, readonly WallHistoryPoint[] | null | undefined>,
  now: number,
  specs: readonly ReactionSpec[] = REACTION_SPECS,
): FlashReaction {
  if (!Number.isFinite(publishedAt) || publishedAt > now) return { state: "none" };
  const age = now - publishedAt;
  if (age > REACTION_MAX_AGE_MS) return { state: "none" };
  if (age < REACTION_BAR_MS) return { state: "pending" };
  const rows: ReactionRow[] = [];
  for (const spec of specs) {
    const row = computeReactionRow(spec, historyBySymbol.get(spec.symbol), publishedAt, now);
    if (row) rows.push(row);
  }
  if (rows.length === 0) return { state: "none" };
  const minutes = Math.max(...rows.map((row) => row.minutes));
  return { state: "ready", rows, minutes };
}

export function formatReactionValue(row: ReactionRow): string {
  const sign = row.value > 0 ? "+" : row.value < 0 ? "−" : "";
  const abs = Math.abs(row.value);
  return row.kind === "bp" ? `${sign}${abs.toFixed(abs >= 10 ? 0 : 1)}bp` : `${sign}${abs.toFixed(2)}%`;
}
