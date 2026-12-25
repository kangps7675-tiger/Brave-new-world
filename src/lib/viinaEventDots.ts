import type { ViinaRecentDots } from "@/lib/ukraineEvents/recentDots";
import { GRID_TYPE_KO } from "@/lib/ukraineEvents/grid";

/**
 * VIINA 최근 사건 점 → 지도 점 레이어 데이터와 색.
 * 가장 새 날은 빨간색, 하루 전은 주황, 이틀 전은 옅은 노랑(시작값, 화면으로 못 봤다).
 */

export const VIINA_DOT_SOURCE_ID = "viina-event-dots-source";
export const VIINA_DOT_LAYER_ID = "viina-event-dots";

export const VIINA_DOT_COLORS = ["#ff2a2a", "#ff9138", "#e8c35a"] as const;
const OPACITY = [0.95, 0.78, 0.6] as const;

export function viinaDotColor(age: number): string {
  return VIINA_DOT_COLORS[Math.min(Math.max(0, age), VIINA_DOT_COLORS.length - 1)] as string;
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
