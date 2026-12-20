/**
 * 줌 11+ 온디맨드 OSM 인프라(송전선·지중선·변전소·배관) — Overpass 질의·정규화 순수 함수.
 *
 * 서버 라우트(`/api/infra-osm`)와 클라이언트 훅이 같은 규칙을 쓰도록 이 파일에 모은다.
 * 외부 유료 API 없음 — Overpass 공개 인스턴스(`overpass-api.de`)만 쓴다.
 */

export type InfraOsmLineKind = "power-line" | "power-cable" | "pipeline";

export type InfraOsmPoint = { lat: number; lng: number };

export type InfraOsmLine = {
  id: string;
  kind: InfraOsmLineKind;
  name: string | null;
  /** kV 단위 전압(있으면). voltage=380000 같은 OSM 값에서 뽑는다 */
  voltage: number | null;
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

export type InfraOsmPayload = {
  lines: InfraOsmLine[];
  substations: InfraOsmSubstation[];
  truncated: boolean;
};

export type InfraOsmBbox = {
  south: number;
  west: number;
  north: number;
  east: number;
};

export const INFRA_OSM_ATTRIBUTION = "© OpenStreetMap contributors (ODbL)";
export const INFRA_OSM_SOURCE_NOTE = "OSM Overpass 실시간 조회(공개 전력망·배관) · 기지 내부 지하망 미확인";

/** 이 이상 넓은 bbox는 거부한다 — 줌 11+ 확대 화면(≈0.3~0.6°)보다 넉넉하다. */
export const INFRA_OSM_MAX_LAT_SPAN = 2.5;
export const INFRA_OSM_MAX_LNG_SPAN = 3.0;
export const INFRA_OSM_MAX_LINES = 400;
export const INFRA_OSM_MAX_SUBSTATIONS = 250;
const INFRA_OSM_MAX_PTS = 64;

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

/** Overpass QL — 현재 bbox의 송전선·해저/지중선·변전소·배관. */
export function buildInfraOsmQuery(b: InfraOsmBbox): string {
  const box = `${b.south},${b.west},${b.north},${b.east}`;
  return [
    "[out:json][timeout:25];",
    "(",
    `  way["power"="line"](${box});`,
    `  way["power"="cable"](${box});`,
    `  way["power"="substation"](${box});`,
    `  relation["power"="substation"](${box});`,
    `  node["power"="substation"](${box});`,
    `  way["man_made"="pipeline"](${box});`,
    `  relation["man_made"="pipeline"](${box});`,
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

function elementName(tags: Record<string, string> | undefined): string | null {
  const n = tags?.name || tags?.["name:en"] || tags?.ref || "";
  return n ? String(n).slice(0, 120) : null;
}

function lineKindOf(tags: Record<string, string> | undefined): InfraOsmLineKind | null {
  if (!tags) return null;
  if (tags.power === "line") return "power-line";
  if (tags.power === "cable") return "power-cable";
  if (tags.man_made === "pipeline") return "pipeline";
  return null;
}

/**
 * Overpass `out geom` 요소 → 선·변전소.
 * 좌표가 없는 요소는 버리고, 과도하게 많으면 전압 높은 선/굵직한 배관을 먼저 남긴다.
 */
export function parseInfraOsmElements(elements: readonly InfraOsmElement[]): InfraOsmPayload {
  const lines: InfraOsmLine[] = [];
  const substations: InfraOsmSubstation[] = [];
  const seenLine = new Set<string>();
  const seenSub = new Set<string>();
  let truncated = false;

  const pushLine = (kind: InfraOsmLineKind, id: string, name: string | null, voltage: number | null, raw: InfraOsmPoint[]) => {
    if (seenLine.has(id)) return;
    const pts = simplify(raw);
    if (pts.length < 2) return;
    seenLine.add(id);
    lines.push({ id, kind, name, voltage, points: pts, bbox: bboxOf(pts) });
  };

  for (const el of elements) {
    if (!el || typeof el !== "object") continue;
    const tags = el.tags ?? {};
    if (tags.power === "substation") {
      const id = `${el.type}/${el.id}`;
      if (seenSub.has(id)) continue;
      let center: { lat: number; lng: number } | null = null;
      if (el.type === "node" && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
        center = { lat: round5(el.lat as number), lng: round5(el.lon as number) };
      } else if (el.type === "way") {
        center = centroidOf(geoToPoints(el.geometry));
      } else if (el.type === "relation") {
        const pts: InfraOsmPoint[] = [];
        for (const m of el.members ?? []) pts.push(...geoToPoints(m.geometry));
        center = centroidOf(pts);
      }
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

    const kind = lineKindOf(tags);
    if (!kind) continue;
    const name = elementName(tags);
    const voltage = parseVoltageKv(tags.voltage);

    if (el.type === "way") {
      pushLine(kind, `way/${el.id}`, name, voltage, geoToPoints(el.geometry));
    } else if (el.type === "relation") {
      // 배관·선로 relation — way 멤버들의 선을 각각 살린다
      let i = 0;
      for (const m of el.members ?? []) {
        if (!m.geometry || m.geometry.length < 2) continue;
        pushLine(kind, `relation/${el.id}/m${i}`, name, voltage, geoToPoints(m.geometry));
        i += 1;
      }
    }
  }

  // 과도한 응답 방지 — 전압 높은 송전선·파이프라인을 우선
  if (lines.length > INFRA_OSM_MAX_LINES) {
    truncated = true;
    const score = (l: InfraOsmLine) => {
      if (l.kind === "pipeline") return 1000;
      return l.voltage ?? 0;
    };
    lines.sort((a, b) => score(b) - score(a));
    lines.length = INFRA_OSM_MAX_LINES;
  }
  if (substations.length > INFRA_OSM_MAX_SUBSTATIONS) {
    truncated = true;
    substations.sort((a, b) => (b.voltage ?? 0) - (a.voltage ?? 0));
    substations.length = INFRA_OSM_MAX_SUBSTATIONS;
  }

  return { lines, substations, truncated };
}

/**
 * 지도 중심·줌에서 현재 화면 bbox를 어림한다(getBounds 없이도 같은 값을 얻는다).
 * 넉넉한 화면(1280×800) 기준 + 여유 20% — 프레임이 조금 커도 빠지지 않게.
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
  return {
    south: Math.round(south * 1e4) / 1e4,
    west: Math.round(west * 1e4) / 1e4,
    north: Math.round(north * 1e4) / 1e4,
    east: Math.round(east * 1e4) / 1e4,
  };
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
