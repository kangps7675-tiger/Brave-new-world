"use client";

import { useEffect, useState } from "react";

/**
 * 첫 화면이 그려진 뒤 한숨 돌리고 켜는 자리 — 무거운 감시자·보조 위젯을 첫 페인트에서 떼어 낸다.
 *
 * 첫 화면에는 지구본·속보·시장 카드가 먼저 서야 한다. 그런데 매크로·실물 시장·전력/BGP·공시
 * 처럼 "새로 생긴 변화만 알려 주는" 감시자와 보조 차트까지 마운트와 동시에 각자 요청을
 * 쏘면, 첫 3초에 50개 넘는 API 요청이 겹쳐 지구본과 속보가 늦게 뜬다(2026-12-19 "여전히
 * 로드가 심하다").
 *
 * 그래서 `delayMs` 뒤에 브라우저가 한가할 때(`requestIdleCallback`, 없으면 타이머) 켠다.
 * 감시자 입장에서는 기준선을 잡는 시점이 조금 밀릴 뿐 — 그 뒤에 생기는 변화는 그대로 잡는다.
 */
export function useDeferredMount(options?: { delayMs?: number; timeoutMs?: number }): boolean {
  const delayMs = options?.delayMs ?? 1_500;
  const timeoutMs = options?.timeoutMs ?? 4_000;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (ready) return undefined;
    let cancelled = false;
    let idleId: number | null = null;
    let timerId: number | null = null;

    const armIdle = () => {
      if (cancelled) return;
      const g = globalThis as typeof globalThis & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof g.requestIdleCallback === "function") {
        idleId = g.requestIdleCallback(() => {
          if (!cancelled) setReady(true);
        }, { timeout: timeoutMs });
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled) setReady(true);
        }, 250);
      }
    };

    const delayId = window.setTimeout(armIdle, delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(delayId);
      if (timerId != null) window.clearTimeout(timerId);
      if (idleId != null) {
        const g = globalThis as typeof globalThis & { cancelIdleCallback?: (id: number) => void };
        g.cancelIdleCallback?.(idleId);
      }
    };
  }, [ready, delayMs, timeoutMs]);

  return ready;
}
