/**
 * 미사일 · 발사체 낙하/탄착 위험구역 전용 레이어 — 순수 함수만 둔다(React·네트워크 없음).
 *
 * 입력은 두 API 응답의 `launchHazards`(/api/navarea · /api/notam 의 글로벌 발사 사전 징후)와
 * /api/navarea 의 `features`(실제 지오메트리)다. 두 응답이 서로 다른 모양이어도 여기서
 * 한 모델(LaunchHazardZone)로 합친다.
 *
 * 지키는 선(2026-12-25):
 *  - 원문에 없는 좌표 · 반경 · 도형을 만들지 않는다.
 *    · "AREA BOUNDED BY" 꼭짓점 → 실제 폴리곤
 *    · "RADIUS OF x NM" / "WITHIN x SEA MILES" → 그 반경의 원
 *    · 좌표만 있고 반경이 없으면 → 점 표식만(십자)
 *  - 중국 해사국 공고는 발행처가 따로 있어 제목·기관을 "NAVAREA XI"로 덮지 않는다.
 *  - 발사 · 피격 여부는 카드에서 단정하지 않는다(공식 항행경고 · NOTAM 문구만 적는다).
 */

import type { Geometry } from "geojson";
import type { TransportPath } from "@/data/geoTypes";
import { geometryHatchPathsOnly } from "@/lib/disputeHatch";
import {
  NAVAREA_SOURCE_URLS,
  launchAuthorityShort,
  type LaunchHazardKind,
  type LaunchHazardPrecursor,
  type LaunchHazardSource,
} from "@/lib/globalMissileWatch";
export type { LaunchHazardPrecursor } from "@/lib/globalMissileWatch";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import { militaryZoneBaseId, parseZoneSchedule } from "@/lib/militaryZonePolygons";
import { extractChinaMsaCoords, parseChinaMsaWindow } from "@/lib/navarea/chinaMsa";

/** 택티컬 적색(점선 경계) + 앰버(빗금) — 전투(빨강 실선)·군사통제(앰버 실선)와 눈으로 갈린다 */
export const LAUNCH_HAZARD_OUTLINE = "rgba(255, 82, 82, 0.98)";
export const LAUNCH_HAZARD_HATCH = "rgba(251, 146, 60, 0.42)";
export const LAUNCH_HAZARD_POINT = "rgba(255, 99, 71, 1)";

export const LAUNCH_HAZARD_DISCLAIMER = {
  ko: "공식 항행경고·NOTAM 통보 구역 표시. 발사·피격 여부는 공식 확인 전 단정하지 않습니다.",
  en: "Official navigational-warning / NOTAM hazard zone. Launch or strike is not asserted until officially confirmed.",
} as const;

export type LaunchHazardShape =
  | { type: "polygon"; ring: [number, number][] }
  | { type: "line"; coords: [number, number][] }
  | { type: "circle"; lat: number; lng: number; radiusNm: number }
  | { type: "point"; lat: number; lng: number };

export type LaunchHazardGeometryKind =
  | "polygon"
  | "multipolygon"
  | "circle"
  | "line"
  | "point"
  | "none";

export type LaunchHazardZone = {
  /** 경보 id (navarea 는 `#N.M` 접미사를 뗀 기본 id) */
  id: string;
  source: LaunchHazardSource;
  /** 발행 기관 코드 — jhod · nga · msa · faa-tfr · faa-nas-status */
  sourceKey: string | null;
  kind: LaunchHazardKind;
  region: string | null;
  /** 경보 번호 그대로 (예: XI-26-0539 · CN-26-HN274 · faa-tfr-6-1403) */
  warningId: string;
  /** 발행 시각(UTC ISO) — 없으면 null */
  warningDate: string | null;
  windowFrom: string | null;
  windowTo: string | null;
  lat: number | null;
  lng: number | null;
  geometryType: LaunchHazardGeometryKind;
  radiusNm: number | null;
  /** 한 줄 원문 발췌(카드용) */
  text: string;
  /** 원문 전문(브리프용) */
  description: string;
  /** 확인된 공식 원문 페이지만 */
  sourceUrl: string | null;
  shapes: LaunchHazardShape[];
  /** 도형 근거 — 원문 꼭짓점 / 응답 지오메트리 / 좌표점 / 없음 */
  shapeSource: "text-vertices" | "geometry" | "point" | "none";
};

