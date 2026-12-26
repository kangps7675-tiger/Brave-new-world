/**
 * 급유기·VIP 집결 기체의 비행 궤적(보라색 트레일)과 콜사인/등록번호 라벨.
 *
 * 지어낸 경로는 만들지 않는다. 점의 출처는 둘뿐이다.
 *  1) D1 `adsb_track_history` — 워커가 실제로 저장한 군용기 위치(30분 버킷)
 *  2) 화면 폴링 세션 링버퍼 — 이 탭이 실제로 받은 `/api/adsb-mil` 좌표
 * 관측된 점이 1개뿐이면 선을 긋지 않고 기체 표시만 남긴다("관측 누적 중").
 */

import { greatCircleKm } from "@/lib/tankerGlobalPlaces";
import {
  tankerVipContactLabel,
  type TankerVipContact,
  type TankerVipSurge,
  type TankerVipTrailPoint,
} from "@/lib/tankerVipSurge";

export const TANKER_SURGE_TRAIL_SOURCE_ID = "tanker-surge-trails-source";
export const TANKER_SURGE_TRAIL_GLOW_LAYER_ID = "tanker-surge-trail-glow";
export const TANKER_SURGE_TRAIL_LINE_LAYER_ID = "tanker-surge-trail-line";
export const TANKER_SURGE_TRAIL_POINT_LAYER_ID = "tanker-surge-trail-points";
export const TANKER_SURGE_TRAIL_LABEL_LAYER_ID = "tanker-surge-trail-labels";

/** 트레일 선 색 — 장식이 아니라 「집결 기체」 표시다 */
export const TANKER_SURGE_TRAIL_COLOR = "#a855f7";
export const TANKER_SURGE_TRAIL_GLOW_COLOR = "#c084fc";

/** 궤적에 남길 수 있는 최대 시간 창 */
export const TANKER_SURGE_TRAIL_MAX_AGE_HOURS = 24;
/** 기체 한 대당 궤적 점 상한 */
export const TANKER_SURGE_TRAIL_MAX_POINTS = 96;
/** 이보다 덜 움직였으면 같은 관측으로 보고 점을 더하지 않는다(km) */
export const TANKER_SURGE_TRAIL_MIN_MOVE_KM = 1.5;
/** D1 이력에서 한 기체당 읽는 점 상한(30분 버킷 × 48 = 24시간) */
export const TANKER_SURGE_TRAIL_HISTORY_MAX_POINTS = 48;
/** 현재 위치와 궤적 끝점이 이 안이면 같은 점으로 본다(km) */
const CURRENT_POINT_MERGE_KM = 0.5;

