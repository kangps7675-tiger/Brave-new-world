/**
 * Polymarket market 채널을 **한 연결로 여러 토큰** 구독하고, 받은 값을 목록 한 줄에 얹는다.
 *
 * 왜 한 연결인가: 상단 칩과 20개 목록이 각자 소켓을 열면 같은 마켓을 두 번 받으면서
 * 서로 다른 값(어느 쪽은 호가 중간값, 어느 쪽은 마지막 체결가)을 들고 있게 된다.
 * ws-subscriptions-clob은 `{"assets_ids":[…],"type":"market"}` 한 번으로 여러 자산을
 * 받아 주므로, 연결 하나에서 토큰별 상태를 나눠 들고 화면에는 한 벌만 내려 준다.
 *
 * 여기에는 소켓도 타이머도 없다. 메시지를 상태에 반영하는 계산과, 목록에 실시간 값을
 * 얹는 계산, 미니 그래프 꼬리를 잇는 계산만 둔다 — 단위 테스트가 닿는 곳이다.
 */

import {
  BOOK_BAND,
  parseMarketWsMessage,
  applyPriceChange,
  type OrderBook,
} from "@/lib/polymarket/clob";
import type { PolymarketMarket } from "@/lib/polymarket/types";

export type PolymarketLiveStatus = "idle" | "connecting" | "live" | "polling" | "offline";

/** 보고서 창·목록이 함께 쓰는 실시간 보기 — 한 마켓 기준 */
export type PolymarketLive = {
  status: PolymarketLiveStatus;
  /** Yes 쪽 현재 확률 (최우선 매수·매도의 중간값) */
  price: number | null;
  book: OrderBook | null;
  bestBid: number | null;
  bestAsk: number | null;
  spread: number | null;
  /** 마지막으로 메시지를 받은 시각 (유닉스 초) */
  asOf: number | null;
  /** 이번 구독에서 받은 이벤트 수 */
  events: number;
  /** 캐시·스테일 응답으로 받은 값인가 — 차트·급변 알림에 쓰지 않는다 */
  stale: boolean;
  /** 값의 출처: ws / clob / cache / stale 등 */
  source: string | null;
};

export const IDLE_LIVE: PolymarketLive = {
  status: "idle",
  price: null,
  book: null,
  bestBid: null,
  bestAsk: null,
  spread: null,
  asOf: null,
  events: 0,
  stale: false,
  source: null,
};

/** 한 연결에 담을 수 있는 토큰 수 — 목록 20건에 여유를 둔다 */
export const MAX_SUBSCRIBE_ASSETS = 60;

export function buildMarketSubscribe(tokenIds: readonly string[]): string {
  const ids: string[] = [];
  for (const id of tokenIds) {
    if (!id || ids.includes(id)) continue;
    ids.push(id);
    if (ids.length >= MAX_SUBSCRIBE_ASSETS) break;
  }
  return JSON.stringify({ assets_ids: ids, type: "market" });
}

/** 토큰 하나의 실시간 상태 */
export type BatchAsset = {
  price: number | null;
  book: OrderBook | null;
  /** 유닉스 초 — 실제 응답의 수집·수신 시각 */
  asOf: number | null;
  events: number;
  /** 캐시·스테일 응답이면 true */
  stale?: boolean;
  source?: string | null;
};

export type BatchAssets = Map<string, BatchAsset>;

export const EMPTY_ASSET: BatchAsset = { price: null, book: null, asOf: null, events: 0 };

function emptyBook(): OrderBook {
  return {
    bestBid: null,
    bestAsk: null,
    mid: null,
    spread: null,
    bids: [],
    asks: [],
    depth: { bidUsd: 0, askUsd: 0, band: BOOK_BAND },
    asOf: null,
  };
}

/** 메시지가 알려 준 최우선가를 호가창에 덮어쓴다 (60칸 밖에서 바뀌어도 값이 맞게) */
function withTopOfBook(book: OrderBook, bestBid: number | null, bestAsk: number | null, at: number): OrderBook {
  const bid = bestBid ?? book.bestBid;
  const ask = bestAsk ?? book.bestAsk;
  return {
    ...book,
    bestBid: bid,
    bestAsk: ask,
    mid: bid != null && ask != null ? (bid + ask) / 2 : (bid ?? ask),
    spread: bid != null && ask != null ? Math.round((ask - bid) * 1e4) / 1e4 : null,
    asOf: Math.floor(at),
  };
}

/**
 * WS 페이로드 하나를 토큰별 상태에 반영한다. 상태를 새로 set 하므로 받은 Map은 그대로 두고
 * 바뀐 토큰만 새 객체로 갈아 끼운다. 실제로 반영된 이벤트 수를 돌려준다.
 *
 * `wanted`를 주면 구독하지 않은 자산의 변화는 버린다 — 한 메시지에 Yes·No가 같이 오기 때문이다.
 */