/* ───────────────────────── API 응답 파싱 ───────────────────────── */

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isGeometryObject(v: unknown): v is Geometry {
  if (!v || typeof v !== "object") return false;
  const g = v as { type?: unknown; coordinates?: unknown };
  if (typeof g.type !== "string" || !Array.isArray(g.coordinates)) return false;
  return ["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon"].includes(
    g.type,
  );
}

/** /api/navarea · /api/notam 의 launchHazards 배열 → LaunchHazardPrecursor[] (잘못된 항목은 버린다) */
export function parseLaunchHazardsApiPayload(payload: unknown): LaunchHazardPrecursor[] {
  if (!Array.isArray(payload)) return [];
  const out: LaunchHazardPrecursor[] = [];
  for (const raw of payload) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== "string" || !r.id) continue;
    const source: LaunchHazardSource | null =
      r.source === "navarea" || r.source === "military-zone" || r.source === "notam"
        ? r.source
        : null;
    if (!source) continue;
    const kind: LaunchHazardKind | null =
      r.kind === "ballistic" || r.kind === "space-launch" || r.kind === "launch-hazard"
        ? r.kind
        : null;
    if (!kind) continue;
    out.push({
      id: r.id,
      source,
      kind,
      labelKo: typeof r.labelKo === "string" ? r.labelKo : r.id,
      labelEn: typeof r.labelEn === "string" ? r.labelEn : r.id,
      region: typeof r.region === "string" ? r.region : null,
      lat: isFiniteNumber(r.lat) ? r.lat : null,
      lng: isFiniteNumber(r.lng) ? r.lng : null,
      text: typeof r.text === "string" ? r.text : "",
      windowFrom: typeof r.windowFrom === "string" ? r.windowFrom : null,
      windowTo: typeof r.windowTo === "string" ? r.windowTo : null,
      sourceKey: typeof r.sourceKey === "string" ? r.sourceKey : null,
      sourceUrl: typeof r.sourceUrl === "string" ? r.sourceUrl : null,
      geometry: isGeometryObject(r.geometry) ? r.geometry : null,
      geometryType: typeof r.geometryType === "string" ? r.geometryType : null,
      radiusNm: isFiniteNumber(r.radiusNm) ? r.radiusNm : null,
    });
  }
  return out;
}

/* ───────────────────── 원문에서만 도형 · 반경 · 시각 읽기 ───────────────────── */

const BOUND_RE = /\bAREA(?:\(S\)|S)?\s+BOUND(?:ED)?\s+BY\b|\bAREAS?\s+BOUND(?:ED)?\s+BY\b|\bLINES?\s+JOINING\b/i;
const LINE_RE = /\bLINE\s+JOINING\b|\bTRACK\s*LINE\b/i;

const RADIUS_PATTERNS: readonly RegExp[] = [
  /\bRADIUS\s+OF\s+([\d.]+)\s*(?:NAUTICAL\s*MILES?|SEA\s*MILES?|N\.?\s*M\.?|NM|MILES?|MI)\b/i,
  /\bWITHIN\s+([\d.]+)\s*(?:NAUTICAL\s*MILES?|SEA\s*MILES?|N\.?\s*M\.?|NM|MILES?|MI)\b/i,
  /\bRADIUS\s+([\d.]+)\s*(?:NAUTICAL\s*MILES?|SEA\s*MILES?|N\.?\s*M\.?|NM|MILES?|MI)\b/i,
];

export function parseLaunchRadiusNm(text: string): number | null {
  for (const re of RADIUS_PATTERNS) {
    const m = re.exec(text);
    if (!m?.[1]) continue;
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function sameCoord(a: [number, number], b: [number, number]): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

function dedupeCoords(coords: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const c of coords) {
    const prev = out[out.length - 1];
    if (prev && sameCoord(prev, c)) continue;
    out.push(c);
  }
  return out;
}

function closeRing(coords: [number, number][]): [number, number][] {
  if (coords.length < 3) return coords;
  const first = coords[0]!;
  const last = coords[coords.length - 1]!;
  return sameCoord(first, last) ? coords : [...coords, [first[0], first[1]]];
}

function ringArea(ring: [number, number][]): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i]!;
    const b = ring[i + 1]!;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area) / 2;
}

