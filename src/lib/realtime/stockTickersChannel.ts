/**
 * `/api/stock-tickers` 공용 스트림 채널 — 이 앱에서 가장 많은 화면이 함께 보는 시세.
 *
 * 트레이더 월(30초 폴링) · 물류 자산 티커(초크포인트 스트레스) 등이 각자
 * fetch 하던 것을 이 채널 하나로 모은다. 구독자가 여럿이어도 요청은 30초에 한 번,
 * 응답이 그대로면(ETag/서명 동일) 아무 구독자도 다시 그리지 않는다.
 */

import { getStreamChannel, type StreamChannel } from "@/lib/realtime/streamBus";
import type { StockTickerItem } from "@/lib/stockTickers";

export const STOCK_TICKERS_CHANNEL_ID = "stock-tickers";
/** 트레이더 월 `TRADER_WALL_POLL_MS`와 같은 30초 */
export const STOCK_TICKERS_POLL_MS = 30_000;

export type StockTickersStreamPayload = { tickers?: StockTickerItem[] };

export function getStockTickersChannel(): StreamChannel<StockTickersStreamPayload> {
  return getStreamChannel<StockTickersStreamPayload>({
    id: STOCK_TICKERS_CHANNEL_ID,
    url: "/api/stock-tickers",
    intervalMs: STOCK_TICKERS_POLL_MS,
    headers: { accept: "application/json" },
  });
}
