"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  entrySoundGraceRemainingMs,
  getEntrySoundGraceStartedAt,
  isEntrySoundGraceActive,
  startEntrySoundGraceOnce,
  subscribeEntrySoundGrace,
} from "@/lib/entrySoundGrace";

/**
 * 대시보드가 실제로 활성화된(`!hidden && !suspended`) 순간에 첫 진입 30초 유예를 한 번 건다.
 *  - `startEntrySoundGraceOnce`가 앱 첫 진입 한 번만 시작하므로 active가 오르내려도 다시 세지 않는다.
 *  - 모바일은 대시보드 활성 조건(`flashBootHold`)이 이미 막혀 있고, 소리도 `isMobileAudioBlocked()`가 막는다.
 */
export function useEntrySoundGraceTrigger(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    startEntrySoundGraceOnce(Date.now());
  }, [active]);
}

export type EntrySoundGraceState = {
  /** 지금 유예 안인가 */
  active: boolean;
  /** 남은 초 (1~30) — 유예 밖이면 0 */
  remainingSec: number;
};

const IDLE: EntrySoundGraceState = { active: false, remainingSec: 0 };

/** 알림음 버튼이 읽는 유예 상태 — 유예 동안 0.25초마다 남은 초를 다시 센다 */
export function useEntrySoundGraceState(): EntrySoundGraceState {
  const startedAt = useSyncExternalStore(
    subscribeEntrySoundGrace,
    getEntrySoundGraceStartedAt,
    () => null,
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (startedAt == null) return undefined;
    setNowMs(Date.now());
    if (!isEntrySoundGraceActive(Date.now())) return undefined;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (!isEntrySoundGraceActive(t)) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  if (startedAt == null) return IDLE;
  const remainingMs = entrySoundGraceRemainingMs(Math.max(nowMs, startedAt));
  if (remainingMs <= 0) return IDLE;
  return { active: true, remainingSec: Math.max(1, Math.ceil(remainingMs / 1000)) };
}
