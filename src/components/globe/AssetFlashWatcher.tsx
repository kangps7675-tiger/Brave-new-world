"use client";

import { useEffect, useRef } from "react";
import { pushFlashAlert } from "@/lib/flashAlert";
import type { CommodityOverlayPayload } from "@/lib/commodityPolymarketOverlay";
import { commodityOverlayConfig } from "@/lib/commodityPolymarketOverlay";
import { qualifyingEnergyEvidence, type EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import { loadStockTickers } from "@/lib/stockTickersClient";
import {
  buildAssetFlashInput,
  loadAssetFlashMemory,
  saveAssetFlashMemory,
  selectAssetFlashCandidate,
  type AssetFlashMemoryEntry,
} from "@/lib/assetFlashAlert";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 개별 자산 급등락 감시자 — `/api/stock-tickers`(무료 시세)만 본다(추가 유료 API 0원).
 *
 * 원유·가스·금속·반도체(TSMC·엔비디아)·방산주·원/달러·지수 가운데
 *  - 전일 대비 문턱(자산 묶음별 0.6~8%)을 넘거나
 *  - 직전 관측 대비 문턱(0.2~3%)을 넘으면
 * 상단 Flash(market_surge, 보라)로 한 번 세운다. 한 폴링에서 가장 센 후보 하나만 올린다.
 * 같은 날 같은 자산·방향은 localStorage로 기억하고, 같은 자산은 30분 쿨다운을 둔다.
 *
 * 겹침 차트가 있는 다섯 심볼(CL=F·BZ=F·GC=F·DX-Y.NYB·^TNX)은 기존처럼 Polymarket 연결을
 * 덧붙이고, 그 밖의 자산은 자산 상세 카드(차트·선행신호·시차 레이더)로 이어진다.
 *
 * 에너지 자산(원유·가스·정유·OVX — `energy` 클래스)은 단순 가격 급등락만으로 Flash가 뜨지 않는다.
 * `news`로 넘어온 최근 속보 가운데 확인된 트리거 속보(짝·공급 컷 등)가 있을 때만 후보로 올린다.
 */

const REFRESH_MS = 120_000;

export function AssetFlashWatcher({
  enabled = true,
  news,
}: {
  enabled?: boolean;
  /** 최근 속보 목록 — 에너지 자산 Flash의 «동반 트리거 속보» 후보 */
  news?: readonly EnergyFlashNewsItem[] | null;
}) {
  const prevPricesRef = useRef<Record<string, number>>({});
  const newsRef = useRef<readonly EnergyFlashNewsItem[] | null>(news ?? null);
  newsRef.current = news ?? null;

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    let memory: AssetFlashMemoryEntry[] = loadAssetFlashMemory();

    const pull = async () => {
      try {
        const snapshot = await loadStockTickers();
        if (!alive) return;
        const now = Date.now();
        const tickers = snapshot.tickers;
        const prevPrices = prevPricesRef.current;

        // 다음 폴링에서 «직전 관측 대비»를 재기 위해 이번 가격을 남긴다
        const nextPrices: Record<string, number> = { ...prevPrices };
        for (const ticker of tickers) {
          if (typeof ticker.price === "number" && Number.isFinite(ticker.price) && ticker.price > 0) {
            nextPrices[ticker.symbol] = ticker.price;
          }
        }
        prevPricesRef.current = nextPrices;

        const candidate = selectAssetFlashCandidate(tickers, memory, now, prevPrices, {
          allowEnergy: qualifyingEnergyEvidence(newsRef.current, now).length > 0,
        });
        if (!candidate) return;

        let linked: { question: string | null; probability: number | null; url: string | null; asOf: string | null } | null = null;
        if (commodityOverlayConfig(candidate.symbol)) {
          try {
            const res = await fetch(
              `/api/commodity-overlay?symbol=${encodeURIComponent(candidate.symbol)}`,
              { cache: "no-store" },
            );
            if (res.ok) {
              const payload = (await res.json()) as CommodityOverlayPayload;
              // 정렬 마지막 점(금요일 값)이 아니라 실시간 원계열 마지막 점과 시각을 붙인다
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
            // 연결 마켓은 덤이다 — 못 받아도 급등락 경보 자체는 세운다
          }
        }
        if (!alive) return;

        const pushed = pushFlashAlert(
          buildAssetFlashInput(candidate, linked, {
            evidence: qualifyingEnergyEvidence(newsRef.current, now),
          }),
          now,
        );
        if (pushed) {
          memory = [...memory, { key: candidate.key, symbol: candidate.symbol, at: now }];
          saveAssetFlashMemory(memory, now);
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
