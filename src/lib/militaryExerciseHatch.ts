import type { GeoJsonGeometry, TransportPath } from "@/data/geoTypes";
import { geometryToAccentOutlineAndHatch, type DisputeHatchStyle } from "@/lib/disputeHatch";
import {
  exerciseDomain,
  type ExerciseDomain,
  type MilitaryExercise,
} from "@/lib/militaryExercises";

/**
 * 훈련 구역 성격별 색·빗금.
 * - 해상(maritime): 청록 #22d3ee · 사선 /
 * - 육상(land): 주황 #f59e0b · 역사선 \
 * - 합동(joint): 보라 #a78bfa · 교차 X
 *
 * 첫 화면이 지저분해지지 않게 외곽선·빗금 모두 반투명 톤으로 낮춰 얹는다.
 */
export const EXERCISE_DOMAIN_STYLE: Record<
  ExerciseDomain,
  {
    /** 지도 핀·뱃지·테두리에 쓰는 기준색 */
    color: string;
    outline: string;
    hatch: string;
    pattern: DisputeHatchStyle;
  }
> = {
  maritime: {
    color: "#22d3ee",
    outline: "rgba(34, 211, 238, 0.8)",
    hatch: "rgba(34, 211, 238, 0.3)",
    pattern: "slash",
  },
  land: {
    color: "#f59e0b",
    outline: "rgba(245, 158, 11, 0.8)",
    hatch: "rgba(245, 158, 11, 0.28)",
    pattern: "backslash",
  },
  joint: {
    color: "#a78bfa",
    outline: "rgba(167, 139, 250, 0.78)",
    hatch: "rgba(167, 139, 250, 0.26)",
    pattern: "cross",
  },
};

/** 기존 호출부 호환 — 해상 훈련 기준색 */
export const EXERCISE_OUTLINE = EXERCISE_DOMAIN_STYLE.maritime.outline;
export const EXERCISE_HATCH = EXERCISE_DOMAIN_STYLE.maritime.hatch;

export function exerciseDomainStyle(domain: ExerciseDomain) {
  return EXERCISE_DOMAIN_STYLE[domain] ?? EXERCISE_DOMAIN_STYLE.maritime;
}

function pointToCircleRing(lng: number, lat: number, radiusNm = 12): number[][] {
  const latR = radiusNm / 60;
  const lngR = latR / Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const segs = 24;
  const ring: number[][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    ring.push([lng + lngR * Math.cos(t), lat + latR * Math.sin(t)]);
  }
  return ring;
}

function makeLinePath(
  id: string,
  name: string,
  coords: number[][],
  outlineColor: string,
): TransportPath | null {
  const points = coords
    .map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (points.length < 2) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    id,
    name,
    kind: "dispute-zone",
    scalerank: 1,
    lengthKm: null,
    accentColor: outlineColor,
    bbox: {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
    },
    points,
  };
}

function hatchOpts(domain: ExerciseDomain) {
  const style = exerciseDomainStyle(domain);
  return {
    outlineKind: "dispute-zone" as const,
    hatchKind: "conflict-hatch" as const,
    outlineColor: style.outline,
    hatchColor: style.hatch,
    pattern: style.pattern,
    preferDetailSegments: true,
  };
}

