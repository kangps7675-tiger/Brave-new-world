"use client";

import { useEffect, useState } from "react";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";

/**
 * 중·러·이·북 감시 창이 열려 있을 때만 `/api/crink-quakes`(USGS 0~5km 천층 지진, 최근 7일)를 받는다.
 * 실패하면 null로 남긴다 — "지진 없음"과 "아직 못 받음(미확인)"을 섞지 않는다.
 */

type Cache = { at: number; quakes: UsgsQuakeRow[] };
const TTL_MS = 10 * 60_000;
let cache: Cache | null = null;
let inflight: Promise<UsgsQuakeRow[]> | null = null;

function load(): Promise<UsgsQuakeRow[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.quakes);
  if (inflight) return inflight;
  inflight = fetch("/api/crink-quakes", { cache: "no-store" })
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json() as Promise<{ quakes?: unknown }>;
    })
    .then((payload) => {
      const rows = Array.isArray(payload?.quakes) ? (payload.quakes as UsgsQuakeRow[]) : [];
      cache = { at: Date.now(), quakes: rows };
      return rows;
    })
    .catch(() => {
      // 실패는 빈 배열로 바꾸지 않는다 — 호출부가 null(미확인)로 남긴다
      throw new Error("crink_quakes_unavailable");
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useCrinkQuakes(enabled: boolean): { quakes: UsgsQuakeRow[] | null; loading: boolean } {
  const [quakes, setQuakes] = useState<UsgsQuakeRow[] | null>(() => (enabled && cache ? cache.quakes : null));
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    if (cache && Date.now() - cache.at < TTL_MS) {
      setQuakes(cache.quakes);
      return;
    }
    setLoading(true);
    load()
      .then((rows) => {
        if (alive) setQuakes(rows);
      })
      .catch(() => {
        if (alive) setQuakes(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [enabled]);

  return { quakes, loading: loading && quakes == null };
}