/**
 * "A. … B. …" 소구역으로 나눈다. A 부터 연달아 이어질 때만 나눈다.
 * (따라서 대부분 한 덩어리인 중국 해사국 공고는 통째로 한 구역이 된다.)
 */
function splitLetteredBlocks(body: string): { label: string; text: string }[] {
  const re = /(?:^|\s)([A-Z])\.\s+/g;
  const marks: { label: string; start: number; contentStart: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    marks.push({
      label: m[1]!,
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }
  if (marks.length < 2) return [];
  // "A." 로 시작해 A·B·C… 로 연달아 이어지는 구간만 소구역으로 본다.
  let startIdx = -1;
  for (let i = 0; i < marks.length - 1; i++) {
    if (marks[i]!.label === "A" && marks[i + 1]!.label === "B") {
      startIdx = i;
      break;
    }
  }
  if (startIdx < 0) return [];
  const picked: typeof marks = [marks[startIdx]!];
  for (let i = startIdx + 1; i < marks.length; i++) {
    if (marks[i]!.label.charCodeAt(0) !== picked[picked.length - 1]!.label.charCodeAt(0) + 1) break;
    picked.push(marks[i]!);
  }
  return picked.map((mark, i) => ({
    label: mark.label,
    text: body.slice(mark.contentStart, i + 1 < picked.length ? picked[i + 1]!.start : body.length),
  }));
}

/**
 * 경보 원문(문장) → 도형. 원문에 적힌 것만 읽는다.
 * 좌표만 있고 반경·경계 문구가 없으면 점 표식(또는 아무것도 안 만듦) — 가짜 폴리곤 없음.
 */
export function shapesFromLaunchText(text: string): {
  shapes: LaunchHazardShape[];
  radiusNm: number | null;
} {
  const body = (text ?? "").replace(/\s+/g, " ").trim();
  if (!body) return { shapes: [], radiusNm: null };
  const parentBound = BOUND_RE.test(body);
  const parentLine = LINE_RE.test(body);
  const blocks = splitLetteredBlocks(body);
  const targets = blocks.length > 0 ? blocks : [{ label: "", text: body }];
  const shapes: LaunchHazardShape[] = [];
  let radiusNm: number | null = null;

  for (const block of targets) {
    const coords = dedupeCoords(extractChinaMsaCoords(block.text));
    if (coords.length === 0) continue;

    const radius =
      parseLaunchRadiusNm(block.text) ?? (blocks.length === 1 ? parseLaunchRadiusNm(body) : null);
    if (radius != null) {
      const [lng, lat] = coords[0]!;
      shapes.push({ type: "circle", lat, lng, radiusNm: radius });
      radiusNm = Math.max(radiusNm ?? 0, radius);
      continue;
    }

    const hasBound = BOUND_RE.test(block.text) || parentBound;
    if (hasBound && coords.length >= 3) {
      const ring = closeRing(coords.slice(0, 120));
      if (ringArea(ring) > 1e-8) shapes.push({ type: "polygon", ring });
      continue;
    }

    if ((LINE_RE.test(block.text) || parentLine) && coords.length >= 2) {
      shapes.push({ type: "line", coords: coords.slice(0, 120) });
      continue;
    }

    if (coords.length === 1) {
      const [lng, lat] = coords[0]!;
      shapes.push({ type: "point", lat, lng });
    }
    // 좌표 2개 이상인데 경계·선·반경 문구가 없으면 — 도형을 지어내지 않고 다음 근거로 넘긴다
  }
  return { shapes, radiusNm };
}

function shapesFromGeometry(
  geometry: Geometry | null | undefined,
  radiusNm: number | null,
): LaunchHazardShape[] {
  if (!geometry) return [];
  if (geometry.type === "Polygon") {
    const ring = geometry.coordinates[0] as [number, number][] | undefined;
    if (!ring || ring.length < 3) return [];
    return [{ type: "polygon", ring: closeRing(ring) }];
  }
  if (geometry.type === "MultiPolygon") {
    const out: LaunchHazardShape[] = [];
    for (const poly of geometry.coordinates) {
      const ring = poly[0] as [number, number][] | undefined;
      if (ring && ring.length >= 3) out.push({ type: "polygon", ring: closeRing(ring) });
    }
    return out;
  }
  if (geometry.type === "LineString") {
    const coords = geometry.coordinates as [number, number][];
    return coords.length >= 2 ? [{ type: "line", coords }] : [];
  }
  if (geometry.type === "Point") {
    const [lng, lat] = geometry.coordinates;
    if (!isFiniteNumber(lng) || !isFiniteNumber(lat)) return [];
    if (radiusNm != null && radiusNm > 0) return [{ type: "circle", lat, lng, radiusNm }];
    return [{ type: "point", lat, lng }];
  }
  return [];
}

function geometryKindFromShapes(shapes: readonly LaunchHazardShape[]): LaunchHazardGeometryKind {
  const polygons = shapes.filter((s) => s.type === "polygon").length;
  if (polygons > 1) return "multipolygon";
  if (polygons === 1) return "polygon";
  if (shapes.some((s) => s.type === "circle")) return "circle";
  if (shapes.some((s) => s.type === "line")) return "line";
  if (shapes.some((s) => s.type === "point")) return "point";
  return "none";
}

function centerOfShapes(
  shapes: readonly LaunchHazardShape[],
): { lat: number; lng: number } | null {
  for (const shape of shapes) {
    if (shape.type === "circle" || shape.type === "point") {
      if (isFiniteNumber(shape.lat) && isFiniteNumber(shape.lng)) {
        return { lat: shape.lat, lng: shape.lng };
      }
    }
    if (shape.type === "polygon" || shape.type === "line") {
      const coords = shape.type === "polygon" ? shape.ring : shape.coords;
      const n = shape.type === "polygon" && coords.length > 1 ? coords.length - 1 : coords.length;
      if (n === 0) continue;
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < n; i++) {
        sx += coords[i]![0];
        sy += coords[i]![1];
      }
      return { lat: sy / n, lng: sx / n };
    }
  }
  return null;
}

/* ───────────────────────── 응답 합치기 ───────────────────────── */

function pickDescription(head: NavareaFeaturePoint | null, fallback: string): string {
  const desc = head?.description?.trim() ?? "";
  if (desc.length >= fallback.length) return desc;
  return fallback || desc;
}

function resolveWindow(
  description: string,
  warningDate: string | null,
  apiFrom: string | null,
  apiTo: string | null,
  allowApiWindow: boolean,
): { from: string | null; to: string | null } {
  // 1) 중국 해사국 공고 형식 — "FROM 2340 UTC TO 0140 UTC DAILY FROM 20 TO 22 DEC"
  if (description && /FROM\s+\d{2,4}/i.test(description)) {
    const cn = parseChinaMsaWindow(description, warningDate);
    if (cn.fromIso || cn.toIso) return { from: cn.fromIso, to: cn.toIso };
  }
  // 2) 표준 NAVAREA 문형 — militaryZonePolygons.parseZoneSchedule 재사용
  if (description && warningDate) {
    try {
      const sched = parseZoneSchedule(description, warningDate);
      if (sched.fromIso || sched.toIso) return { from: sched.fromIso, to: sched.toIso };
    } catch {
      // 못 읽으면 다음 근거로
    }
  }
  // 3) NOTAM 응답의 effectiveAt / expiresAt
  if (allowApiWindow && (apiFrom || apiTo)) return { from: apiFrom, to: apiTo };
  return { from: null, to: null };
}

function buildOneZone(
  p: LaunchHazardPrecursor,
  byBase: ReadonlyMap<string, NavareaFeaturePoint[]>,
): LaunchHazardZone | null {
  if (!p?.id) return null;
  const baseId = p.source === "navarea" ? militaryZoneBaseId(p.id) : p.id;
  const members = p.source === "navarea" ? (byBase.get(baseId) ?? []) : [];
  const head = members[0] ?? null;

  const region = head?.region ?? p.region ?? null;
  const sourceKey = (head?.source || p.sourceKey || null) ?? null;
  const description = pickDescription(head, p.text);
  const warningDate = head?.date ?? p.windowFrom ?? null;

  let lat = isFiniteNumber(head?.lat) ? head!.lat! : p.lat;
  let lng = isFiniteNumber(head?.lng) ? head!.lng! : p.lng;
  if (!isFiniteNumber(lat)) lat = null;
  if (!isFiniteNumber(lng)) lng = null;

  const memberRadius =
    members.find((m) => isFiniteNumber(m.radiusNm) && m.radiusNm! > 0)?.radiusNm ?? null;
  let radiusNm: number | null =
    (isFiniteNumber(p.radiusNm) && p.radiusNm > 0 ? p.radiusNm : null) ?? memberRadius ?? null;

  let shapes: LaunchHazardShape[] = [];
  let shapeSource: LaunchHazardZone["shapeSource"] = "none";

  if (p.source === "navarea") {
    const parsed = description ? shapesFromLaunchText(description) : { shapes: [], radiusNm: null };
    if (parsed.shapes.length > 0) {
      shapes = parsed.shapes;
      shapeSource = "text-vertices";
      if (parsed.radiusNm != null) radiusNm = parsed.radiusNm;
    }
    if (shapes.length === 0) {
      // 원문에서 도형을 못 읽었으면 저장된 실제 지오메트리를 본다.
      // 단, `#N.M` 으로 쪼개진 점 여러 개는 꼭짓점이라 점 표식 여러 개로 그리면 안 된다 → 한 건일 때만.
      for (const m of members) {
        const geoShapes = shapesFromGeometry(
          m.geometry,
          isFiniteNumber(m.radiusNm) && m.radiusNm! > 0 ? m.radiusNm : radiusNm,
        );
        if (geoShapes.length > 0 && m.geometry?.type !== "Point") {
          shapes.push(...geoShapes);
        }
      }
      if (shapes.length === 0 && members.length === 1) {
        shapes = shapesFromGeometry(members[0]!.geometry, radiusNm);
      }
      if (shapes.length > 0) shapeSource = "geometry";
    }
    if (shapes.length === 0 && p.geometry) {
      shapes = shapesFromGeometry(p.geometry, radiusNm);
      if (shapes.length > 0) shapeSource = "geometry";
    }
  } else {
    shapes = shapesFromGeometry(p.geometry, radiusNm);
    if (shapes.length > 0) shapeSource = "geometry";
  }

  if (shapes.length === 0 && lat != null && lng != null) {
    shapes = [{ type: "point", lat, lng }];
    shapeSource = "point";
  }

  const kindRadius = shapes.find(
    (s): s is Extract<LaunchHazardShape, { type: "circle" }> => s.type === "circle",
  );
  if (kindRadius) radiusNm = kindRadius.radiusNm;

  const center = centerOfShapes(shapes);
  if (center) {
    lat = center.lat;
    lng = center.lng;
  }

  const win = resolveWindow(
    description,
    warningDate,
    p.windowFrom,
    p.windowTo,
    p.source === "notam",
  );

  return {
    id: baseId,
    source: p.source,
    sourceKey,
    kind: p.kind,
    region,
    warningId: baseId,
    warningDate,
    windowFrom: win.from,
    windowTo: win.to,
    lat,
    lng,
    geometryType: geometryKindFromShapes(shapes),
    radiusNm,
    text: p.text,
    description,
    sourceUrl:
      p.sourceUrl ?? (sourceKey ? (NAVAREA_SOURCE_URLS[sourceKey.toLowerCase()] ?? null) : null),
    shapes,
    shapeSource,
  };
}

function mergeZone(a: LaunchHazardZone, b: LaunchHazardZone): LaunchHazardZone {
  const preferB =
    b.shapes.length > a.shapes.length ||
    (b.shapes.length === a.shapes.length && b.description.length > a.description.length);
  const base = preferB ? b : a;
  const other = preferB ? a : b;
  const description =
    base.description.length >= other.description.length ? base.description : other.description;
  return {
    ...base,
    description,
    text: base.text || other.text,
    warningDate: base.warningDate ?? other.warningDate,
    windowFrom: base.windowFrom ?? other.windowFrom,
    windowTo: base.windowTo ?? other.windowTo,
    sourceUrl: base.sourceUrl ?? other.sourceUrl,
    radiusNm: base.radiusNm ?? other.radiusNm,
    lat: base.lat ?? other.lat,
    lng: base.lng ?? other.lng,
  };
}

/**
 * launchHazards(두 API 합본) + navareaFeatures(실제 지오메트리) → 미사일·발사체 낙하 위험구역.
 * 같은 경보가 `#N.M` 꼭짓점으로 쪼개져 여러 번 와도 기본 id 로 하나로 합친다.
 */
export function buildLaunchHazardZones(
  precursors: readonly LaunchHazardPrecursor[],
  navareaFeatures: readonly NavareaFeaturePoint[],
): LaunchHazardZone[] {
  const byBase = new Map<string, NavareaFeaturePoint[]>();
  for (const f of navareaFeatures) {
    const base = militaryZoneBaseId(f.id);
    const list = byBase.get(base) ?? [];
    list.push(f);
    byBase.set(base, list);
  }

  const byId = new Map<string, LaunchHazardZone>();
  const order: string[] = [];
  for (const p of precursors) {
    const zone = buildOneZone(p, byBase);
    if (!zone) continue;
    const prev = byId.get(zone.id);
    if (!prev) {
      byId.set(zone.id, zone);
      order.push(zone.id);
    } else {
      byId.set(zone.id, mergeZone(prev, zone));
    }
  }
  return order.map((id) => byId.get(id)!);
}

/* ───────────────────────── 지도 경로 ───────────────────────── */

function circleRing(lng: number, lat: number, radiusNm: number): [number, number][] {
  const latR = radiusNm / 60;
  const lngR = latR / Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const segs = 36;
  const ring: [number, number][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    ring.push([lng + lngR * Math.cos(t), lat + latR * Math.sin(t)]);
  }
  return ring;
}

function coordsToPoints(coords: readonly [number, number][]): { lat: number; lng: number }[] {
  return coords
    .map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

function makeLaunchPath(
  id: string,
  name: string | null,
  points: { lat: number; lng: number }[],
  accentColor: string,
  meta: Record<string, string | number | null>,
): TransportPath | null {
  if (points.length < 2) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    id,
    kind: "dispute-zone",
    name,
    scalerank: 1,
    lengthKm: null,
    accentColor,
    bbox: {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
    },
    points,
    meta,
  };
}

function bboxOfRing(ring: readonly [number, number][]): {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
} | null {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lng, lat] of ring) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  }
  if (!Number.isFinite(minLat)) return null;
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * LaunchHazardZone[] → 지구본 경로.
 *  - 경계선: 택티컬 적색 **점선**(meta.launchHazardBoundary → pathDashLength>0)
 *  - 안쪽: 앰버 교차 빗금(반투명)
 *  - 점만 있는 경고: + 모양 점 표식(면 아님)
 * 모든 경로에 meta.launchHazardId 를 실어 호버·클릭에서 같은 구역을 되찾는다.
 */
