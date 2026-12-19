/**
 * 양피지 사건 파일 — 한 사건 옆에서 같은 시각·같은 자리에 남은 다른 관측을 모은다.
 *
 * 세 가지 신호만 본다.
 *  - FIRMS 열원: 사건 좌표 반경 30km, 사건 시각 ±24시간 안의 위성 열원.
 *  - NAVAREA 항행경보: 사건 좌표 반경 150km(경보가 반경을 적었으면 그 반경) 안의
 *    지금 발효 중인 경보. 경보 면(폴리곤) 안이면 거리 0으로 본다.
 *  - IODA 인터넷 장애 신호: 사건 좌표가 속한 나라에 대해 IODA가 최근 낸 장애 *신호*.
 *    "인터넷이 끊겼다"가 아니라 "IODA가 그 나라의 이상을 감지했다"까지만 말한다.
 *
 * 원칙: 없는 신호를 채우지 않는다. 자료가 없으면 null/빈 배열로 두고, 화면도 비운다.
 * 신호는 같은 자리·같은 때에 다른 관측이 있었다는 뜻이지, 이 사건의 원인이라는 뜻이 아니다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React·Next 의존 없음).
 */

import type { CountryFeature, FirmsFire } from "@/data/geoTypes";
import type { StackItem } from "@/lib/incidentStack/build";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import { haversineKm } from "@/lib/vesselIncidentMatch";

/** 사건 좌표 반경 — 위성 열원은 좁게(30km), 항행경보는 해역 한 칸(150km)으로 본다. */
export const FIRMS_RADIUS_KM = 30;
export const NAVAREA_RADIUS_KM = 150;
/** 위성 열원은 하루 두 번 지나간다 — 사건 시각 앞뒤 하루를 창으로 둔다. */
export const FIRMS_WINDOW_HOURS = 24;
/** 이 시간 안에 마지막으로 잡힌 IODA 신호만 "최근"으로 본다(사건 시각 기준). */
export const IODA_RECENT_HOURS = 12;

const HOUR_MS = 3_600_000;
const NM_KM = 1.852;
const MAX_LIST = 3;

export type HeatSignalItem = {
  lat: number;
  lng: number;
  /** 사건 좌표에서의 거리(km) */
  km: number;
  frp: number | null;
  /** FIRMS 신뢰도 원문 표기(h=high, n=nominal). 없으면 null */
  confidence: string | null;
  /** 관측 시각(epoch ms). 날짜만 있으면 그 날 00:00 UTC */
  at: number | null;
  satellite: string | null;
};

export type HeatSignal = {
  count: number;
  maxFrp: number | null;
  nearestKm: number;
  nearestAt: number | null;
  /** 가까운 순서 최대 3건 */
  items: HeatSignalItem[];
  radiusKm: number;
  windowHours: number;
};

export type NavSignal = {
  id: string;
  region: string;
  /** 경보 발효일(원문 표기 그대로) */
  date: string;
  description: string;
  areaHint: string;
  /** 사건 좌표에서 경보 면·지점까지의 거리(km). 면 안이면 0 */
  km: number;
  inside: boolean;
};

export type IodaSignal = {
  id: string;
  countryCode: string;
  /** 사건이 속한 나라의 표기(현지 언어) */
  countryLabel: string;
  severity: "critical" | "warning";
  startTime: string;
  lastSeenTime: string;
  sources: string[];
  condition: string | null;
  url: string;
};

export type DossierSignalSet = {
  heat: HeatSignal | null;
  navarea: NavSignal[];
  outages: IodaSignal[];
  /** 겹치는 신호가 하나라도 있는가 */
  matched: boolean;
  /** 자료를 받아 왔는가 — 0건과 "아직 모름"을 화면에서 가른다 */
  loaded: { fires: boolean; navarea: boolean; outages: boolean };
};

export type SigLang = "ko" | "en";

/* ── 좌표 도우미 ─────────────────────────────────────────────── */

