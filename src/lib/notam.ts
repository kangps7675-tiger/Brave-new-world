/**
 * 항공고시보(NOTAM)·공역 경보 정규화.
 *
 * ## 실제로 붙인 소스 (2026-12-07 curl 실측)
 *
 * | 소스 | 주소 | 결과 |
 * | --- | --- | --- |
 * | FAA NOTAM API | `external-api.faa.gov/notamapi/v1/notams` | **401 Unauthorized** — 키 필수. 전 세계 NOTAM 전체는 공개 피드로 못 붙인다. |
 * | FAA TFR 목록 | `tfr.faa.gov/tfrapi/getTfrList` | 200 JSON. 활성·예정 TFR 목록(실측 54건). |
 * | FAA TFR 도형 | `tfr.faa.gov/geoserver/TFR/ows` (WFS `TFR:V_TFR_LOC`) | 200 GeoJSON. 실측 39개 NOTAM에 폴리곤. |
 * | FAA NAS 상태 | `nasstatus.faa.gov/api/airport-status-information` | 200 XML. 공항 폐쇄·Ground Stop. 폐쇄 사유가 NOTAM 원문이고 끝에 UTC 유효기간이 붙는다. |
 * | SafeAirspace | `safeairspace.net` | 200이지만 "member access로 전환" 공지 — 무료 공개 소스로 쓰지 않는다. |
 * | EASA CZIB | `easa.europa.eu/…/conflict-zones` | JS bot challenge — 서버 fetch 불가. |
 *
 * 그래서 이 피드의 범위는 **미국 FAA 공역**이다. 전 세계 NOTAM이 아니다.
 * 라벨·카탈로그 notes·응답 scope 에 그대로 적는다(범위를 부풀리지 않는다).
 *
 * 이 파일은 네트워크·Next 의존 없는 순수 함수만 둔다.
 * 라우트: `src/app/api/notam/route.ts`
 */

export const FAA_TFR_LIST_URL = "https://tfr.faa.gov/tfrapi/getTfrList";
export const FAA_TFR_WFS_URL =
  "https://tfr.faa.gov/geoserver/TFR/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=TFR:V_TFR_LOC&outputFormat=application/json";
export const FAA_TFR_SITE = "https://tfr.faa.gov/tfr3/";
export const FAA_NAS_STATUS_URL = "https://nasstatus.faa.gov/api/airport-status-information";
export const FAA_NAS_SITE = "https://nasstatus.faa.gov/";
export const NOTAM_ATTRIBUTION = "FAA — Temporary Flight Restrictions · NAS Status";
export const NOTAM_SCOPE_LABEL = "미국 FAA 공역 경보 (임시비행제한 TFR · 공항 상태)";
export const NOTAM_SCOPE_NOTE =
  "전 세계 NOTAM이 아니다. FAA NOTAM 전체 API는 키가 필요해(키 없이 401) 붙이지 못했고, 키 없이 열려 있는 미국 TFR과 공항 상태(NAS Status)만 보여 준다. 다른 나라 공역은 이 피드에 없다.";

export type AirspaceAlertKind = "tfr" | "airport-status";

/** `standing` = 만료일이 게시되지 않은 상설 TFR(디즈니월드 등). */
export type AirspaceAlertStatus = "active" | "upcoming" | "standing" | "expired";

export type AirspaceGeometry =
  | { type: "Point"; coordinates: [number, number] }
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

export type AirspaceAlertArea = {
  /** 장소명(영문 원문). 없으면 null. */
  name: string | null;
  /** 미국 주 2자 코드. 없으면 null. */
  state: string | null;
  /** ARTCC/관제센터 코드(ZDC 등). 없으면 null. */
  center: string | null;
  lat: number | null;
  lng: number | null;
  /** 도형 꼭짓점 중 중심에서 가장 먼 거리(해리). 도형 없으면 null. */
  radiusNm: number | null;
};

