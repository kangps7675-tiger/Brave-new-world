/**
 * 지리 데이터 집계 — 순수 함수 모음(Web Worker와 메인 스레드 폴백이 같은 코드를 쓴다).
 *
 * 「극도로 동적인 웹」 4대 기반 ②: 무거운 좌표 필터·클러스터링·시간창 집계를
 * Web Worker로 넘긴다. 이 파일에는 DOM·브라우저 의존이 전혀 없어
 * worker 번들과 메인 스레드 어디서든 같은 결과를 낸다.
 */

export type GeoPointLike = {
  id?: string;
  lat: number;
  lng: number;
  at?: number;
  kind?: string;
  [key: string]: unknown;
};

export type GeoBbox = { minLat: number; maxLat: number; minLng: number; maxLng: number };

export type GeoGridCell = {
  key: string;
  lat: number;
  lng: number;
  count: number;
  ids: string[];
};

export type GeoKindCount = { kind: string; count: number };

function isFinitePoint(p: GeoPointLike | null | undefined): p is GeoPointLike {
  return Boolean(p) && Number.isFinite(p!.lat) && Number.isFinite(p!.lng);
}

/** 경도 차 — 날짜변경선(±180)을 가로지르는 짧은 쪽 */
export function longitudeDelta(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, 360 - diff);
}

/** 사각형 안의 점만 — 경도가 minLng > maxLng로 감긴 상자도 처리한다 */
export function filterPointsInBbox<T extends GeoPointLike>(points: readonly T[], bbox: GeoBbox): T[] {
  const { minLat, maxLat, minLng, maxLng } = bbox;
  const out: T[] = [];
  const wraps = minLng > maxLng;
  for (const p of points) {
    if (!isFinitePoint(p)) continue;
    if (p.lat < minLat || p.lat > maxLat) continue;
    const lngOk = wraps ? p.lng >= minLng || p.lng <= maxLng : p.lng >= minLng && p.lng <= maxLng;
    if (lngOk) out.push(p);
  }
  return out;
}

const EARTH_RADIUS_KM = 6371;

/** Haversine 거리(km) */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** 중심에서 km 반경 안의 점 */
export function filterPointsWithinKm<T extends GeoPointLike>(
  points: readonly T[],
  center: { lat: number; lng: number },
  km: number,
): T[] {
  if (!Number.isFinite(km) || km <= 0) return [];
  const out: T[] = [];
  for (const p of points) {
    if (!isFinitePoint(p)) continue;
    if (haversineKm(center.lat, center.lng, p.lat, p.lng) <= km) out.push(p);
  }
  return out;
}

/**
 * 격자 클러스터링 — lat/lng를 `cellDeg` 격자로 묶어 칸별 중심·건수·id를 돌려준다.
 * 결과 순서는 key 오름차순으로 고정(같은 입력 → 같은 출력).
 */
export function clusterPointsOnGrid<T extends GeoPointLike>(
  points: readonly T[],
  cellDeg: number,
): GeoGridCell[] {
  if (!Number.isFinite(cellDeg) || cellDeg <= 0) return [];
  const buckets = new Map<
    string,
    { key: string; sumLat: number; sumLng: number; count: number; ids: string[] }
  >();
  for (const p of points) {
    if (!isFinitePoint(p)) continue;
    const row = Math.floor(p.lat / cellDeg);
    const col = Math.floor(p.lng / cellDeg);
    const key = `${row}:${col}`;
    let b = buckets.get(key);
    if (!b) {
      b = { key, sumLat: 0, sumLng: 0, count: 0, ids: [] };
      buckets.set(key, b);
    }
    b.sumLat += p.lat;
    b.sumLng += p.lng;
    b.count += 1;
    if (typeof p.id === "string" && p.id.length > 0) b.ids.push(p.id);
  }
  return [...buckets.values()]
    .map((b) => ({
      key: b.key,
      lat: b.sumLat / b.count,
      lng: b.sumLng / b.count,
      count: b.count,
      ids: b.ids,
    }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** 시간창(now-windowMs ~ now) 안의 점을 kind별로 센다 — 많은 쪽부터, 같으면 kind 순. */
export function aggregateByKindInTimeWindow<T extends GeoPointLike>(
  points: readonly T[],
  opts: { now: number; windowMs: number },
): GeoKindCount[] {
  const { now, windowMs } = opts;
  if (!Number.isFinite(now) || !Number.isFinite(windowMs) || windowMs <= 0) return [];
  const from = now - windowMs;
  const counts = new Map<string, number>();
  for (const p of points) {
    if (!isFinitePoint(p)) continue;
    const at = typeof p.at === "number" ? p.at : NaN;
    if (!Number.isFinite(at) || at < from || at > now) continue;
    const kind = typeof p.kind === "string" && p.kind.length > 0 ? p.kind : "unknown";
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
}
