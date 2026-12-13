/**
 * Polymarket CLOB(호가창) 읽기 — 주문·서명·지갑 기능은 쓰지 않는다.
 *
 * REST `/book`은 지금 호가창 스냅샷을 주고, WebSocket market 채널은 같은 모양의
 * `book` 스냅샷과 `price_change`(가격 한 칸의 잔량 변화)를 밀어 준다.
 * 여기서는 그 둘을 같은 OrderBook 모양으로 맞추고, 화면이 쓸 깊이·스프레드를 계산한다.
 */

export type BookLevel = { price: number; size: number };

export type OrderBook = {
  bestBid: number | null;
  bestAsk: number | null;
  /** (최우선 매수 + 최우선 매도) / 2 — 확률로 보여 줄 값 */
  mid: number | null;
  /** 매도 - 매수 (확률 포인트) */
  spread: number | null;
  /** 최우선가에서 가까운 순서 */
  bids: BookLevel[];
  asks: BookLevel[];
  /** 최우선가 ±band 안의 잔량을 달러로 환산한 값 */
  depth: { bidUsd: number; askUsd: number; band: number };
  /** 스냅샷 시각 (유닉스 초) */
  asOf: number | null;
};

export const BOOK_BAND = 0.02;
/** 깊이 계산에 남겨 둘 호가 칸 수 — 0.001 눈금이면 ±2¢가 40칸이다 */
export const BOOK_LEVELS = 60;
/** 화면에 그릴 칸 수 */
export const BOOK_SHOW_LEVELS = 7;

function toNumber(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** [{price:"0.36", size:"120"}] → {price,size}[]. 값이 이상한 칸은 버린다. */
export function parseBookLevels(raw: unknown): BookLevel[] {
  if (!Array.isArray(raw)) return [];
  const byPrice = new Map<number, number>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as { price?: unknown; size?: unknown };
    const price = toNumber(rec.price);
    const size = toNumber(rec.size);
    if (price == null || size == null) continue;
    if (price <= 0 || price >= 1 || size <= 0) continue;
    byPrice.set(price, size);
  }
  return Array.from(byPrice.entries()).map(([price, size]) => ({ price, size }));
}

function depthUsd(levels: BookLevel[], best: number | null, band: number, side: "bid" | "ask"): number {
  if (best == null) return 0;
  let total = 0;
  for (const level of levels) {
    const gap = side === "bid" ? best - level.price : level.price - best;
    if (gap > band + 1e-9) break;
    total += level.price * level.size;
  }
  return Math.round(total);
}

/** REST `/book` 응답 또는 WS `book` 이벤트 → 화면용 호가창 */
export function normalizeOrderBook(
  raw: unknown,
  options: { band?: number; levels?: number; asOf?: number | null } = {},
): OrderBook {
  const band = options.band ?? BOOK_BAND;
  const limit = options.levels ?? BOOK_LEVELS;
  const rec = raw && typeof raw === "object" ? (raw as { bids?: unknown; asks?: unknown; timestamp?: unknown }) : {};
  const bids = parseBookLevels(rec.bids).sort((a, b) => b.price - a.price);
  const asks = parseBookLevels(rec.asks).sort((a, b) => a.price - b.price);
  const bestBid = bids[0]?.price ?? null;
  const bestAsk = asks[0]?.price ?? null;
  const ts = toNumber(rec.timestamp);
  const asOf =
    options.asOf ?? (ts == null ? null : ts > 1e12 ? Math.floor(ts / 1000) : Math.floor(ts));

  return {
    bestBid,
    bestAsk,
    mid: bestBid != null && bestAsk != null ? (bestBid + bestAsk) / 2 : (bestBid ?? bestAsk),
    spread: bestBid != null && bestAsk != null ? Math.round((bestAsk - bestBid) * 1e4) / 1e4 : null,
    bids: bids.slice(0, limit),
    asks: asks.slice(0, limit),
    depth: {
      bidUsd: depthUsd(bids, bestBid, band, "bid"),
      askUsd: depthUsd(asks, bestAsk, band, "ask"),
      band,
    },
    asOf,
  };
}

export type PriceChange = {
  assetId: string;
  price: number;
  size: number;
  side: "BUY" | "SELL";
};

/**
 * `price_change` 한 건을 호가창에 반영한다. size가 0이면 그 칸이 빠진 것이다.
 * 입력은 REST/WS에서 받은 원본 레벨 배열(정렬 전)이어도 된다.
 */
