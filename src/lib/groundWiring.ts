/**
 * 지상 전략 시설 ↔ 파이프라인·전력망 배선 매칭 — 순수 함수만 둔다.
 *
 * 배선 원천은 이미 지구본에 있는 공개 정적 자료다.
 *   - GEM 송유관·가스관·해저관 (`oil-pipeline` / `gas-pipeline` / `subsea-pipeline`)
 *   - 해저케이블 경로 (`submarine-cable`, 통신·데이터 축)
 *   - CRINK OSM 인프라 (`crink-infra` + meta.crinkCategory `power-line` / `pipeline` / `power` / `telecom`)
 *   - 줌 9+ 온디맨드 Overpass 결과(같은 `crink-infra` 모양으로 바꿔 넣는다 — 전력·배관·통신·철도 인입선 4축)
 *
 * 실시간 유량 센서가 아니다. 시설과 선의 "연결"은 공개 지도 위에서 선이 시설 반경
 * 안을 지나는지로 판정한 근사이며, 그 사실을 화면에도 그대로 적는다.
 */

import type { Feature, FeatureCollection, LineString } from "geojson";
import type { TransportPath } from "@/data/geoTypes";
import type { GroundFacility } from "@/data/groundFacilities";
import { splitAntimeridianCoordinates } from "@/lib/antimeridianLine";
import type { InfraOsmLineKind } from "@/lib/groundOsmInfra";

export type GroundWiringKind =
  | "oil"
  | "gas"
  | "subsea"
  | "power"
  | "pipeline"
  | "telecom"
  | "rail";

/** 이 선로가 어느 공개 자료에서 왔는지 — 카드에 출처를 밝힌다. */
export type GroundWiringSource = "GEM" | "CRINK-OSM" | "OSM-Overpass" | "SubmarineCable";

export const GROUND_WIRING_SOURCE_LABEL: Record<GroundWiringSource, string> = {
  GEM: "Global Energy Monitor (GEM)",
  "CRINK-OSM": "CRINK OSM 인프라 추출",
  "OSM-Overpass": "OpenStreetMap Overpass (실시간 조회)",
  SubmarineCable: "공개 해저케이블 데이터(TeleGeography 기반)",
};

export const GROUND_WIRING_KIND_LABEL: Record<GroundWiringKind, { ko: string; en: string }> = {
  oil: { ko: "송유관", en: "Oil pipeline" },
  gas: { ko: "가스관", en: "Gas pipeline" },
  subsea: { ko: "해저 파이프라인", en: "Subsea pipeline" },
  power: { ko: "고압 송전선·변전소", en: "HV power line / substation" },
  pipeline: { ko: "OSM 파이프라인", en: "OSM pipeline" },
  telecom: { ko: "통신·데이터 선로", en: "Telecom / data line" },
  rail: { ko: "철도 인입선", en: "Rail spur / siding" },
};

export const GROUND_WIRING_COLORS: Record<GroundWiringKind, string> = {
  oil: "#fb923c",
  gas: "#38bdf8",
  subsea: "#2dd4bf",
  power: "#f59e0b",
  pipeline: "#22d3ee",
  telecom: "#a78bfa",
  rail: "#94a3b8",
};

/** 카드 요약용 4축 — 전력·배관·통신·철도 */
export type GroundWiringAxis = "power" | "pipeline" | "telecom" | "rail";

export const GROUND_WIRING_AXIS_LABEL: Record<GroundWiringAxis, { ko: string; en: string }> = {
  power: { ko: "전력", en: "Power" },
  pipeline: { ko: "배관", en: "Pipeline" },
  telecom: { ko: "통신", en: "Telecom" },
  rail: { ko: "철도", en: "Rail" },
};

export const GROUND_WIRING_AXIS_COLOR: Record<GroundWiringAxis, string> = {
  power: "#f59e0b",
  pipeline: "#22d3ee",
  telecom: "#a78bfa",
  rail: "#94a3b8",
};

/** 배선 종류 → 4축 */
export function wiringAxisOfKind(kind: GroundWiringKind): GroundWiringAxis {
  if (kind === "power") return "power";
  if (kind === "telecom") return "telecom";
  if (kind === "rail") return "rail";
  return "pipeline";
}

/**
 * 선택 시설 카드용 — OSM Overpass 실측 배선만 4축으로 센다.
 * (GEM·CRINK·해저케이블은 다른 출처라 여기 수에 섞지 않는다)
 */
