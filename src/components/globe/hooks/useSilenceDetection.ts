"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildSilenceBoard,
  emptySilenceBoard,
  type SilenceBoard,
  type SilenceDetectionPayload,
  type SilenceSignalInput,
} from "@/lib/silenceDetection";

/**
 * 「침묵 감지」 자료 — 상황실 창을 열 때만 `/api/layers/silence-detection` 한 번을 읽는다.
 *
 * 그 라우트는 이미 있는 무료 자료(IMF PortWatch·RIPEstat BGP·D1 AIS/ADS-B 스냅숏)만 다시 읽는다.
 * 추가 유료 API·LLM 호출 0원. 응답을 못 받거나 `ok!==true`면 숫자를 지어내지 않고
 * 「수집 상태 확인 불가 · 침묵 판정 제외」만 남긴다.
 *
 * 같은 세션에서 창을 닫았다 열어도 서버를 다시 부르지 않게 2분 기억한다.
 */

const CACHE_TTL_MS = 2 * 60_000;

let cache: { at: number; value: SilenceDetectionPayload | null } | null = null;
let inflight: Promise<SilenceDetectionPayload | null> | null = null;

async function fetchSilencePayload(): Promise<SilenceDetectionPayload | null> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch("/api/layers/silence-detection", { cache: "default" });
      if (!res.ok) return null;
      const json = (await res.json()) as SilenceDetectionPayload | null;
      if (!json || json.ok !== true || !Array.isArray(json.signals)) return null;
      return json;
    } catch {
      return null;
    }
  })().then((value) => {
    cache = { at: Date.now(), value };
    inflight = null;
    return value;
  });
  return inflight;
}

export function useSilenceDetection({
  enabled,
  now,
}: {
  enabled: boolean;
  now?: number;
}): { board: SilenceBoard; loading: boolean } {
  const [signals, setSignals] = useState<SilenceSignalInput[] | null>(null);
  const [requestFailed, setRequestFailed] = useState(false);
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    setLoading(true);
    void fetchSilencePayload().then((payload) => {
      if (!alive) return;
      if (payload) {
        setSignals(payload.signals);
        setRequestFailed(false);
      } else {
        setSignals([]);
        setRequestFailed(true);
      }
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  const board = useMemo(() => {
    const nowMs = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
    if (signals === null || requestFailed) return emptySilenceBoard(nowMs, { requestFailed });
    return buildSilenceBoard(signals, nowMs);
  }, [signals, requestFailed, now]);

  return { board, loading };
}
