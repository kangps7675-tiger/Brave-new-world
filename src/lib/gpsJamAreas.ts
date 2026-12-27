import { cellToLatLng, cellsToMultiPolygon, gridDisk } from "h3-js";
import type { GeoJsonGeometry } from "@/data/geoTypes";
import { gpsJamColor, type GpsJamCell, type GpsJamLevel } from "@/lib/gpsJam";

/**
 * GPS 재밍 H3 셀(res-4)을 "이어지는 하나의 구역"으로 합친다 — 2026-12-27 필성 지시.
 *
 * 「재밍표시는 확대될수록 여러개로 쪼개지는」.
 * 예전에는 셀마다 따로 폴리곤을 그려(테두리 1.1px + 셀별 채움) 확대할수록 육각형
 * 조각들이 테두리로 갈라져 보였고, 뷰포트 중심 반경 필터 + 480셀 상한이 뒤섞여
 * 같은 구역의 낮은 등급 셀이 빠지며 더 잘게 부서졌다.
 *
 * 이제 겹치는 셀(공유 모서리)을 `cellsToMultiPolygon`으로 합쳐(내부 경계 제거)
 * 등급별(high 빨강 · medium 주황) 부드러운 단일 구역으로 그린다. 결과는 화면(뷰포트)
 * 과 무관하므로 확대·이동 때 다시 계산하지 않는다 — 확대해도 쪼개지지 않는다.
 */

export type GpsJamAreaFeature = {
  polygonLayer: "gps-jam";
  id: string;
  /** 구역에서 가장 심한 셀의 H3 인덱스 */
  hex: string;
  /** 구역에서 가장 심한 셀의 재밍 비율(0~1) */
  ratio: number;
  level: GpsJamLevel;
  /** 가장 심한 셀의 관측 항공기 표본 수 */
  total: number;
  /** 구역으로 합쳐진 H3 셀 개수 */
  cellCount: number;
  center: { lat: number; lng: number };
  geometry: GeoJsonGeometry;
  fill: string;
  name: string;
};

const LEVEL_RANK: Record<GpsJamLevel, number> = { high: 2, medium: 1, low: 0 };

function crossesAntimeridian(a: string, b: string): boolean {
  const [, lngA] = cellToLatLng(a);
  const [, lngB] = cellToLatLng(b);
  return Math.abs(lngA - lngB) > 180;
}

/**
 * 공유 모서리로 이어진 셀 묶음. 날짜변경선(±180°)을 넘는 이웃은 잇지 않는다 —
 * 셀 경계가 경도를 -180↔180으로 건너뛰면 합친 링이 지도 전체를 가로지르는 띠로 그려진다.
 */
function connectedComponents(cells: string[]): string[][] {
  const set = new Set(cells);
  const seen = new Set<string>();
  const components: string[][] = [];
  for (const start of cells) {
    if (seen.has(start)) continue;
    const stack = [start];
    seen.add(start);
    const comp: string[] = [];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      comp.push(cur);
      let neighbors: string[];
      try {
        neighbors = gridDisk(cur, 1);
      } catch {
        neighbors = [cur];
      }
      for (const n of neighbors) {
        if (n === cur || seen.has(n) || !set.has(n)) continue;
        if (crossesAntimeridian(cur, n)) continue;
        seen.add(n);
        stack.push(n);
      }
    }
    components.push(comp);
  }
  return components;
}

/** 링 경도를 연속으로 편다 — 179.8 → -179.9 같은 건너뜀을 179.8 → 180.1로 바꾼다 */
function unwrapRing(ring: number[][]): number[][] {
  const out: number[][] = [];
  let prevLng = ring[0]![0]!;
  out.push([prevLng, ring[0]![1]!]);
  for (let i = 1; i < ring.length; i += 1) {
    let lng = ring[i]![0]!;
    const lat = ring[i]![1]!;
    while (lng - prevLng > 180) lng -= 360;
    while (prevLng - lng > 180) lng += 360;
    out.push([lng, lat]);
    prevLng = lng;
  }
  return out;
}

/** 수직선 x=limit 한쪽으로 링을 자른다(Sutherland–Hodgman) — 절단면은 limit 경도로 닫힌다 */
function clipRingX(ring: number[][], limit: number, keepLess: boolean): number[][] {
  const inside = (p: number[]) => (keepLess ? p[0]! <= limit : p[0]! >= limit);
  const out: number[][] = [];
  for (let i = 0; i < ring.length; i += 1) {
    const cur = ring[i]!;
    const prev = ring[(i - 1 + ring.length) % ring.length]!;
    const curIn = inside(cur);
    const prevIn = inside(prev);
    if (curIn !== prevIn) {
      const dx = cur[0]! - prev[0]!;
      const t = dx === 0 ? 0 : (limit - prev[0]!) / dx;
      out.push([limit, prev[1]! + (cur[1]! - prev[1]!) * t]);
    }
    if (curIn) out.push([cur[0]!, cur[1]!]);
  }
  if (out.length < 4) return [];
  const first = out[0]!;
  const last = out[out.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) out.push([first[0]!, first[1]!]);
  return out;
}