export function summarizeOsmWiringAxes(
  matches: readonly Pick<GroundWiringMatch, "kind" | "source">[],
): Record<GroundWiringAxis, number> {
  const counts: Record<GroundWiringAxis, number> = { power: 0, pipeline: 0, telecom: 0, rail: 0 };
  for (const m of matches) {
    if (m.source !== "OSM-Overpass") continue;
    counts[wiringAxisOfKind(m.kind)] += 1;
  }
  return counts;
}

export const GROUND_WIRING_ALERT_COLORS = {
  critical: "#ff3b30",
  warning: "#ff9a3c",
} as const;

/** 시설 안을 지나거나 바로 곁(기점)을 지나는 선으로 보는 거리. 시설 좌표는 ±수 km 근사값. */
export const GROUND_WIRING_ON_SITE_KM = 10;
/** 시설에서 조금 떨어진 곳을 지나지만 인접 선로로 묶어 보여 줄 거리. 좁게(25km) 잡는다. */
export const GROUND_WIRING_NEARBY_KM = 25;

export const GROUND_WIRING_DISCLAIMER_KO =
  "정적 공개 인프라 맵(GEM·OSM·CRINK) 기준 · 실시간 유량·전력량 센서 아님 · 기지 내부 지하망 미확인";
export const GROUND_WIRING_DISCLAIMER_EN =
  "Static public infrastructure maps (GEM·OSM·CRINK) · not live flow or power sensors · interior/base underground lines unknown";

export const GROUND_WIRING_NO_DATA_KO = "공개 배선 데이터 없음(미확인)";
export const GROUND_WIRING_NO_DATA_EN = "No public wiring data (unverified)";

/** 선로의 출처 분류 — GEM / CRINK OSM / OSM Overpass / 해저케이블 */
export function wiringSourceOfPath(path: TransportPath): GroundWiringSource {
  if (String(path.meta?.source ?? "") === "osm-overpass") return "OSM-Overpass";
  if (path.kind === "submarine-cable") return "SubmarineCable";
  if (path.kind === "oil-pipeline" || path.kind === "gas-pipeline" || path.kind === "subsea-pipeline") {
    return String(path.id).startsWith("osm-pipe-") ? "OSM-Overpass" : "GEM";
  }
  return "CRINK-OSM";
}

/** 이 path가 배선(파이프라인·전력망·통신·철도 인입선)이면 그 종류를 돌려준다. */
export function wiringKindOfPath(path: TransportPath | null | undefined): GroundWiringKind | null {
  if (!path || typeof path !== "object") return null;
  if (path.kind === "oil-pipeline") return "oil";
  if (path.kind === "gas-pipeline") return "gas";
  if (path.kind === "subsea-pipeline") return "subsea";
  // 해저케이블 경로는 통신·데이터 축에 붙인다
  if (path.kind === "submarine-cable") return "telecom";
  if (path.kind === "crink-infra") {
    const cat = String(path.meta?.crinkCategory ?? "");
    if (cat === "power-line" || cat === "power") return "power";
    if (cat === "pipeline") return "pipeline";
    if (cat === "telecom") return "telecom";
    // 철도는 OSM Overpass의 인입선·화물선만 축으로 센다(CRINK 일반 철도망은 제외)
    if (cat === "rail" && String(path.meta?.source ?? "") === "osm-overpass") return "rail";
  }
  return null;
}

export function isWiringPath(path: TransportPath | null | undefined): boolean {
  return wiringKindOfPath(path) != null;
}

function toRad(d: number): number {
  return (d * Math.PI) / 180;
}

/** 경도 차를 [-180, 180)로 접는다 — 날짜변경선 건너는 선(179°↔-179°)도 짧은 쪽으로 잰다. */
function wrapLngDelta(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}

/** 점→선분 거리(km). 시설 위도 기준 등장방형 근사를 쓴다(수십 km 판정에 충분). */
export function pointToSegmentKm(
  lat: number,
  lng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const kx = 111.32 * Math.cos(toRad(lat));
  const ky = 110.57;
  const ax = wrapLngDelta(aLng - lng) * kx;
  const ay = (aLat - lat) * ky;
  const bx = wrapLngDelta(bLng - lng) * kx;
  const by = (bLat - lat) * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-12) return Math.sqrt(ax * ax + ay * ay);
  let t = -(ax * dx + ay * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = ax + dx * t;
  const py = ay + dy * t;
  return Math.sqrt(px * px + py * py);
}

