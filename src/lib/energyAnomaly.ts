/**
 * 대형 지진(USGS)과 위성 열점(FIRMS)이 에너지 시설 반경 안에서 잡힐 때만 경보를 만든다.
 *
 * 상류 둘 다 키가 필요 없다.
 *   - USGS: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson`
 *     (최근 하루 M4.5+ FeatureCollection, 2026-12-18 실제 응답으로 형식 확인)
 *   - NASA FIRMS 공개 자료: `.../data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv`
 *     (최근 하루 전 지구 VIIRS 열점, 키 없음, 약 6MB)
 *
 * 평시에는 경보가 0건이다. 규모 5.0 미만 지진, 시설 반경 밖 지진, FRP가 낮은 열점(정유소
 * 플레어 등)은 버린다. 상류가 실패하면 빈 목록을 돌려주고 경보를 지어내지 않는다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·Next 의존 없음). 라우트는
 * `src/app/api/layers/energy-anomalies/route.ts`다.
 */

import type { SignalBaseline } from "./signalBaseline";

export const USGS_M45_DAY_URL =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson";
/** 천층 지진 속보용 — 최근 24시간 규모 2.5+ 전 지구 피드(무료, 키 없음). 깊이 0~5km·규모 4.0+만 쓴다. */
export const USGS_M25_DAY_URL =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";
/** 천층으로 보는 깊이 상한(km) */
export const SHALLOW_QUAKE_MAX_DEPTH_KM = 5;
/** 천층 지진 속보 최소 규모 — 작은 채석장 발파·미소 지진을 거른다 */
export const SHALLOW_QUAKE_MIN_MAGNITUDE = 4.0;
export const FIRMS_GLOBAL_24H_URL =
  "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv";
export const ENERGY_ANOMALY_SOURCE = "USGS · NASA FIRMS";
export const USGS_ATTRIBUTION = "USGS Earthquake Hazards Program";
export const FIRMS_ATTRIBUTION = "NASA FIRMS (VIIRS NOAA-20 NRT)";

/** 시설 경보로 올리는 최소 규모. M4.5~4.9는 피드에 오지만 경보로는 쓰지 않는다. */
export const MIN_SEISMIC_MAGNITUDE = 5.0;
/** 참고 목록(majorQuakes)에 올리는 최소 규모. */
export const MAJOR_QUAKE_MAGNITUDE = 5.5;
/** 시설 주변 지진으로 보는 반경. */
export const SEISMIC_RADIUS_KM = 50;
/** 시설 주변 열점으로 보는 반경. 지진보다 좁게 잡는다. */
export const THERMAL_RADIUS_KM = 30;
/**
 * 열점 경보 최소 FRP(MW).
 * 2026-12-18 하루치 전 지구 FIRMS 자료에서 정유소·LNG 터미널 주변의 평소 플레어는
 * 50km 안에서 최대 약 16MW였다(포트아서 16.5, 아무아이 13.3, 라스 타누라 12.8).
 * 그 위에 넉넉히 올린 시작값이다. 실제 화재가 나면 수십~수백 MW로 잡힌다.
 */
export const MIN_THERMAL_FRP = 30;
/** 이 값 이상이면 critical. */
export const SEISMIC_CRITICAL_MAGNITUDE = 6.0;
/** 규모 5.5 이상이면서 이 거리 안이면 critical. */
export const SEISMIC_CRITICAL_NEAR_KM = 25;
export const SEISMIC_NEAR_MAGNITUDE = 5.5;
export const THERMAL_CRITICAL_FRP = 100;

const EARTH_RADIUS_KM = 6371.0088;

export type EnergyFacilityType =
  | "nuclear"
  | "refinery"
  | "lng-terminal"
  | "oil-terminal"
  | "export-port"
  | "subsea-cable";

export type EnergyFacility = {
  id: string;
  nameKo: string;
  nameEn: string;
  type: EnergyFacilityType;
  /** ISO 3166-1 alpha-2 대문자 */
  countryCode: string;
  lat: number;
  lng: number;
};

/**
 * 핵심 에너지 시설 좌표. 2026-12-18에 각 좌표를 Google Maps 역지오코딩으로 확인했다.
 * 좌표는 시설 부지(또는 단지 중심) 근사이고 반경 50km 안에서 지진을 본다.
 */