export function applyWsPayload(
  assets: BatchAssets,
  raw: unknown,
  at: number,
  wanted?: ReadonlySet<string>,
): number {
  let applied = 0;
  for (const msg of parseMarketWsMessage(raw)) {
    if (msg.kind === "unknown") continue;
    const assetId = msg.assetId;
    if (!assetId) continue;
    if (wanted && !wanted.has(assetId)) continue;
    const prev = assets.get(assetId) ?? EMPTY_ASSET;
    if (msg.kind === "book") {
      const book = { ...msg.book, asOf: msg.book.asOf ?? Math.floor(at) };
      assets.set(assetId, {
        // book 이벤트의 `last_trade_price`는 이 토큰이 아니라 반대쪽(No) 결과의 마지막 체결가다.
        // 2026-12-22 라이브에서 Yes 토큰(호가 중간값 0.037)과 No 토큰(0.963)의 book 이벤트가
        // 둘 다 0.962를 실어 왔다. 그 값을 확률로 쓰면 Yes 3.7%가 96.2%에서 -92.5%p 급락한
        // 것처럼 뒤집혀, 없던 급락 Flash가 울렸다. 이 토큰 자기 호가창의 중간값만 확률이다.
        price: book.mid ?? prev.price,
        book,
        asOf: at,
        events: prev.events + 1,
        stale: false,
        source: "ws",
      });
      applied += 1;
      continue;
    }
    if (msg.kind === "price_change") {
      const base = prev.book ?? emptyBook();
      const book = withTopOfBook(applyPriceChange(base, msg.change), msg.bestBid, msg.bestAsk, at);
      assets.set(assetId, {
        price: book.mid ?? prev.price,
        book,
        asOf: at,
        events: prev.events + 1,
        stale: false,
        source: "ws",
      });
      applied += 1;
      continue;
    }
    if (msg.kind === "last_trade_price") {
      assets.set(assetId, {
        ...prev,
        price: msg.price,
        asOf: at,
        events: prev.events + 1,
        stale: false,
        source: "ws",
      });
      applied += 1;
    }
  }
  return applied;
}

/** 확률로 쓸 값만 뽑는다 — 목록·칩이 함께 보는 한 벌 */
export type LivePrice = { price: number; at: number; stale?: boolean; source?: string | null };

export function priceMapOf(assets: BatchAssets): Map<string, LivePrice> {
  const out = new Map<string, LivePrice>();
  for (const [assetId, asset] of assets) {
    if (asset.price == null || asset.asOf == null) continue;
    out.set(assetId, {
      price: asset.price,
      at: asset.asOf,
      ...(asset.stale ? { stale: true } : {}),
      ...(asset.source ? { source: asset.source } : {}),
    });
  }
  return out;
}

/** 토큰 하나의 실시간 보기 — 보고서 창이 호가창까지 같이 본다 */
export function liveViewOf(
  assets: BatchAssets,
  tokenId: string | null,
  status: PolymarketLiveStatus,
): PolymarketLive {
  if (!tokenId) return { ...IDLE_LIVE, status };
  const asset = assets.get(tokenId);
  if (!asset) return { ...IDLE_LIVE, status };
  return {
    status,
    price: asset.price,
    book: asset.book,
    bestBid: asset.book?.bestBid ?? null,
    bestAsk: asset.book?.bestAsk ?? null,
    spread: asset.book?.spread ?? null,
    asOf: asset.asOf,
    events: asset.events,
    stale: Boolean(asset.stale),
    source: asset.source ?? null,
  };
}