/** 시설 좌표에서 선(점 1개면 그 점)까지의 최단 거리(km). */
export function pathDistanceToFacilityKm(
  path: Pick<TransportPath, "points">,
  facility: { lat: number; lng: number },
): number {
  const pts = path.points;
  if (!pts || pts.length === 0) return Infinity;
  if (pts.length === 1) {
    return pointToSegmentKm(
      facility.lat,
      facility.lng,
      pts[0].lat,
      pts[0].lng,
      pts[0].lat,
      pts[0].lng,
    );
  }
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const d = pointToSegmentKm(
      facility.lat,
      facility.lng,
      pts[i].lat,
      pts[i].lng,
      pts[i + 1].lat,
      pts[i + 1].lng,
    );
    if (d < best) best = d;
  }
  return best;
}

/** bbox로 먼저 거른다 — 시설 반경(nearbyKm) 밖이면 거리 계산을 건너뛴다. */
export function pathMayReachFacility(
  path: Pick<TransportPath, "bbox">,
  facility: { lat: number; lng: number },
  nearbyKm: number,
): boolean {
  const b = path.bbox;
  if (!b) return true;
  // 날짜변경선을 건너는 선은 bbox가 -180..180을 통째로 덮는다 — bbox 필터를 건너뛴다
  if (b.maxLng - b.minLng > 180) return true;
  const latPad = nearbyKm / 111;
  const lngPad = nearbyKm / (111 * Math.max(0.05, Math.cos(toRad(facility.lat))));
  return !(
    facility.lat < b.minLat - latPad ||
    facility.lat > b.maxLat + latPad ||
    facility.lng < b.minLng - lngPad ||
    facility.lng > b.maxLng + lngPad
  );
}

export type GroundWiringMatch = {
  pathId: string;
  name: string;
  kind: GroundWiringKind;
  source: GroundWiringSource;
  distanceKm: number;
  attachment: "on-site" | "nearby";
};

function pathName(path: TransportPath): string {
  return (path.name && String(path.name).trim()) || path.id;
}

function roundKm(km: number): number {
  return Math.round(km * 10) / 10;
}

/**
 * 시설 하나에 물린 배선 목록(가까운 순). `on-site`는 시설 반경 10km 안을 지나는 선,
 * `nearby`는 40km 안. 그 바깥은 연결로 보지 않는다.
 */
export function matchFacilityWiring(
  facility: Pick<GroundFacility, "lat" | "lng">,
  paths: readonly TransportPath[],
  opts?: { onSiteKm?: number; nearbyKm?: number; max?: number },
): GroundWiringMatch[] {
  const onSiteKm = opts?.onSiteKm ?? GROUND_WIRING_ON_SITE_KM;
  const nearbyKm = opts?.nearbyKm ?? GROUND_WIRING_NEARBY_KM;
  const max = opts?.max ?? 24;
  const out: GroundWiringMatch[] = [];
  const seen = new Set<string>();
  for (const path of paths) {
    const kind = wiringKindOfPath(path);
    if (!kind) continue;
    if (seen.has(path.id)) continue;
    if (!pathMayReachFacility(path, facility, nearbyKm)) continue;
    const km = pathDistanceToFacilityKm(path, facility);
    if (km > nearbyKm) continue;
    seen.add(path.id);
    out.push({
      pathId: path.id,
      name: pathName(path),
      kind,
      source: wiringSourceOfPath(path),
      distanceKm: roundKm(km),
      attachment: km <= onSiteKm ? "on-site" : "nearby",
    });
  }
  out.sort((a, b) => a.distanceKm - b.distanceKm);
  return out.slice(0, max);
}

/** 위와 같되 원본 path까지 함께 돌려준다(지도 하이라이트용). */
export function matchFacilityWiringPaths(
  facility: Pick<GroundFacility, "lat" | "lng">,
  paths: readonly TransportPath[],
  opts?: { onSiteKm?: number; nearbyKm?: number; max?: number },
): Array<{ path: TransportPath; match: GroundWiringMatch }> {
  const matches = matchFacilityWiring(facility, paths, opts);
  const byId = new Map<string, TransportPath>();
  for (const p of paths) if (!byId.has(p.id)) byId.set(p.id, p);
  const out: Array<{ path: TransportPath; match: GroundWiringMatch }> = [];
  for (const m of matches) {
    const path = byId.get(m.pathId);
    if (path) out.push({ path, match: m });
  }
  return out;
}

export type GroundWiringAlertLevel = "critical" | "warning";

