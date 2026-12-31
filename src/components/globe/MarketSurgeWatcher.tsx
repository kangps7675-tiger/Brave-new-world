"use client";

import { useEffect, useRef } from "react";
import { pushFlashAlert } from "@/lib/flashAlert";
import type { CommodityOverlayPayload } from "@/lib/commodityPolymarketOverlay";
import { qualifyingEnergyEvidence, type EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import { loadStockTickers } from "@/lib/stockTickersClient";
import {
  buildMarketSurgeInput,
  loadMarketSurgeShown,
  saveMarketSurgeShown,
  selectMarketSurgeCandidate,
} from "@/lib/marketSurgeAlert";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 실물 시장 급변 감시자 — `/api/stock-tickers`를 주기적으로 보고
 * WTI·브렌트·금·달러 인덱스·미 10년물이 전일 대비 ±2%를 넘으면 보라색 상단 경보를 세운다.
 *
 * 한 번에 가장 크게 움직인 후보 하나만 올린다. 같은 날 같은 방향은 localStorage로 기억해
 * 새로고침해도 되풀이하지 않는다. 연결된 Polymarket 질문·확률은 `/api/commodity-overlay`에서
 * 받아 배너의 시장 줄에 붙는다(못 받으면 시장 줄 없이 선다 — 값을 지어내지 않는다).
 *
 * 에너지 심볼(WTI·브렌트)의 단순 가격 급변은 Flash로 튀지 않는다. `news`로 넘어온 최근 속보 가운데
 * 확인된 트리거 속보(공격·사보타주·공급 컷 등)가 있을 때만 후보로 올린다.
 */

const REFRESH_MS = 120_000;

export function MarketSurgeWatcher({
  enabled = true,
  news,
}: {
  enabled?: boolean;
  /** 최근 속보 목록 — 에너지 심볼 Flash의 «동반 트리거 속보» 후보 */
  news?: readonly EnergyFlashNewsItem[] | null;
}) {
  const newsRef = useRef<readonly EnergyFlashNewsItem[] | null>(news ?? null);
  newsRef.current = news ?? null;
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const shown = new Set<string>(loadMarketSurgeShown());

    const pull = async () => {
      try {
        const snapshot = await loadStockTickers();
        if (!alive) return;
        const nowMs = Date.now();
        const candidate = selectMarketSurgeCandidate(snapshot.tickers, shown, nowMs, {
          allowEnergy: qualifyingEnergyEvidence(newsRef.current, nowMs).length > 0,
        });
        if (!candidate) return;

        let linked: { question: string | null; probability: number | null; url: string | null; asOf: string | null } | null = null;
        try {
          const res = await fetch(
            `/api/commodity-overlay?symbol=${encodeURIComponent(candidate.symbol)}`,
            { cache: "no-store" },
          );
          if (res.ok) {
            const payload = (await res.json()) as CommodityOverlayPayload;
            // 경보의 "연결 마켓 확률"은 실시간 원계열의 마지막 점과 그 시각을 그대로 쓴다.
            // 정렬 마지막 점은 주말·휴장에 금요일 값일 수 있어 "지금 확률"로 붙이지 않는다.
            const lastPolyPoint = payload.polymarket?.points[payload.polymarket.points.length - 1];
            const livePoly = payload.latest?.polymarket ??
              (lastPolyPoint
                ? { probability: lastPolyPoint.v, at: new Date(lastPolyPoint.t * 1000).toISOString() }
                : null);
            linked = {
              question: payload.polymarket?.question ?? null,
              probability: livePoly?.probability ?? null,
              url: payload.polymarket?.url ?? null,
              asOf: livePoly?.at ?? null,
            };
          }
        } catch {
          // 연결 마켓은 덤이다 — 못 받아도 급변 경보 자체는 세운다
        }
        if (!alive) return;

        const pushed = pushFlashAlert(
          buildMarketSurgeInput(candidate, linked, {
            evidence: qualifyingEnergyEvidence(newsRef.current, Date.now()),
          }),
          Date.now(),
        );
        if (pushed) {
          shown.add(candidate.key);
          saveMarketSurgeShown([...shown]);
        }
      } catch {
        // 시세를 못 받으면 이번 차례는 건너뛴다 — 없는 움직임을 만들지 않는다
      }
    };

    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);

  return null;
}
