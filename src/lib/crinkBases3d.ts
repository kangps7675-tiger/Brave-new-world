/**
 * CRINK 공개 핵심 기지 경량 3D — 순수 함수만 둔다(React·네트워크 없음).
 *
 * 무거운 정밀 3D 모델을 쓰지 않는다. MapLibre 기본 `fill-extrusion`으로 단순 각진
 * 블록(부두·활주로·돔·격납고)만 세우고, **줌 6 이상** 근접할 때 돌출한다.
 * 줌 6 미만에서는 가벼운 다크 점만 보여 준다.
 *
 * - 블록 배치는 유형별 고정 도면이다(실측 건물 도면이 아니라 상징 치수).
 * - 색은 국가별 다크 팔레트(`data/crinkBases`): 중 칠흑 · 러 버건디 · 이란 다크 올리브 · 북한 다크 애시.
 * - 라이트 모드(`lite`)에서는 돌출을 끄고 평면 점만 그린다 — 화면 쪽(`CrinkBasesLayers`)이 맡는다.
 */

import type { Feature, FeatureCollection, Point, Polygon } from "geojson";
import {
  circleRing,
  isValidClosedRing,
  rectRing,
} from "@/lib/groundFacilities3d";
import {
  CRINK_BASES,
  CRINK_COUNTRY_META,
  type CrinkBase,
  type CrinkBaseKind,
} from "@/data/crinkBases";

/**
 * 돌출이 올라오는 최소 줌. 이 아래는 점만 보인다.
 * 2026-12-27 필성 지시(「군사시설도 마찬가지」)로 8 → 6 — 지상 전략시설 3D와 같은 시작 줌.
 */
export const CRINK_BASE_EXTRUSION_MIN_ZOOM = 6;
/** 이 줌부터는 실제 OSM 건물 외곽선에 자리를 넘긴다. */
export const CRINK_BASE_EXTRUSION_MAX_ZOOM = 14;
/** 실제 건물과 겹치는 구간 — 여기서부터 블록이 옅어진다. */
export const CRINK_BASE_FADE_START_ZOOM = 11.5;
export const CRINK_BASE_FADE_END_ZOOM = 13.5;

export type CrinkBaseBlockPart =
  | "pier"
  | "drydock"
  | "command"
  | "runway"
  | "taxiway"
  | "hangar"
  | "dome"
  | "hardened"
  | "utility";

export type CrinkBaseBlock = {
  part: CrinkBaseBlockPart;
  /** [lng, lat] 닫힌 링 */
  ring: [number, number][];
  heightM: number;
  baseM: number;
};

/** 해군 기지 — 부두 2개 · 드라이독 · 사령부 건물 */
function navalBlocks(lat: number, lng: number): CrinkBaseBlock[] {
  const rot = 0.32;
  return [
    { part: "pier", ring: rectRing(lat, lng, -260, 320, 1300, 170, rot), heightM: 22, baseM: 0 },
    { part: "pier", ring: rectRing(lat, lng, 240, -260, 1100, 150, rot), heightM: 22, baseM: 0 },
    { part: "drydock", ring: rectRing(lat, lng, 420, 360, 520, 320, rot), heightM: 46, baseM: 0 },
    { part: "command", ring: rectRing(lat, lng, -520, -280, 300, 240, rot), heightM: 62, baseM: 0 },
  ];
}

/** 공군 기지 — 활주로 · 평행 유도로 · 격납고 2개 · 관제탑 */
function airbaseBlocks(lat: number, lng: number): CrinkBaseBlock[] {
  const rot = 0.18;
  return [
    { part: "runway", ring: rectRing(lat, lng, 0, 0, 3200, 70, rot), heightM: 8, baseM: 0 },
    { part: "taxiway", ring: rectRing(lat, lng, 0, 240, 3000, 40, rot), heightM: 6, baseM: 0 },
    { part: "hangar", ring: rectRing(lat, lng, -620, 440, 240, 170, rot), heightM: 30, baseM: 0 },
    { part: "hangar", ring: rectRing(lat, lng, 40, 440, 240, 170, rot), heightM: 30, baseM: 0 },
    { part: "command", ring: rectRing(lat, lng, 760, 400, 90, 90, rot), heightM: 48, baseM: 0 },
  ];
}