function finitePoint(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng);
}

/** FIRMS acq_date(YYYY-MM-DD) + acq_time(HHMM, UTC) → epoch ms */
export function firmsFireAt(fire: Pick<FirmsFire, "acqDate" | "acqTime">): number | null {
  const date = fire.acqDate?.trim();
  if (!date) return null;
  const digits = (fire.acqTime ?? "").replace(/\D/g, "");
  if (digits.length < 3) {
    const day = Date.parse(`${date}T00:00:00Z`);
    return Number.isFinite(day) ? day : null;
  }
  const hhmm = digits.padStart(4, "0");
  const at = Date.parse(`${date}T${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}:00Z`);
  return Number.isFinite(at) ? at : null;
}

type Position = number[];

function pointInRing(lng: number, lat: number, ring: readonly Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = Number(ring[i]?.[0]);
    const yi = Number(ring[i]?.[1]);
    const xj = Number(ring[j]?.[0]);
    const yj = Number(ring[j]?.[1]);
    if (![xi, yi, xj, yj].every(Number.isFinite)) continue;
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

type Polygonal = {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
};

function asPolygonal(geometry: unknown): Polygonal | null {
  if (!geometry || typeof geometry !== "object") return null;
  const g = geometry as { type?: unknown; coordinates?: unknown };
  if ((g.type === "Polygon" || g.type === "MultiPolygon") && Array.isArray(g.coordinates)) {
    return g as Polygonal;
  }
  return null;
}

/** 점이 폴리곤(구멍 포함) 안인가 */
export function pointInPolygon(lng: number, lat: number, geometry: unknown): boolean {
  const poly = asPolygonal(geometry);
  if (!poly) return false;
  const polys = poly.type === "Polygon" ? [poly.coordinates as number[][][]] : (poly.coordinates as number[][][][]);
  return polys.some((rings) => {
    const outer = rings[0];
    if (!outer || !pointInRing(lng, lat, outer)) return false;
    return !rings.slice(1).some((hole) => pointInRing(lng, lat, hole));
  });
}

/** 경보 도형을 링(점은 길이 1) 목록으로 편다 — 서로 다른 링을 잇는 가짜 선분을 만들지 않는다 */
function geometryRings(geometry: unknown): Position[][] {
  const g = geometry as { type?: unknown; coordinates?: unknown } | null;
  if (!g || !Array.isArray(g.coordinates)) return [];
  const coords = g.coordinates;
  switch (g.type) {
    case "Point":
      return coords.length >= 2 ? [[coords as Position]] : [];
    case "MultiPoint":
      return (coords as Position[]).map((p) => [p]);
    case "LineString":
      return [coords as Position[]];
    case "MultiLineString":
      return coords as Position[][];
    case "Polygon":
      return coords as Position[][];
    case "MultiPolygon":
      return (coords as Position[][][]).flat();
    default:
      return [];
  }
}

/**
 * 폴리곤·선·점 어디든 사건 좌표에서 가장 가까운 곳까지의 거리(km). 등장방형 근사.
 * 공역 경보(NOTAM TFR) 거리도 같은 규칙으로 재야 해서 밖에서도 쓴다.
 */
export function distanceToGeometryKm(lat: number, lng: number, geometry: unknown): number {
  const rings = geometryRings(geometry);
  if (rings.length === 0) return Number.POSITIVE_INFINITY;

  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let best = Number.POSITIVE_INFINITY;
  for (const ring of rings) {
    if (ring.length === 0) continue;
    if (ring.length === 1) {
      const p = ring[0]!;
      const px = (Number(p[0]) - lng) * kx;
      const py = (Number(p[1]) - lat) * ky;
      if (Number.isFinite(px) && Number.isFinite(py)) best = Math.min(best, Math.hypot(px, py));
      continue;
    }
    for (let i = 1; i < ring.length; i += 1) {
      const a = ring[i - 1]!;
      const b = ring[i]!;
      const ax = (Number(a[0]) - lng) * kx;
      const ay = (Number(a[1]) - lat) * ky;
      const bx = (Number(b[0]) - lng) * kx;
      const by = (Number(b[1]) - lat) * ky;
      if (![ax, ay, bx, by].every(Number.isFinite)) continue;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      const px = ax + dx * t;
      const py = ay + dy * t;
      best = Math.min(best, Math.hypot(px, py));
    }
  }
  return best;
}

/* ── FIRMS 열원 ──────────────────────────────────────────────── */

export function matchFirmsHeat(args: {
  item: Pick<StackItem, "lat" | "lng" | "at">;
  fires: readonly FirmsFire[] | null | undefined;
  radiusKm?: number;
  windowHours?: number;
}): HeatSignal | null {
  const { item, fires } = args;
  const radiusKm = args.radiusKm ?? FIRMS_RADIUS_KM;
  const windowHours = args.windowHours ?? FIRMS_WINDOW_HOURS;
  if (!fires || fires.length === 0) return null;
  if (!finitePoint(item.lat, item.lng) || !Number.isFinite(item.at)) return null;

  const hits: HeatSignalItem[] = [];
  for (const fire of fires) {
    if (!finitePoint(fire.lat, fire.lng)) continue;
    const at = firmsFireAt(fire);
    if (at == null || Math.abs(at - item.at) > windowHours * HOUR_MS) continue;
    const km = haversineKm(item.lat, item.lng, fire.lat, fire.lng);
    if (km > radiusKm) continue;
    hits.push({
      lat: fire.lat,
      lng: fire.lng,
      km,
      frp: fire.frp,
      confidence: fire.confidence ?? null,
      at,
      satellite: fire.satellite ?? null,
    });
  }
  if (hits.length === 0) return null;
  hits.sort((a, b) => a.km - b.km);

  const frps = hits.map((h) => h.frp).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const nearest = hits[0]!;
  return {
    count: hits.length,
    maxFrp: frps.length > 0 ? Math.max(...frps) : null,
    nearestKm: nearest.km,
    nearestAt: nearest.at,
    items: hits.slice(0, MAX_LIST),
    radiusKm,
    windowHours,
  };
}

/* ── NAVAREA 항행경보 ─────────────────────────────────────────── */

/** 경보가 스스로 밝힌 반경이 있으면 그 원 + 여유 25km, 없으면 해역 한 칸(150km) */
function navareaRadiusKm(feature: NavareaFeaturePoint): number {
  const nm = feature.radiusNm;
  if (typeof nm === "number" && Number.isFinite(nm) && nm > 0) {
    return Math.min(NAVAREA_RADIUS_KM + 100, nm * NM_KM + 25);
  }
  return NAVAREA_RADIUS_KM;
}

export function matchNavareaWarnings(args: {
  item: Pick<StackItem, "lat" | "lng">;
  features: readonly NavareaFeaturePoint[] | null | undefined;
  radiusKm?: number;
}): NavSignal[] {
  const { item, features } = args;
  if (!features || features.length === 0) return [];
  if (!finitePoint(item.lat, item.lng)) return [];

  const out: NavSignal[] = [];
  for (const feature of features) {
    const geometry = feature.geometry;
    let km: number;
    let inside = false;

    if (pointInPolygon(item.lng, item.lat, geometry)) {
      km = 0;
      inside = true;
    } else {
      const limit = args.radiusKm ?? navareaRadiusKm(feature);
      const anchor =
        typeof feature.lat === "number" && typeof feature.lng === "number" && finitePoint(feature.lat, feature.lng)
          ? haversineKm(item.lat, item.lng, feature.lat, feature.lng)
          : Number.POSITIVE_INFINITY;
      const edge = distanceToGeometryKm(item.lat, item.lng, geometry);
      km = Math.min(anchor, edge);
      if (!Number.isFinite(km) || km > limit) continue;
    }

    const description = feature.description?.trim() ?? "";
    if (!description) continue;
    out.push({
      id: feature.id,
      region: feature.region ?? "",
      date: feature.date ?? "",
      description,
      areaHint: feature.areaHint ?? "",
      km,
      inside,
    });
  }
  out.sort((a, b) => a.km - b.km);
  return out.slice(0, MAX_LIST);
}

/* ── 나라 판별 (IODA 연결용) ──────────────────────────────────── */

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Intl 표기와 다른 이름만 손으로 잇는다 — 코드가 아니라 이름이 다른 경우 */
const NAME_ALIASES: Record<string, string> = {
  "united states of america": "US",
  "u s a": "US",
  usa: "US",
  "russian federation": "RU",
  "republic of korea": "KR",
  "korea republic of": "KR",
  "dem rep korea": "KP",
  "korea dem people s rep": "KP",
  turkey: "TR",
  "cote d ivoire": "CI",
  "ivory coast": "CI",
  "dem rep congo": "CD",
  "democratic republic of the congo": "CD",
  "congo kinshasa": "CD",
  "congo brazzaville": "CG",
  myanmar: "MM",
  "myanmar burma": "MM",
  burma: "MM",
  palestine: "PS",
  "palestinian territories": "PS",
  "bosnia and herz": "BA",
  "bosnia and herzegovina": "BA",
  "bosnia herzegovina": "BA",
  "czech republic": "CZ",
  laos: "LA",
  "lao pdr": "LA",
  "lao people s democratic republic": "LA",
  brunei: "BN",
  "brunei darussalam": "BN",
  "cape verde": "CV",
  "cabo verde": "CV",
  swaziland: "SZ",
  eswatini: "SZ",
  macedonia: "MK",
  "east timor": "TL",
  "timor leste": "TL",
  micronesia: "FM",
  "vatican city": "VA",
  "holy see": "VA",
  "saint kitts and nevis": "KN",
  "st kitts and nevis": "KN",
};

let regionIndex: Map<string, string> | null = null;

/** ISO 3166-1 alpha-2 전체를 Intl 표기 이름으로 찾을 수 있게 한 색인 (한 번만 만든다) */
function regionCodeByName(): Map<string, string> {
  if (regionIndex) return regionIndex;
  const map = new Map<string, string>();
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    for (let a = 65; a <= 90; a += 1) {
      for (let b = 65; b <= 90; b += 1) {
        const code = String.fromCharCode(a, b);
        let name: string | undefined;
        try {
          name = dn.of(code);
        } catch {
          name = undefined;
        }
        if (!name || name === code) continue;
        map.set(normalizeName(name), code);
      }
    }
  } catch {
    /* Intl.DisplayNames 가 없는 환경 — 이름 매칭만 못 한다 */
  }
  regionIndex = map;
  return map;
}

