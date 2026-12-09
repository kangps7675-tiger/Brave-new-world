/**
 * 항로 구간별 현장 신호 · 해상 파고, GPS 교란, 위장·암흑 선단.
 *
 * 세 신호 모두 공개·무료 데이터다. 숫자는 "지금 이 구간 근처에 그런 게 몇 건 있나"만
 * 말하고, 실제 항행 위험을 확정하지 않는다. 그래서 화면에도 건수와 출처 날짜를 같이 적는다.
 */

import { cellToLatLng } from "h3-js";
import { distanceNm } from "@/lib/seaRoutes";
import type { GpsJamCell, GpsJamLevel } from "@/lib/gpsJam";
import type { SeaStatePoint } from "@/lib/seaState";

export type SegLike = { id: string; points: ReadonlyArray<readonly [number, number]> };

function midpoint(points: SegLike["points"]): { lat: number; lng: number } {
  if (points.length === 0) return { lat: 0, lng: 0 };
  const mid = points[Math.floor(points.length / 2)]!;
  return { lat: mid[0], lng: mid[1] };
}

/** 구간을 대표하는 한 점 · 파고·교란을 묻는 좌표로 쓴다. */
export function segmentMidpoint(segment: SegLike): { lat: number; lng: number } {
  return midpoint(segment.points);
}

/**
 * 파고를 물을 지점 목록. 구간 중간점을 순서대로 보되, 이미 고른 점과 minNm 안쪽이면 건너뛴다.
 * 긴 항로에서도 외부 호출 한 번에 들어가는 개수로 줄인다.
 */
export function seaStateSamples(
  segments: readonly SegLike[],
  maxPoints = 10,
  minNm = 80,
): Array<{ lat: number; lng: number }> {
  const out: Array<{ lat: number; lng: number }> = [];
  for (const s of segments) {
    const p = midpoint(s.points);
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
    if (out.some((q) => distanceNm([q.lat, q.lng], [p.lat, p.lng]) < minNm)) continue;
    out.push(p);
    if (out.length >= maxPoints) break;
  }
  return out;
}

/** 각 구간에 가장 가까운 파고 지점을 붙인다. 값이 비어 있으면 null. */
export function attachSeaState(
  segments: readonly SegLike[],
  points: readonly SeaStatePoint[],
): Record<string, SeaStatePoint | null> {
  const out: Record<string, SeaStatePoint | null> = {};
  for (const s of segments) {
    const p = midpoint(s.points);
    let best: SeaStatePoint | null = null;
    let bestNm = Infinity;
    for (const q of points) {
      const d = distanceNm([p.lat, p.lng], [q.lat, q.lng]);
      if (d < bestNm) {
        bestNm = d;
        best = q;
      }
    }
    out[s.id] = best && (best.hsM !== null || best.windMs !== null) ? best : null;
  }
  return out;
}

export type GpsJamSignal = {
  high: number;
  medium: number;
  worstRatio: number | null;
  worstLevel: GpsJamLevel | null;
};

const EMPTY_GPS: GpsJamSignal = { high: 0, medium: 0, worstRatio: null, worstLevel: null };

/** H3 셀 중심 좌표. 같은 셀을 여러 구간에서 다시 계산하지 않도록 한 번만 푼다. */
function cellCenters(cells: readonly GpsJamCell[]): Array<{ lat: number; lng: number; ratio: number; level: GpsJamLevel }> {
  const out: Array<{ lat: number; lng: number; ratio: number; level: GpsJamLevel }> = [];
  for (const c of cells) {
    try {
      const [lat, lng] = cellToLatLng(c.hex);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        out.push({ lat, lng, ratio: c.ratio, level: c.level });
      }
    } catch {
      /* 잘못된 hex는 건너뛴다 */
    }
  }
  return out;
}

function minDistanceToPathNm(
  p: { lat: number; lng: number },
  points: SegLike["points"],
): number {
  let best = Infinity;
  for (const q of points) {
    const d = distanceNm([p.lat, p.lng], [q[0], q[1]]);
    if (d < best) best = d;
  }
  return best;
}

/**
 * 구간 근처 GPS 교란 셀 수. GPSJam은 항공기가 보고한 이상 비율이라
 * 해상 재밍 자체가 아니라 "그 일대 전파 환경이 나빴다"는 간접 신호다.
 */
export function gpsJamBySegment(
  segments: readonly SegLike[],
  cells: readonly GpsJamCell[],
  radiusNm = 120,
): Record<string, GpsJamSignal> {
  const centers = cellCenters(cells);
  const out: Record<string, GpsJamSignal> = {};
  for (const s of segments) {
    let high = 0;
    let medium = 0;
    let worstRatio: number | null = null;
    let worstLevel: GpsJamLevel | null = null;
    for (const c of centers) {
      if (minDistanceToPathNm(c, s.points) > radiusNm) continue;
      if (c.level === "high") high += 1;
      else if (c.level === "medium") medium += 1;
      if (worstRatio === null || c.ratio > worstRatio) {
        worstRatio = c.ratio;
        worstLevel = c.level;
      }
    }
    out[s.id] = high + medium === 0 ? EMPTY_GPS : { high, medium, worstRatio, worstLevel };
  }
  return out;
}

export type DisguisedSignal = {
  count: number;
  names: string[];
  sanctionsMatched: number;
};

/** 구간 근처 위장·암흑 선단 (AIS_Tracker 시드 기준 최근 확인 위치) */
export function disguisedBySegment(
  segments: readonly SegLike[],
  vessels: ReadonlyArray<{
    id: string;
    shipName: string;
    lat: number;
    lng: number;
    sanctionsMatch?: unknown;
  }>,
  radiusNm = 150,
): Record<string, DisguisedSignal> {
  const out: Record<string, DisguisedSignal> = {};
  for (const s of segments) {
    const near = vessels.filter((v) => {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) return false;
      return minDistanceToPathNm({ lat: v.lat, lng: v.lng }, s.points) <= radiusNm;
    });
    out[s.id] = {
      count: near.length,
      names: near.slice(0, 4).map((v) => v.shipName),
      sanctionsMatched: near.filter((v) => Boolean(v.sanctionsMatch)).length,
    };
  }
  return out;
}
