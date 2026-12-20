"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pushFlashAlert } from "@/lib/flashAlert";
import type { FlashCause } from "@/lib/flashBanner";
import { validSparkline } from "@/lib/breakingMarketLink";
import { playSpikeChime, primeSpikeAudio } from "@/lib/polymarket/spikeSound";
import {
  createSpikeBook,
  observeSpikeBook,
  type SpikeMove,
} from "@/lib/polymarket/spikeWatch";
import { SPIKE_RULE_DEFAULT, spikeRuleAllows, type SpikeRule } from "@/lib/polymarket/spikePrefs";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { marketFollowupEntry } from "@/lib/retroactiveFollowup";
import { trackRetroSignal } from "@/lib/retroactiveFollowupStore";
import {
  SPIKE_BASELINE_WINDOW_MS,
  computeSpikeMoveBaseline,
} from "@/lib/polymarket/spikeBaseline";
import type { SignalBaseline } from "@/lib/signalBaseline";
import { surgeWatchPrices } from "@/lib/predictionMarketLiquidity";

/**
 * 예측 시장 급등·급락 알림 — 목록의 실시간 값 전체를 지켜본다.
 *
 * 값이 들어올 때마다 마켓별로 창(5분) 안에서 3%p 넘게 움직였는지 보고, 움직였으면
 * 소리와 함께 카드를 띄운다. 카드는 10초 뒤 스스로 사라지고, 마우스를 올려 두면
 * 그동안은 남아 있다.
 *
 * 화면이 가려져 있는 동안에는 아무것도 세지 않는다. 돌아왔을 때 "그동안 8% 올랐다"는
 * 카드가 뜨면 이미 지나간 일로 놀라게 할 뿐이다.
 *
 * 한 번에 여러 마켓이 울리면 카드는 세 장까지, 소리는 한 번만 낸다.
 * 화면 가장자리 번짝임도 한 번만 — 가장 크게 움직인 하나의 방향과 색을 쓴다.
 * (여러 마켓을 위해 테두리를 세 번 타오르게 하면 무엇이 중요한지가 사라진다)
 */

/** 카드가 스스로 사라지기까지 */
export const SPIKE_CARD_MS = 10_000;
/** 마우스를 올린 채 두면 이만큼 더 머문다 */
export const SPIKE_CARD_HOLD_MS = 4_000;
/** 화면에 겹쳐 두는 카드 수 */
export const SPIKE_CARD_MAX = 3;
/** 급변 평시 배수용 24시간 가격 시계열 캐시 — 같은 마켓이 다시 튀면 재사용 */
const SPIKE_HISTORY_TTL_MS = 3 * 60_000;
const spikeHistoryCache = new Map<string, { at: number; points: unknown[] }>();

