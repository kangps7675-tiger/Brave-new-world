"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { isEntrySoundGraceActive } from "@/lib/entrySoundGrace";
import { readSoundEnabled } from "@/lib/soundPrefs";
import {
  CV_MARKET_BELL_PREF_EVENT,
  MARKET_BELL_CHECK_MS,
  MARKET_BELL_PREF_KEY,
  MARKET_BELL_TOAST_MS,
  loadMarketBellMemory,
  prefersReducedMotion,
  readMarketBellEnabled,
  rememberMarketBell,
  runMarketBellTick,
  saveMarketBellMemory,
  stopMarketBell,
  writeMarketBellEnabled,
  type MarketBellEvent,
} from "@/lib/marketBell";

/**
 * 장 시작·마감 벨 감시 — PC 데스크톱 전용, 모바일 차단.
 *
 *  - 10초마다 `runMarketBellTick`으로 정각 ±60초 창을 살핀다. 잡힌 이벤트는 저장소에 기억해
 *    같은 날 같은 이벤트를 두 번 울리지 않는다.
 *  - 방송 재생 중(`liveTvActive === true`)이면 소리 없이 토스트만 띄운다.
 *  - 벨이 울리는 중에 방송이 켜지면(`liveTvActive`가 true로 바뀌는 순간) 즉시 `stopMarketBell()`로
 *    그 자리에서 끊는다.
 *  - 모바일(compact · 모바일 UA · 좁은 화면)에서는 감시도 UI도 돌지 않는다.
 */

export type MarketBellController = {
  /** 벨 토글 선호 — localStorage 기억, 기본 ON */
  enabled: boolean;
  /** 지금 떠 있는 짧은 토스트 배지(없으면 빈 배열) */
  toastEvents: readonly MarketBellEvent[];
  toggle: () => void;
  dismissToast: () => void;
};

const NO_TOAST: readonly MarketBellEvent[] = [];

export function useMarketBell({
  compact,
  hidden = false,
  liveTvActive,
}: {
  /** 좁은 화면(간이 뷰) — 모바일이면 감시·UI·소리 모두 차단 */
  compact: boolean;
  /** 랜딩·시장 큰 창 등에 가려졌는가 */
  hidden?: boolean;
  /** 유튜브 방송이 재생 중인가 — 켜져 있으면 벨은 토스트만, 켜지는 순간 울리던 벨을 끊는다 */
  liveTvActive: boolean;
}): MarketBellController {
  const [enabled, setEnabled] = useState(true);
  const [toastEvents, setToastEvents] = useState<readonly MarketBellEvent[]>(NO_TOAST);
  const [mobileBlocked, setMobileBlocked] = useState(false);
  const [deviceReady, setDeviceReady] = useState(false);
  const enabledRef = useRef(true);
  const liveTvActiveRef = useRef(liveTvActive);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** 하이드레이션 뒤 한 번: 벨 선호(기본 ON)를 읽고 이 기기가 모바일 소리 차단 기기인지 확인한다 */
  useEffect(() => {
    const stored = readMarketBellEnabled();
    enabledRef.current = stored;
    setEnabled(stored);
    setMobileBlocked(isMobileAudioBlocked());
    setDeviceReady(true);
  }, []);

  /**
   * 상단 「알림음」 알약이 장 벨 선호를 함께 끄고 켠다(`writeMarketBellEnabled` → 이 이벤트).
   * 다른 탭에서 바뀐 값도 storage 이벤트로 따라간다. 꺼지면 울리고 있는 벨을 바로 끊는다.
   */
  useEffect(() => {
    const sync = () => {
      const next = readMarketBellEnabled();
      enabledRef.current = next;
      setEnabled(next);
      if (!next) stopMarketBell();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== MARKET_BELL_PREF_KEY) return;
      sync();
    };
    window.addEventListener(CV_MARKET_BELL_PREF_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CV_MARKET_BELL_PREF_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  /**
   * 방송이 켜지는 순간 — 울리고 있는 벨을 그 자리에서 끊는다(충돌 규칙 ②).
   * 방송이 켜져 있는 동안에는 `liveTvActiveRef`가 true라 정각이 와도 소리를 내지 않는다.
   */
  useEffect(() => {
    liveTvActiveRef.current = liveTvActive;
    if (liveTvActive) stopMarketBell();
  }, [liveTvActive]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current != null) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastEvents(NO_TOAST);
  }, []);

  const showToast = useCallback((events: readonly MarketBellEvent[]) => {
    setToastEvents(events);
    if (toastTimerRef.current != null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastEvents(NO_TOAST);
      toastTimerRef.current = null;
    }, MARKET_BELL_TOAST_MS);
  }, []);

  /** 감시 — PC 데스크톱이고 가려지지 않았을 때만 돈다 */
  useEffect(() => {
    if (!deviceReady) return undefined;
    if (compact || mobileBlocked || hidden) return undefined;

    const check = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const blockedNow = isMobileAudioBlocked();
      if (blockedNow) {
        setMobileBlocked(true);
        stopMarketBell();
        return;
      }
      const nowMs = Date.now();
      const memory = loadMarketBellMemory(nowMs);
      const result = runMarketBellTick({
        nowMs,
        fired: memory.map((entry) => entry.key),
        liveTvActive: liveTvActiveRef.current,
        // 장 벨도 전체 소리 선호를 따른다 — 상단 「알림음 OFF」 하나로 Flash와 함께 침묵
        bellEnabled: enabledRef.current && readSoundEnabled(),
        mobileBlocked: blockedNow,
        reducedMotion: prefersReducedMotion(),
        // 첫 진입 30초 유예 — 소리 없이 토스트만. 이벤트는 handled에 들어와 발동 기록에 남는다(몰아 울림 방지)
        soundGraceActive: isEntrySoundGraceActive(nowMs),
      });
      if (result.handled.length === 0) return;

      let nextMemory = memory;
      for (const { event } of result.handled) nextMemory = rememberMarketBell(nextMemory, event, nowMs);
      saveMarketBellMemory(nextMemory, nowMs);
      if (result.toastEvents.length > 0) showToast(result.toastEvents);
    };

    check();
    const timer = window.setInterval(check, MARKET_BELL_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [deviceReady, compact, mobileBlocked, hidden, showToast]);

  /** 모바일로 바뀜·랜딩 가림이면 토스트를 닫고 울리는 벨도 끊는다 — 모바일은 UI·소리 모두 차단 */
  useEffect(() => {
    if (!compact && !mobileBlocked && !hidden) return;
    if (toastTimerRef.current != null) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastEvents(NO_TOAST);
    stopMarketBell();
  }, [compact, mobileBlocked, hidden]);

  /** 토글 — 끄면 울리던 벨도 바로 끊는다 */
  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      enabledRef.current = next;
      writeMarketBellEnabled(next);
      if (!next) stopMarketBell();
      return next;
    });
  }, []);

  /** 언마운트 시 타이머·벨 정리 */
  useEffect(
    () => () => {
      if (toastTimerRef.current != null) clearTimeout(toastTimerRef.current);
      stopMarketBell();
    },
    [],
  );

  return { enabled, toastEvents, toggle, dismissToast };
}