export type AirspaceAlert = {
  /** `faa-tfr-6-1403`, `faa-nas-closure-EWR-2612061221` 형태. */
  id: string;
  kind: AirspaceAlertKind;
  /** TFR 유형(HAZARDS·SECURITY·VIP·SPECIAL…) 또는 `ground-stop`·`airport-closure`. */
  category: string;
  /** 화면용 한국어 라벨. 원본에 없는 유형은 원문 코드를 그대로 쓴다. */
  categoryLabel: string;
  /** FAA 원문 한 줄(장소·날짜 포함). 가공하지 않는다. */
  title: string;
  summary: string | null;
  area: AirspaceAlertArea;
  geometry: AirspaceGeometry | null;
  /** ISO 8601(UTC). 날짜만 아는 경우 그날 00:00Z. */
  effectiveAt: string | null;
  expiresAt: string | null;
  /**
   * `minute` — NOTAM 원문의 YYMMDDHHMM 창에서 뽑았다.
   * `day` — TFR 설명의 날짜만 알아 시·분은 모른다(시간대 Local/UTC 표기만 확인).
   * `unknown` — 발효·만료를 못 뽑았다.
   */
  timePrecision: "minute" | "day" | "unknown";
  status: AirspaceAlertStatus;
  /** FAA NOTAM 번호(예: `6/1403`, `12/036`). */
  notamId: string | null;
  facility: string | null;
  source: "faa-tfr" | "faa-nas-status";
  sourceUrl: string;
  /** 원본이 마지막으로 고친 시각(ISO). 없으면 null. */
  updatedAt: string | null;
};

/* ────────────────────────── 공통 헬퍼 ────────────────────────── */

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const US_STATE_CODES = new Set([
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL",
  "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE",
  "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD",
  "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
  // 영토·자유연합
  "PR", "GU", "VI", "AS", "MP",
]);

const TFR_CATEGORY_LABELS: Record<string, string> = {
  HAZARDS: "위험 구역 (재난·화재·구조)",
  SECURITY: "안보 구역",
  VIP: "VIP 이동",
  SPECIAL: "특수 (행사·훈련)",
  AIRSHOW: "에어쇼",
  SPACE: "우주 발사",
  "SPACE OPERATIONS": "우주 발사",
  UAS: "드론",
};

export function tfrCategoryLabel(category: string): string {
  return TFR_CATEGORY_LABELS[category.toUpperCase()] ?? category;
}

const STATUS_RANK: Record<AirspaceAlertStatus, number> = {
  active: 0,
  upcoming: 1,
  standing: 2,
  expired: 3,
};

/**
 * 날짜만 아는 창은 시간대를 모르므로 ±12시간 여유를 둔다.
 * 미국 로컬 날짜가 UTC보다 늦게 끝나므로, 여유 없이 자르면 아직 유효한 TFR을 숨긴다.
 */
const DAY_GRACE_MS = 12 * 60 * 60_000;

export function airspaceStatus(
  effectiveAt: string | null,
  expiresAt: string | null,
  nowMs: number,
): AirspaceAlertStatus {
  const start = effectiveAt ? Date.parse(effectiveAt) : NaN;
  const end = expiresAt ? Date.parse(expiresAt) : NaN;
  if (!Number.isFinite(start) && !Number.isFinite(end)) return "standing";
  if (Number.isFinite(start) && nowMs < start - DAY_GRACE_MS) return "upcoming";
  if (Number.isFinite(end) && nowMs > end + DAY_GRACE_MS) return "expired";
  return "active";
}

/* ────────────────────── TFR 제목(장소·날짜) 파싱 ────────────────────── */

const WEEKDAY_RE = /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s*/g;

const MONTH_INDEX: Record<string, number> = {
  January: 0,
  February: 1,
  March: 2,
  April: 3,
  May: 4,
  June: 5,
  July: 6,
  August: 7,
  September: 8,
  October: 9,
  November: 10,
  December: 11,
};

/** `December 6, 2026` — FAA 설명에 나오는 유일한 날짜 표기. */
const DATE_TOKEN_RE =
  /(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})/g;

export type TfrTitleInfo = {
  areaName: string | null;
  state: string | null;
  /** YYYY-MM-DD */
  startDate: string | null;
  endDate: string | null;
  /** 원문이 밝힌 시간대. `null` 이면 표기가 없다. */
  dateZone: "UTC" | "local" | null;
};