export function launchHazardZonesToPaths(zones: readonly LaunchHazardZone[]): TransportPath[] {
  const out: TransportPath[] = [];

  const addAreaPaths = (zone: LaunchHazardZone, key: string, ring: [number, number][]) => {
    const closed = closeRing(ring);
    if (closed.length < 4) return;
    const pts = coordsToPoints(closed);
    if (pts.length < 4) return;
    const simplified =
      pts.length > 96
        ? pts.filter((_, i) => i % Math.ceil(pts.length / 80) === 0 || i === pts.length - 1)
        : pts;
    const boundary = makeLaunchPath(
      `launch-hazard-boundary-${zone.id}-${key}`,
      zone.warningId,
      simplified,
      LAUNCH_HAZARD_OUTLINE,
      { launchHazardId: zone.id, launchHazardBoundary: 1 },
    );
    if (boundary) out.push(boundary);

    const box = bboxOfRing(closed);
    if (!box) return;
    const hatches = geometryHatchPathsOnly(
      `launch-hazard-hatch-${zone.id}-${key}`,
      zone.warningId,
      box,
      "cross",
      "conflict-hatch",
      LAUNCH_HAZARD_HATCH,
    );
    for (const hatch of hatches) {
      hatch.meta = { launchHazardId: zone.id };
      out.push(hatch);
    }
  };

  for (const zone of zones) {
    for (const [index, shape] of zone.shapes.entries()) {
      if (shape.type === "polygon") {
        addAreaPaths(zone, `${index}`, shape.ring);
      } else if (shape.type === "circle") {
        if (!isFiniteNumber(shape.radiusNm) || shape.radiusNm <= 0) continue;
        addAreaPaths(zone, `${index}`, circleRing(shape.lng, shape.lat, shape.radiusNm));
      } else if (shape.type === "line") {
        const pts = coordsToPoints(shape.coords);
        const path = makeLaunchPath(
          `launch-hazard-boundary-${zone.id}-${index}`,
          zone.warningId,
          pts,
          LAUNCH_HAZARD_OUTLINE,
          { launchHazardId: zone.id, launchHazardBoundary: 1 },
        );
        if (path) out.push(path);
      } else if (shape.type === "point") {
        // 좌표만 있는 경고 — 위험구역 면이 아니라 그 점을 가리키는 작은 십자 표식
        const d = 0.07;
        const h = makeLaunchPath(
          `launch-hazard-point-${zone.id}-${index}-h`,
          zone.warningId,
          [
            { lat: shape.lat, lng: shape.lng - d },
            { lat: shape.lat, lng: shape.lng + d },
          ],
          LAUNCH_HAZARD_POINT,
          { launchHazardId: zone.id, launchHazardPoint: 1 },
        );
        const v = makeLaunchPath(
          `launch-hazard-point-${zone.id}-${index}-v`,
          zone.warningId,
          [
            { lat: shape.lat - d, lng: shape.lng },
            { lat: shape.lat + d, lng: shape.lng },
          ],
          LAUNCH_HAZARD_POINT,
          { launchHazardId: zone.id, launchHazardPoint: 1 },
        );
        if (h) out.push(h);
        if (v) out.push(v);
      }
    }
  }
  return out;
}

