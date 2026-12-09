"use client";

import { useEffect, useState } from "react";
import { loadCountrySignals, type CountrySignals, type SignalState } from "./signals";
import type { CountryId } from "./types";

/**
 * 인물 칸이 열릴 때 그 나라의 물리 움직임을 한 번 받아 둔다.
 * 인물이 바뀌면 다시 받고, 5분 안에 같은 나라를 다시 열면 캐시를 쓴다.
 */
export function useCountrySignals(country: CountryId | null): { signals: CountrySignals | null; state: SignalState } {
  const [signals, setSignals] = useState<CountrySignals | null>(null);
  const [state, setState] = useState<SignalState>("loading");

  useEffect(() => {
    if (!country) {
      setSignals(null);
      setState("failed");
      return;
    }
    let alive = true;
    setState("loading");
    void loadCountrySignals(country, { days: 30, now: Date.now() }).then((value) => {
      if (!alive) return;
      setSignals(value);
      setState(value ? "ok" : "failed");
    });
    return () => {
      alive = false;
    };
  }, [country]);

  return { signals, state };
}