export const ENERGY_FACILITIES: readonly EnergyFacility[] = [
  /* ── 원전 ─────────────────────────────────────────── */
  { id: "zaporizhzhia-npp", nameKo: "자포리자 원전", nameEn: "Zaporizhzhia NPP", type: "nuclear", countryCode: "UA", lat: 47.512, lng: 34.585 },
  { id: "kursk-npp", nameKo: "쿠르스크 원전", nameEn: "Kursk NPP", type: "nuclear", countryCode: "RU", lat: 51.675, lng: 35.605 },
  { id: "chernobyl-npp", nameKo: "체르노빌 원전", nameEn: "Chernobyl NPP", type: "nuclear", countryCode: "UA", lat: 51.389, lng: 30.099 },
  { id: "south-ukraine-npp", nameKo: "남우크라이나 원전", nameEn: "South Ukraine NPP", type: "nuclear", countryCode: "UA", lat: 47.81, lng: 31.22 },
  { id: "khmelnytskyi-npp", nameKo: "흐멜니츠키 원전", nameEn: "Khmelnytskyi NPP", type: "nuclear", countryCode: "UA", lat: 50.3, lng: 26.65 },
  { id: "rivne-npp", nameKo: "리우네 원전", nameEn: "Rivne NPP", type: "nuclear", countryCode: "UA", lat: 51.39, lng: 26.15 },
  { id: "smolensk-npp", nameKo: "스몰렌스크 원전", nameEn: "Smolensk NPP", type: "nuclear", countryCode: "RU", lat: 54.17, lng: 33.23 },
  { id: "leningrad-npp", nameKo: "레닌그라드 원전", nameEn: "Leningrad NPP", type: "nuclear", countryCode: "RU", lat: 59.83, lng: 29.02 },
  { id: "novovoronezh-npp", nameKo: "노보보로네시 원전", nameEn: "Novovoronezh NPP", type: "nuclear", countryCode: "RU", lat: 51.27, lng: 39.2 },
  { id: "kalinin-npp", nameKo: "칼리닌 원전", nameEn: "Kalinin NPP", type: "nuclear", countryCode: "RU", lat: 57.9, lng: 35.05 },
  { id: "fukushima-daiichi-npp", nameKo: "후쿠시마 제1 원전", nameEn: "Fukushima Daiichi NPP", type: "nuclear", countryCode: "JP", lat: 37.4214, lng: 141.0325 },
  { id: "kashiwazaki-kariwa-npp", nameKo: "가시와자키·가리와 원전", nameEn: "Kashiwazaki-Kariwa NPP", type: "nuclear", countryCode: "JP", lat: 37.4264, lng: 138.5969 },
  { id: "bushehr-npp", nameKo: "부셰흐르 원전", nameEn: "Bushehr NPP", type: "nuclear", countryCode: "IR", lat: 28.8297, lng: 50.8886 },
  { id: "barakah-npp", nameKo: "바라카 원전", nameEn: "Barakah NPP", type: "nuclear", countryCode: "AE", lat: 23.968, lng: 52.232 },
  { id: "akkuyu-npp", nameKo: "아쿠유 원전", nameEn: "Akkuyu NPP", type: "nuclear", countryCode: "TR", lat: 36.145, lng: 33.54 },
  { id: "koeberg-npp", nameKo: "코버그 원전", nameEn: "Koeberg NPP", type: "nuclear", countryCode: "ZA", lat: -33.68, lng: 18.43 },
  { id: "palo-verde-npp", nameKo: "팔로 베르데 원전", nameEn: "Palo Verde NPP", type: "nuclear", countryCode: "US", lat: 33.39, lng: -112.86 },

  /* ── 정유·석유·가스 처리·LNG·수출항 ───────────────── */
  { id: "abqaiq", nameKo: "아브카이크 석유처리시설", nameEn: "Abqaiq oil processing plant", type: "refinery", countryCode: "SA", lat: 25.9355, lng: 49.6776 },
  { id: "ras-tanura", nameKo: "라스 타누라 정유·수출터미널", nameEn: "Ras Tanura refinery & terminal", type: "refinery", countryCode: "SA", lat: 26.6437, lng: 50.1593 },
  { id: "kharg-island", nameKo: "카르그섬 수출터미널", nameEn: "Kharg Island oil terminal", type: "oil-terminal", countryCode: "IR", lat: 29.2333, lng: 50.3167 },
  { id: "ras-laffan", nameKo: "라스 라판 LNG", nameEn: "Ras Laffan LNG", type: "lng-terminal", countryCode: "QA", lat: 25.9017, lng: 51.5486 },
  { id: "ruwais", nameKo: "루와이스 정유", nameEn: "Ruwais refinery", type: "refinery", countryCode: "AE", lat: 24.11, lng: 52.73 },
  { id: "jebel-ali", nameKo: "제벨알리 항만·터미널", nameEn: "Jebel Ali port & terminal", type: "export-port", countryCode: "AE", lat: 25.0, lng: 55.06 },
  { id: "fujairah", nameKo: "푸자이라 수출터미널", nameEn: "Fujairah oil terminal", type: "oil-terminal", countryCode: "AE", lat: 25.12, lng: 56.34 },
  { id: "yanbu", nameKo: "얀부 정유·터미널", nameEn: "Yanbu refinery & terminal", type: "refinery", countryCode: "SA", lat: 23.99, lng: 38.2 },
  { id: "jubail", nameKo: "주바일 산업단지", nameEn: "Jubail industrial complex", type: "refinery", countryCode: "SA", lat: 27.0, lng: 49.66 },
  { id: "mesaieed", nameKo: "메사이드 터미널", nameEn: "Mesaieed terminal", type: "oil-terminal", countryCode: "QA", lat: 24.99, lng: 51.55 },
  { id: "bandar-abbas", nameKo: "반다르아바스 정유·항만", nameEn: "Bandar Abbas refinery & port", type: "refinery", countryCode: "IR", lat: 27.18, lng: 56.28 },
  { id: "ceyhan", nameKo: "제이한 석유터미널", nameEn: "Ceyhan oil terminal", type: "oil-terminal", countryCode: "TR", lat: 36.88, lng: 35.8 },
  { id: "novorossiysk", nameKo: "노보로시스크 석유터미널", nameEn: "Novorossiysk oil terminal", type: "oil-terminal", countryCode: "RU", lat: 44.72, lng: 37.77 },
  { id: "tuapse", nameKo: "투압세 정유", nameEn: "Tuapse refinery", type: "refinery", countryCode: "RU", lat: 44.1, lng: 39.08 },
  { id: "ryazan", nameKo: "랴잔 정유", nameEn: "Ryazan refinery", type: "refinery", countryCode: "RU", lat: 54.63, lng: 39.74 },
  { id: "kirishi", nameKo: "키리시 정유", nameEn: "Kirishi refinery", type: "refinery", countryCode: "RU", lat: 59.45, lng: 32.02 },
  { id: "ust-luga", nameKo: "우스트루가 석유·가스터미널", nameEn: "Ust-Luga oil & gas terminal", type: "export-port", countryCode: "RU", lat: 59.67, lng: 28.75 },
  { id: "primorsk", nameKo: "프리모르스크 석유항", nameEn: "Primorsk oil port", type: "export-port", countryCode: "RU", lat: 60.36, lng: 28.61 },
  { id: "sabetta", nameKo: "사베타·야말 LNG", nameEn: "Sabetta / Yamal LNG", type: "lng-terminal", countryCode: "RU", lat: 71.27, lng: 72.06 },
  { id: "rotterdam", nameKo: "로테르담 유로포트", nameEn: "Rotterdam Europoort", type: "refinery", countryCode: "NL", lat: 51.95, lng: 4.1 },
  { id: "gdansk", nameKo: "그단스크 나프토포르트", nameEn: "Gdańsk Naftoport", type: "oil-terminal", countryCode: "PL", lat: 54.4, lng: 18.67 },
  { id: "jurong-island", nameKo: "주롱섬 석유화학단지", nameEn: "Jurong Island petrochemical hub", type: "refinery", countryCode: "SG", lat: 1.27, lng: 103.7 },
  { id: "mailiao", nameKo: "마이랴오 정유·항만", nameEn: "Mailiao refinery & port", type: "refinery", countryCode: "TW", lat: 23.79, lng: 120.19 },
  { id: "yeosu", nameKo: "여수 석유화학단지", nameEn: "Yeosu petrochemical complex", type: "refinery", countryCode: "KR", lat: 34.77, lng: 127.75 },
  { id: "ulsan", nameKo: "울산 정유·항만", nameEn: "Ulsan refinery & port", type: "refinery", countryCode: "KR", lat: 35.52, lng: 129.37 },
  { id: "port-arthur", nameKo: "포트아서 정유단지", nameEn: "Port Arthur refineries", type: "refinery", countryCode: "US", lat: 29.9, lng: -93.93 },
  { id: "sabine-pass", nameKo: "세이빈패스 LNG", nameEn: "Sabine Pass LNG", type: "lng-terminal", countryCode: "US", lat: 29.73, lng: -93.87 },
  { id: "baytown", nameKo: "베이타운 정유", nameEn: "Baytown refinery", type: "refinery", countryCode: "US", lat: 29.75, lng: -94.97 },
  { id: "corpus-christi", nameKo: "코퍼스크리스티 정유·항만", nameEn: "Corpus Christi refineries & port", type: "refinery", countryCode: "US", lat: 27.82, lng: -97.48 },
  { id: "freeport-lng", nameKo: "프리포트 LNG", nameEn: "Freeport LNG", type: "lng-terminal", countryCode: "US", lat: 28.94, lng: -95.31 },
  { id: "cameron-lng", nameKo: "캐머런·칼카슈패스 LNG", nameEn: "Cameron / Calcasieu Pass LNG", type: "lng-terminal", countryCode: "US", lat: 29.77, lng: -93.3 },
  { id: "amuay", nameKo: "아무아이 정유", nameEn: "Amuay refinery", type: "refinery", countryCode: "VE", lat: 11.74, lng: -70.2 },
  { id: "ras-lanuf", nameKo: "라스라누프 정유·터미널", nameEn: "Ras Lanuf refinery & terminal", type: "refinery", countryCode: "LY", lat: 30.55, lng: 18.55 },
  { id: "zawiya", nameKo: "자위야 정유", nameEn: "Zawiya refinery", type: "refinery", countryCode: "LY", lat: 32.78, lng: 12.72 },
  { id: "bonny-island", nameKo: "보니섬 LNG", nameEn: "Bonny Island LNG", type: "lng-terminal", countryCode: "NG", lat: 4.43, lng: 7.15 },
  { id: "odesa", nameKo: "오데사 항만", nameEn: "Odesa port", type: "export-port", countryCode: "UA", lat: 46.48, lng: 30.73 },

  /* ── 해저 케이블 거점 ─────────────────────────────── */
  { id: "marseille-cable", nameKo: "마르세유 해저케이블 거점", nameEn: "Marseille subsea cable hub", type: "subsea-cable", countryCode: "FR", lat: 43.3, lng: 5.37 },
  { id: "alexandria-cable", nameKo: "알렉산드리아 해저케이블 거점", nameEn: "Alexandria subsea cable landing", type: "subsea-cable", countryCode: "EG", lat: 31.2, lng: 29.92 },
  { id: "guam-cable", nameKo: "괌 해저케이블 거점", nameEn: "Guam subsea cable landing", type: "subsea-cable", countryCode: "GU", lat: 13.44, lng: 144.79 },
];