async function loadSpikeHistoryPoints(tokenId: string): Promise<unknown[] | null> {
  if (!tokenId) return null;
  const hit = spikeHistoryCache.get(tokenId);
  if (hit && Date.now() - hit.at < SPIKE_HISTORY_TTL_MS) return hit.points;
  try {
    const res = await fetch(
      `/api/polymarket/history?tokenId=${encodeURIComponent(tokenId)}&interval=1d&pins=0`,
      { cache: "no-store", signal: AbortSignal.timeout(8_000) },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { points?: unknown };
    if (!Array.isArray(json?.points)) return null;
    spikeHistoryCache.set(tokenId, { at: Date.now(), points: json.points });
    return json.points;
  } catch {
    return null;
  }
}

export type PolymarketSpikeAlert = {
  key: string;
  market: PolymarketMarket;
  move: SpikeMove;
  shownAt: number;
  /**
   * 같은 사안을 다룬 가장 최근 속보 — 없으면 null.
   * 「왜 튀었나」를 카드가 직접 말할 수 있게, 마켓과 걸린 기사 제목을 미리 찾아 둔다
   * (`flashBanner.bestBannerCause`). 원인이 아니라 «연관 속보»다 — 카드도 그렇게 쓴다.
   */
  cause: FlashCause | null;
  /**
   * 평시 대비 배수 — 24시간 가격 시계열의 5분 변화 표본과 이번 급변 폭을 비교한다.
   * 아직 확인 중이면 undefined, 시계열을 못 받았으면 null(숫자를 지어내지 않는다).
   */
  baseline?: SignalBaseline | null;
};

export type PolymarketSpikeAlerts = {
  alerts: PolymarketSpikeAlert[];
  dismiss: (key: string) => void;
  dismissAll: () => void;
  /** 마우스를 올리거나 포커스를 두는 동안 만료를 멈춘다 */
  hold: (key: string) => void;
  release: (key: string) => void;
};

export function usePolymarketSpikeAlerts({
  markets,
  prices,
  enabled = true,
  autoOpen = false,
  onAutoOpen,
  rule = SPIKE_RULE_DEFAULT,
  causeFor,
  sparkFor,
}: {
  markets: readonly PolymarketMarket[];
  prices: ReadonlyMap<string, { price: number; stale?: boolean }>;
  /** 지켜볼지 — 가려진 화면에서는 부르는 쪽이 false로 내려도 된다 */
  enabled?: boolean;
  /** 다른 창이 떠 있지 않을 때 그래프 창까지 바로 연다 */
  autoOpen?: boolean;
  onAutoOpen?: (marketId: string) => void;
  /** 사용자가 고른 알림 규칙 — 기본은 3%p, 양방향 */
  rule?: SpikeRule;
  /**
   * 이 마켓과 걸린 가장 최근 속보 — 있으면 카드가 «왜» 줄에 기사 제목을 적는다.
   * 없으면 카드는 지금처럼 근거 API를 조회해 원인을 적는다.
   */
  causeFor?: (market: PolymarketMarket) => FlashCause | null;
  /**
   * 마켓 목록의 미니 그래프 점 — 서버가 되짚은 기준선에 실시간 꼬리를 이어 붙인 값.
   * 급변 알림에 실어 두면 Flash 배너가 같은 추이를 그대로 그린다(추가 요청 없음).
   */
  sparkFor?: (tokenId: string) => readonly number[] | null | undefined;
}): PolymarketSpikeAlerts {
  const [alerts, setAlerts] = useState<PolymarketSpikeAlert[]>([]);
  const bookRef = useRef(createSpikeBook());
  const timersRef = useRef(new Map<string, number>());
  const visibleRef = useRef(true);

  const marketByToken = useMemo(() => {
    const map = new Map<string, PolymarketMarket>();
    for (const market of markets) map.set(market.tokenId, market);
    return map;
  }, [markets]);
  const marketByTokenRef = useRef(marketByToken);
  marketByTokenRef.current = marketByToken;
  const ruleRef = useRef(rule);
  ruleRef.current = rule;
  const autoOpenRef = useRef(autoOpen);
  autoOpenRef.current = autoOpen;
  const onAutoOpenRef = useRef(onAutoOpen);
  onAutoOpenRef.current = onAutoOpen;
  const causeForRef = useRef(causeFor);
  causeForRef.current = causeFor;
  const sparkForRef = useRef(sparkFor);
  sparkForRef.current = sparkFor;

  const clearTimer = useCallback((key: string) => {
    const timer = timersRef.current.get(key);
    if (timer != null) {
      window.clearTimeout(timer);
      timersRef.current.delete(key);
    }
  }, []);

  const dismiss = useCallback(
    (key: string) => {
      clearTimer(key);
      setAlerts((list) => list.filter((alert) => alert.key !== key));
    },
    [clearTimer],
  );

  const dismissAll = useCallback(() => {
    for (const timer of timersRef.current.values()) window.clearTimeout(timer);
    timersRef.current.clear();
    setAlerts([]);
  }, []);

  const armTimer = useCallback(
    (key: string, ms: number) => {
      clearTimer(key);
      timersRef.current.set(
        key,
        window.setTimeout(() => {
          timersRef.current.delete(key);
          setAlerts((list) => list.filter((alert) => alert.key !== key));
        }, ms),
      );
    },
    [clearTimer],
  );

  const hold = useCallback(
    (key: string) => {
      clearTimer(key);
    },
    [clearTimer],
  );

  const release = useCallback(
    (key: string) => {
      armTimer(key, SPIKE_CARD_HOLD_MS);
    },
    [armTimer],
  );

  // 첫 제스처에서 오디오를 깨워 둔다 — 그 뒤 알림은 잠금에 걸리지 않는다
  useEffect(() => {
    const wake = () => primeSpikeAudio();
    window.addEventListener("pointerdown", wake, { once: true, passive: true });
    window.addEventListener("keydown", wake, { once: true });
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);

  // 화면이 가려지면 감시를 접는다. 돌아오면 첫 값부터 다시 기준을 잡는다(5초 안정화).
  useEffect(() => {
    const onVisibility = () => {
      visibleRef.current = !document.hidden;
      if (document.hidden) bookRef.current.clear();
    };
    visibleRef.current = !document.hidden;
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // 언마운트되면 남은 타이머를 정리한다
  useEffect(
    () => () => {
      for (const timer of timersRef.current.values()) window.clearTimeout(timer);
      timersRef.current.clear();
    },
    [],
  );

  /** 마지막으로 센 값 묶음 — 250ms마다 같은 값으로 다시 세지 않는다 */
  const lastPriceKeyRef = useRef("");

  useEffect(() => {
    if (!enabled || !visibleRef.current) return;
    // 캐시·스테일 폴링 값과 유동성이 얇은(또는 확인 불가한) 마켓은 급변으로 보지 않는다.
    // 얇은 호가에서 몇 건의 체결로 튀는 ±15%p는 허수 신호다.
    const numeric = surgeWatchPrices(prices, marketByTokenRef.current);
    if (numeric.size === 0) {
      // 구독이 끊겨 값이 비면 다음 값부터 새로 센다
      lastPriceKeyRef.current = "";
      return;
    }
    let priceKey = "";
    for (const [tokenId, price] of numeric) priceKey += `${tokenId}:${price};`;
    if (priceKey === lastPriceKeyRef.current) return;
    lastPriceKeyRef.current = priceKey;

    const now = Date.now();
    const moves = observeSpikeBook(bookRef.current, numeric, now, {
      threshold: ruleRef.current.thresholdPp / 100,
    }).filter(
      (move) => marketByTokenRef.current.has(move.tokenId) && spikeRuleAllows(ruleRef.current, move.direction),
    );
    if (moves.length === 0) return;

    const fresh: PolymarketSpikeAlert[] = [];
    for (const move of moves) {
      const market = marketByTokenRef.current.get(move.tokenId);
      if (!market) continue;
      const cause = causeForRef.current?.(market) ?? null;
      fresh.push({
        key: `${market.id}:${move.at}`,
        market,
        move,
        shownAt: now,
        cause,
        baseline: undefined,
      });
      // 급변 순간 연관 속보가 없었으면 «원인 미상 선행신호»로 대기열에 담아 둔다.
      // 나중에 같은 사안의 속보가 뜨면 두 기록을 나란히 묶어 한 번만 다시 알린다.
      if (cause == null && typeof window !== "undefined") {
        trackRetroSignal(
          marketFollowupEntry({
            market: {
              id: market.id,
              question: market.question,
              eventTitle: market.eventTitle,
              tags: market.tags,
              url: market.url,
              focus: market.focus,
            },
            direction: move.direction,
            delta: move.delta,
            at: move.at,
            provider: "Polymarket",
          }),
          now,
        );
      }
      playSpikeChime(move.direction, {
        urgent: Math.abs(move.delta) >= (ruleRef.current.thresholdPp / 100) * 2,
      });
    }

    setAlerts((list) => {
      const byMarket = new Map(list.map((alert) => [alert.market.id, alert]));
      for (const alert of fresh) byMarket.set(alert.market.id, alert);
      return Array.from(byMarket.values())
        .sort((a, b) => b.shownAt - a.shownAt)
        .slice(0, SPIKE_CARD_MAX);
    });
    for (const alert of fresh) armTimer(alert.key, SPIKE_CARD_MS);

    // 평시 대비 배수 — 카드를 띄운 뒤에 그 마켓의 24시간 시계열을 읽어(무료) 칩을 채운다.
    // 못 받으면 null로 두고 숫자를 지어내지 않는다.
    for (const alert of fresh) {
      const key = alert.key;
      const tokenId = alert.market.tokenId;
      const windowMs = alert.move.windowMs > 0 ? alert.move.windowMs : SPIKE_BASELINE_WINDOW_MS;
      void loadSpikeHistoryPoints(tokenId).then((points) => {
        const baseline: SignalBaseline | null =
          points == null ? null : computeSpikeMoveBaseline(points, alert.move.delta, { windowMs });
        setAlerts((list) => list.map((a) => (a.key === key ? { ...a, baseline } : a)));
      });
    }

    // 바로 열어 달라는 설정이면 가장 크게 움직인 하나만 연다.
    // 이미 다른 창이 떠 있으면 방해하지 않고 카드만 남긴다.
    if (autoOpenRef.current && onAutoOpenRef.current) {
      const canOpen =
        typeof document !== "undefined" && document.querySelector('[aria-modal="true"]') == null;
      if (canOpen) {
        const top = [...fresh].sort((a, b) => Math.abs(b.move.delta) - Math.abs(a.move.delta))[0];
        if (top) {
          onAutoOpenRef.current(top.market.id);
          // 창이 열렸으면 카드는 내린다 — 창 위에 겹쳐 뜨면 읽던 내용을 가린다
          for (const timer of timersRef.current.values()) window.clearTimeout(timer);
          timersRef.current.clear();
          setAlerts([]);
          return;
        }
      }
    }

    // 화면 가장자리 번짝 — 카드가 남아 있는 경우에만. 창이 스스로 열렸으면 그 창이 이미 답이다.
    const loudest = [...fresh].sort((a, b) => Math.abs(b.move.delta) - Math.abs(a.move.delta))[0];
    if (loudest) {
      const sparkline =
        validSparkline(sparkForRef.current?.(loudest.market.tokenId)) ??
        validSparkline(loudest.market.spark);
      pushFlashAlert(
        {
          kind: loudest.move.direction === "spike" ? "surge" : "drop",
          title: loudest.market.question,
          source: null,
          ...(sparkline ? { sparkline } : {}),
        },
        now,
      );
    }
    // 값 묶음이 그대로면 위에서 걸러진다
  }, [prices, enabled, armTimer]);

  return { alerts, dismiss, dismissAll, hold, release };
}