function isoDate(month: number, day: number, year: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * FAA TFR 설명(`MIDDLEBURG, VA, Sunday, December 6, 2026 through Monday, December 7, 2026 Local`)에서
 * 장소·주·발효일·만료일을 뽑는다. 날짜가 없는 상설 TFR(`DISNEY WORLD THEME PARK, ORLANDO, FL`)도 받는다.
 */
export function parseTfrTitle(rawTitle: string | null | undefined): TfrTitleInfo {
  const empty: TfrTitleInfo = {
    areaName: null,
    state: null,
    startDate: null,
    endDate: null,
    dateZone: null,
  };
  const title = (rawTitle ?? "").replace(/\s+/g, " ").trim();
  if (!title) return empty;

  const dateZone: TfrTitleInfo["dateZone"] = /\b(?:UTC|GMT)\b/.test(title)
    ? "UTC"
    : /\bLocal\b/i.test(title)
      ? "local"
      : null;

  const cleaned = title.replace(WEEKDAY_RE, "");
  const dates: string[] = [];
  let firstDateIndex = -1;
  for (const match of cleaned.matchAll(DATE_TOKEN_RE)) {
    const month = MONTH_INDEX[match[1]];
    const day = Number(match[2]);
    const year = Number(match[3]);
    if (month == null || !Number.isFinite(day) || day < 1 || day > 31) continue;
    if (firstDateIndex < 0 && match.index != null) firstDateIndex = match.index;
    dates.push(isoDate(month, day, year));
  }

  // 날짜 앞부분이 장소다. 날짜가 없으면 제목 전체에서 시간대 표기만 떼어 낸다.
  const placePart = (firstDateIndex >= 0 ? cleaned.slice(0, firstDateIndex) : cleaned)
    .replace(/\b(?:UTC|GMT|Local)\b/gi, "")
    .replace(/[\s,]+$/, "")
    .trim();

  const parts = placePart
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  let state: string | null = null;
  if (parts.length > 0) {
    const last = parts[parts.length - 1];
    if (/^[A-Z]{2}$/.test(last) && US_STATE_CODES.has(last)) {
      state = last;
      parts.pop();
    }
  }

  return {
    areaName: parts.length > 0 ? parts.join(", ") : null,
    state,
    startDate: dates[0] ?? null,
    endDate: dates.length > 1 ? dates[1] : (dates[0] ?? null),
    dateZone,
  };
}

/* ────────────────────── TFR 도형(WFS GeoJSON) 인덱스 ────────────────────── */

export type TfrGeometryEntry = {
  geometry: AirspaceGeometry;
  lat: number;
  lng: number;
  radiusNm: number;
};

function haversineNm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** GeoJSON 링 좌표에서 [lng, lat] 점만 평평하게 꺼낸다(중첩 깊이 무관). */
function flattenPositions(node: unknown, out: Array<[number, number]>): void {
  if (!Array.isArray(node)) return;
  if (node.length === 2 && typeof node[0] === "number" && typeof node[1] === "number") {
    out.push([node[0], node[1]]);
    return;
  }
  for (const child of node) flattenPositions(child, out);
}

type ShapeKind = "Point" | "Polygon" | "MultiPolygon";

function shapeKind(value: unknown): ShapeKind | null {
  return value === "Point" || value === "Polygon" || value === "MultiPolygon" ? value : null;
}

/** 폴리곤 좌표를 소수점 5자리(약 1m)로 줄인다 — 피드 응답 크기를 절반 가까이 줄인다. */
function roundPositions(node: unknown): unknown {
  if (!Array.isArray(node)) return node;
  if (node.length === 2 && typeof node[0] === "number" && typeof node[1] === "number") {
    return [Number(node[0].toFixed(5)), Number(node[1].toFixed(5))];
  }
  return node.map(roundPositions);
}

/**
 * WFS `TFR:V_TFR_LOC` 응답 → NOTAM 번호별 도형.
 *
 * - 키는 `NOTAM_KEY` 앞부분(`6/1403-1-FDC-F` → `6/1403`).
 * - 같은 NOTAM에 조각이 여러 개 오면 하나의 MultiPolygon으로 합친다(실측 5건).
 * - 좌표는 EPSG:4269(NAD83)지만 WGS84와 실용상 같아 그대로 쓴다.
 */
export function indexTfrGeometry(json: unknown): Map<string, TfrGeometryEntry> {
  const out = new Map<string, TfrGeometryEntry>();
  const root = asRecord(json);
  const features = root && Array.isArray(root.features) ? root.features : [];

  const grouped = new Map<string, { kind: ShapeKind; coordinates: unknown }[]>();

  for (const raw of features) {
    const feature = asRecord(raw);
    if (!feature) continue;
    const props = asRecord(feature.properties);
    const geometry = asRecord(feature.geometry);
    if (!props || !geometry) continue;

    const notamKey = asString(props.NOTAM_KEY);
    if (!notamKey) continue;
    const notamId = notamKey.split("-")[0]?.trim();
    if (!notamId) continue;

    const kind = shapeKind(geometry.type);
    if (!kind) continue;
    const coordinates = geometry.coordinates;
    if (!Array.isArray(coordinates)) continue;

    const list = grouped.get(notamId) ?? [];
    list.push({ kind, coordinates });
    grouped.set(notamId, list);
  }

  for (const [notamId, shapes] of grouped) {
    const positions: Array<[number, number]> = [];
    for (const shape of shapes) flattenPositions(shape.coordinates, positions);
    if (positions.length === 0) continue;

    const lngs = positions.map((p) => p[0]);
    const lats = positions.map((p) => p[1]);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const lat = (minLat + maxLat) / 2;
    const lng = (minLng + maxLng) / 2;

    let radiusNm = 0;
    for (const [pLng, pLat] of positions) {
      radiusNm = Math.max(radiusNm, haversineNm(lat, lng, pLat, pLng));
    }

    let geometry: AirspaceGeometry;
    if (shapes.length === 1) {
      const only = shapes[0];
      if (only.kind === "Point") {
        const [pLng, pLat] = positions[0];
        geometry = { type: "Point", coordinates: [pLng, pLat] };
      } else if (only.kind === "Polygon") {
        geometry = {
          type: "Polygon",
          coordinates: roundPositions(only.coordinates) as number[][][],
        };
      } else {
        geometry = {
          type: "MultiPolygon",
          coordinates: roundPositions(only.coordinates) as number[][][][],
        };
      }
    } else {
      const polygons = shapes
        .filter((shape) => shape.kind === "Polygon")
        .map((shape) => roundPositions(shape.coordinates) as number[][][]);
      geometry =
        polygons.length > 0
          ? { type: "MultiPolygon", coordinates: polygons }
          : { type: "Polygon", coordinates: shapes[0].coordinates as number[][][] };
    }

    out.set(notamId, {
      geometry,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      radiusNm: Number(radiusNm.toFixed(1)),
    });
  }

  return out;
}

/* ────────────────────── TFR 목록 정규화 ────────────────────── */

/** `202612062056`(YYYMMDDHHMM, UTC) → ISO. */
export function parseNotamStamp(stamp: string | null): string | null {
  if (!stamp) return null;
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(stamp.trim());
  if (!m) return null;
  const ms = Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
  );
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/**
 * `tfr.faa.gov/tfrapi/getTfrList` 응답 → 공역 경보.
 * `notam_id`·설명이 없는 줄은 버린다. 도형은 있으면 붙이고, 없으면 좌표를 비운다.
 */
export function normalizeTfrAlerts(
  listJson: unknown,
  geometryIndex: Map<string, TfrGeometryEntry> = new Map(),
  nowMs: number = Date.now(),
): AirspaceAlert[] {
  if (!Array.isArray(listJson)) return [];
  const out: AirspaceAlert[] = [];
  const seen = new Set<string>();

  for (const raw of listJson) {
    const row = asRecord(raw);
    if (!row) continue;
    const notamId = asString(row.notam_id);
    if (!notamId || seen.has(notamId)) continue;

    const description = asString(row.description) ?? `TFR ${notamId}`;
    const category = (asString(row.type) ?? "TFR").toUpperCase();
    const facility = asString(row.facility);
    const info = parseTfrTitle(description);
    const shape = geometryIndex.get(notamId) ?? null;

    const effectiveAt = info.startDate ? `${info.startDate}T00:00:00.000Z` : null;
    const expiresAt = info.endDate ? `${info.endDate}T23:59:59.000Z` : null;

    seen.add(notamId);
    out.push({
      id: `faa-tfr-${notamId.replace("/", "-")}`,
      kind: "tfr",
      category,
      categoryLabel: tfrCategoryLabel(category),
      title: description,
      summary: null,
      area: {
        name: info.areaName,
        state: info.state ?? asString(row.state),
        center: facility,
        lat: shape?.lat ?? null,
        lng: shape?.lng ?? null,
        radiusNm: shape?.radiusNm ?? null,
      },
      geometry: shape?.geometry ?? null,
      effectiveAt,
      expiresAt,
      timePrecision: effectiveAt || expiresAt ? "day" : "unknown",
      status: airspaceStatus(effectiveAt, expiresAt, nowMs),
      notamId,
      facility,
      source: "faa-tfr",
      sourceUrl: FAA_TFR_SITE,
      updatedAt: parseNotamStamp(asString(row.mod_abs_time)),
    });
  }

  return out;
}

/* ────────────────────── NAS 상태 XML 파싱 ────────────────────── */

const XML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
};

