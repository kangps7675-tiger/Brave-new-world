/**
 * 트레이더 월 상단 봉(캔들) 차트 — 순수 계산(React·네트워크 없음).
 *
 * 2026-12-27 필성 「트레이딩뷰 상단 차트는 레이어가 아니라 저렇게 막대형으로」 — 선·면 대신 봉으로 그린다.
 *
 * 지키는 것
 *  - 봉은 서버가 Yahoo에서 받은 실제 시가·고가·저가·종가(`o`·`h`·`l`·`c`)로만 만든다.
 *  - 시가·고가·저가가 없는 점(FRED 관측·옛 응답)은 「종가 막대」로 둔다: 시가 = 직전 종가,
 *    고가·저가 = 두 종가 중 큰 값·작은 값. 봉을 지어내지 않고 `derived: true`로 표시한다.
 *  - 실시간 현재가는 마지막 봉의 종가만 바꾸고 고가·저가를 그만큼 넓힌다(새 봉을 만들지 않는다).
 *  - 같은 입력이면 늘 같은 출력(랜덤 없음).
 */

import type { WallHistoryPoint } from "@/lib/traderWall";

export type WallCandle = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** 시가·고가·저가가 응답에 없어 종가로 만든 막대 */
  derived: boolean;
};

export type WallCandleTone = "up" | "down" | "flat";

export type WallCandleShape = WallCandle & {
  /** 봉 몸통 왼쪽 x · 폭 */
  x: number;
  width: number;
  /** 심지 x(봉 가운데) */
  cx: number;
  bodyTop: number;
  bodyHeight: number;
  wickTop: number;
  wickBottom: number;
  tone: WallCandleTone;
};

export type WallCandleGeometry = {
  width: number;
  height: number;
  candles: WallCandleShape[];
  min: number;
  max: number;
  /** 전일 종가 가로선 y — 값이 없거나 범위 밖이면 null */
  prevCloseY: number | null;
  /** 마지막 값 가로선 y */
  lastY: number | null;
  derivedCount: number;
};

function finitePositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** 이력 점 → 봉. 종가가 없는 점은 버린다 */
export function toWallCandles(points: readonly WallHistoryPoint[] | null | undefined): WallCandle[] {
  const out: WallCandle[] = [];
  let prevClose: number | null = null;
  for (const point of points ?? []) {
    if (!point || !finitePositive(point.c) || !Number.isFinite(point.t)) continue;
    const c = point.c;
    if (finitePositive(point.o) && finitePositive(point.h) && finitePositive(point.l)) {
      const h = Math.max(point.h, point.o, c);
      const l = Math.min(point.l, point.o, c);
      out.push({ t: point.t, o: point.o, h, l, c, derived: false });
    } else {
      const o = prevClose ?? c;
      out.push({ t: point.t, o, h: Math.max(o, c), l: Math.min(o, c), c, derived: true });
    }
    prevClose = c;
  }
  return out;
}

/** 실시간 현재가를 마지막 봉 종가에 반영한다(고가·저가만 넓힌다). 값이 같으면 원래 배열 */
export function withLiveCandle(candles: readonly WallCandle[], price: number | null | undefined): WallCandle[] {
  if (candles.length === 0 || !finitePositive(price)) return candles.slice();
  const last = candles[candles.length - 1]!;
  if (last.c === price) return candles.slice();
  const next = candles.slice();
  next[next.length - 1] = { ...last, c: price, h: Math.max(last.h, price), l: Math.min(last.l, price) };
  return next;
}

/** 전일 종가 — 현재가와 전일 대비 등락률에서 거꾸로 구한다. 하나라도 없으면 null */
export function previousCloseFrom(price: number | null | undefined, changePercent: number | null | undefined): number | null {
  if (!finitePositive(price)) return null;
  if (typeof changePercent !== "number" || !Number.isFinite(changePercent) || changePercent <= -100) return null;
  const prev = price / (1 + changePercent / 100);
  return Number.isFinite(prev) && prev > 0 ? prev : null;
}

export type WallCandleGeometryOptions = {
  /** 위아래 여백(px) */
  pad?: number;
  /** 봉 사이 틈 비율(0~0.8) */
  gapRatio?: number;
  /** 전일 종가 — 범위 안에 들 때만 선을 긋고, 축 범위를 늘리지는 않는다 */
  prevClose?: number | null;
};

/**
 * 봉 → SVG 좌표. 축 범위는 봉의 저가~고가만 쓴다(전일 종가 선 때문에 봉이 납작해지지 않게).
 */
export function buildWallCandleGeometry(
  candles: readonly WallCandle[],
  width: number,
  height: number,
  options: WallCandleGeometryOptions = {},
): WallCandleGeometry {
  const pad = Math.max(0, options.pad ?? 2);
  const gapRatio = Math.min(0.8, Math.max(0, options.gapRatio ?? 0.3));
  const empty: WallCandleGeometry = {
    width,
    height,
    candles: [],
    min: 0,
    max: 0,
    prevCloseY: null,
    lastY: null,
    derivedCount: 0,
  };
  if (!(width > 0) || !(height > 0) || candles.length === 0) return empty;

  let min = Infinity;
  let max = -Infinity;
  for (const candle of candles) {
    if (candle.l < min) min = candle.l;
    if (candle.h > max) max = candle.h;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return empty;
  if (max === min) {
    const bump = Math.abs(max) * 0.001 || 1;
    max += bump;
    min -= bump;
  }
  const innerH = Math.max(1, height - pad * 2);
  const y = (value: number) => pad + ((max - value) / (max - min)) * innerH;

  const slot = width / candles.length;
  const bodyWidth = Math.max(1, slot * (1 - gapRatio));
  let derivedCount = 0;
  const shapes: WallCandleShape[] = candles.map((candle, index) => {
    if (candle.derived) derivedCount += 1;
    const x = index * slot + (slot - bodyWidth) / 2;
    const top = y(Math.max(candle.o, candle.c));
    const bottom = y(Math.min(candle.o, candle.c));
    const tone: WallCandleTone = candle.c > candle.o ? "up" : candle.c < candle.o ? "down" : "flat";
    return {
      ...candle,
      x,
      width: bodyWidth,
      cx: index * slot + slot / 2,
      bodyTop: top,
      bodyHeight: Math.max(1, bottom - top),
      wickTop: y(candle.h),
      wickBottom: y(candle.l),
      tone,
    };
  });

  const prev = options.prevClose;
  const prevCloseY = finitePositive(prev) && prev >= min && prev <= max ? y(prev) : null;
  const last = candles[candles.length - 1]!;
  return {
    width,
    height,
    candles: shapes,
    min,
    max,
    prevCloseY,
    lastY: y(last.c),
    derivedCount,
  };
}

/** 장단기 금리차(bp) — 10년 − 2년. 둘 중 하나라도 없으면 null */
export function yieldSpreadBp(longYield: number | null | undefined, shortYield: number | null | undefined): number | null {
  if (typeof longYield !== "number" || !Number.isFinite(longYield)) return null;
  if (typeof shortYield !== "number" || !Number.isFinite(shortYield)) return null;
  return Math.round((longYield - shortYield) * 100);
}

/** 봉 시각(epoch ms) → KST 「HH:MM」 */
export function formatCandleTimeKst(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  const d = new Date(ms + 9 * 3_600_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