/** 나라 이름(영문) → ISO2. countries.json 이름과 Intl 이름의 표기 차이는 별칭표로 잇는다. */
export function iso2ForCountryName(name: string | null | undefined): string | null {
  const key = normalizeName(name ?? "");
  if (!key) return null;
  return NAME_ALIASES[key] ?? regionCodeByName().get(key) ?? null;
}

/** 경계 상자 넓이 — 겹치는 폴리곤이 있으면 작은 쪽(실제 나라)을 고른다 */
function bboxArea(geometry: unknown): number {
  const g = geometry as { coordinates?: unknown } | null;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  const walk = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && typeof value[0] === "number" && typeof value[1] === "number") {
      const lng = Number(value[0]);
      const lat = Number(value[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng);
      maxLng = Math.max(maxLng, lng);
      return;
    }
    for (const child of value) walk(child);
  };
  walk(g?.coordinates);
  if (!Number.isFinite(minLat) || !Number.isFinite(minLng)) return Number.POSITIVE_INFINITY;
  return Math.max(0, maxLat - minLat) * Math.max(0, maxLng - minLng);
}

export type CountryAtPoint = { name: string; nameLong: string; iso2: string | null };

/**
 * 사건 좌표가 속한 나라. 이미 화면에 떠 있는 국가 폴리곤(뷰포트 국가)만 쓴다 —
 * 폴리곤을 새로 받아 오지 않고, 없으면 "모른다"로 둔다.
 */
