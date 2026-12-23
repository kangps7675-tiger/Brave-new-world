"use client";

import { useEffect, useMemo, useState } from "react";
import { buildFlowFactView, flowAssetMarketForSymbol, type FlowFactView } from "@/lib/flowFacts";
import type { CftcCotPayload } from "@/lib/cftcCot";
import { buildVolFuturesContrast } from "@/lib/marketVolFuturesContrast";
import type { SecForm4Payload } from "@/lib/secForm4";
import { isSecFinancialsEligibleTicker } from "@/lib/secFinancials";
import type { StockTickerItem } from "@/lib/stockTickers";
import { loadStockTickers } from "@/lib/stockTickersClient";

/**
 * 「수급·포지션 팩트」 카드 자료를 화면에서 한 번만 받아 쓰는 훅.
 *
 * 자산 성격에 따라 필요한 무료 라우트만 부른다.
 *  - 원자재·지수·환율: `/api/cftc-cot`(6시간 서버 캐시) + `loadStockTickers`(60초 모듈 캐시)로
 *    `buildVolFuturesContrast`의 변동성·선물 괴리 축을 계산한다. 물리 신호 라우트는 부르지 않는다.
 *  - 미국 상장 개별주: `/api/sec-form4?ticker=…`(6시간 서버 캐시)만 부른다.
 *  - 그 밖의 자산: 바깥 요청 없이「해당 자료 없음」뷰다.
 *
 * 응답을 못 받으면 null로 남기고 판정 모듈이 「미확인」으로 적는다. 같은 세션의 다른 카드가 같은 라우트를
 * 다시 불러도 모듈 TTL 기억으로 되풀이하지 않는다.
 */

const SUCCESS_TTL_MS = 10 * 60_000;
const FAIL_TTL_MS = 60_000;

type CacheEntry<T> = { at: number; value: T | null };

let cotCache: CacheEntry<CftcCotPayload> | null = null;
let cotInflight: Promise<CftcCotPayload | null> | null = null;
const form4Cache = new Map<string, CacheEntry<SecForm4Payload>>();
const form4Inflight = new Map<string, Promise<SecForm4Payload | null>>();

function ttlFor(ok: boolean): number {
  return ok ? SUCCESS_TTL_MS : FAIL_TTL_MS;
}

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, { cache: "default" });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function loadCftcCotOnce(): Promise<CftcCotPayload | null> {
  if (cotCache && Date.now() - cotCache.at < ttlFor(Boolean(cotCache.value?.ok))) {
    return Promise.resolve(cotCache.value);
  }
  if (cotInflight) return cotInflight;
  const job = fetchJson("/api/cftc-cot")
    .catch(() => null)
    .then((json) => {
      const payload = isRecord(json) && typeof json.ok === "boolean" ? (json as unknown as CftcCotPayload) : null;
      cotCache = { at: Date.now(), value: payload };
      return payload;
    })
    .finally(() => {
      cotInflight = null;
    });
  cotInflight = job;
  return job;
}

export function loadSecForm4Once(ticker: string): Promise<SecForm4Payload | null> {
  const key = ticker.trim().toUpperCase();
  if (!key) return Promise.resolve(null);
  const hit = form4Cache.get(key);
  if (hit && Date.now() - hit.at < ttlFor(Boolean(hit.value?.ok))) {
    return Promise.resolve(hit.value);
  }
  const running = form4Inflight.get(key);
  if (running) return running;
  const job = fetchJson(`/api/sec-form4?ticker=${encodeURIComponent(key)}`)
    .catch(() => null)
    .then((json) => {
      const payload =
        isRecord(json) && typeof json.ok === "boolean" ? (json as unknown as SecForm4Payload) : null;
      form4Cache.set(key, { at: Date.now(), value: payload });
      return payload;
    })
    .finally(() => {
      form4Inflight.delete(key);
    });
  form4Inflight.set(key, job);
  return job;
}

export function useFlowFact(
  symbol: string,
  options: { enabled?: boolean } = {},
): { view: FlowFactView; loading: boolean } {
  const enabled = options.enabled !== false;
  const key = symbol.trim().toUpperCase();
  const market = useMemo(() => flowAssetMarketForSymbol(key), [key]);
  const needCot = Boolean(market);
  const needVol = Boolean(market?.volAxisId);
  const needForm4 = !market && Boolean(key) && isSecFinancialsEligibleTicker(key);

  const [cot, setCot] = useState<CftcCotPayload | null>(null);
  const [form4, setForm4] = useState<SecForm4Payload | null>(null);
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled || !key) {
      setLoaded(false);
      return;
    }
    let alive = true;
    setLoaded(false);
    setForm4(null);

    const jobs: Promise<void>[] = [];
    if (needCot) {
      jobs.push(
        loadCftcCotOnce().then((value) => {
          if (alive) setCot(value);
        }),
      );
    }
    if (needForm4) {
      jobs.push(
        loadSecForm4Once(key).then((value) => {
          if (alive) setForm4(value);
        }),
      );
    }
    if (needVol) {
      jobs.push(
        loadStockTickers()
          .then((snapshot) => {
            if (alive) setTickers(snapshot.tickers);
          })
          .catch(() => {
            if (alive) setTickers([]);
          }),
      );
    }

    Promise.all(jobs).then(() => {
      if (!alive) return;
      setNow(Date.now());
      setLoaded(true);
    });

    return () => {
      alive = false;
    };
  }, [enabled, key, needCot, needForm4, needVol]);

  const volModel = useMemo(
    () => (needVol ? buildVolFuturesContrast(tickers, { now }) : null),
    [needVol, tickers, now],
  );

  const view = useMemo(
    () =>
      buildFlowFactView({
        symbol: key,
        now,
        cot: needCot ? cot : null,
        secForm4: needForm4 ? form4 : null,
        volModel,
        loading: enabled && !loaded,
      }),
    [key, now, needCot, cot, needForm4, form4, volModel, enabled, loaded],
  );

  return { view, loading: enabled && !loaded };
}

/** 테스트 전용 — 기억을 비운다 */
export function resetFlowFactClientCache(): void {
  cotCache = null;
  cotInflight = null;
  form4Cache.clear();
  form4Inflight.clear();
}
