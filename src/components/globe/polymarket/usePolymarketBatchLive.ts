"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CLOB_WS_URL } from "@/lib/polymarket/clob";
import {
  EMPTY_ASSET,
  applyWsPayload,
  buildMarketSubscribe,
  liveViewOf,
  priceMapOf,
  type BatchAssets,
  type LivePrice,
  type PolymarketLive,
  type PolymarketLiveStatus,
} from "@/lib/polymarket/liveBatch";
import type { PolymarketListPayload } from "@/lib/polymarket/types";
import { recordLivePacket } from "@/lib/liveTelemetry";
import { recordWsFailed, recordWsOpened, wsAllowed } from "@/lib/polymarket/wsBreaker";
import { fetchClientJson } from "@/lib/clientJsonCache";

/**
 * Polymarket market 채널 일괄 구독.
 *
 * `wss://ws-subscriptions-clob.polymarket.com/ws/market` 에 연결 하나를 열고
 * `{"assets_ids":[토큰들],"type":"market"}` 을 한 번 보내면, 그 토큰들의 호가창 스냅샷과
 * 가격 변경이 같은 소켓으로 밀려 온다. 상단 칩과 20개 목록이 이 한 벌을 같이 본다.
 *
 * - 받은 값은 250ms에 한 번만 화면에 반영한다(초당 수십 건이 와도 다시 그리지 않게).
 * - 끊기면 2·4·8·15초 간격으로 다시 붙고, 다 실패하거나 첫 메시지가 9초 안에 없으면
 *   폴링으로 내려간다. 폴링은 토큰이 3개 이하면 호가창을, 그보다 많으면 목록 한 번을 받는다.
 * - 읽기만 한다. 주문·서명·지갑은 이 훅에 없다.
 */

const FLUSH_MS = 250;
const FIRST_MESSAGE_TIMEOUT_MS = 9_000;
const RECONNECT_DELAYS = [2_000, 4_000, 8_000, 15_000];
const BOOK_POLL_MS = 15_000;
const LIST_POLL_MS = 20_000;
/** 이 수 이하로 구독하면 토큰마다 호가창을 폴링한다(한 마켓만 볼 때) */
const BOOK_POLL_MAX_ASSETS = 3;

export type PolymarketBatchLive = {
  status: PolymarketLiveStatus;
  /** 토큰별 실시간 확률·시각(유닉스 초) */
  prices: Map<string, LivePrice>;
  /** 이번 연결에서 받은 이벤트 수 */
  events: number;
  /** 마지막으로 값을 받은 시각(유닉스 초) */
  asOf: number | null;
  /** 구독 중인 토큰 수 */
  subscribed: number;
  /** 토큰 하나의 실시간 보기 — 보고서 창이 호가창까지 같이 본다 */
  viewFor: (tokenId: string | null) => PolymarketLive;
};

type BatchState = {
  status: PolymarketLiveStatus;
  assets: BatchAssets;
  prices: Map<string, LivePrice>;
  events: number;
  asOf: number | null;
  subscribed: number;
};

const IDLE_STATE: BatchState = {
  status: "idle",
  assets: new Map(),
  prices: new Map(),
  events: 0,
  asOf: null,
  subscribed: 0,
};