export function countryIso2AtPoint(
  lat: number,
  lng: number,
  countries: readonly CountryFeature[] | null | undefined,
): CountryAtPoint | null {
  if (!countries || countries.length === 0) return null;
  if (!finitePoint(lat, lng)) return null;

  let best: { country: CountryFeature; area: number } | null = null;
  for (const country of countries) {
    if (!pointInPolygon(lng, lat, country.geometry)) continue;
    const area = bboxArea(country.geometry);
    if (!best || area < best.area) best = { country, area };
  }
  if (!best) return null;
  const iso2 =
    iso2ForCountryName(best.country.name) ?? iso2ForCountryName(best.country.nameLong) ?? null;
  return {
    name: best.country.name,
    nameLong: best.country.nameLong,
    iso2,
  };
}

function countryLabel(code: string, lang: SigLang, fallback: string): string {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code.toUpperCase()) ?? fallback;
  } catch {
    return fallback;
  }
}

/* ── IODA 인터넷 장애 신호 ────────────────────────────────────── */

export function matchIodaOutages(args: {
  item: Pick<StackItem, "lat" | "lng" | "at">;
  alerts: readonly InternetOutageAlert[] | null | undefined;
  countries: readonly CountryFeature[] | null | undefined;
  lang: SigLang;
  /** 기준 시각 — 기본은 사건 시각 */
  now?: number;
}): IodaSignal[] {
  const { item, alerts, countries, lang } = args;
  if (!alerts || alerts.length === 0) return [];

  const country = countryIso2AtPoint(item.lat, item.lng, countries);
  if (!country) return [];

  const base = Number.isFinite(item.at) ? item.at : (args.now ?? Date.now());
  const recentFloor = base - IODA_RECENT_HOURS * HOUR_MS;
  const nameKey = normalizeName(country.name);
  const longKey = normalizeName(country.nameLong);

  const out: IodaSignal[] = [];
  for (const alert of alerts) {
    const sameCode = country.iso2 != null && alert.countryCode.toUpperCase() === country.iso2;
    const alertName = normalizeName(alert.countryName);
    const sameName = alertName === nameKey || alertName === longKey;
    if (!sameCode && !sameName) continue;

    const lastSeen = Date.parse(alert.lastSeenTime);
    if (!Number.isFinite(lastSeen) || lastSeen < recentFloor) continue;

    out.push({
      id: alert.id,
      countryCode: alert.countryCode.toUpperCase(),
      countryLabel: countryLabel(alert.countryCode, lang, alert.countryName),
      severity: alert.severity,
      startTime: alert.startTime,
      lastSeenTime: alert.lastSeenTime,
      sources: alert.sources,
      condition: alert.condition,
      url: alert.url,
    });
  }
  // 심한 것 먼저, 같은 심도면 최근 것 먼저
  const rank = (s: IodaSignal) => (s.severity === "critical" ? 0 : 1);
  out.sort((a, b) => rank(a) - rank(b) || Date.parse(b.lastSeenTime) - Date.parse(a.lastSeenTime));
  return out.slice(0, MAX_LIST);
}

