"use client";

import { useEffect, useRef, useState } from "react";
import {
  CLOB_WS_URL,
  applyPriceChange,
  parseMarketWsMessage,
  type OrderBook,
} from "@/lib/polymarket/clob";

/**
 * Polymarket market 채널 실시간 구독.
 *
 * wss://ws-subscriptions-clob.polymarket.com/ws/market 에 붙어
 * `{"assets_ids":[토큰], "type":"market"}`을 보내면 호가창 스냅샷(book)과
 * 가격 변경(price_change), 마지막 체결가(last_trade_price)가 밀려 온다.
 * 새로고침 없이 확률과 호가가 바뀐다.
 *
 * WebSocket이 막히는 곳(사내 프록시 등)에서는 15초 폴링으로 내려간다.
 * 연결이 끊기면 2·4·8·15초 간격으로 다시 붙어 보고, 다 실패하면 폴링으로 남는다.
 * 읽기만 한다. 주문·서명·지갑은 이 훅에 없다.
 */

export type PolymarketLiveStatus = "idle" | "connecting" | "live" | "polling" | "offline";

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
};

const IDLE: PolymarketLive = {
  status: "idle",
  price: null,
  book: null,
  bestBid: null,
  bestAsk: null,
  spread: null,
  asOf: null,
  events: 0,
};

/** 받은 메시지를 화면에 반영하는 간격. 1초에서 줄여 그래프 끝점이 바로 따라오게 한다 */
const FLUSH_MS = 250;
const FIRST_MESSAGE_TIMEOUT_MS = 9_000;
const POLL_MS = 15_000;
const RECONNECT_DELAYS = [2_000, 4_000, 8_000, 15_000];

export function usePolymarketLive(tokenId: string | null, enabled = true): PolymarketLive {
  const [state, setState] = useState<PolymarketLive>(IDLE);
  const stateRef = useRef<PolymarketLive>(IDLE);

  useEffect(() => {
    if (!tokenId || !enabled) {
      stateRef.current = IDLE;
      setState(IDLE);
      return undefined;
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;
    let firstMessageTimer: number | undefined;
    let attempt = 0;
    let book: OrderBook | null = null;
    let price: number | null = null;
    let status: PolymarketLiveStatus = "connecting";
    let asOf: number | null = null;
    let events = 0;

    const flush = () => {
      if (disposed) return;
      const next: PolymarketLive = {
        status,
        price,
        book,
        bestBid: book?.bestBid ?? null,
        bestAsk: book?.bestAsk ?? null,
        spread: book?.spread ?? null,
        asOf,
        events,
      };
      stateRef.current = next;
      setState(next);
    };

    const applyTopOfBook = (nextBook: OrderBook, bestBid: number | null, bestAsk: number | null): OrderBook => {
      // 로컬에 남긴 60칸 밖에서 최우선가가 바뀌어도 메시지가 알려 준 값을 쓴다
      const bid = bestBid ?? nextBook.bestBid;
      const ask = bestAsk ?? nextBook.bestAsk;
      return {
        ...nextBook,
        bestBid: bid,
        bestAsk: ask,
        mid: bid != null && ask != null ? (bid + ask) / 2 : (bid ?? ask),
        spread: bid != null && ask != null ? Math.round((ask - bid) * 1e4) / 1e4 : null,
        asOf: Math.round(Date.now() / 1000),
      };
    };

    const onMessage = (event: MessageEvent) => {
      if (disposed) return;
      if (typeof event.data !== "string") return;
      let raw: unknown;
      try {
        raw = JSON.parse(event.data);
      } catch {
        return;
      }
      for (const msg of parseMarketWsMessage(raw)) {
        if (msg.kind === "unknown") continue;
        if (msg.assetId !== tokenId) continue;
        events += 1;
        asOf = Math.round(Date.now() / 1000);
        if (msg.kind === "book") {
          book = msg.book;
          price = msg.lastTradePrice ?? msg.book.mid ?? price;
        } else if (msg.kind === "price_change") {
          const base = book ?? {
            bestBid: null,
            bestAsk: null,
            mid: null,
            spread: null,
            bids: [],
            asks: [],
            depth: { bidUsd: 0, askUsd: 0, band: 0.02 },
            asOf: null,
          };
          book = applyTopOfBook(applyPriceChange(base, msg.change), msg.bestBid, msg.bestAsk);
          if (book.mid != null) price = book.mid;
        } else if (msg.kind === "last_trade_price") {
          price = msg.price;
        }
      }
    };

    const poll = async () => {
      if (disposed) return;
      try {
        const res = await fetch(`/api/polymarket/book?tokenId=${tokenId}`);
        const json: unknown = await res.json();
        const payload = json as { book?: OrderBook | null } | null;
        if (disposed) return;
        if (payload?.book) {
          book = payload.book;
          price = payload.book.mid ?? price;
          asOf = Math.round(Date.now() / 1000);
          events += 1;
        }
        if (status !== "live") status = "polling";
      } catch {
        if (!book) status = "offline";
      }
    };

    const startPolling = () => {
      if (disposed) return;
      if (ws) {
        const socket = ws;
        ws = null;
        try {
          socket.close();
        } catch {
          // 이미 닫힌 소켓
        }
      }
      if (status !== "live") status = "polling";
      void poll();
      if (pollTimer == null) pollTimer = window.setInterval(poll, POLL_MS);
    };

    const connect = () => {
      if (disposed) return;
      status = "connecting";
      try {
        ws = new WebSocket(CLOB_WS_URL);
      } catch {
        startPolling();
        return;
      }
      const socket = ws;
      socket.onopen = () => {
        if (disposed || ws !== socket) return;
        attempt = 0;
        status = "live";
        socket.send(JSON.stringify({ assets_ids: [tokenId], type: "market" }));
        firstMessageTimer = window.setTimeout(() => {
          if (!disposed && events === 0) startPolling();
        }, FIRST_MESSAGE_TIMEOUT_MS);
      };
      socket.onmessage = onMessage;
      socket.onerror = () => {
        // onclose가 뒤따른다
      };
      socket.onclose = () => {
        if (disposed || ws !== socket) return;
        ws = null;
        if (asOf != null && Date.now() / 1000 - asOf < 60) {
          // 방금까지 잘 받고 있었다 — 곧바로 다시 붙는다
          attempt = 0;
        }
        if (attempt < RECONNECT_DELAYS.length) {
          status = "connecting";
          const delay = RECONNECT_DELAYS[attempt] ?? RECONNECT_DELAYS[RECONNECT_DELAYS.length - 1]!;
          attempt += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        } else {
          startPolling();
        }
      };
    };

    const flushTimerId = window.setInterval(flush, FLUSH_MS);
    connect();

    return () => {
      disposed = true;
      window.clearInterval(flushTimerId);
      if (reconnectTimer != null) window.clearTimeout(reconnectTimer);
      if (pollTimer != null) window.clearInterval(pollTimer);
      if (firstMessageTimer != null) window.clearTimeout(firstMessageTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // 이미 닫힌 소켓
        }
      }
      ws = null;
    };
  }, [tokenId, enabled]);

  return state;
}
