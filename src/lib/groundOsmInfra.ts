/**
 * 줌 9+ 온디맨드 OSM 인프라 4축 배선망(전력·배관·통신·철도) — Overpass 질의·정규화 순수 함수.
 *
 * 서버 라우트(`/api/infra-osm`)와 클라이언트 훅이 같은 규칙을 쓰도록 이 파일에 모은다.
 * 외부 유료 API 없음 — Overpass 공개 인스턴스(미러 폴백 포함)만 쓴다.
 *
 * 축(axis)과 OSM 태그
 *  - power    (앰버)  : power=line · minor_line · cable · substation
 *  - pipeline (시안)  : man_made=pipeline (substance=oil/gas/water/steam/cooling …)
 *  - telecom  (바이올렛): communication=line · telecom=line · man_made=telecom_exchange · telecom=data_center
 *  - rail     (슬레이트 점선): railway=rail 중 service=spur|siding|industrial · usage=industrial|freight · railway:traffic_mode=freight
 */

export type InfraOsmAxis = "power" | "pipeline" | "telecom" | "rail";

export type InfraOsmLineKind =
  | "power-line"
  | "power-minor-line"
  | "power-cable"
  | "pipeline"
  | "telecom-line"
  | "rail";

export type InfraOsmTelecomKind = "telecom-exchange" | "data-center" | "cable-landing";

export type InfraOsmPoint = { lat: number; lng: number };

export type InfraOsmLine = {
  id: string;
  kind: InfraOsmLineKind;
  /** 4축 분류 — 레이어 색·점선·카드 집계에 쓴다 */
  axis: InfraOsmAxis;
  name: string | null;
  /** kV 단위 전압(있으면). voltage=380000 같은 OSM 값에서 뽑는다 */
  voltage: number | null;
  /** 파이프라인 substance 태그(oil·gas·water·steam·cooling 등). 없으면 null */
  substance: string | null;
  points: InfraOsmPoint[];
  bbox: { minLat: number; minLng: number; maxLat: number; maxLng: number };
};

export type InfraOsmSubstation = {
  id: string;
  name: string | null;
  lat: number;
  lng: number;
  voltage: number | null;
};

/** 통신·데이터 거점 — OSM 교환국·데이터센터, 그리고 기존 해저케이블 육양지(cable-landings) */
export type InfraOsmTelecomSite = {
  id: string;
  kind: InfraOsmTelecomKind;
  name: string | null;
  lat: number;
  lng: number;
};

export type InfraOsmPayload = {
  lines: InfraOsmLine[];
  substations: InfraOsmSubstation[];
  telecomSites: InfraOsmTelecomSite[];
  truncated: boolean;
};

export type InfraOsmBbox = {
  south: number;
  west: number;
  north: number;
  east: number;
};

export const INFRA_OSM_ATTRIBUTION = "© OpenStreetMap contributors (ODbL)";
export const INFRA_OSM_SOURCE_NOTE =
  "OSM Overpass 실시간 조회(공개 전력망·배관·통신·철도 인입선) · 기지 내부 지하망 미확인";

/** Overpass 공개 미러 — 앞의 엔드포인트가 타임아웃·레이트리밋이면 다음으로 넘어간다. */
export const INFRA_OSM_OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
] as const;

/** Overpass 공개 인스턴스는 의미 있는 User-Agent를 요구한다(없으면 429). */
export const INFRA_OSM_USER_AGENT =
  "CrossCheckGlobe/1.0 (geopolitical OSINT terminal; https://www.crosscheckglobe.com)";

/** 이 이상 넓은 bbox는 거부한다 — 줌 9+ 확대 화면(≈0.7~1.3° 남북)보다 넉넉하다. */
export const INFRA_OSM_MAX_LAT_SPAN = 2.5;
export const INFRA_OSM_MAX_LNG_SPAN = 3.0;
export const INFRA_OSM_MAX_LINES = 480;
/** 한 축이 응답을 통째로 먹지 않도록 축별 상한을 둔다(4축 합 480). */
export const INFRA_OSM_MAX_LINES_PER_AXIS = 120;
export const INFRA_OSM_MAX_SUBSTATIONS = 250;
export const INFRA_OSM_MAX_TELECOM_SITES = 200;
const INFRA_OSM_MAX_PTS = 64;

/** 전략시설을 선택했을 때 그 시설 중심으로 즉시 조회하는 반경(도). ≈20km */
export const INFRA_OSM_FOCUS_HALF_DEG = 0.18;
/** 시설 선택 즉시조회가 허용되는 최소 줌(3D 시설 레이어가 무장되는 줌과 같다). */
export const INFRA_OSM_FOCUS_MIN_ZOOM = 6.5;