/**
 * 날짜변경선을 넘는 링은 경도 ±180에서 둘로 나눈다.
 * 각 조각은 -180~180 안에 머물러 MapLibre가 지도 한가운데 띠로 그리지 않는다.
 */
function splitRingAtAntimeridian(ring: number[][]): number[][][] {
  const unwrapped = unwrapRing(ring);
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const point of unwrapped) {
    const lng = point[0]!;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  if (minLng >= -180 && maxLng <= 180) return [ring];

  if (maxLng > 180) {
    const west = clipRingX(unwrapped, 180, true);
    const eastRaw = clipRingX(unwrapped, 180, false);
    const east = eastRaw.map(([lng, lat]) => [lng! - 360, lat!]);
    return [west, east].filter((part) => part.length >= 4);
  }
  const eastSide = clipRingX(unwrapped, -180, false);
  const westRaw = clipRingX(unwrapped, -180, true);
  const westShifted = westRaw.map(([lng, lat]) => [lng! + 360, lat!]);
  return [eastSide, westShifted].filter((part) => part.length >= 4);
}

/**
 * 셀 묶음 → MultiPolygon 좌표(GeoJSON 순서 [lng, lat], 링은 닫힘 유지).
 * 바깥 링이 날짜변경선을 넘으면 자르고, 구멍이 있는 폴리곤은 그대로 둔다(드묾).
 */
function componentToMultiPolygon(comp: string[]): number[][][][] | null {
  let raw: number[][][][];
  try {
    raw = cellsToMultiPolygon(comp, true) as number[][][][];
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const polygons: number[][][][] = [];
  for (const rings of raw) {
    const outer = rings[0];
    if (!outer || outer.length < 4) continue;
    const holes = rings.slice(1);
    if (holes.length > 0) {
      polygons.push([outer, ...holes]);
      continue;
    }
    const parts = splitRingAtAntimeridian(outer);
    for (const part of parts) polygons.push([part]);
  }
  return polygons.length > 0 ? polygons : null;
}

/**
 * 재밍 셀 목록 → 등급별로 합쳐진 구역 피처.
 * 같은 등급의 이어진 셀은 하나의 MultiPolygon이 되고, 구역별 대표값은
 * 그 구역에서 가장 심한(비율 최대, 같으면 표본 최대) 셀의 값이다.
 * 정렬은 등급(high 먼저) → 비율 내림차순 → 셀 수 내림차순 → id — 날마다 같은 입력이면 같은 순서.
 */
export function buildGpsJamAreas(cells: readonly GpsJamCell[]): GpsJamAreaFeature[] {
  const byLevel: Record<"high" | "medium", GpsJamCell[]> = { high: [], medium: [] };
  for (const cell of cells) {
    if (cell.level === "high") byLevel.high.push(cell);
    else if (cell.level === "medium") byLevel.medium.push(cell);
  }

  const out: GpsJamAreaFeature[] = [];
  for (const level of ["high", "medium"] as const) {
    const list = byLevel[level];
    if (list.length === 0) continue;
    const byHex = new Map(list.map((c) => [c.hex, c] as const));
    for (const comp of connectedComponents(list.map((c) => c.hex))) {
      let worst = byHex.get(comp[0]!)!;
      for (const hex of comp) {
        const cell = byHex.get(hex)!;
        if (
          cell.ratio > worst.ratio ||
          (cell.ratio === worst.ratio && cell.total > worst.total)
        ) {
          worst = cell;
        }
      }
      const coordinates = componentToMultiPolygon(comp);
      if (!coordinates) continue;
      let lat: number;
      let lng: number;
      try {
        [lat, lng] = cellToLatLng(worst.hex);
      } catch {
        continue;
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      out.push({
        polygonLayer: "gps-jam",
        id: `gpsjam-${level}-${worst.hex}`,
        hex: worst.hex,
        ratio: worst.ratio,
        level,
        total: worst.total,
        cellCount: comp.length,
        center: { lat, lng },
        geometry: { type: "MultiPolygon", coordinates },
        fill: gpsJamColor(level),
        name: `GPS ${Math.round(worst.ratio * 100)}%`,
      });
    }
  }

  out.sort(
    (a, b) =>
      LEVEL_RANK[b.level] - LEVEL_RANK[a.level] ||
      b.ratio - a.ratio ||
      b.cellCount - a.cellCount ||
      a.id.localeCompare(b.id),
  );
  return out;
}