function clampProbability(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function round4(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}

/**
 * 목록 한 줄에 실시간 값을 얹는다.
 *
 * 확률은 실시간 값으로 갈아 끼우고, 24시간 변동은 **실시간 값이 처음 잡힌 자리(anchor)**에서
 * 움직인 만큼만 더한다. 목록의 확률은 마지막 체결가, 실시간 값은 호가 중간값이라 둘을 그냥
 * 빼면 화면을 여는 순간 변동이 한 칸 튄다. anchor를 두면 열 때는 값이 그대로고,
 * 이후 실제로 움직인 만큼만 변동이 따라온다.
 */
export function mergeMarketLive(
  market: PolymarketMarket,
  live: LivePrice | null | undefined,
  anchor: number | null | undefined,
): PolymarketMarket {
  if (!live || !Number.isFinite(live.price)) return market;
  const price = clampProbability(live.price);
  const base = anchor != null && Number.isFinite(anchor) ? clampProbability(anchor) : market.probability;
  const change24h = market.change24h == null ? null : round4(market.change24h + (price - base));
  if (price === market.probability && change24h === market.change24h) return market;
  return { ...market, probability: price, change24h };
}

/** 목록 전체에 실시간 값을 얹는다. 값이 하나도 없으면 받은 배열을 그대로 돌려준다. */
export function mergeMarketsLive(
  markets: readonly PolymarketMarket[],
  prices: ReadonlyMap<string, LivePrice>,
  anchors?: ReadonlyMap<string, number>,
): PolymarketMarket[] {
  if (prices.size === 0) return markets as PolymarketMarket[];
  return markets.map((market) => {
    const live = prices.get(market.tokenId);
    if (!live) return market;
    return mergeMarketLive(market, live, anchors?.get(market.tokenId));
  });
}

/**
 * 미니 그래프에 쓰는 값의 꼬리.
 *
 * 서버가 Polymarket의 1시간·1일·1주 변동에서 되짚은 점 몇 개를 주고(기준선),
 * 화면은 실시간으로 들어온 값을 꼬리에 이어 붙인다. 눈금(시간 축)은 그리지 않으므로
 * 점 사이 간격은 모양일 뿐이고, 숫자는 모두 Polymarket이 알려 준 값이다.
 */
export type SparkSeries = { points: number[]; lastAt: number | null };

/** 변동 폭(0~1 비율)에서 거꾸로 되짚어 기준선을 만든다. 값이 없으면 지금 확률 한 점만. */
export function seedSparkPoints(input: {
  price: number;
  oneHourChange?: number | null;
  oneDayChange?: number | null;
  oneWeekChange?: number | null;
}): number[] {
  const price = clampProbability(input.price);
  const steps = [input.oneWeekChange, input.oneDayChange, input.oneHourChange];
  const raw: number[] = [];
  for (const change of steps) {
    if (change == null || !Number.isFinite(change)) continue;
    raw.push(clampProbability(price - change));
  }
  raw.push(price);

  const out: number[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const point = raw[i]!;
    const last = out[out.length - 1];
    if (last != null && Math.abs(last - point) < 5e-4) {
      // 사실상 같은 값이 이어지면 점을 늘리지 않는다. 마지막 값만 최신으로 바꾼다.
      if (i === raw.length - 1) out[out.length - 1] = point;
      continue;
    }
    out.push(point);
  }
  return out;
}

export const SPARK_MAX_POINTS = 56;
export const SPARK_MIN_GAP_MS = 2_500;
export const SPARK_MIN_STEP = 5e-4;

export function seedSparkSeries(points: readonly number[] | null | undefined): SparkSeries {
  if (!points || points.length === 0) return { points: [], lastAt: null };
  return { points: points.slice(), lastAt: null };
}

/**
 * 실시간 확률을 꼬리에 잇는다.
 *
 * - 값이 그대로면 아무것도 하지 않는다(같은 flush를 다시 계산해도 결과가 같다).
 * - 새 점을 넣는 간격은 `minGapMs`로 둔다. 그 사이에는 **끝점만** 새 값으로 옮겨
 *   그래프 오른쪽 끝이 실시간으로 따라 움직이게 한다.
 * - 점이 `maxPoints`를 넘으면 앞에서부터 버린다.
 */
export function appendSparkTail(
  series: SparkSeries,
  price: number,
  atMs: number,
  options: { minGapMs?: number; minStep?: number; maxPoints?: number } = {},
): SparkSeries {
  const { minGapMs = SPARK_MIN_GAP_MS, minStep = SPARK_MIN_STEP, maxPoints = SPARK_MAX_POINTS } = options;
  if (!Number.isFinite(price)) return series;
  const point = clampProbability(price);
  if (series.points.length === 0) return { points: [point], lastAt: atMs };
  const last = series.points[series.points.length - 1]!;
  if (Math.abs(last - point) < minStep) return series;

  const points = series.points.slice();
  if (series.lastAt == null || atMs - series.lastAt >= minGapMs) {
    points.push(point);
    if (points.length > maxPoints) points.splice(0, points.length - maxPoints);
    return { points, lastAt: atMs };
  }
  points[points.length - 1] = point;
  return { points, lastAt: series.lastAt };
}

/** 스파크라인 색 — 왼쪽 끝보다 오른쪽 끝이 높으면 오름 */
export function sparkTrend(points: readonly number[]): "up" | "down" | "flat" {
  if (points.length < 2) return "flat";
  const delta = points[points.length - 1]! - points[0]!;
  if (Math.abs(delta) < 5e-4) return "flat";
  return delta > 0 ? "up" : "down";
}