const AXIS_ORDER: readonly InfraOsmAxis[] = ["power", "pipeline", "telecom", "rail"];

/** 선 종류 → 4축 */
export function infraOsmAxisOfKind(kind: InfraOsmLineKind): InfraOsmAxis {
  if (kind === "pipeline") return "pipeline";
  if (kind === "telecom-line") return "telecom";
  if (kind === "rail") return "rail";
  return "power";
}

export type InfraOsmBboxParse =
  | { ok: true; bbox: InfraOsmBbox }
  | { ok: false; error: string };

export function parseInfraOsmBbox(
  south: number,
  west: number,
  north: number,
  east: number,
): InfraOsmBboxParse {
  if (![south, west, north, east].every((n) => typeof n === "number" && Number.isFinite(n))) {
    return { ok: false, error: "south,west,north,east required" };
  }
  if (south < -90 || north > 90 || west < -180 || east > 180) {
    return { ok: false, error: "bbox out of range" };
  }
  if (north <= south || east <= west) {
    return { ok: false, error: "invalid bbox order" };
  }
  if (north - south > INFRA_OSM_MAX_LAT_SPAN || east - west > INFRA_OSM_MAX_LNG_SPAN) {
    return { ok: false, error: "bbox too large" };
  }
  // 극지 icemap 타일이 없는 위도는 잘라 낸다
  const s = Math.max(-85, south);
  const n = Math.min(85, north);
  return { ok: true, bbox: { south: s, west, north: n, east } };
}

/**
 * bbox가 상한보다 넓으면 중심을 유지한 채 상한 크기로 줄이고, 극지·날짜변경선 밖으로
 * 넘치지 않게 안쪽으로 민다. Overpass 타임아웃 방지용 안전 클램프.
 */
export function clampInfraOsmBbox(b: InfraOsmBbox): InfraOsmBbox | null {
  if (![b.south, b.west, b.north, b.east].every((n) => Number.isFinite(n))) return null;
  if (b.north <= b.south || b.east <= b.west) return null;
  const cLat = (b.south + b.north) / 2;
  const cLng = (b.west + b.east) / 2;
  const latHalf = Math.min((b.north - b.south) / 2, INFRA_OSM_MAX_LAT_SPAN / 2);
  const lngHalf = Math.min((b.east - b.west) / 2, INFRA_OSM_MAX_LNG_SPAN / 2);

  let south = cLat - latHalf;
  let north = cLat + latHalf;
  if (south < -85) {
    north += -85 - south;
    south = -85;
  }
  if (north > 85) {
    south -= north - 85;
    north = 85;
  }
  south = Math.max(-85, south);
  north = Math.min(85, north);

  let west = cLng - lngHalf;
  let east = cLng + lngHalf;
  if (east > 180) {
    west -= east - 180;
    east = 180;
  }
  if (west < -180) {
    east += -180 - west;
    west = -180;
  }
  west = Math.max(-180, west);
  east = Math.min(180, east);

  if (north <= south || east <= west) return null;
  const r = (n: number) => Math.round(n * 1e4) / 1e4;
  const out = { south: r(south), west: r(west), north: r(north), east: r(east) };
  if (out.north <= out.south || out.east <= out.west) return null;
  return out;
}

/**
 * 전략시설 하나를 중심으로 잡은 즉시조회 bbox(±halfDeg).
 * 줌 6.5~8.9처럼 화면 bbox가 너무 넓어 Overpass를 부를 수 없을 때도 이 상자로 바로 조회한다.
 */
export function focusInfraOsmBbox(
  lat: number,
  lng: number,
  halfDeg: number = INFRA_OSM_FOCUS_HALF_DEG,
): InfraOsmBbox | null {
  if (![lat, lng, halfDeg].every((n) => Number.isFinite(n))) return null;
  if (lat < -85 || lat > 85 || lng < -180 || lng > 180) return null;
  const h = Math.max(
    0.02,
    Math.min(halfDeg, INFRA_OSM_MAX_LAT_SPAN / 2, INFRA_OSM_MAX_LNG_SPAN / 2),
  );
  return clampInfraOsmBbox({ south: lat - h, west: lng - h, north: lat + h, east: lng + h });
}

