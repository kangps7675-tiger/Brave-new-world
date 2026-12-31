"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildPhysicalSignalPresence,
  buildVolFuturesContrast,
  emptyPhysicalSignalPresence,
  type BgpRoutingPayloadLike,
  type FirmsFiresPayloadLike,
  type NavareaPayloadLike,
  type PhysicalSignalPayloads,
  type PhysicalSignalPresence,
  type PowerGridPayloadLike,
  type UkmtoPayloadLike,
  type VolFuturesContrast,
} from "@/lib/marketVolFuturesContrast";
import type { StockTickerItem } from "@/lib/stockTickers";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 변동성·선물 괴리 · 물리 신호 대조 자료를 화면에서 한 번만 받아 함께 쓰는 훅.
 *
 * 시세는 `loadStockTickers`(60초 모듈 캐시)를 그대로 쓰고, 물리 신호는 지구본·상황실이
 * 이미 쓰는 무료 라우트 다섯 개를 다시 읽는다 — 새 유료 API는 없다.
 *  - 위성 열점: /api/firms-fires (NASA FIRMS 스냅숏)
 *  - 해상 경보: /api/ukmto · /api/navarea
 *  - 전력·BGP 이상: /api/power-grid · /api/bgp-routing
 *
 * 응답을 못 받은 피드는 null로 남기고 판정 모듈이 「미확인」으로 적는다.
 * 같은 세션에서 여러 카드가 이 훅을 불러도 라우트별 TTL 기억으로 서버를 되풀이해 부르지 않는다.
 */

const MIN_MS = 60_000;
const FAIL_TTL_MS = MIN_MS;
const REFRESH_MS = MIN_MS;

const SOURCES = {
  firms: { url: "/api/firms-fires?days=1&max=900", ttlMs: 10 * MIN_MS },
  ukmto: { url: "/api/ukmto?limit=200", ttlMs: 5 * MIN_MS },
  navarea: { url: "/api/navarea", ttlMs: 10 * MIN_MS },
  powerGrid: { url: "/api/power-grid", ttlMs: 2 * MIN_MS },
  bgp: { url: "/api/bgp-routing", ttlMs: 5 * MIN_MS },
} as const;

type SourceKey = keyof typeof SOURCES;
const SOURCE_KEYS: SourceKey[] = ["firms", "ukmto", "navarea", "powerGrid", "bgp"];

type CacheEntry = { at: number; value: unknown };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

async function getJson(url: string): Promise<unknown> {
  try {
    const res = await fetch(url, { cache: "default" });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

function loadSource(key: SourceKey): Promise<unknown> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.value == null ? FAIL_TTL_MS : SOURCES[key].ttlMs)) {
    return Promise.resolve(hit.value);
  }
  const running = inflight.get(key);
  if (running) return running;
  const promise = getJson(SOURCES[key].url)
    .catch(() => null)
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise.then((value) => {
    cache.set(key, { at: Date.now(), value });
    return value;
  });
}

export type VolFuturesContrastResult = {
  model: VolFuturesContrast;
  /** 시세·물리 피드를 처음 받는 중인가 */
  loading: boolean;
};

export function useVolFuturesContrast({
  enabled = true,
}: { enabled?: boolean } = {}): VolFuturesContrastResult {
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [payloads, setPayloads] = useState<PhysicalSignalPayloads>({
    firms: null,
    ukmto: null,
    navarea: null,
    powerGrid: null,
    bgp: null,
  });
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;

    const pull = () => {
      void loadStockTickers()
        .then((snapshot) => {
          if (!alive) return;
          setTickers(snapshot.tickers);
        })
        .catch(() => {
          // 시세를 못 받으면 축별 「자료 없음 · 미확인」으로 남는다
        });
      void Promise.all(SOURCE_KEYS.map((key) => loadSource(key))).then((values) => {
        if (!alive) return;
        setPayloads({
          firms: values[0] as FirmsFiresPayloadLike | null,
          ukmto: values[1] as UkmtoPayloadLike | null,
          navarea: values[2] as NavareaPayloadLike | null,
          powerGrid: values[3] as PowerGridPayloadLike | null,
          bgp: values[4] as BgpRoutingPayloadLike | null,
        });
        setLoaded(true);
        setNow(Date.now());
      });
    };

    pull();
    const stop = visibleInterval(() => {
      pull();
      setNow(Date.now());
    }, REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);

  const physical = useMemo<PhysicalSignalPresence>(
    () => (loaded ? buildPhysicalSignalPresence(payloads, now) : emptyPhysicalSignalPresence()),
    [loaded, payloads, now],
  );

  const model = useMemo(
    () => buildVolFuturesContrast(tickers, { now, physical }),
    [tickers, now, physical],
  );

  return { model, loading: enabled && !loaded };
}

/** 테스트 전용 — 기억을 비운다 */
export function resetVolFuturesContrastCache(): void {
  cache.clear();
  inflight.clear();
}
