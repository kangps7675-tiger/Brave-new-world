"use client";

import { useEffect, useState } from "react";

/**
 * 이 방문자에게 예측 시장 칸을 보여 줄지. 답이 오기 전에는 false라서 한국 방문자는 목록 요청조차 보내지 않는다.
 * 요청은 페이지당 한 번만 한다.
 */

let pending: Promise<boolean> | null = null;

function loadAllowed(): Promise<boolean> {
  if (!pending) {
    pending = fetch("/api/visitor-region", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ predictionMarket?: boolean }>) : null))
      .then((body) => body?.predictionMarket === true)
      .catch(() => false);
  }
  return pending;
}

export function usePredictionMarketAllowed(): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadAllowed().then((ok) => {
      if (alive) setAllowed(ok);
    });
    return () => {
      alive = false;
    };
  }, []);
  return allowed;
}
