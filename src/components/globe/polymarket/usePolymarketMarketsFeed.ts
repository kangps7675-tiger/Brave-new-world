"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePageVisible } from "@/hooks/usePageVisible";
import { usePolymarketBatchLive, type PolymarketBatchLive } from "@/components/globe/polymarket/usePolymarketBatchLive";
import {
  appendSparkTail,
  mergeMarketsLive,
  seedSparkSeries,
  type SparkSeries,
} from "@/lib/polymarket/liveBatch";
import { pickHeadlineMarket } from "@/lib/polymarket/markets";
import type { PolymarketListPayload, PolymarketMarket } from "@/lib/polymarket/types";
import { fetchClientJson } from "@/lib/clientJsonCache";

/**
 * 예측 시장 목록의 **한 벌** — 상단 칩과 그 아래 팝오버가 이 값을 같이 본다.
 *
 * 전에는 칩과 목록이 각자 `/api/polymarket`을 불러 서로 다른 순간의 값을 들고 있었다.
 * 대표 마켓이 칩에서는 25.4%, 목록 첫 줄에서는 28%로 갈라진 이유다. 이제 목록을 한 번
 * 받아 여기서만 들고, 실시간 값도 한 소켓에서 받아 한 번만 얹는다. 두 화면은 같은 배열의
 * 같은 객체를 읽으므로 숫자가 어긋날 자리가 없다.
 *
 * 구독 범위: 팝오버가 열려 있으면 20건 전체. 닫혀 있어도 급변 알림을 켜 두었고 화면이
 * 보이는 동안에는 20건 전체를 받는다(그래야 목록을 보고 있지 않을 때 움직임을 잡는다).
 * 탭이 가려지면 대표 마켓 하나로 줄인다. 보고서 창을 열어 둔 채 팝오버를 닫아도 그 마켓은 계속 받는다.
 */

/** 팝오버가 열려 있는 동안의 목록 주기 */
export const LIST_REFRESH_OPEN_MS = 30_000;
/** 닫혀 있을 때 — 실시간 소켓이 값을 이어 주므로 목록은 드물게만 받는다 */
export const LIST_REFRESH_IDLE_MS = 10 * 60_000;

export type PolymarketFeed = {
  payload: PolymarketListPayload | null;
  /** 실시간 값이 얹힌 목록 — 칩과 팝오버가 같이 쓰는 유일한 배열 */
  markets: PolymarketMarket[];
  /** 대표 마켓 (markets 안의 같은 객체) */
  headline: PolymarketMarket | null;
  loading: boolean;
  listError: string | null;
  live: PolymarketBatchLive;
  /** 목록이 캐시/스테일이거나 폴링 값이 스테일이면 true — 화면에 지연 배지 */
  stale: boolean;
  /** 목록을 실제로 받아 둔 시각(응답의 fetchedAt) */
  fetchedAt: string | null;
  /** 목록 한 줄의 미니 그래프 값 — 서버가 되짚은 기준선 + 실시간 꼬리 */
  sparkFor: (tokenId: string) => number[];
};

export function usePolymarketMarketsFeed({
  active,
  focusTokenId = null,
  alertWatch = false,
}: {
  /** 팝오버가 화면에 떠 있는가 */
  active: boolean;
  /** 보고서 창으로 크게 본 마켓 — 팝오버가 닫혀 있어도 이 토큰은 계속 받는다 */
  focusTokenId?: string | null;
  /** 급변 알림용 감시 — 화면이 보이는 동안 목록 전체를 받아 둔다 */
  alertWatch?: boolean;
}): PolymarketFeed {
  const [payload, setPayload] = useState<PolymarketListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const anchors = useRef(new Map<string, number>());
  const series = useRef(new Map<string, SparkSeries>());

  const pull = useCallback(async () => {
    try {
      // 실시간 구독 폴러(usePolymarketBatchLive)와 같은 주소 — 10초 안의 같은 요청은 공유 캐시에서 쓴다
      const json = await fetchClientJson<PolymarketListPayload>("/api/polymarket?limit=20", { ttlMs: 10_000 });
      if (!json) throw new Error("list_unavailable");
      setPayload(json);
      setListError(json.ok ? null : (json.error ?? "list_unavailable"));
    } catch {
      setListError("network");
    } finally {
      setLoading(false);
    }
  }, []);

  // 목록은 팝오버가 열려 있는 동안 30초마다, 닫혀 있으면 10분마다 받는다.
  useEffect(() => {
    void pull();
    const timer = window.setInterval(() => void pull(), active ? LIST_REFRESH_OPEN_MS : LIST_REFRESH_IDLE_MS);
    return () => window.clearInterval(timer);
  }, [pull, active]);

  const base = useMemo(() => payload?.markets ?? [], [payload]);
  const headlineBase = useMemo(() => pickHeadlineMarket(base), [base]);

  // 팝오버가 열려 있으면 20건 전체를, 닫혀 있으면 대표 마켓(+보고서 창의 마켓)만 구독한다.
  // 급변 알림은 목록 전체를 봐야 하므로 화면이 보이는 동안 그 범위를 넓힌다.
  const pageVisible = usePageVisible();
  const tokenIds = useMemo(() => {
    if (active || (alertWatch && pageVisible)) return base.map((market) => market.tokenId);
    const ids: string[] = [];
    if (headlineBase) ids.push(headlineBase.tokenId);
    if (focusTokenId && !ids.includes(focusTokenId)) ids.push(focusTokenId);
    return ids;
  }, [active, alertWatch, pageVisible, base, headlineBase, focusTokenId]);

  const live = usePolymarketBatchLive(tokenIds, tokenIds.length > 0);

  const markets = useMemo(() => {
    // 캐시·스테일 폴링 값은 기준선(anchor)·차트 꼬리에 쓰지 않는다 — 차트 끝점이 과거 값으로 튀지 않게
    for (const [tokenId, entry] of live.prices) {
      if (entry.stale) continue;
      if (!anchors.current.has(tokenId)) anchors.current.set(tokenId, entry.price);
    }
    const merged = mergeMarketsLive(base, live.prices, anchors.current);

    // 미니 그래프 기준선은 목록을 처음 받을 때 한 번만 깐다 — 새로 받을 때마다
    // 갈아 끼우면 이어 붙인 꼬리가 끊긴다.
    for (const market of base) {
      if (series.current.has(market.tokenId)) continue;
      series.current.set(market.tokenId, seedSparkSeries(market.spark));
    }
    for (const [tokenId, entry] of live.prices) {
      if (entry.stale) continue;
      const current = series.current.get(tokenId);
      if (!current) continue;
      const next = appendSparkTail(current, entry.price, entry.at * 1000);
      if (next !== current) series.current.set(tokenId, next);
    }
    return merged;
  }, [base, live.prices]);

  const headline = useMemo(() => pickHeadlineMarket(markets), [markets]);
  const sparkFor = useCallback((tokenId: string) => series.current.get(tokenId)?.points ?? [], []);
  const stale = useMemo(() => {
    if (payload?.source === "stale" || payload?.source === "error") return true;
    if (live.status !== "polling") return false;
    for (const entry of live.prices.values()) {
      if (entry.stale) return true;
    }
    return false;
  }, [payload, live.status, live.prices]);

  return {
    payload,
    markets,
    headline,
    loading,
    listError,
    live,
    stale,
    fetchedAt: payload?.fetchedAt ?? null,
    sparkFor,
  };
}
