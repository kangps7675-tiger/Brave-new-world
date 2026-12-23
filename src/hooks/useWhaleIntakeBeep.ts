"use client";

import { useEffect } from "react";
import { visibleInterval } from "@/lib/visibleInterval";
import type { PolymarketWhaleTapePayload } from "@/lib/polymarket/types";
import {
  WHALE_ALERT_MIN_USD,
  createNewIntakeTracker,
  whaleAlertKeys,
} from "@/lib/tacticalIntake";
import { playNewIntakeBeep } from "@/lib/tacticalSounds";
import { useLandingSoundSuspended } from "@/lib/landingSoundGate";

/** 신규 $50K+ 고래 체결 폴링 간격 — tape 라우트 캐시(30초)보다 길게 잡아 서버를 두 번 찌르지 않는다 */
export const WHALE_INTAKE_POLL_MS = 60_000;

/** 첫 화면 부팅이 끝난 뒤에 첫 폴링을 보낸다 — 첫 페인트에 요청을 몰지 않는다 */
export const WHALE_INTAKE_FIRST_DELAY_MS = 2_000;

export const WHALE_INTAKE_URL = `/api/polymarket/tape?min=${WHALE_ALERT_MIN_USD}&limit=20`;

/**
 * 신규 고래($50K+) 최초 포착 비프 — 전체 고래 테이프를 주기적으로 읽는다.
 *
 * 첫 응답은 기준선으로만 쓰고 소리를 내지 않는다(페이지를 열 때 이미 있던 체결로 울리지 않게).
 * 그 뒤 새 체결이 보이면 `playNewIntakeBeep`이 15초 전역 쿨다운 안에서 한 번만 울린다.
 * 음소거 중에는 아예 폴링하지 않는다 — 소리가 꺼져 있으면 테이프를 다시 읽을 이유가 없다.
 */
export function useWhaleIntakeBeep(enabled: boolean): void {
  /** 랜딩(언어 게이트·소개 막)이 떠 있는 동안에는 아예 폴링하지 않는다 */
  const landingSuspended = useLandingSoundSuspended();
  useEffect(() => {
    if (!enabled || landingSuspended) return undefined;
    if (typeof window === "undefined") return undefined;
    const tracker = createNewIntakeTracker();
    let cancelled = false;

    const pull = async () => {
      try {
        const res = await fetch(WHALE_INTAKE_URL, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as PolymarketWhaleTapePayload;
        if (cancelled || !payload?.ok || !Array.isArray(payload.rows)) return;
        const fresh = tracker.observe(whaleAlertKeys(payload.rows));
        if (fresh.length > 0) playNewIntakeBeep({ kind: "whale" });
      } catch {
        /* 폴링 실패는 조용히 넘긴다 — 없는 체결을 만들지 않는다 */
      }
    };

    const firstTimer = window.setTimeout(() => void pull(), WHALE_INTAKE_FIRST_DELAY_MS);
    const stop = visibleInterval(() => void pull(), WHALE_INTAKE_POLL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(firstTimer);
      stop();
    };
  }, [enabled, landingSuspended]);
}