export type UsgsQuake = {
  id: string;
  mag: number;
  place: string;
  /** epoch ms */
  timeMs: number;
  lat: number;
  lng: number;
  depthKm: number | null;
  url: string | null;
  type: string | null;
  tsunami: boolean;
};

export type FirmsFireConfidence = "low" | "nominal" | "high";

export type FirmsFire = {
  id: string;
  lat: number;
  lng: number;
  frp: number;
  confidence: FirmsFireConfidence | null;
  acqDate: string | null;
  acqTime: string | null;
  satellite: string | null;
};

export type EnergyAnomalyKind = "seismic" | "thermal";
export type EnergyAnomalySeverity = "critical" | "warning";

export type EnergyAnomaly = {
  id: string;
  kind: EnergyAnomalyKind;
  facilityId: string;
  /** 영문 시설 이름 */
  facilityName: string;
  facilityNameKo: string;
  facilityType: EnergyFacilityType;
  countryCode: string;
  severity: EnergyAnomalySeverity;
  /** 지진이면 규모, 열점이면 FRP(MW) */
  magnitudeOrFrp: number;
  /** 시설 중심에서 잰 거리(km) */
  distanceKm: number;
  /** 시설 좌표 — 지도에 마커를 찍는 자리 */
  lat: number;
  lng: number;
  /** 지진 진앙 또는 열점 좌표 */
  eventLat: number;
  eventLng: number;
  occurredAt: string;
  sourceUrl: string;
  /**
   * 평시 대비 배수 — 열점(thermal)이면 그 시설의 최근 일별 최대 FRP 표본과 현재 FRP를 비교한다.
   * 지진(seismic)에는 붙이지 않는다. 표본이 모자라면 status:"collecting"(기준선 수집 중).
   */
  baseline?: SignalBaseline | null;
};

