"use client";

import { useEffect, useMemo, useState } from "react";
import { ensureViinaRenderSession } from "@/lib/viinaPrefetch";
import { buildViinaDotGeoJson } from "@/lib/viinaEventDots";
import type { ViinaRecentDots } from "@/lib/ukraineEvents/recentDots";

/** 서버는 하루 한 번 올라오는 격자를 읽으므로 30분이면 충분하다(시작값). */
const REFRESH_MS = 30 * 60_000;
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export function useViinaEventDots(enabled: boolean): {
  geojson: GeoJSON.FeatureCollection;
  latestDay: string | null;
} {
  const [data, setData] = useState<ViinaRecentDots | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    const load = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        if (!(await ensureViinaRenderSession())) return;
        const res = await fetch("/api/render/ukraine-events", { cache: "no-store", credentials: "same-origin" });
        if (!res.ok) return;
        const next = (await res.json()) as ViinaRecentDots;
        if (cancelled || !Array.isArray(next.dots)) return;
        // 내용이 같으면 state를 덮어쓰지 않는다
        setData((prev) =>
          prev && prev.latestDay === next.latestDay && prev.dots.length === next.dots.length ? prev : next,
        );
      } catch {
        /* 못 받으면 점을 그리지 않는다 */
      }
    };
    void load();
    const id = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [enabled]);

  const geojson = useMemo(() => (enabled ? buildViinaDotGeoJson(data) : EMPTY), [enabled, data]);
  return { geojson, latestDay: enabled ? (data?.latestDay ?? null) : null };
}