/** Overpass QL — 현재 bbox의 4축 배선(전력·배관·통신·철도 인입선)과 거점. */
export function buildInfraOsmQuery(b: InfraOsmBbox): string {
  const box = `${b.south},${b.west},${b.north},${b.east}`;
  return [
    "[out:json][timeout:25];",
    "(",
    // 전력
    `  way["power"="line"](${box});`,
    `  way["power"="minor_line"](${box});`,
    `  way["power"="cable"](${box});`,
    `  way["power"="substation"](${box});`,
    `  relation["power"="substation"](${box});`,
    `  node["power"="substation"](${box});`,
    // 배관
    `  way["man_made"="pipeline"](${box});`,
    `  relation["man_made"="pipeline"](${box});`,
    // 통신/데이터
    `  way["communication"="line"](${box});`,
    `  way["telecom"="line"](${box});`,
    `  node["man_made"="telecom_exchange"](${box});`,
    `  way["man_made"="telecom_exchange"](${box});`,
    `  node["telecom"="data_center"](${box});`,
    `  way["telecom"="data_center"](${box});`,
    // 철도 인입선(spur·siding·industrial)과 인접 화물선
    `  way["railway"="rail"]["service"~"^(spur|siding|industrial)$"](${box});`,
    `  way["railway"="rail"]["usage"~"^(industrial|freight)$"](${box});`,
    `  way["railway"="rail"]["railway:traffic_mode"="freight"](${box});`,
    ");",
    "out geom;",
  ].join("\n");
}

export type InfraOsmElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: Array<{ lat: number; lon: number }>;
  members?: Array<{
    type?: string;
    ref?: number;
    role?: string;
    geometry?: Array<{ lat: number; lon: number }>;
  }>;
};

function round5(n: number): number {
  return Math.round(n * 1e5) / 1e5;
}

/** OSM `voltage` 태그("380000", "380000;220000") → kV 숫자(가장 큰 값). */
export function parseVoltageKv(raw: string | undefined | null): number | null {
  if (!raw) return null;
  let best = 0;
  for (const part of String(raw).split(/[;,]/)) {
    const v = Number(part.trim());
    if (Number.isFinite(v) && v > best) best = v;
  }
  if (best <= 0) return null;
  // OSM은 볼트 단위로 적는다(380000). 이미 kV면 1000 미만.
  return best >= 1000 ? Math.round(best / 1000) : Math.round(best);
}

function bboxOf(points: InfraOsmPoint[]) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  return { minLat, minLng, maxLat, maxLng };
}

function simplify(points: InfraOsmPoint[]): InfraOsmPoint[] {
  if (points.length <= INFRA_OSM_MAX_PTS) return points;
  const step = Math.ceil(points.length / INFRA_OSM_MAX_PTS);
  const out: InfraOsmPoint[] = [];
  for (let i = 0; i < points.length; i += step) out.push(points[i]);
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (tail.lat !== last.lat || tail.lng !== last.lng) out.push(last);
  return out;
}

function geoToPoints(geo: Array<{ lat: number; lon: number }> | undefined): InfraOsmPoint[] {
  if (!Array.isArray(geo)) return [];
  const out: InfraOsmPoint[] = [];
  for (const g of geo) {
    if (!Number.isFinite(g.lat) || !Number.isFinite(g.lon)) continue;
    out.push({ lat: round5(g.lat), lng: round5(g.lon) });
  }
  return out;
}

function centroidOf(points: InfraOsmPoint[]): { lat: number; lng: number } | null {
  if (points.length === 0) return null;
  let lat = 0;
  let lng = 0;
  for (const p of points) {
    lat += p.lat;
    lng += p.lng;
  }
  return { lat: round5(lat / points.length), lng: round5(lng / points.length) };
}

function elementCenter(el: InfraOsmElement): { lat: number; lng: number } | null {
  if (el.type === "node" && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
    return { lat: round5(el.lat as number), lng: round5(el.lon as number) };
  }
  if (el.type === "way") {
    return centroidOf(geoToPoints(el.geometry));
  }
  if (el.type === "relation") {
    const pts: InfraOsmPoint[] = [];
    for (const m of el.members ?? []) pts.push(...geoToPoints(m.geometry));
    return centroidOf(pts);
  }
  return null;
}

function elementName(tags: Record<string, string> | undefined): string | null {
  const n = tags?.name || tags?.["name:en"] || tags?.ref || "";
  return n ? String(n).slice(0, 120) : null;
}