function isValidTrailPoint(point: TankerVipTrailPoint | null | undefined): point is TankerVipTrailPoint {
  if (!point) return false;
  const { lat, lng } = point;
  if (typeof lat !== "number" || typeof lng !== "number") return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

function timeOf(point: TankerVipTrailPoint): number {
  const ms = Date.parse(point.at ?? "");
  return Number.isFinite(ms) ? ms : Number.NaN;
}

/** 잘못된 좌표를 거르고, 시각이 모두 있으면 시간순으로 세운다 */
export function normalizeTrailPoints(
  points: readonly TankerVipTrailPoint[] | null | undefined,
): TankerVipTrailPoint[] {
  if (!Array.isArray(points) || points.length === 0) return [];
  const clean = points
    .filter(isValidTrailPoint)
    .map((p) => ({ lat: p.lat, lng: p.lng, at: p.at ?? null }));
  if (clean.length > 1 && clean.every((p) => Number.isFinite(timeOf(p)))) {
    clean.sort((a, b) => timeOf(a) - timeOf(b));
  }
  return clean;
}

/**
 * 기체 한 대의 궤적 점 — 관측 이력에 현재 위치를 붙인다.
 * 이력이 없으면 현재 관측 1점뿐이라 선이 생기지 않는다.
 */
export function contactTrailPoints(
  contact: Pick<TankerVipContact, "lat" | "lng" | "trail">,
): TankerVipTrailPoint[] {
  const base = normalizeTrailPoints(contact.trail);
  const current = { lat: contact.lat, lng: contact.lng };
  if (!isValidTrailPoint(current)) return base;
  if (base.length === 0) return [{ ...current, at: null }];
  const last = base[base.length - 1]!;
  if (greatCircleKm(last, current) <= CURRENT_POINT_MERGE_KM) return base;
  return [...base, { ...current, at: null }];
}

/** 목록 칸에 쓰는 궤적 상태 — 관측 점 수와 선 유무 */
export function tankerSurgeTrailStatus(
  contact: Pick<TankerVipContact, "lat" | "lng" | "trail">,
): { points: number; hasLine: boolean } {
  const points = contactTrailPoints(contact).length;
  return { points, hasLine: points >= 2 };
}

/**
 * 두 궤적 출처(D1 이력 + 화면 세션)를 합친다.
 * 같은 시각이거나 1.5 km 안에 머문 관측은 한 점으로 접는다.
 */
export function combineTrailPoints(
  base: readonly TankerVipTrailPoint[] | null | undefined,
  extra: readonly TankerVipTrailPoint[] | null | undefined,
): TankerVipTrailPoint[] {
  const a = normalizeTrailPoints(base);
  const b = normalizeTrailPoints(extra);
  const merged = [...a, ...b];
  if (merged.length <= 1) return merged;
  if (merged.every((p) => Number.isFinite(timeOf(p)))) {
    merged.sort((x, y) => timeOf(x) - timeOf(y));
  }
  const out: TankerVipTrailPoint[] = [];
  for (const point of merged) {
    const last = out[out.length - 1];
    if (last) {
      if (greatCircleKm(last, point) <= TANKER_SURGE_TRAIL_MIN_MOVE_KM) continue;
      const lt = timeOf(last);
      const pt = timeOf(point);
      if (Number.isFinite(lt) && Number.isFinite(pt) && lt === pt) continue;
    }
    out.push(point);
  }
  if (out.length > TANKER_SURGE_TRAIL_MAX_POINTS) {
    return out.slice(-TANKER_SURGE_TRAIL_MAX_POINTS);
  }
  return out;
}

/**
 * 화면 세션 링버퍼 — 폴링으로 실제로 받은 집결 기체의 좌표만 기체별로 쌓는다.
 * buffer는 이 함수가 직접 고친다(기체별 점 배열). 집결에서 빠진 기체는 지운다.
 */
export function mergeObservedSurgeTrails(
  surges: readonly TankerVipSurge[],
  buffer: Map<string, TankerVipTrailPoint[]>,
  observedAtIso: string,
): TankerVipSurge[] {
  if (surges.length === 0) {
    buffer.clear();
    return [];
  }
  const observedMs = Date.parse(observedAtIso);
  const cutoff =
    Number.isFinite(observedMs) ? observedMs - TANKER_SURGE_TRAIL_MAX_AGE_HOURS * 3_600_000 : null;
  const active = new Set<string>();

  const out = surges.map((surge) => ({
    ...surge,
    aircraft: surge.aircraft.map((contact) => {
      const key = (contact.hex || contact.id || "").toLowerCase();
      if (!key) return contact;
      active.add(key);

      const observed: TankerVipTrailPoint = {
        lat: contact.lat,
        lng: contact.lng,
        at: observedAtIso,
      };
      const prev = buffer.get(key) ?? [];
      let next = prev;
      if (isValidTrailPoint(observed)) {
        const last = prev[prev.length - 1];
        const sameTime = last?.at != null && last.at === observedAtIso;
        const moved = !last || greatCircleKm(last, observed) > TANKER_SURGE_TRAIL_MIN_MOVE_KM;
        if (!sameTime && moved) next = [...prev, observed];
      }
      if (cutoff != null) {
        next = next.filter((p) => {
          const t = timeOf(p);
          return !Number.isFinite(t) || t >= cutoff;
        });
      }
      if (next.length > TANKER_SURGE_TRAIL_MAX_POINTS) {
        next = next.slice(-TANKER_SURGE_TRAIL_MAX_POINTS);
      }
      buffer.set(key, next);

      const trail = combineTrailPoints(contact.trail, next);
      return trail.length > 0 ? { ...contact, trail } : contact;
    }),
  }));

  for (const key of [...buffer.keys()]) {
    if (!active.has(key)) buffer.delete(key);
  }
  return out;
}

export type TankerTrailHistoryRow = {
  hex: string;
  lat: number;
  lng: number;
  sampledAt?: string | null;
  at?: string | null;
};

/** D1 `adsb_track_history` 행을 집결 기체의 trail로 붙인다. 행에 없는 기체는 그대로 둔다. */
export function attachSurgeTrailsFromHistory(
  surges: readonly TankerVipSurge[],
  rows: readonly TankerTrailHistoryRow[] | null | undefined,
  maxPointsPerHex: number = TANKER_SURGE_TRAIL_HISTORY_MAX_POINTS,
): TankerVipSurge[] {
  if (surges.length === 0 || !Array.isArray(rows) || rows.length === 0) return [...surges];
  const byHex = new Map<string, TankerVipTrailPoint[]>();
  for (const row of rows) {
    if (!row) continue;
    const key = (row.hex || "").toLowerCase();
    if (!key) continue;
    const lat = Number(row.lat);
    const lng = Number(row.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lat === 0 && lng === 0) continue;
    const list = byHex.get(key) ?? [];
    list.push({ lat, lng, at: row.sampledAt ?? row.at ?? null });
    byHex.set(key, list);
  }
  if (byHex.size === 0) return [...surges];

  return surges.map((surge) => ({
    ...surge,
    aircraft: surge.aircraft.map((contact) => {
      const key = (contact.hex || contact.id || "").toLowerCase();
      const points = byHex.get(key);
      if (!key || !points || points.length === 0) return contact;
      const trail = normalizeTrailPoints(points).slice(-Math.max(1, maxPointsPerHex));
      return trail.length > 0 ? { ...contact, trail } : contact;
    }),
  }));
}

/** 날짜변경선을 넘는 선은 끊는다 — 한 선으로 이으면 지도가 지구를 한 바퀴 가로지른다 */
function splitAtAntimeridian(points: readonly TankerVipTrailPoint[]): TankerVipTrailPoint[][] {
  const segments: TankerVipTrailPoint[][] = [];
  let current: TankerVipTrailPoint[] = [];
  for (const point of points) {
    const prev = current[current.length - 1];
    if (prev && Math.abs(point.lng - prev.lng) > 180) {
      if (current.length > 0) segments.push(current);
      current = [];
    }
    current.push(point);
  }
  if (current.length > 0) segments.push(current);
  return segments;
}

/**
 * 집결 경보에 포함된 기체만 트레일 선과 라벨 점으로 그린다.
 * 선은 관측 점이 2개 이상일 때만 나온다 — 점 1개면 LineString 기능 자체를 만들지 않는다.
 */
export function buildTankerSurgeTrailGeoJson(
  surges: readonly TankerVipSurge[] | null | undefined,
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  if (!Array.isArray(surges) || surges.length === 0) {
    return { type: "FeatureCollection", features };
  }
  for (const surge of surges) {
    if (!surge) continue;
    for (const contact of surge.aircraft) {
      if (!contact) continue;
      const points = contactTrailPoints(contact);
      const label = tankerVipContactLabel(contact);
      const hex = (contact.hex || contact.id || "").toLowerCase();
      const pointCount = points.length;

      if (pointCount >= 2) {
        for (const segment of splitAtAntimeridian(points)) {
          if (segment.length < 2) continue;
          features.push({
            type: "Feature",
            geometry: {
              type: "LineString",
              coordinates: segment.map((p) => [p.lng, p.lat]),
            },
            properties: {
              kind: "trail",
              hex,
              label,
              surgeId: surge.regionId,
              detectionMode: surge.detectionMode,
              points: pointCount,
            },
          });
        }
      }

      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [contact.lng, contact.lat] },
        properties: {
          kind: "aircraft",
          hex,
          label,
          surgeId: surge.regionId,
          detectionMode: surge.detectionMode,
          points: pointCount,
          trailSingle: pointCount < 2 ? 1 : 0,
        },
      });
    }
  }
  return { type: "FeatureCollection", features };
}
