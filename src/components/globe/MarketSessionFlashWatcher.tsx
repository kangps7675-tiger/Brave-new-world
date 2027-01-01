"use client";

import { useEffect, useRef } from "react";
import { isFlashAlertBootHold } from "@/lib/flashAlert";
import { isLandingCurtainActive } from "@/lib/landingCurtainState";
import {
  MARKET_SESSION_CHECK_MS,
  detectDueMarketSessionEvents,
  loadMarketSessionMemory,
  rememberMarketSession,
  saveMarketSessionMemory,
} from "@/lib/marketSessionAlert";
import { deliverMarketSessionEvent, isMobileMarketSessionClient } from "@/lib/marketSessionDelivery";
import { readPushLang } from "@/lib/pushClient";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 글로벌 주요 증시 장 시작·마감 감시자.
 *
 * 10초마다 시장 현지 시간을 확인해 개장·마감 직후 5분 창에 든 이벤트를 찾는다.
 * 한 바퀴에 하나만 내보낸다 — 같은 시각에 여러 시장이 열려도(예: 한국·일본 09:00)
 * 배너·소리가 겹치지 않고 다음 바퀴에 이어서 선다. 전달은 `deliverMarketSessionEvent`가
 * 클라이언트에 맞춰 가른다(데스크톱 황금 Flash / 모바일 푸시·기록).
 *
 * 발동한 이벤트는 시장 현지 날짜 기준으로 `localStorage`에 남겨 하루 한 번만 울린다.
 * 랜딩 막·부팅 로딩 중에는 미룬다(그때는 기록하지 않으므로 5분 창 안에서 다시 잡힌다).
 */
export function MarketSessionFlashWatcher({ enabled = true }: { enabled?: boolean }) {
  const busyRef = useRef(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;

    const tick = async () => {
      if (!alive || busyRef.current) return;
      const mobile = isMobileMarketSessionClient();
      if (isLandingCurtainActive()) return;
      // 모바일 Flash 경보 차단은 부팅 hold에도 들어간다 — 모바일은 그 문을 쓰지 않고 푸시·기록으로 간다
      if (!mobile && isFlashAlertBootHold()) return;

      const now = Date.now();
      const memory = loadMarketSessionMemory(now);
      const due = detectDueMarketSessionEvents(
        now,
        memory.map((entry) => entry.key),
      );
      const event = due[0];
      if (!event) return;

      busyRef.current = true;
      try {
        const result = await deliverMarketSessionEvent(event, { lang: readPushLang(), now });
        if (!alive || !result.delivered) return;
        const next = rememberMarketSession(memory, event, now);
        saveMarketSessionMemory(next, now);
      } finally {
        busyRef.current = false;
      }
    };

    void tick();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void tick(), MARKET_SESSION_CHECK_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);

  return null;
}
