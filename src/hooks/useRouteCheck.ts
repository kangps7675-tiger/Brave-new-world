"use client";

import { useEffect, useState } from "react";
import {
  checkRoute,
  type NavWarning,
  type RouteBrief,
  type RouteIncident,
  type RoutePort,
} from "@/lib/routeCheck";

type Coords = unknown;
type LL = readonly [number, number];

function flatten(c: Coords, out: LL[]): void {
  if (!Array.isArray(c)) return;
  if (c.length >= 2 && typeof c[0] === "number" && typeof c[1] === "number") {
    out.push([c[1] as number, c[0] as number]); // GeoJSON은 [lng, lat]
    return;
  }
  for (const x of c) flatten(x, out);
}

type NavFeature = {
  geometry?: { coordinates?: Coords };
  properties?: {
    id: string;
    areaHint?: string;
    description?: string;
    date?: string | null;
    radiusNm?: number | null;
    lat?: number | null;
    lng?: number | null;
    source?: string | null;
  };
};

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

/**
 * 두 항구를 고르면 UKMTO(최근 200건)와 항행경보를 받아 전 세계 해상 항로를 세우고,
 * 구간별 위험도·대안 항로(희망봉·순다·북극)를 함께 계산한다.
 * 항행경보가 7일 넘게 갱신되지 않았으면 위험 점수에서 빼고 참고로만 남긴다.
 */
export function useRouteCheck(from: RoutePort | null, to: RoutePort | null) {
  const [state, setState] = useState<{ loading: boolean; brief: RouteBrief | null }>({
    loading: false,
    brief: null,
  });

  useEffect(() => {
    if (!from || !to) {
      setState({ loading: false, brief: null });
      return;
    }
    if (from.id === to.id && !from.custom && !to.custom) {
      setState({ loading: false, brief: null });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    void (async () => {
      const [uk, nav] = await Promise.all([
        getJson<{ incidents: RouteIncident[] }>("/api/ukmto?limit=200"),
        getJson<{ features: NavFeature[] }>("/api/navarea"),
      ]);
      if (!alive) return;
      const warnings: NavWarning[] = (nav?.features ?? []).map((f) => {
        const pts: LL[] = [];
        flatten(f.geometry?.coordinates, pts);
        const p = f.properties;
        if (pts.length === 0 && p?.lat != null && p?.lng != null) pts.push([p.lat, p.lng]);
        return {
          id: p?.id ?? "",
          areaHint: p?.areaHint ?? "",
          description: p?.description ?? "",
          date: p?.date ?? null,
          points: pts,
          radiusNm: p?.radiusNm ?? null,
          source: p?.source ?? null,
        };
      });
      setState({
        loading: false,
        brief: checkRoute(from, to, {
          incidents: uk?.incidents ?? [],
          warnings,
          month: new Date().getMonth() + 1,
        }),
      });
    })();
    return () => {
      alive = false;
    };
  }, [from, to]);

  return state;
}