/* ── 한 사건의 신호 묶음 ──────────────────────────────────────── */

export function buildDossierSignals(args: {
  item: StackItem;
  fires?: readonly FirmsFire[] | null;
  navarea?: readonly NavareaFeaturePoint[] | null;
  outages?: readonly InternetOutageAlert[] | null;
  countries?: readonly CountryFeature[] | null;
  lang: SigLang;
  now?: number;
}): DossierSignalSet {
  const heat = matchFirmsHeat({ item: args.item, fires: args.fires });
  const navarea = matchNavareaWarnings({ item: args.item, features: args.navarea });
  const outages = matchIodaOutages({
    item: args.item,
    alerts: args.outages,
    countries: args.countries,
    lang: args.lang,
    now: args.now,
  });
  return {
    heat,
    navarea,
    outages,
    matched: Boolean(heat) || navarea.length > 0 || outages.length > 0,
    loaded: {
      fires: Array.isArray(args.fires),
      navarea: Array.isArray(args.navarea),
      outages: Array.isArray(args.outages),
    },
  };
}

/* ── 화면 문장 ────────────────────────────────────────────────── */

function kmText(km: number, lang: SigLang): string {
  const rounded = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return lang === "en" ? `${rounded} km` : `${rounded}km`;
}

/** "반경 30km 내 열원 2건 · 인접 항행경보 1건 · IODA 장애 신호 1건" */
export function signalsSummaryLine(signals: DossierSignalSet, lang: SigLang): string {
  const parts: string[] = [];
  if (signals.heat) {
    parts.push(
      lang === "en"
        ? `${signals.heat.count} heat detection${signals.heat.count === 1 ? "" : "s"} within ${signals.heat.radiusKm} km`
        : `반경 ${signals.heat.radiusKm}km 내 열원 ${signals.heat.count}건`,
    );
  }
  if (signals.navarea.length > 0) {
    parts.push(
      lang === "en"
        ? `${signals.navarea.length} nearby navigational warning${signals.navarea.length === 1 ? "" : "s"}`
        : `인접 항행경보 ${signals.navarea.length}건`,
    );
  }
  if (signals.outages.length > 0) {
    parts.push(
      lang === "en"
        ? `${signals.outages.length} Georgia Tech IODA outage signal${signals.outages.length === 1 ? "" : "s"}`
        : `조지아텍 인터넷 차단 감시(IODA) 장애 신호 ${signals.outages.length}건`,
    );
  }
  return parts.join(lang === "en" ? " · " : " · ");
}