export type MajorQuake = {
  id: string;
  magnitude: number;
  place: string;
  lat: number;
  lng: number;
  depthKm: number | null;
  occurredAt: string;
  sourceUrl: string;
  tsunami: boolean;
};

/** 두 위경도 사이의 대권 거리(km). 하버사인 공식. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = p2 - p1;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * USGS FeatureCollection → 지진 목록.
 * 피드 모양이 아니면(문자열·오류 JSON·features 없음) null. 빈 배열은 "지진 0건"이라는 뜻이다.
 */
export function parseUsgsFeed(raw: unknown): UsgsQuake[] | null {
  const root = asRecord(raw);
  if (!root) return null;
  const features = root.features;
  if (!Array.isArray(features)) return null;

  const out: UsgsQuake[] = [];
  for (const rawFeature of features) {
    const feature = asRecord(rawFeature);
    if (!feature) continue;
    const id = asString(feature.id);
    if (!id) continue;
    const props = asRecord(feature.properties) ?? {};
    const geometry = asRecord(feature.geometry);
    const coordinates = Array.isArray(geometry?.coordinates) ? geometry.coordinates : [];
    const lng = asNumber(coordinates[0]);
    const lat = asNumber(coordinates[1]);
    const depthKm = asNumber(coordinates[2]);
    const mag = asNumber(props.mag);
    const timeMs = asNumber(props.time);
    if (lat == null || lng == null || mag == null || timeMs == null) continue;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;

    const tsunamiRaw = asNumber(props.tsunami);
    out.push({
      id,
      mag,
      place: asString(props.place) ?? "",
      timeMs,
      lat,
      lng,
      depthKm,
      url: asString(props.url),
      type: asString(props.type),
      tsunami: tsunamiRaw === 1,
    });
  }
  return out;
}