function decodeXml(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|#39|apos);/g, (entity) => XML_ENTITIES[entity] ?? entity);
}

function tagText(block: string, tag: string): string | null {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(block);
  if (!m) return null;
  const text = decodeXml(m[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  return text || null;
}

function blocks(block: string, tag: string): string[] {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g");
  const out: string[] = [];
  for (const m of block.matchAll(re)) out.push(m[1]);
  return out;
}

/** NAS XML 은 스키마가 고정이라 DOMParser 없이 태그만 읽는다(Worker·Node 공통). */
export function parseNasUpdateTime(xml: string): string | null {
  const raw = tagText(xml, "Update_Time");
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** NOTAM 원문 끝의 `YYMMDDHHMM-YYMMDDHHMM` UTC 유효기간. */
export function parseNotamWindow(text: string): { start: string | null; end: string | null } {
  const m = /(\d{10})-(\d{10})\s*$/.exec(text.trim());
  if (!m) return { start: null, end: null };
  const toIso = (stamp: string): string | null => {
    const ms = Date.UTC(
      2000 + Number(stamp.slice(0, 2)),
      Number(stamp.slice(2, 4)) - 1,
      Number(stamp.slice(4, 6)),
      Number(stamp.slice(6, 8)),
      Number(stamp.slice(8, 10)),
    );
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  };
  const start = toIso(m[1]);
  const end = toIso(m[2]);
  if (!start && !end) return { start: null, end: null };
  return { start, end };
}

const ZONE_OFFSET_HOURS: Record<string, number> = {
  GMT: 0,
  UTC: 0,
  EST: -5,
  EDT: -4,
  CST: -6,
  CDT: -5,
  MST: -7,
  MDT: -6,
  PST: -8,
  PDT: -7,
  AKST: -9,
  AKDT: -8,
  HST: -10,
};

/** `10:00 pm EST` 처럼 날짜가 없는 시각을 기준 시각이 속한 그 시간대 날짜로 해석한다. */
export function parseClockInZone(text: string | null, referenceIso: string | null): string | null {
  if (!text) return null;
  const m = /(\d{1,2}):(\d{2})\s*(am|pm)\s*([A-Z]{2,4})/i.exec(text);
  if (!m) return null;
  const offset = ZONE_OFFSET_HOURS[m[4].toUpperCase()];
  if (offset == null) return null;
  const referenceMs = referenceIso ? Date.parse(referenceIso) : NaN;
  if (!Number.isFinite(referenceMs)) return null;

  let hour = Number(m[1]) % 12;
  if (m[3].toLowerCase() === "pm") hour += 12;
  const minute = Number(m[2]);

  // 기준 시각을 그 시간대의 달력으로 옮겨 같은 날짜에 시각을 붙인다.
  const zoneNow = new Date(referenceMs + offset * 3_600_000);
  let candidate =
    Date.UTC(zoneNow.getUTCFullYear(), zoneNow.getUTCMonth(), zoneNow.getUTCDate(), hour, minute) -
    offset * 3_600_000;
  // 이미 6시간 넘게 지난 시각이면 다음 날 만료로 본다(자정을 넘긴 Ground Stop).
  if (candidate < referenceMs - 6 * 3_600_000) candidate += 86_400_000;
  return new Date(candidate).toISOString();
}

/**
 * `nasstatus.faa.gov` XML → 공항 폐쇄·Ground Stop 경보.
 *
 * - 운영 지연 프로그램(General Arrival/Departure Delay)은 공역 경보가 아니라 버린다.
 * - 폐쇄 사유(`!EWR 12/036 EWR AD AP CLSD … 2612061221-2612070300`)에서 NOTAM 번호와
 *   UTC 유효기간을 그대로 뽑는다. 시·분까지 정확하다.
 */
export function parseNasStatusXml(xml: string, nowMs: number = Date.now()): AirspaceAlert[] {
  if (typeof xml !== "string" || !xml.trim()) return [];
  const updatedAt = parseNasUpdateTime(xml);
  const out: AirspaceAlert[] = [];

  for (const section of blocks(xml, "Delay_type")) {
    const name = tagText(section, "Name") ?? "";

    if (/ground\s*stop/i.test(name)) {
      for (const program of blocks(section, "Program")) {
        const arpt = tagText(program, "ARPT");
        if (!arpt) continue;
        const reason = tagText(program, "Reason");
        const endText = tagText(program, "End_Time");
        const expiresAt = parseClockInZone(endText, updatedAt);
        const summaryParts = [reason, endText ? `until ${endText}` : null].filter(Boolean);
        out.push({
          id: `faa-nas-groundstop-${arpt.toLowerCase()}-${expiresAt ?? "na"}`,
          kind: "airport-status",
          category: "ground-stop",
          categoryLabel: "Ground Stop (출발·도착 중지)",
          title: `Ground stop — ${arpt}`,
          summary: summaryParts.length > 0 ? summaryParts.join(" · ") : null,
          area: {
            name: `${arpt} airport`,
            state: null,
            center: arpt,
            lat: null,
            lng: null,
            radiusNm: null,
          },
          geometry: null,
          // FAA는 Ground Stop 시작 시각을 주지 않는다 — 문서 갱신 시각을 발효로 쓰면 거짓이 된다.
          effectiveAt: null,
          expiresAt,
          timePrecision: expiresAt ? "minute" : "unknown",
          status: airspaceStatus(updatedAt, expiresAt, nowMs),
          notamId: null,
          facility: arpt,
          source: "faa-nas-status",
          sourceUrl: FAA_NAS_SITE,
          updatedAt,
        });
      }
      continue;
    }

    if (/closure/i.test(name)) {
      for (const airport of blocks(section, "Airport")) {
        const arpt = tagText(airport, "ARPT");
        if (!arpt) continue;
        const reason = tagText(airport, "Reason") ?? "";
        const notamId = /!\s*[A-Z0-9]{2,4}\s+(\d{2}\/\d{3})/.exec(reason)?.[1] ?? null;
        const window = parseNotamWindow(reason);
        const status = airspaceStatus(window.start, window.end, nowMs);
        // 유효기간이 이미 지난 폐고지는 목록에서 빠진다. 파싱 실패면 남겨 둔다.
        if (status === "expired") continue;
        out.push({
          id: `faa-nas-closure-${arpt.toLowerCase()}-${notamId?.replace("/", "-") ?? window.start ?? "na"}`,
          kind: "airport-status",
          category: "airport-closure",
          categoryLabel: "공항 폐쇄",
          title: `Airport closure — ${arpt}`,
          summary: reason || null,
          area: {
            name: `${arpt} airport`,
            state: null,
            center: arpt,
            lat: null,
            lng: null,
            radiusNm: null,
          },
          geometry: null,
          effectiveAt: window.start,
          expiresAt: window.end,
          timePrecision: window.start || window.end ? "minute" : "unknown",
          status,
          notamId,
          facility: arpt,
          source: "faa-nas-status",
          sourceUrl: FAA_NAS_SITE,
          updatedAt,
        });
      }
    }
  }

  return out;
}

/* ────────────────────── 병합·정렬 ────────────────────── */

export function compareAirspaceAlerts(a: AirspaceAlert, b: AirspaceAlert): number {
  const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (byStatus !== 0) return byStatus;
  const aKey = a.effectiveAt ?? "";
  const bKey = b.effectiveAt ?? "";
  if (aKey !== bKey) return aKey < bKey ? 1 : -1;
  return a.title.localeCompare(b.title);
}

/** 만료된 경보는 응답에서 뺀다(개수는 응답 meta에 남긴다). */
export function dropExpiredAlerts(alerts: AirspaceAlert[]): {
  alerts: AirspaceAlert[];
  droppedExpired: number;
} {
  const kept = alerts.filter((alert) => alert.status !== "expired");
  return { alerts: kept.sort(compareAirspaceAlerts), droppedExpired: alerts.length - kept.length };
}