function lineKindOf(tags: Record<string, string> | undefined): InfraOsmLineKind | null {
  if (!tags) return null;
  if (tags.power === "line") return "power-line";
  if (tags.power === "minor_line") return "power-minor-line";
  if (tags.power === "cable") return "power-cable";
  if (tags.man_made === "pipeline") return "pipeline";
  if (tags.communication === "line" || tags.telecom === "line") return "telecom-line";
  if (tags.railway === "rail") {
    const service = String(tags.service ?? "").trim();
    const usage = String(tags.usage ?? "").trim();
    const mode = String(tags["railway:traffic_mode"] ?? "").trim();
    if (service === "spur" || service === "siding" || service === "industrial") return "rail";
    if (usage === "industrial" || usage === "freight" || mode === "freight") return "rail";
    // 그 밖의 본선 여객 철도는 시설 인입선 축으로 세지 않는다
    return null;
  }
  return null;
}

function telecomKindOf(tags: Record<string, string> | undefined): InfraOsmTelecomKind | null {
  if (!tags) return null;
  if (tags.telecom === "data_center") return "data-center";
  if (tags.man_made === "telecom_exchange") return "telecom-exchange";
  return null;
}

function lineScore(l: InfraOsmLine): number {
  if (l.axis === "pipeline") return 1000 + (l.substance ? 1 : 0);
  if (l.axis === "power") return l.voltage ?? 0;
  if (l.axis === "telecom") return 500;
  return 400;
}

/**
 * Overpass `out geom` 요소 → 4축 선·변전소·통신 거점.
 * 좌표가 없는 요소는 버리고, 과도하게 많으면 축별로 상한을 둬
 * 전력은 전압 높은 선, 배관은 substance 있는 선을 먼저 남긴다.
 */
export function parseInfraOsmElements(elements: readonly InfraOsmElement[]): InfraOsmPayload {
  const lines: InfraOsmLine[] = [];
  const substations: InfraOsmSubstation[] = [];
  const telecomSites: InfraOsmTelecomSite[] = [];
  const seenLine = new Set<string>();
  const seenSub = new Set<string>();
  const seenTelecom = new Set<string>();
  let truncated = false;

  const pushLine = (
    kind: InfraOsmLineKind,
    id: string,
    name: string | null,
    voltage: number | null,
    substance: string | null,
    raw: InfraOsmPoint[],
  ) => {
    if (seenLine.has(id)) return;
    const pts = simplify(raw);
    if (pts.length < 2) return;
    seenLine.add(id);
    lines.push({
      id,
      kind,
      axis: infraOsmAxisOfKind(kind),
      name,
      voltage,
      substance,
      points: pts,
      bbox: bboxOf(pts),
    });
  };

  for (const el of elements) {
    if (!el || typeof el !== "object") continue;
    const tags = el.tags ?? {};

    if (tags.power === "substation") {
      const id = `${el.type}/${el.id}`;
      if (seenSub.has(id)) continue;
      const center = elementCenter(el);
      if (!center) continue;
      seenSub.add(id);
      substations.push({
        id,
        name: elementName(tags),
        lat: center.lat,
        lng: center.lng,
        voltage: parseVoltageKv(tags.voltage),
      });
      continue;
    }

    const siteKind = telecomKindOf(tags);
    if (siteKind) {
      const id = `${el.type}/${el.id}`;
      if (seenTelecom.has(id)) continue;
      const center = elementCenter(el);
      if (!center) continue;
      seenTelecom.add(id);
      telecomSites.push({
        id,
        kind: siteKind,
        name: elementName(tags),
        lat: center.lat,
        lng: center.lng,
      });
      continue;
    }

    const kind = lineKindOf(tags);
    if (!kind) continue;
    const name = elementName(tags);
    const voltage = parseVoltageKv(tags.voltage);
    const substance = tags.substance ? String(tags.substance).slice(0, 40) : null;

    if (el.type === "way") {
      pushLine(kind, `way/${el.id}`, name, voltage, substance, geoToPoints(el.geometry));
    } else if (el.type === "relation") {
      // 배관·선로 relation — way 멤버들의 선을 각각 살린다
      let i = 0;
      for (const m of el.members ?? []) {
        if (!m.geometry || m.geometry.length < 2) continue;
        pushLine(kind, `relation/${el.id}/m${i}`, name, voltage, substance, geoToPoints(m.geometry));
        i += 1;
      }
    }
  }

  // 과도한 응답 방지 — 축별 상한(전력은 전압 높은 순, 배관은 substance 우선)
  const byAxis: Record<InfraOsmAxis, InfraOsmLine[]> = {
    power: [],
    pipeline: [],
    telecom: [],
    rail: [],
  };
  for (const l of lines) byAxis[l.axis].push(l);
  const kept: InfraOsmLine[] = [];
  for (const axis of AXIS_ORDER) {
    const arr = byAxis[axis];
    if (arr.length > INFRA_OSM_MAX_LINES_PER_AXIS) {
      truncated = true;
      arr.sort((a, b) => lineScore(b) - lineScore(a));
      arr.length = INFRA_OSM_MAX_LINES_PER_AXIS;
    }
    kept.push(...arr);
  }
  if (kept.length > INFRA_OSM_MAX_LINES) {
    truncated = true;
    kept.sort((a, b) => lineScore(b) - lineScore(a));
    kept.length = INFRA_OSM_MAX_LINES;
  }
  if (substations.length > INFRA_OSM_MAX_SUBSTATIONS) {
    truncated = true;
    substations.sort((a, b) => (b.voltage ?? 0) - (a.voltage ?? 0));
    substations.length = INFRA_OSM_MAX_SUBSTATIONS;
  }
  if (telecomSites.length > INFRA_OSM_MAX_TELECOM_SITES) {
    truncated = true;
    telecomSites.length = INFRA_OSM_MAX_TELECOM_SITES;
  }

  return { lines: kept, substations, telecomSites, truncated };
}