/** "low" | "nominal" | "high" 과 한 글자 표기(l/n/h)를 같은 값으로 맞춘다. */
export function normalizeFirmsConfidence(raw: string | null): FirmsFireConfidence | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (s === "l" || s === "low") return "low";
  if (s === "n" || s === "nominal") return "nominal";
  if (s === "h" || s === "high") return "high";
  return null;
}

/**
 * NASA FIRMS CSV → 열점 목록.
 * 헤더에 latitude·longitude가 없으면 빈 배열. FRP가 없는 줄은 열점 강도를 잴 수 없어 버린다.
 */
export function parseFirmsCsv(csv: string): FirmsFire[] {
  if (!csv) return [];
  const lines = csv.split(/\r?\n/);
  if (lines.length < 2) return [];
  const header = lines[0]!.split(",").map((cell) => cell.trim().toLowerCase());
  const latIdx = header.indexOf("latitude");
  const lngIdx = header.indexOf("longitude");
  const frpIdx = header.indexOf("frp");
  if (latIdx < 0 || lngIdx < 0 || frpIdx < 0) return [];

  const confIdx = header.indexOf("confidence");
  const dateIdx = header.indexOf("acq_date");
  const timeIdx = header.indexOf("acq_time");
  const satIdx = header.indexOf("satellite");

  const fires: FirmsFire[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (!line.trim()) continue;
    const cols = line.split(",");
    const lat = Number(cols[latIdx]);
    const lng = Number(cols[lngIdx]);
    const frp = Number(cols[frpIdx]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(frp)) continue;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const acqDate = dateIdx >= 0 ? cols[dateIdx]?.trim() || null : null;
    const acqTime = timeIdx >= 0 ? cols[timeIdx]?.trim() || null : null;
    fires.push({
      id: `firms-${acqDate ?? "na"}-${acqTime ?? i}-${lat.toFixed(3)}-${lng.toFixed(3)}`,
      lat,
      lng,
      frp,
      confidence: confIdx >= 0 ? normalizeFirmsConfidence(cols[confIdx]?.trim() ?? null) : null,
      acqDate,
      acqTime,
      satellite: satIdx >= 0 ? cols[satIdx]?.trim() || null : null,
    });
  }
  return fires;
}

