"use client";

import { useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import type { PolymarketListPayload, PolymarketMarket } from "@/lib/polymarket/types";
import { fetchSettledNewsStream } from "@/lib/news/newsPendingRetry";

/**
 * 함선 보고서 「연관 예측시장 · 공식 문서 / 뉴스」 칸의 재료.
 *
 * - 예측시장: 도크의 「예측」 칸과 같은 `/api/polymarket?limit=20` 응답을 15분 캐시로 나눠 쓴다.
 * - 뉴스: 지구본이 이미 쓰는 `/api/news-stream`을 보고서를 열 때 한 번만 받는다(언어별 3분 캐시).
 * - 공식 문서는 `usePolledOfficialDocs`(15분 캐시)를 그대로 쓴다.
 * 모두 실패하면 빈 목록 — 화면은 「연관 항목 없음」으로 적는다(지어내지 않는다).
 */

const MARKET_TTL_MS = 15 * 60_000;
const NEWS_TTL_MS = 3 * 60_000;

let marketCache: { at: number; markets: PolymarketMarket[] } | null = null;
let marketInflight: Promise<PolymarketMarket[]> | null = null;

function loadMarkets(): Promise<PolymarketMarket[]> {
  if (marketCache && Date.now() - marketCache.at < MARKET_TTL_MS) {
    return Promise.resolve(marketCache.markets);
  }
  marketInflight ??= fetch("/api/polymarket?limit=20")
    .then((res): Promise<{ markets?: PolymarketMarket[] }> =>
      res.ok ? (res.json() as Promise<PolymarketListPayload>) : Promise.resolve({ markets: [] }),
    )
    .then((json) => {
      const markets = Array.isArray(json.markets) ? json.markets : [];
      marketCache = { at: Date.now(), markets };
      return markets;
    })
    .catch(() => [] as PolymarketMarket[])
    .finally(() => {
      marketInflight = null;
    });
  return marketInflight;
}

export type CarrierRelatedState<T> = { items: T[]; loading: boolean; failed: boolean };

export function useCarrierMarkets(enabled: boolean): CarrierRelatedState<PolymarketMarket> {
  const [state, setState] = useState<CarrierRelatedState<PolymarketMarket>>(() => ({
    items: marketCache?.markets ?? [],
    loading: enabled && !marketCache,
    failed: false,
  }));
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    if (marketCache && Date.now() - marketCache.at < MARKET_TTL_MS) {
      setState({ items: marketCache.markets, loading: false, failed: false });
      return;
    }
    setState((prev) => ({ ...prev, loading: true }));
    void loadMarkets().then((markets) => {
      if (!alive) return;
      setState({ items: markets, loading: false, failed: markets.length === 0 });
    });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return state;
}

const newsCache = new Map<string, { at: number; items: NewsStreamItem[] }>();
const newsInflight = new Map<string, Promise<NewsStreamItem[]>>();

function loadNews(lang: LabelLanguage): Promise<NewsStreamItem[]> {
  const key = lang === "en" ? "en" : "ko";
  const cached = newsCache.get(key);
  if (cached && Date.now() - cached.at < NEWS_TTL_MS) return Promise.resolve(cached.items);
  const pending = newsInflight.get(key);
  if (pending) return pending;
  const promise = fetchSettledNewsStream<NewsStreamPayload>(`/api/news-stream?lang=${key}`)
    .then((payload) => {
      const items = [...(payload.verified ?? []), ...(payload.stateMedia ?? [])];
      newsCache.set(key, { at: Date.now(), items });
      return items;
    })
    .catch(() => [] as NewsStreamItem[])
    .finally(() => {
      newsInflight.delete(key);
    });
  newsInflight.set(key, promise);
  return promise;
}

export function useCarrierNews(lang: LabelLanguage, enabled: boolean): CarrierRelatedState<NewsStreamItem> {
  const key = lang === "en" ? "en" : "ko";
  const [state, setState] = useState<CarrierRelatedState<NewsStreamItem>>(() => {
    const cached = newsCache.get(key);
    return { items: cached?.items ?? [], loading: enabled && !cached, failed: false };
  });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const cached = newsCache.get(key);
    if (cached && Date.now() - cached.at < NEWS_TTL_MS) {
      setState({ items: cached.items, loading: false, failed: false });
      return;
    }
    setState((prev) => ({ ...prev, loading: true }));
    void loadNews(lang).then((items) => {
      if (!alive) return;
      setState({ items, loading: false, failed: items.length === 0 });
    });
    return () => {
      alive = false;
    };
  }, [key, lang, enabled]);
  return state;
}

/** 테스트 전용 — 모듈 캐시를 비운다 */
export function __resetCarrierRelatedCacheForTests(): void {
  marketCache = null;
  marketInflight = null;
  newsCache.clear();
  newsInflight.clear();
}