function exerciseToPaths(ex: MilitaryExercise): TransportPath[] {
  const label = ex.title || ex.id;
  const geo = ex.geojson;
  const id = `exercise-${ex.id}`;
  const domain = exerciseDomain(ex);
  const style = exerciseDomainStyle(domain);
  const tag = (paths: TransportPath[]): TransportPath[] => {
    for (const path of paths) {
      path.meta = { ...(path.meta ?? {}), exerciseDomain: domain, exerciseId: ex.id };
    }
    return paths;
  };

  if (geo?.type === "Polygon" || geo?.type === "MultiPolygon") {
    return tag(
      geometryToAccentOutlineAndHatch(id, label, geo as GeoJsonGeometry, hatchOpts(domain)),
    );
  }
  if (geo?.type === "LineString") {
    const path = makeLinePath(
      `dispute-zone-${id}-0`,
      label,
      geo.coordinates as number[][],
      style.outline,
    );
    return path ? tag([path]) : [];
  }
  if (geo?.type === "Point") {
    const [lng, lat] = geo.coordinates;
    if (typeof lng !== "number" || typeof lat !== "number") return [];
    const ring = pointToCircleRing(lng, lat, 12);
    return tag(
      geometryToAccentOutlineAndHatch(
        id,
        label,
        { type: "Polygon", coordinates: [ring] } as GeoJsonGeometry,
        { ...hatchOpts(domain), preferDetailSegments: false },
      ),
    );
  }
  if (ex.lat != null && ex.lng != null) {
    const ring = pointToCircleRing(ex.lng, ex.lat, 12);
    return tag(
      geometryToAccentOutlineAndHatch(
        id,
        label,
        { type: "Polygon", coordinates: [ring] } as GeoJsonGeometry,
        { ...hatchOpts(domain), preferDetailSegments: false },
      ),
    );
  }
  return [];
}

export function militaryExercisesToPaths(exercises: MilitaryExercise[]): TransportPath[] {
  const out: TransportPath[] = [];
  for (const ex of exercises) {
    if (!ex.active) continue;
    out.push(...exerciseToPaths(ex));
  }
  return out;
}

export function findMilitaryExercise(
  exercises: MilitaryExercise[],
  path: TransportPath | null | undefined,
): MilitaryExercise | null {
  if (!path?.id) return null;
  if (!path.id.includes("exercise-")) return null;
  const metaId = path.meta?.exerciseId;
  if (typeof metaId === "string" && metaId) {
    const exact = exercises.find((e) => e.id === metaId);
    if (exact) return exact;
  }
  return (
    exercises.find(
      (e) =>
        path.id === `exercise-${e.id}` ||
        path.id.startsWith(`exercise-${e.id}-`) ||
        path.id.includes(`exercise-${e.id}`),
    ) ?? null
  );
}

/**
 * 훈련의 대표 좌표 — lat/lng가 없으면 도형의 중심점을 쓴다.
 * 콜아웃 마커와 fly-to가 같은 자리를 가리키게.
 */
export function exerciseAnchor(ex: MilitaryExercise): { lat: number; lng: number } | null {
  if (ex.lat != null && ex.lng != null && Number.isFinite(ex.lat) && Number.isFinite(ex.lng)) {
    return { lat: ex.lat, lng: ex.lng };
  }
  const geo = ex.geojson;
  if (!geo) return null;
  if (geo.type === "Point") {
    const [lng, lat] = geo.coordinates;
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    return null;
  }
  const rings: number[][][] = [];
  if (geo.type === "Polygon") {
    const outer = (geo.coordinates as number[][][])[0];
    if (outer) rings.push(outer);
  } else if (geo.type === "MultiPolygon") {
    for (const poly of geo.coordinates as number[][][][]) {
      if (poly[0]) rings.push(poly[0]);
    }
  } else if (geo.type === "LineString") {
    rings.push(geo.coordinates as number[][]);
  }
  let latSum = 0;
  let lngSum = 0;
  let n = 0;
  for (const ring of rings) {
    for (const pt of ring) {
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      latSum += lat;
      lngSum += lng;
      n += 1;
    }
  }
  if (n === 0) return null;
  return { lat: latSum / n, lng: lngSum / n };
}

export function exerciseFlyTarget(ex: MilitaryExercise): {
  lat: number;
  lng: number;
  altitude: number;
} | null {
  const anchor = exerciseAnchor(ex);
  if (!anchor) return null;
  return { lat: anchor.lat, lng: anchor.lng, altitude: 0.85 };
}