/** 폭발·채석장 발파처럼 지진이 아닌 사건은 대형 지진으로 세지 않는다. */
function isEarthquakeType(type: string | null): boolean {
  if (!type) return true;
  return type.trim().toLowerCase() === "earthquake";
}

/** FIRMS의 acq_date(YYYY-MM-DD)·acq_time(HHMM, UTC) → ISO. 해석하지 못하면 null. */
export function firmsOccurredAt(fire: Pick<FirmsFire, "acqDate" | "acqTime">): string | null {
  if (!fire.acqDate || !/^\d{4}-\d{2}-\d{2}$/.test(fire.acqDate)) return null;
  const rawTime = (fire.acqTime ?? "").replace(/\D/g, "");
  if (!rawTime) return null;
  const padded = rawTime.padStart(4, "0").slice(-4);
  const hh = Number(padded.slice(0, 2));
  const mm = Number(padded.slice(2, 4));
  if (hh > 23 || mm > 59) return null;
  const ms = Date.parse(`${fire.acqDate}T${padded.slice(0, 2)}:${padded.slice(2, 4)}:00Z`);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function usgsEventUrl(quake: UsgsQuake): string {
  return quake.url ?? `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(quake.id)}`;
}

function firmsMapUrl(lat: number, lng: number): string {
  return `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${lng.toFixed(3)},${lat.toFixed(3)},8z`;
}

function seismicSeverity(mag: number, distanceKm: number): EnergyAnomalySeverity {
  if (mag >= SEISMIC_CRITICAL_MAGNITUDE) return "critical";
  if (mag >= SEISMIC_NEAR_MAGNITUDE && distanceKm <= SEISMIC_CRITICAL_NEAR_KM) return "critical";
  return "warning";
}

const SEVERITY_RANK: Record<EnergyAnomalySeverity, number> = { critical: 2, warning: 1 };
const KIND_RANK: Record<EnergyAnomalyKind, number> = { seismic: 2, thermal: 1 };

export type DetectOptions = {
  facilities?: readonly EnergyFacility[];
  seismicRadiusKm?: number;
  thermalRadiusKm?: number;
  minThermalFrp?: number;
};

/**
 * 지진·열점을 시설 반경과 맞춰 경보 목록을 만든다.
 *   - 지진: 규모 5.0 이상이고 시설 반경 50km 안일 때만. 시설 하나하나마다 한 줄.
 *   - 열점: FRP 30MW 이상·신뢰도 low 아님, 시설 반경 30km 안일 때만.
 *           같은 시설 반경에 여러 화소가 잡히면 가장 센 화소 하나만 남긴다.
 */
export function detectEnergyAnomalies(
  input: { quakes: readonly UsgsQuake[]; fires?: readonly FirmsFire[] },
  options: DetectOptions = {},
): EnergyAnomaly[] {
  const facilities = options.facilities ?? ENERGY_FACILITIES;
  const seismicRadiusKm = options.seismicRadiusKm ?? SEISMIC_RADIUS_KM;
  const thermalRadiusKm = options.thermalRadiusKm ?? THERMAL_RADIUS_KM;
  const minThermalFrp = options.minThermalFrp ?? MIN_THERMAL_FRP;

  const out: EnergyAnomaly[] = [];

  for (const quake of input.quakes) {
    if (!isEarthquakeType(quake.type)) continue;
    if (quake.mag < MIN_SEISMIC_MAGNITUDE) continue;
    for (const facility of facilities) {
      const distanceKm = haversineKm(quake.lat, quake.lng, facility.lat, facility.lng);
      if (distanceKm > seismicRadiusKm) continue;
      out.push({
        id: `seismic:${quake.id}:${facility.id}`,
        kind: "seismic",
        facilityId: facility.id,
        facilityName: facility.nameEn,
        facilityNameKo: facility.nameKo,
        facilityType: facility.type,
        countryCode: facility.countryCode,
        severity: seismicSeverity(quake.mag, distanceKm),
        magnitudeOrFrp: quake.mag,
        distanceKm: round1(distanceKm),
        lat: facility.lat,
        lng: facility.lng,
        eventLat: round4(quake.lat),
        eventLng: round4(quake.lng),
        occurredAt: new Date(quake.timeMs).toISOString(),
        sourceUrl: usgsEventUrl(quake),
      });
    }
  }

  const fires = input.fires ?? [];
  for (const facility of facilities) {
    let best: { fire: FirmsFire; distanceKm: number; occurredAt: string } | null = null;
    for (const fire of fires) {
      if (fire.frp < minThermalFrp) continue;
      if (fire.confidence === "low") continue;
      const distanceKm = haversineKm(fire.lat, fire.lng, facility.lat, facility.lng);
      if (distanceKm > thermalRadiusKm) continue;
      const occurredAt = firmsOccurredAt(fire);
      if (!occurredAt) continue;
      if (
        !best ||
        fire.frp > best.fire.frp ||
        (fire.frp === best.fire.frp && distanceKm < best.distanceKm)
      ) {
        best = { fire, distanceKm, occurredAt };
      }
    }
    if (!best) continue;
    out.push({
      id: `thermal:${facility.id}:${best.fire.id}`,
      kind: "thermal",
      facilityId: facility.id,
      facilityName: facility.nameEn,
      facilityNameKo: facility.nameKo,
      facilityType: facility.type,
      countryCode: facility.countryCode,
      severity: best.fire.frp >= THERMAL_CRITICAL_FRP ? "critical" : "warning",
      magnitudeOrFrp: round1(best.fire.frp),
      distanceKm: round1(best.distanceKm),
      lat: facility.lat,
      lng: facility.lng,
      eventLat: round4(best.fire.lat),
      eventLng: round4(best.fire.lng),
      occurredAt: best.occurredAt,
      sourceUrl: firmsMapUrl(best.fire.lat, best.fire.lng),
    });
  }

  return out.sort((a, b) => {
    const bySeverity = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (bySeverity !== 0) return bySeverity;
    const byKind = KIND_RANK[b.kind] - KIND_RANK[a.kind];
    if (byKind !== 0) return byKind;
    if (b.magnitudeOrFrp !== a.magnitudeOrFrp) return b.magnitudeOrFrp - a.magnitudeOrFrp;
    if (a.occurredAt !== b.occurredAt) return a.occurredAt < b.occurredAt ? 1 : -1;
    return a.id.localeCompare(b.id);
  });
}

/**
 * 0~5km 천층 지진 후보 — 지진 유형만, 폭발·채석장 발파는 거른다.
 * 최근순으로 돌려준다. 규모·깊이가 없으면 후보가 아니다(값을 지어내지 않는다).
 */
export function selectShallowQuakes(quakes: readonly UsgsQuake[]): UsgsQuake[] {
  return quakes
    .filter((q) => isEarthquakeType(q.type))
    .filter((q) => q.depthKm != null && Number.isFinite(q.depthKm) && q.depthKm >= 0 && q.depthKm <= SHALLOW_QUAKE_MAX_DEPTH_KM)
    .filter((q) => Number.isFinite(q.mag) && q.mag >= SHALLOW_QUAKE_MIN_MAGNITUDE)
    .slice()
    .sort((a, b) => b.timeMs - a.timeMs);
}

/** 전 세계 M5.5+ 지진 참고 목록. 큰 것부터. */
export function buildMajorQuakes(quakes: readonly UsgsQuake[]): MajorQuake[] {
  return quakes
    .filter((q) => isEarthquakeType(q.type) && q.mag >= MAJOR_QUAKE_MAGNITUDE)
    .sort((a, b) => {
      if (b.mag !== a.mag) return b.mag - a.mag;
      if (a.timeMs !== b.timeMs) return b.timeMs - a.timeMs;
      return a.id.localeCompare(b.id);
    })
    .map((q) => ({
      id: q.id,
      magnitude: q.mag,
      place: q.place,
      lat: round4(q.lat),
      lng: round4(q.lng),
      depthKm: q.depthKm,
      occurredAt: new Date(q.timeMs).toISOString(),
      sourceUrl: usgsEventUrl(q),
      tsunami: q.tsunami,
    }));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
