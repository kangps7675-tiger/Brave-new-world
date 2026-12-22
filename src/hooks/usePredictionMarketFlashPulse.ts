"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { getFlashAlertState, subscribeFlashAlert } from "@/lib/flashAlert";
import {
  acknowledgePredictionMarketPulse,
  advancePredictionMarketPulse,
  clearPredictionMarketPulse,
  EMPTY_PREDICTION_MARKET_PULSE,
  predictionMarketPulseHoldMs,
  predictionMarketPulseMode,
  type PredictionMarketPulseMode,
  type PredictionMarketPulseState,
} from "@/lib/predictionMarketFlashPulse";

/**
 * 예측시장 입구(왼쪽 독 「예측시장」 · 컴팩트 상단 칩 · 모바일 「증시」 탭) 깜빡임 상태.
 *
 * Flash 경보 저장소(`lib/flashAlert`)를 그대로 구독한다 — 새 Flash가 설 때(테두리 seq가 오를 때)
 * 그 Flash가 시장 관련이면 잠깐 깜빡이고, 예측시장 화면을 열면(acknowledged) 바로 지운다.
 *
 * 첫 스냅샷은 기준선이다(마운트 전에 이미 서 있던 Flash로는 울리지 않는다).
 * 모션 줄이기·저사양(ultraLite)이면 애니메이션 대신 정지 점(`static`)만 남긴다.
 */
export function usePredictionMarketFlashPulse({
  acknowledged = false,
  ultraLite = false,
  enabled = true,
}: {
  /** 예측시장 화면을 지금 보고 있는가 — true면 깜빡임을 지우고, 그동안 온 Flash로도 울리지 않는다 */
  acknowledged?: boolean;
  /** ultra-lite(저사양) 모드 — 애니메이션 대신 정지 점 */
  ultraLite?: boolean;
  /** 감시를 끌 때(버튼 없는 headless 칩 등) */
  enabled?: boolean;
} = {}): { mode: PredictionMarketPulseMode; alertId: string | null } {
  const reducedMotion = useReducedMotion();
  const flash = useSyncExternalStore(subscribeFlashAlert, getFlashAlertState, getFlashAlertState);

  const stateRef = useRef<PredictionMarketPulseState>(EMPTY_PREDICTION_MARKET_PULSE);
  const timerRef = useRef<number | null>(null);
  const [alertId, setAlertId] = useState<string | null>(null);

  // 최신값을 효과 안에서 읽기 위한 거울 — 이 값들이 바뀌어도 Flash 판정을 다시 돌리지 않는다
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const ultraLiteRef = useRef(ultraLite);
  ultraLiteRef.current = ultraLite;
  const acknowledgedRef = useRef(acknowledged);
  acknowledgedRef.current = acknowledged;

  const stopTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // 새 Flash 스냅샷 — 첫 스냅샷은 기준선, 그 뒤 새 id의 시장 관련 Flash만 깜빡인다
  useEffect(() => {
    if (!enabled) return;
    const { state: next, pulse } = advancePredictionMarketPulse(stateRef.current, [flash.edge, flash.banner]);
    stateRef.current = next;
    if (!pulse) return;
    if (acknowledgedRef.current) {
      // 이미 예측시장 화면을 보고 있다 — 깜빡일 자리가 없으니 삼킨다
      stateRef.current = acknowledgePredictionMarketPulse(stateRef.current);
      return;
    }
    const mode = predictionMarketPulseMode({
      active: true,
      reducedMotion: reducedRef.current,
      ultraLite: ultraLiteRef.current,
    });
    const ms = predictionMarketPulseHoldMs(mode);
    if (ms <= 0) return;
    setAlertId(pulse.id);
    stopTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      stateRef.current = clearPredictionMarketPulse(stateRef.current, pulse.id);
      setAlertId((cur) => (cur === pulse.id ? null : cur));
    }, ms);
  }, [enabled, flash.edge, flash.banner, stopTimer]);

  // 예측시장 화면을 열면 깜빡임을 지운다
  useEffect(() => {
    if (!acknowledged) return;
    stopTimer();
    if (stateRef.current.alertId != null) {
      stateRef.current = acknowledgePredictionMarketPulse(stateRef.current);
    }
    setAlertId((cur) => (cur == null ? cur : null));
  }, [acknowledged, stopTimer]);

  useEffect(() => () => stopTimer(), [stopTimer]);

  const mode = predictionMarketPulseMode({
    active: alertId != null,
    reducedMotion,
    ultraLite,
  });
  return { mode, alertId };
}
