"use client";

import { useEffect, useMemo, useState } from "react";
import { ensureViinaRenderSession } from "@/lib/viinaPrefetch";
import { buildViinaDotGeoJson } from "@/lib/viinaEventDots";
import type { ViinaRecentDots } from "@/lib/ukraineEvents/recentDots";

/** 서버는 하루 한 번 올라오는 격자를 읽으므로 30분이면 충분하다(시작값). */
const REFRESH_MS = 30 * 60_000;
/** 실패하면 다음 시도까지 이 간격을 두고, 실패가 쌓일수록 두 배로 늘린다(시작값). */
const RETRY_BASE_MS = 2 * 60_000;
const RETRY_MAX_MS = REFRESH_MS;
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** 내용이 같으면 같은 값으로 본다. 개수만 보면 날짜가 같은 채 점만 바뀐 경우를 놓친다. */
function signature(d: ViinaRecentDots): string {
  let sum = 0;
  for (const p of d.dots) sum += p.lat * 31 + p.lng * 17 + p.age * 7 + p.reports;
  return `${d.latestDay}|${d.dots.length}|${Math.round(sum * 100)}`;
}

/** 다음 시도까지 기다릴 시간. 연속 실패 횟수가 늘면 두 배씩, 상한은 새로고침 주기. */
export function nextViinaDotDelay(failures: number): number {
  if (failures <= 0) return REFRESH_MS;
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (failures - 1));
}

export function useViinaEventDots(enabled: boolean): {
  geojson: GeoJSON.FeatureCollection;
  latestDay: string | null;
  windowDays: number;
} {
  const [data, setData] = useState<ViinaRecentDots | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    let inFlight = false;
    let failures = 0;
    let timer: number | undefined;

    const schedule = () => {
      if (cancelled) return;
      timer = window.setTimeout(() => void load(), nextViinaDotDelay(failures));
    };

    const load = async () => {
      // 숨은 탭이거나 앞 요청이 아직 끝나지 않았으면 부르지 않고 다음 차례를 잡는다
      if (inFlight || (typeof document !== "undefined" && document.hidden)) {
        schedule();
        return;
      }
      inFlight = true;
      try {
        if (!(await ensureViinaRenderSession())) throw new Error("session");
        const res = await fetch("/api/render/ukraine-events", { cache: "no-store", credentials: "same-origin" });
        // 404는 자료가 아직 없다는 뜻이라 오류로 세지 않고 평소 주기로 다시 묻는다
        if (res.status === 404) {
          failures = 0;
        } else if (!res.ok) {
          throw new Error(`status ${res.status}`);
        } else {
          const next = (await res.json()) as ViinaRecentDots;
          if (!Array.isArray(next.dots)) throw new Error("shape");
          failures = 0;
          if (!cancelled) {
            setData((prev) => (prev && signature(prev) === signature(next) ? prev : next));
          }
        }
      } catch {
        // 못 받으면 마지막으로 받은 점을 그대로 둔다
        failures += 1;
      } finally {
        inFlight = false;
        schedule();
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [enabled]);

  const geojson = useMemo(() => (enabled ? buildViinaDotGeoJson(data) : EMPTY), [enabled, data]);
  return {
    geojson,
    latestDay: enabled ? (data?.latestDay ?? null) : null,
    windowDays: enabled ? Math.max(1, data?.days.length ?? 3) : 3,
  };
}