/** 겹치는 신호가 없을 때의 한 줄 — 받아 온 자료만 이름을 댄다 */
export function signalsEmptyLine(signals: DossierSignalSet, lang: SigLang): string {
  const parts: string[] = [];
  if (signals.loaded.fires) {
    parts.push(lang === "en" ? `no heat within ${FIRMS_RADIUS_KM} km` : `반경 ${FIRMS_RADIUS_KM}km 내 열원 없음`);
  }
  if (signals.loaded.navarea) {
    parts.push(lang === "en" ? "no nearby navigational warning" : "인접 항행경보 없음");
  }
  if (signals.loaded.outages) {
    parts.push(
      lang === "en" ? "no Georgia Tech IODA outage signal" : "조지아텍 인터넷 차단 감시(IODA) 장애 신호 없음",
    );
  }
  return parts.join(" · ");
}

export function heatDetailText(heat: HeatSignal, lang: SigLang): string {
  const bits: string[] = [];
  bits.push(lang === "en" ? `nearest ${kmText(heat.nearestKm, lang)}` : `가장 가까운 열원 ${kmText(heat.nearestKm, lang)}`);
  if (heat.maxFrp != null) {
    bits.push(lang === "en" ? `max FRP ${Math.round(heat.maxFrp)} MW` : `최대 FRP ${Math.round(heat.maxFrp)}MW`);
  }
  bits.push(
    lang === "en"
      ? `±${heat.windowHours}h window`
      : `사건 시각 ±${heat.windowHours}시간`,
  );
  return bits.join(" · ");
}

export function navSignalText(signal: NavSignal, lang: SigLang): string {
  if (signal.inside) return lang === "en" ? "event inside warning area" : "경보 구역 안";
  return lang === "en" ? `${kmText(signal.km, lang)} away` : `${kmText(signal.km, lang)} 떨어짐`;
}