/** 전략 시설 — 돔 · 경화 블록 2개 · 부속동 */
function strategicBlocks(lat: number, lng: number): CrinkBaseBlock[] {
  return [
    { part: "dome", ring: circleRing(lat, lng, -180, 120, 280, 12, 0.2), heightM: 58, baseM: 0 },
    { part: "hardened", ring: rectRing(lat, lng, 380, 240, 340, 220, 0.25), heightM: 34, baseM: 0 },
    { part: "hardened", ring: rectRing(lat, lng, 360, -220, 300, 200, -0.2), heightM: 28, baseM: 0 },
    { part: "utility", ring: rectRing(lat, lng, -420, -260, 180, 130, 0), heightM: 18, baseM: 0 },
  ];
}

export function crinkBaseBlocks(base: Pick<CrinkBase, "lat" | "lng" | "kind">): CrinkBaseBlock[] {
  let blocks: CrinkBaseBlock[];
  if (base.kind === "naval") blocks = navalBlocks(base.lat, base.lng);
  else if (base.kind === "airbase") blocks = airbaseBlocks(base.lat, base.lng);
  else blocks = strategicBlocks(base.lat, base.lng);
  return blocks.filter((b) => b.heightM > 0 && b.heightM < 2000 && isValidClosedRing(b.ring));
}

export type CrinkBasePolygonProps = {
  baseId: string;
  country: string;
  kind: CrinkBaseKind;
  part: CrinkBaseBlockPart;
  nameKo: string;
  nameEn: string;
  color: string;
  outline: string;
  heightM: number;
  baseM: number;
};

export function buildCrinkBaseExtrusionFc(
  bases: readonly CrinkBase[] = CRINK_BASES,
): FeatureCollection<Polygon> {
  const features: Feature<Polygon>[] = [];
  for (const base of bases) {
    const palette = CRINK_COUNTRY_META[base.country];
    for (const block of crinkBaseBlocks(base)) {
      features.push({
        type: "Feature",
        properties: {
          baseId: base.id,
          country: base.country,
          kind: base.kind,
          part: block.part,
          nameKo: base.nameKo,
          nameEn: base.nameEn,
          color: palette.fill,
          outline: palette.outline,
          heightM: block.heightM,
          baseM: block.baseM,
        },
        geometry: { type: "Polygon", coordinates: [block.ring] },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

export type CrinkBasePointProps = {
  baseId: string;
  country: string;
  kind: CrinkBaseKind;
  nameKo: string;
  nameEn: string;
  color: string;
  outline: string;
};

export function buildCrinkBasePointFc(
  bases: readonly CrinkBase[] = CRINK_BASES,
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: bases.map((base) => {
      const palette = CRINK_COUNTRY_META[base.country];
      return {
        type: "Feature",
        properties: {
          baseId: base.id,
          country: base.country,
          kind: base.kind,
          nameKo: base.nameKo,
          nameEn: base.nameEn,
          color: palette.fill,
          outline: palette.outline,
        },
        geometry: { type: "Point", coordinates: [base.lng, base.lat] },
      };
    }),
  };
}

/**
 * fill-extrusion-height 식.
 * `["zoom"]`은 최상위 interpolate 입력으로만 쓴다(scripts/check-maplibre-expr.mjs).
 * 2026-12-27 — 돌출 시작 줌을 6으로 낮추며 6 스톱(×48)을 앞에 붙였다.
 * 6~8에서도 화면 위 높이가 8줌 때(×12)와 같은 1~1.5px 안팎으로 유지된다(상징 치수).
 */
export function crinkBaseHeightExpression(): unknown[] {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    6,
    ["*", ["get", "heightM"], 48],
    8,
    ["*", ["get", "heightM"], 12],
    10,
    ["*", ["get", "heightM"], 4],
    12,
    ["*", ["get", "heightM"], 1.5],
    13.5,
    ["get", "heightM"],
  ];
}

/** 줌인할수록 옅어져 실제 OSM 건물에 자리를 넘긴다. */
export function crinkBaseOpacityExpression(): unknown[] {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    CRINK_BASE_EXTRUSION_MIN_ZOOM,
    0.94,
    CRINK_BASE_FADE_START_ZOOM,
    0.94,
    CRINK_BASE_FADE_END_ZOOM,
    0.35,
  ];
}

/** 국가별 다크 팔레트 — 피처 색을 그대로 쓴다. */
export function crinkBaseColorExpression(): unknown[] {
  return ["get", "color"];
}

export function crinkBaseOutlineColorExpression(): unknown[] {
  return ["get", "outline"];
}
