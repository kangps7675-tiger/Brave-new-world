import type { ViinaRecentDots } from "@/lib/ukraineEvents/recentDots";
import { GRID_TYPE_KO } from "@/lib/ukraineEvents/grid";

/**
 * VIINA 최근 사건 점 → 지도 점 레이어 데이터와 색.
 * 가장 새 날은 빨간색, 하루 전은 주황, 이틀 전은 옅은 노랑(시작값, 화면으로 못 봤다).
 */

export const VIINA_DOT_SOURCE_ID = "viina-event-dots-source";
export const VIINA_DOT_LAYER_ID = "viina-event-dots";
export const VIINA_DOT_CALLOUT_LAYER_ID = "viina-event-dots-callout";

export const VIINA_DOT_COLORS = ["#ff2a2a", "#ff9138", "#e8c35a"] as const;
const OPACITY = [0.95, 0.78, 0.6] as const;

export function viinaDotColor(age: number): string {
  return VIINA_DOT_COLORS[Math.min(Math.max(0, age), VIINA_DOT_COLORS.length - 1)] as string;
}

/** 가장 새 날 점 옆에 붙는 짧은 글. 유형 최대 2개와 기사 수. 사상·피해 언급 표시는 유형으로 치지 않는다. */
export function dotCalloutText(d: ViinaRecentDots["dots"][number]): string {
  const main = d.types.filter((t) => t !== "civcas" && t !== "milcas" && t !== "property" && t !== "hospital");
  const kinds = (main.length > 0 ? main : d.types).slice(0, 2).map((t) => GRID_TYPE_KO[t]).join("·");
  return `${kinds} · 기사 ${d.reports}건`;
}

export function buildViinaDotGeoJson(data: ViinaRecentDots | null): GeoJSON.FeatureCollection {
  if (!data || data.dots.length === 0) return { type: "FeatureCollection", features: [] };
  return {
    type: "FeatureCollection",
    features: data.dots.map((d, i) => ({
      type: "Feature" as const,
      id: i,
      geometry: { type: "Point" as const, coordinates: [d.lng, d.lat] },
      properties: {
        age: d.age,
        // 새 점이 위에 그려지게 하는 정렬 키(클수록 위)
        z: VIINA_DOT_COLORS.length - d.age,
        color: viinaDotColor(d.age),
        opacity: OPACITY[Math.min(d.age, OPACITY.length - 1)],
        day: d.day,
        reports: d.reports,
        kinds: d.types.map((t) => GRID_TYPE_KO[t]).join("·"),
        callout: dotCalloutText(d),
      },
    })),
  };
}

export const VIINA_DOT_PAINT = {
  "circle-color": ["get", "color"],
  "circle-opacity": ["get", "opacity"],
  "circle-radius": [
    "interpolate",
    ["linear"],
    ["zoom"],
    2,
    1.4,
    5,
    2.6,
    8,
    4.2,
    12,
    6.5,
  ],
  "circle-stroke-color": "#1a0505",
  "circle-stroke-width": 0.6,
  "circle-stroke-opacity": 0.7,
} as const;

export const VIINA_DOT_LAYOUT = {
  "circle-sort-key": ["get", "z"],
} as const;

/** 가장 새 날(age 0) 점에만 붙는 콜아웃. 줌 6 아래에서는 뜨지 않고, 겹치면 MapLibre가 덜 중요한 쪽을 숨긴다. */
export const VIINA_DOT_CALLOUT_MIN_ZOOM = 6;

export const VIINA_DOT_CALLOUT_LAYOUT = {
  "text-field": ["get", "callout"],
  "text-font": ["Noto Sans Regular"],
  "text-size": 11,
  "text-anchor": "left",
  "text-offset": [0.9, 0],
  "text-optional": true,
  "text-allow-overlap": false,
  "symbol-sort-key": ["-", 0, ["get", "reports"]],
} as const;

export const VIINA_DOT_CALLOUT_PAINT = {
  "text-color": "#ffd6d6",
  "text-halo-color": "rgba(26, 5, 5, 0.9)",
  "text-halo-width": 1.4,
} as const;

export const VIINA_DOT_CALLOUT_FILTER = ["==", ["get", "age"], 0] as const;
