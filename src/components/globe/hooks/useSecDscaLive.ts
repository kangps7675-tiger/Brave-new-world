"use client";

import { useEffect, useState } from "react";
import { visibleInterval } from "@/lib/visibleInterval";
import type { DscaFmsFeedPayload } from "@/lib/dscaFms";
import type { SecFilingsFeedPayload } from "@/lib/secFilings";

/**
 * 「공시·FMS」 칸과 시안 Flash 감시자가 쓰는 두 응답 — SEC 8-K(EDGAR)와 DSCA FMS 통보(연방관보).
 * 5분마다 다시 묻고, 5분 안에는 서버를 다시 부르지 않는다. 탭을 닫아도 감시자가 같은 응답을
 * 받아 두므로 새 8-K·FMS가 들어오면 시안 배너가 울린다(서버 메모리 캐시는 10분).
 * 실패한 응답(ok:false 포함)은 캐시에 담지 않아 다음 차례에 다시 묻는다.
 */

export type SecFeedState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ok"; payload: SecFilingsFeedPayload };

export type DscaFeedState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ok"; payload: DscaFmsFeedPayload };

const TTL_MS = 5 * 60_000;
const REFRESH_MS = TTL_MS + 5_000;

let secCache: { at: number; payload: SecFilingsFeedPayload } | null = null;
let dscaCache: { at: number; payload: DscaFmsFeedPayload } | null = null;
let secInflight: Promise<SecFilingsFeedPayload | null> | null = null;
let dscaInflight: Promise<DscaFmsFeedPayload | null> | null = null;

async function fetchOkJson<T extends { ok?: boolean; items?: unknown }>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as T;
    if (!json || typeof json !== "object" || json.ok !== true || !Array.isArray(json.items)) return null;
    return json;
  } catch {
    return null;
  }
}

function fresh<T>(box: { at: number; payload: T } | null): T | null {
  return box && Date.now() - box.at < TTL_MS ? box.payload : null;
}

export function resetSecDscaLiveCacheForTest(): void {
  secCache = null;
  dscaCache = null;
  secInflight = null;
  dscaInflight = null;
}

export function useSecDscaLive(enabled: boolean = true): { sec: SecFeedState; dsca: DscaFeedState } {
  const [sec, setSec] = useState<SecFeedState>(() => {
    const cached = fresh(secCache);
    return cached ? { kind: "ok", payload: cached } : { kind: "loading" };
  });
  const [dsca, setDsca] = useState<DscaFeedState>(() => {
    const cached = fresh(dscaCache);
    return cached ? { kind: "ok", payload: cached } : { kind: "loading" };
  });

  useEffect(() => {
    // false면 아직 부르지 않는다 — 첫 화면이 그려진 뒤에 켜진다
    if (!enabled) return undefined;
    let alive = true;

    const loadSec = (): Promise<void> => {
      const cached = fresh(secCache);
      if (cached) {
        setSec({ kind: "ok", payload: cached });
        return Promise.resolve();
      }
      if (!secInflight) {
        secInflight = fetchOkJson<SecFilingsFeedPayload>("/api/sec-filings").then((value) => {
          secInflight = null;
          if (value) secCache = { at: Date.now(), payload: value };
          return value;
        });
      }
      return secInflight.then((value) => {
        if (!alive) return;
        setSec(value ? { kind: "ok", payload: value } : { kind: "error" });
      });
    };

    const loadDsca = (): Promise<void> => {
      const cached = fresh(dscaCache);
      if (cached) {
        setDsca({ kind: "ok", payload: cached });
        return Promise.resolve();
      }
      if (!dscaInflight) {
        dscaInflight = fetchOkJson<DscaFmsFeedPayload>("/api/dsca-fms").then((value) => {
          dscaInflight = null;
          if (value) dscaCache = { at: Date.now(), payload: value };
          return value;
        });
      }
      return dscaInflight.then((value) => {
        if (!alive) return;
        setDsca(value ? { kind: "ok", payload: value } : { kind: "error" });
      });
    };

    void loadSec();
    void loadDsca();
    // 배경 탭에서는 멈추고, 돌아오면 바로 한 번 갱신한다
    const stop = visibleInterval(() => {
      void loadSec();
      void loadDsca();
    }, REFRESH_MS);

    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);

  return { sec, dsca };
}
