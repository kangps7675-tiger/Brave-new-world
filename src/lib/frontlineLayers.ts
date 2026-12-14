/**
 * 전선·통제 경계 페인트 — 줌인해도 굵고 또렷해야 한다.
 *
 * 배경: 통제면(fill)은 줌 6에서 사라진다(globeOverlayFade). 면이 빠진 자리에서
 * "어디까지가 누구 통제인가"는 오직 경계선이 들고 가야 하므로, 선은 줌인할수록
 * 옅어지는 대신 굵어지고 알파를 유지한다.
 *
 * 구분(데이터의 `role` 프로퍼티만 쓴다 — 없는 필드를 만들지 않는다):
 * - 확정 통제: ru-occupied · ua-occupied → 실선(continuous), 알파 0.88~0.95
 * - 쟁탈·주장: ru-claimed · ua-claimed → 같은 선 위에 넓고 옅은 번짐 + 점선.
 *   확정 경계와 한눈에 갈린다.
 * - 활전선(defense-line): 가장 굵고 밝은 실선 + 번짐.
 * - 진격축(advance): 점선.
 * - 전투 반경(combat-ring): 점 대신 원 — MapGlobeView가 circle 레이어로 그린다.
 */
import type { UkraineFrontLayerRole } from "@/lib/ukraineFrontGeojson";

/** 통제면이 그려지는 역할 — 면·경계 공통 */
export const FRONTLINE_FILL_ROLES: readonly UkraineFrontLayerRole[] = [
  "ru-occupied",
  "ua-occupied",
  "ru-claimed",
  "ua-claimed",
];

/** 확정 통제 — 이미 점령해 행정이 서 있는 지역 */
export const FRONTLINE_CONTROL_ROLES: readonly UkraineFrontLayerRole[] = [
  "ru-occupied",
  "ua-occupied",
];

/** 쟁탈·주장 — 한쪽이 주장하지만 확정되지 않은 지역 */
export const FRONTLINE_CONTESTED_ROLES: readonly UkraineFrontLayerRole[] = [
  "ru-claimed",
  "ua-claimed",
];

/** 확정 경계 — 실선, 줌 9에서도 3.2px */
export const FRONTLINE_CONTROL_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  3,
  1.5,
  6,
  2.4,
  9,
  3.2,
  12,
  4,
] as unknown as number;

/** 확정 경계 알파 — 줌인해도 0.9 아래로 내려가지 않는다 */
export const FRONTLINE_CONTROL_OPACITY = [
  "interpolate",
  ["linear"],
  ["zoom"],
  4,
  0.9,
  8,
  0.93,
  12,
  0.95,
] as unknown as number;

/** 쟁탈 경계 — 실선보다 한 단계 가는 선 + 점선 */
export const FRONTLINE_CONTESTED_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  3,
  1.2,
  6,
  2,
  9,
  2.5,
  12,
  3,
] as unknown as number;

export const FRONTLINE_CONTESTED_OPACITY = [
  "interpolate",
  ["linear"],
  ["zoom"],
  4,
  0.85,
  8,
  0.9,
  12,
  0.92,
] as unknown as number;

/** 점선 패턴 — 확정 경계(실선)와 한눈에 갈리는 간격 */
export const FRONTLINE_CONTESTED_DASH = [1.8, 1.4] as unknown as number;

/**
 * 확정 통제 반대편의 색 구분 — 피처가 들고 있는 stroke를 그대로 쓴다.
 * (러시아 점령은 붉게, 우크라 통제는 푸르게 데이터가 이미 나눠 준다)
 */
export const FRONTLINE_STROKE_EXPR = ["coalesce", ["get", "stroke"], "#ef9a9a"];

/**
 * 쟁탈 지역 번짐 — 같은 선을 넓게 한 번 더 깔아 "불타는 경계"로 읽히게 한다.
 * 확정 경계에는 쓰지 않는다(확정은 선 하나로 끝).
 */
export const FRONTLINE_CONTESTED_GLOW_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  3,
  3.4,
  6,
  5.6,
  9,
  7,
  12,
  8.4,
] as unknown as number;
export const FRONTLINE_CONTESTED_GLOW_OPACITY = 0.18;

/** 활전선(방어선) — 가장 굵은 실선. 지도에서 제일 먼저 눈에 들어와야 한다 */
export const FRONTLINE_DEFENSE_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  5.75,
  2.4,
  9,
  3.4,
  12,
  4.4,
] as unknown as number;
export const FRONTLINE_DEFENSE_OPACITY = 0.96;
export const FRONTLINE_DEFENSE_GLOW_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  5.75,
  6.5,
  9,
  8.6,
  12,
  10.4,
] as unknown as number;
export const FRONTLINE_DEFENSE_GLOW_OPACITY = 0.2;