export function applyPriceChange(
  book: OrderBook,
  change: PriceChange,
  options: { band?: number; levels?: number } = {},
): OrderBook {
  const band = options.band ?? book.depth.band;
  const limit = options.levels ?? Math.max(book.bids.length, book.asks.length, BOOK_LEVELS);
  const side = change.side === "BUY" ? "bids" : "asks";
  const next = book[side].filter((level) => Math.abs(level.price - change.price) > 1e-9);
  if (change.size > 0) next.push({ price: change.price, size: change.size });

  const bids = (side === "bids" ? next : book.bids).slice().sort((a, b) => b.price - a.price);
  const asks = (side === "asks" ? next : book.asks).slice().sort((a, b) => a.price - b.price);
  const bestBid = bids[0]?.price ?? null;
  const bestAsk = asks[0]?.price ?? null;

  return {
    bestBid,
    bestAsk,
    mid: bestBid != null && bestAsk != null ? (bestBid + bestAsk) / 2 : (bestBid ?? bestAsk),
    spread: bestBid != null && bestAsk != null ? Math.round((bestAsk - bestBid) * 1e4) / 1e4 : null,
    bids: bids.slice(0, limit),
    asks: asks.slice(0, limit),
    depth: {
      bidUsd: depthUsd(bids, bestBid, band, "bid"),
      askUsd: depthUsd(asks, bestAsk, band, "ask"),
      band,
    },
    asOf: book.asOf,
  };
}

export type MarketWsMessage =
  | { kind: "book"; assetId: string; book: OrderBook; lastTradePrice: number | null }
  | { kind: "price_change"; assetId: string; change: PriceChange; bestBid: number | null; bestAsk: number | null }
  | { kind: "last_trade_price"; assetId: string; price: number }
  | { kind: "tick_size"; assetId: string; tickSize: number | null }
  | { kind: "unknown"; eventType: string };

function wsSide(raw: unknown): "BUY" | "SELL" | null {
  if (typeof raw !== "string") return null;
  const side = raw.toUpperCase();
  return side === "BUY" || side === "SELL" ? side : null;
}

/**
 * market 채널 메시지 → 우리 이벤트 목록.
 * 서버는 같은 메시지를 배열로도, 객체로도 보낸다. 둘 다 받는다.
 * 한 연결이 Yes·No 두 자산을 함께 보내므로 asset_id로 걸러 쓸 수 있게 남긴다.
 */
export function parseMarketWsMessage(raw: unknown): MarketWsMessage[] {
  const items = Array.isArray(raw) ? raw : [raw];
  const out: MarketWsMessage[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const rec = item as {
      event_type?: unknown;
      asset_id?: unknown;
      last_trade_price?: unknown;
      price?: unknown;
      size?: unknown;
      side?: unknown;
      best_bid?: unknown;
      best_ask?: unknown;
      new_tick_size?: unknown;
      price_changes?: unknown;
    };
    const assetId = typeof rec.asset_id === "string" ? rec.asset_id : "";
    const type = typeof rec.event_type === "string" ? rec.event_type : "";
    if (type === "book") {
      const book = normalizeOrderBook(rec);
      out.push({
        kind: "book",
        assetId,
        book,
        lastTradePrice: toNumber(rec.last_trade_price),
      });
      continue;
    }
    if (type === "price_change") {
      // 한 메시지에 Yes/No 두 자산의 변경이 같이 온다
      const rows = Array.isArray(rec.price_changes) ? rec.price_changes : [rec];
      for (const row of rows) {
        if (!row || typeof row !== "object") continue;
        const change = row as {
          asset_id?: unknown;
          price?: unknown;
          size?: unknown;
          side?: unknown;
          best_bid?: unknown;
          best_ask?: unknown;
        };
        const rowAsset = typeof change.asset_id === "string" ? change.asset_id : assetId;
        const price = toNumber(change.price);
        const size = toNumber(change.size);
        const side = wsSide(change.side);
        if (!rowAsset || price == null || size == null || !side) continue;
        out.push({
          kind: "price_change",
          assetId: rowAsset,
          change: { assetId: rowAsset, price, size, side },
          bestBid: toNumber(change.best_bid),
          bestAsk: toNumber(change.best_ask),
        });
      }
      continue;
    }
    if (type === "last_trade_price") {
      const price = toNumber(rec.price);
      if (assetId && price != null) out.push({ kind: "last_trade_price", assetId, price });
      continue;
    }
    if (type === "tick_size_change") {
      out.push({ kind: "tick_size", assetId, tickSize: toNumber(rec.new_tick_size) });
      continue;
    }
    out.push({ kind: "unknown", eventType: type || "none" });
  }
  return out;
}

export const CLOB_WS_URL = "wss://ws-subscriptions-clob.polymarket.com/ws/market";