/** 이 경로가 미사일·발사체 낙하 위험구역 경로인가 */
export function isLaunchHazardPath(path: {
  id: string;
  meta?: Record<string, string | number | null>;
}): boolean {
  return typeof path.meta?.launchHazardId === "string" && path.meta.launchHazardId.length > 0;
}

export function findLaunchHazardZone(
  zones: readonly LaunchHazardZone[],
  path: { id: string; meta?: Record<string, string | number | null> },
): LaunchHazardZone | null {
  const id = path.meta?.launchHazardId;
  if (typeof id !== "string" || !id) return null;
  return zones.find((z) => z.id === id) ?? null;
}

/* ───────────────────────── 카드 · 브리프 문구 ───────────────────────── */

function formatUtc(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}Z`;
}

/** 발행 기관 — 카드 본문용(약칭 + 기관명) */
export function launchHazardAuthority(zone: LaunchHazardZone, lang: "ko" | "en"): string {
  const key = (zone.sourceKey ?? "").trim().toLowerCase();
  const region = zone.region ?? "";
  if (key === "jhod") {
    return lang === "en"
      ? `JHOD (NAVAREA ${region || "XI"})`
      : `JHOD · NAVAREA ${region || "XI"} (일본 해상보안청)`;
  }
  if (key === "nga") {
    return lang === "en"
      ? `NGA${region ? ` (NAVAREA ${region})` : ""}`
      : `NGA${region ? ` · NAVAREA ${region}` : ""} (미 해양지리국)`;
  }
  if (key === "msa") return lang === "en" ? "China MSA · Hainan MSA" : "중국 해사국 · 하이난 해사국";
  if (key.startsWith("faa-tfr")) return "FAA TFR (NOTAM)";
  if (key.startsWith("faa-nas")) return lang === "en" ? "FAA NAS Status" : "FAA NAS 상태";
  return zone.region ? `NAVAREA ${zone.region}` : lang === "en" ? "Official notice" : "공식 통보";
}

/** 카드 제목 — "낙하 위험구역 · {기관/구역}" */
export function launchHazardCardTitle(zone: LaunchHazardZone, lang: "ko" | "en"): string {
  const short = launchAuthorityShort(zone.sourceKey, zone.region, lang);
  return lang === "en" ? `Impact / Hazard Zone · ${short}` : `낙하 위험구역 · ${short}`;
}

/** 원문에 어떤 문구가 있어 이 레이어에 들어왔는지 — 단정하지 않고 문구를 그대로 설명한다 */
export function launchHazardWordingLabel(kind: LaunchHazardKind, lang: "ko" | "en"): string {
  if (lang === "en") {
    if (kind === "ballistic") return "Text cites ballistic / missile wording";
    if (kind === "space-launch") return "Text cites launch-vehicle / space-launch wording";
    return "Text cites falling-debris / re-entry wording";
  }
  if (kind === "ballistic") return "원문에 탄도·미사일 문구";
  if (kind === "space-launch") return "원문에 발사체·우주발사 문구";
  return "원문에 낙하물·재진입 문구";
}

/** 발효 구간 / 발행 시각 — 원문에서 못 읽으면 "공식 원문 확인" (지어내지 않는다) */
export function launchHazardWindowLabel(zone: LaunchHazardZone, lang: "ko" | "en"): string {
  const { windowFrom, windowTo, warningDate } = zone;
  if (windowFrom && windowTo) return `${formatUtc(windowFrom)} ~ ${formatUtc(windowTo)}`;
  if (windowFrom) return `${formatUtc(windowFrom)} ~`;
  if (windowTo) return `~ ${formatUtc(windowTo)}`;
  if (warningDate) return lang === "en" ? `Issued ${formatUtc(warningDate)}` : `발행 ${formatUtc(warningDate)}`;
  return lang === "en" ? "Check official notice" : "공식 원문 확인";
}

/** 실제 도형 종류 — 폴리곤 / 원(반경 NM) / 선 / 점(반경 없음) / 좌표 없음 */
export function launchHazardGeometryLabel(zone: LaunchHazardZone, lang: "ko" | "en"): string {
  const polygons = zone.shapes.filter((s) => s.type === "polygon").length;
  if (polygons > 0) {
    return lang === "en"
      ? `Polygon area${polygons > 1 ? ` ×${polygons}` : ""}`
      : `구역(폴리곤)${polygons > 1 ? ` ${polygons}곳` : ""}`;
  }
  const circle = zone.shapes.find(
    (s): s is Extract<LaunchHazardShape, { type: "circle" }> => s.type === "circle",
  );
  if (circle) {
    const r = Number.isInteger(circle.radiusNm) ? String(circle.radiusNm) : circle.radiusNm.toFixed(1);
    return lang === "en" ? `Circle · ${r} NM radius` : `원 · 반경 ${r} NM`;
  }
  if (zone.shapes.some((s) => s.type === "line")) return lang === "en" ? "Line" : "선";
  if (zone.shapes.some((s) => s.type === "point")) {
    return lang === "en" ? "Point only (no radius stated)" : "점 위치만 (반경 미기재)";
  }
  return lang === "en" ? "No coordinates" : "좌표 없음";
}

/** 호버 카드 행 — 기관 · 경보 번호 · 시각 · 형태 · 원문 */
export function launchHazardHoverRows(
  zone: LaunchHazardZone,
  lang: "ko" | "en",
): { label: string; value: string }[] {
  const excerpt = zone.text.length > 150 ? `${zone.text.slice(0, 147)}…` : zone.text;
  return [
    { label: lang === "en" ? "Src" : "기관", value: launchHazardAuthority(zone, lang) },
    { label: lang === "en" ? "ID" : "경보", value: zone.warningId },
    { label: lang === "en" ? "Time" : "시각", value: launchHazardWindowLabel(zone, lang) },
    { label: lang === "en" ? "Shape" : "형태", value: launchHazardGeometryLabel(zone, lang) },
    {
      label: lang === "en" ? "Text" : "원문",
      value: excerpt || (lang === "en" ? "Full text not in snapshot" : "원문 스냅샷 없음"),
    },
  ];
}

/** 호버 카드 아래 작은 줄 — 문구 설명 + 발행 기관 코드 */
export function launchHazardMetaLine(zone: LaunchHazardZone, lang: "ko" | "en"): string | null {
  const parts = [launchHazardWordingLabel(zone.kind, lang)];
  if (zone.sourceKey) parts.push(zone.sourceKey.toUpperCase());
  if (zone.radiusNm != null && zone.geometryType === "circle") {
    parts.push(lang === "en" ? `${zone.radiusNm} NM` : `${zone.radiusNm} NM`);
  }
  return parts.filter(Boolean).join(" · ");
}