/** 진격축 — 점선. 활전선과 방향이 다르다는 것만 보이면 된다 */
export const FRONTLINE_ADVANCE_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  5.75,
  1.8,
  9,
  2.4,
  12,
  3,
] as unknown as number;
export const FRONTLINE_ADVANCE_OPACITY = 0.9;
export const FRONTLINE_ADVANCE_DASH = [2, 1.2];

/** 전투 반경 원 — 줌인하면 조금 굵어지되 점선은 쓰지 않는다(쟁탈 경계와 구분) */
export const FRONTLINE_COMBAT_STROKE_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  5.75,
  2.2,
  9,
  2.8,
  12,
  3.4,
] as unknown as number;

export const FRONTLINE_POLYGON_GEOMETRY = ["Polygon", "MultiPolygon"] as const;

/** 통제면 GeoJSON에서 역할군별 폴리곤만 고른다 */
export function frontlinePolygonFilter(roles: readonly string[]): unknown {
  return [
    "all",
    ["in", ["geometry-type"], ["literal", [...FRONTLINE_POLYGON_GEOMETRY]]],
    ["in", ["get", "role"], ["literal", [...roles]]],
  ];
}

/** 라인 역할 필터 (defense-line · advance) */
export function frontlineLineFilter(role: string): unknown {
  return ["all", ["==", ["geometry-type"], "LineString"], ["==", ["get", "role"], role]];
}

/** 포인트 역할 필터 (combat-ring) */
export function frontlinePointFilter(role: string): unknown {
  return ["all", ["==", ["geometry-type"], "Point"], ["==", ["get", "role"], role]];
}

/** 자주 쓰는 필터는 참조를 고정해 레이어 프롭스가 매 랜더마다 바뀌지 않게 한다 */
export const FRONTLINE_DEFENSE_FILTER = frontlineLineFilter("defense-line");
export const FRONTLINE_ADVANCE_FILTER = frontlineLineFilter("advance");
export const FRONTLINE_COMBAT_LINE_FILTER = frontlineLineFilter("combat-ring");
export const FRONTLINE_COMBAT_POINT_FILTER = frontlinePointFilter("combat-ring");

export type FrontlineLineLayerSpec = {
  id: string;
  filter: unknown;
  paint: Record<string, unknown>;
  minzoom?: number;
  maxzoom?: number;
};

/** macro는 줌 6.25에서 micro에 자리를 넘긴다 */
const MACRO = { maxzoom: 6.25 } as const;
const MICRO = { minzoom: 5.75 } as const;

/**
 * 통제면 경계 두 겹 — 확정(실선)과 쟁탈(번짐 + 점선).
 * MapGlobeView가 macro·micro 두 tier로 같은 규칙을 쓴다.
 */
export function frontlineBoundaryLayers(tier: "macro" | "micro"): FrontlineLineLayerSpec[] {
  const span = tier === "macro" ? MACRO : MICRO;
  const stroke = FRONTLINE_STROKE_EXPR;
  return [
    {
      id: `ukraine-${tier}-contested-glow`,
      ...span,
      filter: frontlinePolygonFilter(FRONTLINE_CONTESTED_ROLES),
      paint: {
        "line-color": stroke,
        "line-width": FRONTLINE_CONTESTED_GLOW_WIDTH,
        "line-opacity": FRONTLINE_CONTESTED_GLOW_OPACITY,
        "line-blur": 0.6,
      },
    },
    {
      id: `ukraine-${tier}-contested-outline`,
      ...span,
      filter: frontlinePolygonFilter(FRONTLINE_CONTESTED_ROLES),
      paint: {
        "line-color": stroke,
        "line-width": FRONTLINE_CONTESTED_WIDTH,
        "line-opacity": FRONTLINE_CONTESTED_OPACITY,
        "line-dasharray": FRONTLINE_CONTESTED_DASH,
      },
    },
    {
      id: `ukraine-${tier}-outline`,
      ...span,
      filter: frontlinePolygonFilter(FRONTLINE_CONTROL_ROLES),
      paint: {
        "line-color": stroke,
        "line-width": FRONTLINE_CONTROL_WIDTH,
        "line-opacity": FRONTLINE_CONTROL_OPACITY,
      },
    },
  ];
}
