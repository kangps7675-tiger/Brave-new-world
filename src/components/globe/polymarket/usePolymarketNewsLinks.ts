"use client";

import { useEffect, useMemo, useState } from "react";
import { visibleInterval } from "@/lib/visibleInterval";
import { flashMatchText } from "@/lib/news/matchText";
import type { StackItem } from "@/lib/incidentStack/build";
import { linkNewsToMarkets, type NewsLinkItem, type NewsMarketLink } from "@/lib/polymarket/newsLinks";
import type { PolymarketListPayload, PolymarketMarket } from "@/lib/polymarket/types";
import { sameContent } from "@/lib/pollingDedupe";

/**
 * 수신함 속보 ↔ 지금 올라와 있는 예측 마켓 연결.
 *
 * 상단 칩(`PolymarketNavChip`)이 이미 같은 목록을 받고 있지만, 그 값은 칩 안에 갇혀 있어
 * 수신함이 읽을 수 없다. 칩의 훅을 위로 올리면 칩·팝오버·자동 열기까지 한꺼번에 손대야 해서
 * 건드리지 않고, 수신함이 목록만 따로 한 번 받아 쓴다(10분에 한 번, 모듈 수준에서 한 벌).
 *
 * 받은 목록으로 붙일 수 있는 것만 붙인다 — 판정은 `lib/polymarket/newsLinks`가 하고,
 * 이 훅은 «언제 다시 받을지»만 정한다.
 */

/** 목록을 다시 받는 주기 — 칩이 닫혀 있을 때의 주기와 같다 */
export const LINKS_REFRESH_MS = 10 * 60_000;

type MarketCache = { at: number; markets: PolymarketMarket[] };

let cache: MarketCache | null = null;
let inflight: Promise<PolymarketMarket[]> | null = null;

/** 같은 목록을 여러 화면이 동시에 불러도 요청은 한 번만 나간다 */
function loadMarkets(): Promise<PolymarketMarket[]> {
  if (cache && Date.now() - cache.at < LINKS_REFRESH_MS) return Promise.resolve(cache.markets);
  if (inflight) return inflight;
  inflight = fetch("/api/polymarket?limit=20")
    .then((res) => res.json() as Promise<PolymarketListPayload>)
    .then((payload) => {
      const markets = Array.isArray(payload?.markets) ? payload.markets : [];
      cache = { at: Date.now(), markets };
      return markets;
    })
    .catch(() => cache?.markets ?? [])
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** 테스트·재시도용 — 받아 둔 목록을 버린다 */
export function resetPolymarketLinksCache(): void {
  cache = null;
  inflight = null;
}

export type PolymarketNewsLinks = {
  /** 속보 id → 연결된 마켓 (붙는 것만 들어 있다) */
  links: Map<string, NewsMarketLink>;
  /** 붙일 대상이 된 마켓 목록 */
  markets: PolymarketMarket[];
  /** 목록을 한 번이라도 받았는지 */
  ready: boolean;
};

export function usePolymarketNewsLinks(
  items: readonly StackItem[],
  { enabled = true }: { enabled?: boolean } = {},
): PolymarketNewsLinks {  const [markets, setMarkets] = useState<PolymarketMarket[]>(() => cache?.markets ?? []);
  const [ready, setReady] = useState<boolean>(() => cache != null);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const pull = () => {
      void loadMarkets().then((next) => {
        if (!alive) return;
        // 같은 목록이면 이전 배열 참조를 유지한다
        setMarkets((prev) => (sameContent(prev, next) ? prev : next));
        setReady((prev) => (prev ? prev : true));
      });
    };
    pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(pull, LINKS_REFRESH_MS, { immediateOnResume: false });
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);

  const linkItems = useMemo<NewsLinkItem[]>(
    () => items.map((item) => ({ id: item.id, at: item.at, text: flashMatchText(item) })),
    [items],
  );

  const links = useMemo(
    () => linkNewsToMarkets(linkItems, markets, Date.now(), { limit: 80 }),
    [linkItems, markets],
  );

  return { links, markets, ready };
}

/**
 * 위쪽 배너가 쓸 마켓 목록 — 수신함이 닫혀 있어도 받아 둔다.
 *
 * 배너는 어느 화면에서도 선다. 속보 하나에 시장 반응을 붙이려면 목록이 있어야 하는데,
 * 수신함이 열려 있을 때만 받으면 배너가 대부분의 시간을 «마켓 없는 속보»로 보낸다.
 * 그래서 목록만 따로 받되, 받아 둔 것은 `usePolymarketNewsLinks`와 같은 캐시를 쓴다
 * (10분에 한 번, 요청은 한 번). 연결 계산은 하지 않는다 — 배너는 속보 한 건씩만 본다.
 */
export function useBannerMarkets({ enabled = true }: { enabled?: boolean } = {}): PolymarketMarket[] {
  const [markets, setMarkets] = useState<PolymarketMarket[]>(() => cache?.markets ?? []);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const pull = () => {
      void loadMarkets().then((next) => {
        if (alive) setMarkets((prev) => (sameContent(prev, next) ? prev : next));
      });
    };
    pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(pull, LINKS_REFRESH_MS, { immediateOnResume: false });
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);

  return markets;
}