export function usePolymarketBatchLive(tokenIds: readonly string[], enabled = true): PolymarketBatchLive {
  const [state, setState] = useState<BatchState>(IDLE_STATE);
  // 구독 목록이 바뀌어도 받아 둔 값을 들고 간다 — 팝오버를 열고 닫을 때 숫자가
  // 목록 값으로 되돌아갔다가 다시 오르는 일이 없게.
  const assetsRef = useRef<BatchAssets>(new Map());
  // 구독 목록은 문자열 키로 비교한다 — 배열은 그릴 때마다 새로 만들어지기 때문이다
  const key = tokenIds.filter(Boolean).join(",");

  useEffect(() => {
    const ids = key ? key.split(",").filter(Boolean) : [];
    if (!enabled || ids.length === 0) {
      assetsRef.current = new Map();
      setState(IDLE_STATE);
      return undefined;
    }

    const wanted = new Set(ids);
    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;
    let firstMessageTimer: number | undefined;
    let attempt = 0;
    let dirty = true;
    let status: PolymarketLiveStatus = "connecting";
    let events = 0;
    let asOf: number | null = null;
    const assets: BatchAssets = assetsRef.current;
    // 다시 구독할 때 빠진 토큰은 버린다
    for (const assetId of Array.from(assets.keys())) {
      if (!wanted.has(assetId)) assets.delete(assetId);
    }

    const publish = () => {
      dirty = false;
      setState({
        status,
        assets: new Map(assets),
        prices: priceMapOf(assets),
        events,
        asOf,
        subscribed: ids.length,
      });
    };

    const flush = () => {
      if (disposed || !dirty) return;
      // 배경 탭에서는 화면을 그리지 않는다 — dirty만 남겨 두고 돌아왔을 때 한 번에 반영한다
      if (typeof document !== "undefined" && document.hidden) return;
      publish();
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
      const now = Date.now() / 1000;
      const applied = applyWsPayload(assets, raw, now, wanted);
      if (applied === 0) return;
      // 값을 밀어 준 메시지가 실제로 왔다 — 폴링으로 내려간 뒤에는 이 점이 붙지 않는다
      recordLivePacket("poly");
      events += applied;
      asOf = Math.floor(now);
      dirty = true;
      if (firstMessageTimer != null) {
        window.clearTimeout(firstMessageTimer);
        firstMessageTimer = undefined;
      }
    };

    /** 응답의 실제 기준 시각(ISO) → 유닉스 초. 해석할 수 없으면 null */
    const responseTimeSec = (iso: string | null | undefined): number | null => {
      if (!iso) return null;
      const ms = Date.parse(iso);
      return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
    };

    const poll = async () => {
      if (disposed) return;
      // 배경 탭에서는 서버를 부르지 않는다 — 돌아오면 visibilitychange가 다시 깨운다
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        if (ids.length <= BOOK_POLL_MAX_ASSETS) {
          // 한두 마켓만 볼 때는 호가창을 그대로 받아 온다
          for (const id of ids) {
            // 호가창 컴포넌트(usePolymarketBook)와 같은 주소 — 5초 안의 같은 요청은 공유 캐시에서 쓴다
            const json = await fetchClientJson<{
              book?: { mid: number | null } | null;
              fetchedAt?: string | null;
              source?: string;
              stale?: boolean;
            }>(`/api/polymarket/book?tokenId=${id}`, { ttlMs: 5_000 });
            if (disposed) return;
            if (json?.book) {
              const prev = assets.get(id) ?? EMPTY_ASSET;
              // 응답의 실제 수집 시각을 쓴다 — 요청 시각(Date.now)으로 박으면 캐시·스테일이 차트에 "지금"으로 찍힌다
              const at = responseTimeSec(json.fetchedAt) ?? prev.asOf ?? 0;
              const stale = json.stale === true || json.source === "stale";
              if (at > 0) {
                // 호가창 전체 모양을 모르므로 확률만 갈아 끼운다
                assets.set(id, {
                  ...prev,
                  price: json.book.mid ?? prev.price,
                  asOf: at,
                  events: prev.events + 1,
                  stale,
                  source: json.source ?? null,
                });
                events += 1;
                if (!stale) asOf = Math.max(asOf ?? 0, at);
                dirty = true;
              }
            }
          }
        } else {
          // 20건을 한 번에 훑을 때는 토큰마다 묻지 않고 목록 하나를 받는다
          // 목록(usePolymarketMarketsFeed)과 같은 주소 — 10초 안의 같은 요청은 공유 캐시에서 쓴다
          const json = await fetchClientJson<PolymarketListPayload>("/api/polymarket?limit=20", { ttlMs: 10_000 });
          if (disposed) return;
          if (!json || (json.ok === false && !(json.markets && json.markets.length > 0))) return;
          const at = responseTimeSec(json.fetchedAt);
          const stale = json.source === "stale" || json.source === "error";
          for (const market of json.markets ?? []) {
            if (!wanted.has(market.tokenId)) continue;
            const prev = assets.get(market.tokenId) ?? EMPTY_ASSET;
            const asOfSec = at ?? prev.asOf;
            if (asOfSec == null) continue;
            assets.set(market.tokenId, {
              ...prev,
              price: market.probability,
              asOf: asOfSec,
              events: prev.events + 1,
              stale,
              source: json.source ?? null,
            });
            events += 1;
            if (!stale) asOf = Math.max(asOf ?? 0, asOfSec);
            dirty = true;
          }
        }
        if (status !== "live") status = "polling";
      } catch {
        if (assets.size === 0) status = "offline";
      }
      flush();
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
      dirty = true;
      void poll();
      if (pollTimer == null) {
        pollTimer = window.setInterval(poll, ids.length <= BOOK_POLL_MAX_ASSETS ? BOOK_POLL_MS : LIST_POLL_MS);
      }
    };

    const connect = () => {
      if (disposed) return;
      // 이 네트워크에서 소켓이 계속 안 열렸다면 한동안 시도하지 않고 폴링으로만 받는다
      if (!wsAllowed()) {
        startPolling();
        return;
      }
      status = attempt === 0 ? "connecting" : status;
      dirty = true;
      try {
        ws = new WebSocket(CLOB_WS_URL);
      } catch {
        startPolling();
        return;
      }
      const socket = ws;
      let everOpened = false;
      socket.onopen = () => {
        if (disposed || ws !== socket) return;
        everOpened = true;
        recordWsOpened();
        attempt = 0;
        status = "live";
        dirty = true;
        socket.send(buildMarketSubscribe(ids));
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
        if (!everOpened) recordWsFailed();
        if (asOf != null && Date.now() / 1000 - asOf < 60) {
          // 방금까지 잘 받고 있었다 — 곧바로 다시 붙는다
          attempt = 0;
        }
        if (attempt < RECONNECT_DELAYS.length) {
          status = "connecting";
          dirty = true;
          const delay = RECONNECT_DELAYS[attempt] ?? RECONNECT_DELAYS[RECONNECT_DELAYS.length - 1]!;
          attempt += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        } else {
          startPolling();
        }
      };
    };

    const flushTimerId = window.setInterval(flush, FLUSH_MS);
    // 탭으로 돌아오면 숨은 동안 쌓인 값을 한 번에 반영하고, 폴링 중이면 바로 한 번 갱신한다
    const onVisibility = () => {
      if (disposed || (typeof document !== "undefined" && document.hidden)) return;
      dirty = true;
      flush();
      if (pollTimer != null) void poll();
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
    // 다시 구독하는 동안에는 지난 값으로 화면을 메워 둔다(숫자가 튀지 않게)
    publish();
    connect();

    return () => {
      disposed = true;
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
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
  }, [key, enabled]);

  const viewFor = useCallback(
    (tokenId: string | null) => liveViewOf(state.assets, tokenId, state.status),
    [state.assets, state.status],
  );

  return useMemo(
    () => ({
      status: state.status,
      prices: state.prices,
      events: state.events,
      asOf: state.asOf,
      subscribed: state.subscribed,
      viewFor,
    }),
    [state, viewFor],
  );
}
