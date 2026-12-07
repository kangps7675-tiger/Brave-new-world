"use client";

import { useEffect, useState } from "react";
import type { InternetOutageAlert } from "@/lib/internetOutages";

/**
 * IODA 인터넷 장애 신호 — 사건 파일이 열릴 때만 한 번 읽는다.
 *
 * 지구본 화면 전체가 쓰는 자료가 아니라 사건 파일 안의 신호 한 칸이라,
 * 첫 화면에서 부르지 않고 파일을 열었을 때 가볍게 가져온다. 라우트가 2분 캐시를 두므로
 * 파일을 여러 번 열어도 서버는 같은 응답을 돌려주고, 이 훅도 5분 동안 기억한다.
 * 실패하면 null로 남긴다 — "신호 없음"과 "아직 모름"을 화면에서 섞지 않는다.
 */
const TTL_MS = 5 * 60_000;

type Cache = { at: number; alerts: InternetOutageAlert[] };
let cache: Cache | null = null;
let inflight: Promise<InternetOutageAlert[]> | null = null;

function load(): Promise<InternetOutageAlert[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.alerts);
  if (inflight) return inflight;
  inflight = fetch("/api/internet-outages?days=2", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((payload: { alerts?: unknown } | null) => {
      const alerts = Array.isArray(payload?.alerts)
        ? (payload!.alerts as InternetOutageAlert[]).filter(
            (a) => a && typeof a.countryCode === "string",
          )
        : [];
      cache = { at: Date.now(), alerts };
      return alerts;
    })
    .catch(() => [])
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useIodaOutages(): InternetOutageAlert[] | null {
  const [alerts, setAlerts] = useState<InternetOutageAlert[] | null>(() =>
    cache && Date.now() - cache.at < TTL_MS ? cache.alerts : null,
  );

  useEffect(() => {
    if (cache && Date.now() - cache.at < TTL_MS) {
      setAlerts(cache.alerts);
      return;
    }
    let alive = true;
    void load().then((next) => {
      if (alive) setAlerts(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  return alerts;
}