function worstAlert(a: GroundWiringAlertLevel | null, b: GroundWiringAlertLevel | null) {
  if (a === "critical" || b === "critical") return "critical";
  if (a === "warning" || b === "warning") return "warning";
  return null;
}

export type GroundWiringFeatureProps = {
  pathId: string;
  name: string;
  kind: GroundWiringKind;
  source: GroundWiringSource;
  alert: "" | GroundWiringAlertLevel;
  color: string;
};

/**
 * 시설에 물린 모든 배선(상시 발광 레이어). 경고가 잡힌 시설에 붙은 선은 `alert`를 단다.
 * `facilities`에는 경고 여부(`alertById`)를 함께 넘긴다.
 */
export function buildAttachedWiringFeatureCollection(
  facilities: readonly Pick<GroundFacility, "id" | "lat" | "lng">[],
  paths: readonly TransportPath[],
  alertById?: ReadonlyMap<string, GroundWiringAlertLevel>,
  opts?: { nearbyKm?: number },
): FeatureCollection<LineString> {
  const nearbyKm = opts?.nearbyKm ?? GROUND_WIRING_NEARBY_KM;
  const features: Feature<LineString>[] = [];
  for (const path of paths) {
    const kind = wiringKindOfPath(path);
    if (!kind) continue;
    if (!path.points || path.points.length < 2) continue;
    let alert: GroundWiringAlertLevel | null = null;
    let attached = false;
    for (const f of facilities) {
      if (!pathMayReachFacility(path, f, nearbyKm)) continue;
      if (pathDistanceToFacilityKm(path, f) > nearbyKm) continue;
      attached = true;
      alert = worstAlert(alert, alertById?.get(f.id) ?? null);
      if (alert === "critical") break;
    }
    if (!attached) continue;
    const pieces = splitAntimeridianCoordinates(path.points.map((p) => [p.lng, p.lat]));
    for (const coordinates of pieces) {
      if (coordinates.length < 2) continue;
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates },
        properties: {
          pathId: path.id,
          name: pathName(path),
          kind,
          source: wiringSourceOfPath(path),
          alert: alert ?? "",
          color: alert
            ? GROUND_WIRING_ALERT_COLORS[alert]
            : GROUND_WIRING_COLORS[kind],
        },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

/** 선택한 시설에 물린 배선만 강하게 그리는 하이라이트 GeoJSON. */
export function buildHighlightWiringFeatureCollection(
  connected: ReadonlyArray<{ path: TransportPath; match: GroundWiringMatch }>,
  alert?: GroundWiringAlertLevel | null,
): FeatureCollection<LineString> {
  const features: Feature<LineString>[] = [];
  for (const { path, match } of connected) {
    if (!path.points || path.points.length < 2) continue;
    const pieces = splitAntimeridianCoordinates(path.points.map((p) => [p.lng, p.lat]));
    for (const coordinates of pieces) {
      if (coordinates.length < 2) continue;
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates },
        properties: {
          pathId: path.id,
          name: pathName(path),
          kind: match.kind,
          source: match.source,
          alert: alert ?? "",
          color: alert
            ? GROUND_WIRING_ALERT_COLORS[alert]
            : GROUND_WIRING_COLORS[match.kind],
        },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

/**
 * OSM Overpass 온디맨드 결과를 TransportPath 모양으로 바꾼다.
 * `wiringKindOfPath`가 알아보도록 crink-infra + crinkCategory를 붙인다.
 * 4축 매핑: power-* → power-line · pipeline → pipeline · telecom-line → telecom · rail → rail
 */
export function osmInfraLineToTransportPath(line: {
  id: string;
  kind: InfraOsmLineKind;
  name?: string | null;
  voltage?: number | null;
  substance?: string | null;
  points: Array<{ lat: number; lng: number }>;
}): TransportPath {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of line.points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  const crinkCategory =
    line.kind === "pipeline"
      ? "pipeline"
      : line.kind === "telecom-line"
        ? "telecom"
        : line.kind === "rail"
          ? "rail"
          : "power-line";
  return {
    id: `osm-infra-${line.id}`,
    kind: "crink-infra",
    name: line.name ?? null,
    scalerank: 3,
    lengthKm: null,
    accentColor: undefined,
    bbox: { minLat, minLng, maxLat, maxLng },
    points: line.points.map((p) => ({ lat: p.lat, lng: p.lng })),
    meta: {
      crinkCategory,
      source: "osm-overpass",
      voltage: line.voltage ?? null,
      substance: line.substance ?? null,
    },
  };
}
