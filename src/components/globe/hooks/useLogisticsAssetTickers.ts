"use client";

import { useMemo } from "react";
import { usePageVisible } from "@/hooks/usePageVisible";
import { useStreamChannel } from "@/hooks/useStreamChannel";
import { getStockTickersChannel } from "@/lib/realtime/stockTickersChannel";

const EMPTY_SNAPSHOT: Map<string, number | null> = new Map();

/**
 * 초크포인트 C급(대리지표) 계산용 — 선물·지수 등락률 스냅샷을 심볼→등락률(%) 맵으로 제공.
 *
 * 「극도로 동적인 웹」 ③ — 예전에는 이 훅이 `/api/stock-tickers`를 30초마다 직접
 * 폴링했다. 이제 **중앙 실시간 스트림 버스**의 `stock-tickers` 채널을 구독한다:
 *  · 다른 화면(트레이더 월 등)도 같은 채널을 쓰면 요청은 하나로 합쳐진다(dedupe).
 *  · 숨은 탭에서는 버스가 자동으로 멈추고, 구독자가 0명이면 타이머가 즉시 풀린다.
 *  · 응답이 그대로면 버스가 알리지 않아 이 훅의 값 참조도 그대로다(리렌더 0).
 *  · 워커·버스와 별개로, 레이어가 꺼져 있으면(`enabled=false`) 구독하지 않는다.
 */
export function useLogisticsAssetTickers(enabled: boolean): Map<string, number | null> {
  const visible = usePageVisible();
  const channel = useMemo(() => getStockTickersChannel(), []);
  const snapshot = useStreamChannel(channel, enabled && visible);
  const tickers = snapshot.data?.tickers;

  return useMemo(() => {
    if (!Array.isArray(tickers)) return EMPTY_SNAPSHOT;
    return new Map(tickers.map((t) => [t.symbol, t.changePercent]));
  }, [tickers]);
}
