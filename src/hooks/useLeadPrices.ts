"use client";

import { useEffect, useMemo, useState } from "react";
import type { PolymarketHistoryPayload, PolymarketHistoryPoint } from "@/lib/polymarket/types";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 잠잠한 사안 줄의 시점 읽기용 가격 이력.
 *
 * 마켓마다 하루치 분 단위 점을 `/api/polymarket/history?interval=1d&pins=0`에서 받는다.
 * 줄은 최대 2건이라 요청도 그만큼이다. 값은 마켓 id별로 들고, 받는 중이면 undefined,
 * 못 받았으면 null이다. 새로 받는 주기는 5분이며 서버도 같은 응답을 3분 캐시한다.
 */

const REFRESH_MS = 5 * 60_000;

export type LeadPriceTarget = { marketId: string; tokenId: string };

export type LeadPrices = Record<string, PolymarketHistoryPoint[] | null | undefined>;

async function loadPoints(tokenId: string, signal: AbortSignal): Promise<PolymarketHistoryPoint[] | null> {
  try {
    const res = await fetch(`/api/polymarket/history?tokenId=${encodeURIComponent(tokenId)}&interval=1d&pins=0`, {
      signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<PolymarketHistoryPayload>;
    if (!json.ok || !Array.isArray(json.points) || json.points.length === 0) return null;
    return json.points;
  } catch {
    return null;
  }
}

export function useLeadPrices(targets: readonly LeadPriceTarget[]): LeadPrices {
  const [prices, setPrices] = useState<LeadPrices>({});
  // 줄이 바뀔 때만 다시 받도록 마켓·토큰 조합을 문자열 하나로 묶는다
  const key = useMemo(() => targets.map((t) => `${t.marketId}|${t.tokenId}`).join(","), [targets]);

  useEffect(() => {
    if (!key) return;
    const wanted = key.split(",").map((pair) => {
      const [marketId = "", tokenId = ""] = pair.split("|");
      return { marketId, tokenId };
    });
    const controller = new AbortController();
    const pull = () => {
      for (const { marketId, tokenId } of wanted) {
        if (!tokenId) continue;
        void loadPoints(tokenId, controller.signal).then((points) => {
          if (controller.signal.aborted) return;
          setPrices((prev) => ({ ...prev, [marketId]: points }));
        });
      }
    };
    pull();
    const stop = visibleInterval(pull, REFRESH_MS);
    return () => {
      controller.abort();
      stop();
    };
  }, [key]);

  return prices;
}