/**
 * 지도 중심·줌에서 현재 화면 bbox를 어림한다(getBounds 없이도 같은 값을 얻는다).
 * 넉넉한 화면(1280×800) 기준 + 여유 20% — 프레임이 조금 커도 빠지지 않게.
 * bbox는 Overpass 상한 안으로 클램프한다.
 */
export function estimateViewBbox(
  lat: number,
  lng: number,
  zoom: number,
): { south: number; west: number; north: number; east: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(zoom)) return null;
  const z = Math.max(0, Math.min(22, zoom));
  const tileDeg = 360 / 2 ** z;
  const halfLng = (tileDeg * (1280 / 512)) / 2 * 1.2;
  const halfLat = (tileDeg * (800 / 512)) / 2 * 1.2;
  const south = Math.max(-85, lat - halfLat);
  const north = Math.min(85, lat + halfLat);
  const w = lng - halfLng;
  const e = lng + halfLng;
  // 날짜변경선을 걸친 화면은 한 쪽으로 잘라 낸다(그 이상은 API가 거부).
  const west = Math.max(-180, w);
  const east = Math.min(180, e);
  if (east <= west || north <= south) return null;
  return clampInfraOsmBbox({
    south: Math.round(south * 1e4) / 1e4,
    west: Math.round(west * 1e4) / 1e4,
    north: Math.round(north * 1e4) / 1e4,
    east: Math.round(east * 1e4) / 1e4,
  });
}

export function infraOsmCacheKey(bbox: InfraOsmBbox): string {
  const q = (n: number) => Math.round(n * 50) / 50; // 0.02° 격자
  return [q(bbox.south), q(bbox.west), q(bbox.north), q(bbox.east)].join(":");
}

/* ── 서버 라우트가 쓰는 1시간 메모리 캐시 — Next 라우트 파일은 GET 등 정해진 필드만 export할 수 있어서
      여기(라이브러리)에 둔다. ── */
export const INFRA_OSM_MEMORY_TTL_MS = 60 * 60 * 1000;
export const INFRA_OSM_MEMORY_MAX_ENTRIES = 200;

const memoryCache = new Map<string, { at: number; payload: InfraOsmPayload }>();

export function getInfraOsmMemoryCache(
  key: string,
  now: number,
  ttlMs: number = INFRA_OSM_MEMORY_TTL_MS,
): InfraOsmPayload | null {
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (now - hit.at >= ttlMs) {
    memoryCache.delete(key);
    return null;
  }
  return hit.payload;
}

export function setInfraOsmMemoryCache(
  key: string,
  payload: InfraOsmPayload,
  now: number,
  maxEntries: number = INFRA_OSM_MEMORY_MAX_ENTRIES,
): void {
  memoryCache.set(key, { at: now, payload });
  while (memoryCache.size > maxEntries) {
    // 가장 오래된 것부터 버린다(Map은 삽입 순서 보존)
    const oldest = memoryCache.keys().next().value;
    if (oldest === undefined) break;
    memoryCache.delete(oldest);
  }
}

/** vitest 전용 */
export function __resetInfraOsmCacheForTests(): void {
  memoryCache.clear();
}
