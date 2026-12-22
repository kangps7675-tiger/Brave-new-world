/**
 * 사건 파일 — 사건 전/후 공개 위성사진.
 *
 * 키가 필요한 Sentinel 장면 수집은 `caseFile/satelliteImagery`(CDSE 자격증명)가 맡는다.
 * 여기서 만드는 것은 **키도 로그인도 없이 지금 바로 열리는** 두 가지뿐이다.
 *
 *  1. NASA GIBS Worldview Snapshots — MODIS/VIIRS 트루컬러 하루 한 장.
 *     퍼블릭 도메인이고 API 키가 없다. 해상도는 250–500m.
 *     GetSnapshot은 WMS가 아니라서 BBOX를 `minLat,minLon,maxLat,maxLon`(위도 우선)으로 받고,
 *     `REQUEST=GetMap`·`TIME=default`는 받지 않는다. 그래서 상자는 [서,남,동,북]으로 다루고
 *     URL을 만드는 `gibsSnapshotUrl()`에서만 순서를 바꾼다.
 *  2. Copernicus Browser 바로가기 — Sentinel-2 L2A(10m)를 사람이 직접 확대해 보는 링크.
 *
 * 날짜는 UTC 하루 단위로 자른다. GIBS는 하루 한 장이라 사건 시각이 조금 달라도 같은 장면이고,
 * 아직 오지 않은 날짜는 장면이 없다(검은 그림). 그래서 "후"는 사건일과 오늘(UTC) 중 이른 쪽이다.
 * 사건 파일에 놓는 그림은 "판정"이 아니라 "그날 그 자리에 무엇이 있었나"의 배경이다.
 */

/** NASA GIBS Worldview Snapshots 엔드포인트 (REQUEST=GetSnapshot 만 받는다) */
export const GIBS_SNAPSHOT_ENDPOINT = "https://wvs.earthdata.nasa.gov/api/v1/snapshot";
/**
 * NOAA-20 VIIRS 트루컬러. SNPP(`VIIRS_SNPP_*`)는 2026-11-03 이후 GIBS에 장면이 없어
 * 최근 사건이 검은 장으로 나왔다. NOAA-20은 같은 일별 상품이고 2026-12-06 장면까지 정상이다.
 */
export const GIBS_LAYER_VIIRS_NOAA20 = "VIIRS_NOAA20_CorrectedReflectance_TrueColor";
export const GIBS_LAYER_MODIS = "MODIS_Terra_CorrectedReflectance_TrueColor";
/** NOAA-20 VIIRS 트루컬러가 있는 첫날 — 그 전(2000-02-24 이후)에는 MODIS로 떨어진다 */
export const VIIRS_NOAA20_FIRST_DAY = "2018-01-01";
/** MODIS 트루컬러가 있는 첫날 — 그 전 날짜에는 일별 트루컬러가 아예 없다 */
export const MODIS_FIRST_DAY = "2000-02-24";

export const GIBS_ATTRIBUTION = "NASA GIBS · Worldview Snapshots (Public Domain)";
export const COPERNICUS_ATTRIBUTION = "Copernicus Browser · Sentinel-2 L2A (ESA, CC BY 4.0)";
export const COPERNICUS_BROWSER_ENDPOINT = "https://browser.dataspace.copernicus.eu/";

/**
 * GIBS Worldview Snapshots가 그 날짜 장면을 실제로 가지고 있는지 알려 주는 응답 헤더.
 * 장면이 아직 없는 날(보통 당일 UTC)은 200 OK에 전부 검은 JPEG를 주면서 `Data-Present: false`를 붙인다.
 * CORS로 이 헤더를 노출한다(`Access-Control-Expose-Headers: Content-Length, Data-Present, Acquisition-Time`).
 */
export const GIBS_DATA_PRESENT_HEADER = "data-present";

/** `Data-Present` 헤더 값 → 장면 존재 여부. true/false, 그 밖의 값이나 헤더 없음은 null(모름) */
export function parseGibsDataPresent(value: string | null | undefined): boolean | null {
  if (value == null) return null;
  const v = value.trim().toLowerCase();
  if (v === "true") return true;
  if (v === "false") return false;
  return null;
}

/**
 * GIBS에 그 날짜 장면이 있는지 HEAD로 먼저 확인한다.
 * - true: 장면 있음 → 이미지를 그린다
 * - false: 아직 없음 → 검은 타일을 띄우지 않고 「위성 사진 아직 미수신」으로 안내한다
 * - null: 확인 자체를 못 함(네트워크 오류·헤더 없음) → 예전처럼 이미지 로드에 맡긴다
 */
export async function probeGibsDataPresent(
  url: string,
  init: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<boolean | null> {
  const doFetch = init.fetchImpl ?? fetch;
  try {
    const res = await doFetch(url, { method: "HEAD", signal: init.signal, cache: "no-store" });
    if (!res.ok) return null;
    return parseGibsDataPresent(res.headers.get(GIBS_DATA_PRESENT_HEADER));
  } catch {
    return null;
  }
}

/** 사건일에서 며칠 앞을 "전"으로 볼지 */
export const BEFORE_DAYS = 2;
/** 사건 지점에서 잘라 볼 반경(km) — 그림 한 변의 절반 */
export const SNAPSHOT_HALF_SPAN_KM = 15;
/** GIBS에 요청하는 그림 크기(px) */
export const SNAPSHOT_PX = 512;

const MS_PER_DAY = 86_400_000;
const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LNG_EQUATOR = 111.32;
/** EPSG:4326에서 위도를 −90/90에 두면 폭이 0이 된다 — 살짝 안쪽으로 */
const LAT_LIMIT = 89.9;

export type SatelliteBbox = [number, number, number, number];

export type SatelliteSnapshots =
  | { ok: false; reason: "invalid-coordinates" | "invalid-time" }
  | {
      ok: true;
      lat: number;
      lng: number;
      /**
       * [서, 남, 동, 북] — 두 장면이 같은 상자를 쓴다.
       * GIBS에 넘길 때는 `gibsSnapshotUrl()`이 위도 우선으로 바꾼다.
       */
      bbox: SatelliteBbox;
      /** YYYY-MM-DD (UTC) */
      beforeDate: string;
      afterDate: string;
      beforeUrl: string;
      afterUrl: string;
      beforeLayer: string;
      afterLayer: string;
      /** Copernicus Browser / Sentinel-2 — 사람이 직접 확대해 보는 링크 */
      copernicusUrl: string;
      attribution: string;
      copernicusAttribution: string;
      /**
       * 두 날짜 중 하나라도 MODIS 첫날(2000-02-24)보다 이르면 false.
       * 이때는 그림을 걸지 않고 "그 시기 일별 트루컬러 없음"이라고 적는다.
       */
      dailyTrueColorAvailable: boolean;
    };

export type SatelliteSnapshotInput = {
  lat: number;
  lng: number;
  /** 사건 시각 — epoch ms · ISO 문자열 · Date */
  occurredAt: number | string | Date;
  /** 테스트·재현용 "오늘" (기본: Date.now()) */
  now?: number | Date;
  /** 상자 반경(km). 기본 15km — 마을·비행장·항만 하나가 들어오는 크기 */
  halfSpanKm?: number;
  /** GIBS 그림 크기(px) */
  size?: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/** 경도를 −180~180으로 접는다 (179.9 + 1 → −179.1 같은 계산이 성립하도록) */
export function normalizeLongitude(lng: number): number {
  const wrapped = (((lng + 180) % 360) + 360) % 360 - 180;
  return wrapped === -180 && lng > 0 ? 180 : wrapped;
}

/** epoch ms → UTC 날짜 문자열(YYYY-MM-DD) */
export function toUtcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** 그 날 00:00 UTC의 epoch ms */
export function utcDayStartMs(ms: number): number {
  return Math.floor(ms / MS_PER_DAY) * MS_PER_DAY;
}

/** YYYY-MM-DD 문자열에 일수를 더한다 (UTC 기준) */
export function addUtcDays(day: string, days: number): string {
  const ms = Date.parse(`${day}T00:00:00.000Z`);
  return toUtcDay(ms + days * MS_PER_DAY);
}

/**
 * 사건 지점을 가운데 둔 위경도 상자 [서, 남, 동, 북].
 * 경도 폭은 위도에 따라 줄어든다(같은 km를 같은 각도로 볼 수 없으므로).
 * 날짜변경선을 넘는 지점은 상자를 180도에서 자른다 — 넘어간 쪽을 잘라 그리는 것보다
 * 경계에 붙여 그리는 편이 "본 곳"을 속이지 않는다.
 *
 * 반환은 사람이 읽는 순서 [서, 남, 동, 북] 그대로다. GIBS Worldview Snapshots의 BBOX는
 * 위도 우선이라, 순서를 바꾸는 일은 URL을 조립하는 `gibsSnapshotUrl()` 한 곳에서만 한다.
 */
export function bboxAround(
  lat: number,
  lng: number,
  halfSpanKm: number = SNAPSHOT_HALF_SPAN_KM,
): SatelliteBbox {
  const half = Number.isFinite(halfSpanKm) && halfSpanKm > 0 ? halfSpanKm : SNAPSHOT_HALF_SPAN_KM;
  const dLat = half / KM_PER_DEG_LAT;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const dLng =
    cosLat < 0.02 ? 180 : Math.min(180, half / (KM_PER_DEG_LNG_EQUATOR * cosLat));
  const centerLng = normalizeLongitude(lng);
  const west = clamp(centerLng - dLng, -180, 180);
  const east = clamp(centerLng + dLng, -180, 180);
  const south = clamp(lat - dLat, -LAT_LIMIT, LAT_LIMIT);
  const north = clamp(lat + dLat, -LAT_LIMIT, LAT_LIMIT);
  return [round4(west), round4(south), round4(east), round4(north)];
}

/** 그 날짜에 트루컬러가 있는 레이어 — NOAA-20 VIIRS가 생기기 전은 MODIS */
export function trueColorLayerForDay(day: string): string {
  return day >= VIIRS_NOAA20_FIRST_DAY ? GIBS_LAYER_VIIRS_NOAA20 : GIBS_LAYER_MODIS;
}

/** 두 날짜 모두 일별 트루컬러가 있는 시기인가 */
export function hasDailyTrueColor(day: string): boolean {
  return day >= MODIS_FIRST_DAY;
}

/**
 * GIBS Worldview Snapshots 한 장.
 *
 * - `REQUEST`는 `GetSnapshot`이어야 한다 — `GetMap`을 보내면 XML 오류가 온다.
 * - `BBOX`는 `minLat,minLon,maxLat,maxLon`(위도 우선)이다. WMS 관례(`minx,miny,maxx,maxy`)로
 *   보내면 경도가 위도 자리에 들어가 엉뚱한 지점이 찍히고, 경도 90을 넘는 지점(타이베이 등)은
 *   빈 장이 온다. 받는 쪽(`bboxAround`)은 [서,남,동,북]이므로 여기서 재배열한다.
 * - `TIME`은 실제 날짜(YYYY-MM-DD)다 — `default`는 InvalidParameterValue다.
 */
export function gibsSnapshotUrl(args: {
  date: string;
  bbox: SatelliteBbox;
  layer?: string;
  size?: number;
}): string {
  const layer = args.layer ?? trueColorLayerForDay(args.date);
  const size = args.size && Number.isFinite(args.size) && args.size > 0 ? Math.round(args.size) : SNAPSHOT_PX;
  const [west, south, east, north] = args.bbox;
  // 위도 우선: minLat,minLon,maxLat,maxLon (WVS GetSnapshot 규격, WMS 아님)
  const bbox = [south, west, north, east].map((n) => Number(n.toFixed(4))).join(",");
  const query = [
    "REQUEST=GetSnapshot",
    `LAYERS=${layer}`,
    "CRS=EPSG:4326",
    `TIME=${args.date}`,
    "WRAP=DAY",
    `BBOX=${bbox}`,
    "FORMAT=image/jpeg",
    `WIDTH=${size}`,
    `HEIGHT=${size}`,
    // 두 장면의 밝기를 각자 늘려 어두운 장면에서도 형체가 보이게 한다
    "AUTOSCALE=TRUE",
  ].join("&");
  return `${GIBS_SNAPSHOT_ENDPOINT}?${query}`;
}

/** 상자를 512px 화면에 담는 웹 메르카토르 줌 (Browser 링크용) */
export function copernicusZoom(lat: number, halfSpanKm: number = SNAPSHOT_HALF_SPAN_KM): number {
  const half = Number.isFinite(halfSpanKm) && halfSpanKm > 0 ? halfSpanKm : SNAPSHOT_HALF_SPAN_KM;
  const metersPerPx = (2 * half * 1000) / 512;
  const cosLat = Math.max(0.02, Math.cos((lat * Math.PI) / 180));
  const zoom = Math.log2((156_543.03392 * cosLat) / metersPerPx);
  return clamp(Math.round(zoom), 5, 14);
}

/**
 * Copernicus Browser / Sentinel-2 L2A 바로가기.
 * `visualizationUrl`은 넣지 않는다 — datasetId가 있으면 Browser가 스스로 채운다.
 * 날짜 모드는 `TIME RANGE`(공백 그대로) — 전·후 두 날을 한 화면에서 오가며 보라는 뜻이다.
 */
export function copernicusBrowserUrl(args: {
  lat: number;
  lng: number;
  beforeDate: string;
  afterDate: string;
  halfSpanKm?: number;
}): string {
  const zoom = copernicusZoom(args.lat, args.halfSpanKm);
  const query = new URLSearchParams({
    zoom: String(zoom),
    lat: args.lat.toFixed(5),
    lng: normalizeLongitude(args.lng).toFixed(5),
    datasetId: "S2_L2A_CDAS",
    layerId: "1_TRUE_COLOR",
    fromTime: `${args.beforeDate}T00:00:00.000Z`,
    toTime: `${args.afterDate}T23:59:59.999Z`,
    dateMode: "TIME RANGE",
  });
  // URLSearchParams는 공백을 "+"로 쓴다. Browser는 dateMode 값의 공백을 그대로 읽는다.
  return `${COPERNICUS_BROWSER_ENDPOINT}?${query.toString().replace(/\+/g, "%20")}`;
}

function toMs(value: number | string | Date): number | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function validCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * 사건 하나의 전/후 위성사진 세트.
 *
 * - "전" = 사건일 − BEFORE_DAYS
 * - "후" = 사건일, 단 오늘(UTC)보다 뒤로는 가지 않는다
 * - 좌표·시각이 없거나 범위를 벗어나면 null 대신 `ok:false`로 돌려준다
 *   (화면이 깨진 그림을 그리지 않고 이유를 적을 수 있게)
 */
export function buildSatelliteSnapshots(input: SatelliteSnapshotInput): SatelliteSnapshots {
  const { lat, lng } = input;
  if (!validCoords(lat, lng)) return { ok: false, reason: "invalid-coordinates" };

  const eventMs = toMs(input.occurredAt);
  const nowMs = input.now == null ? Date.now() : toMs(input.now);
  if (eventMs == null || nowMs == null) return { ok: false, reason: "invalid-time" };

  // 미래 날짜는 장면이 없다 — 사건일과 오늘 중 이른 쪽에서 멈춘다
  const afterMs = Math.min(utcDayStartMs(eventMs), utcDayStartMs(nowMs));
  const afterDate = toUtcDay(afterMs);
  const beforeDate = addUtcDays(afterDate, -BEFORE_DAYS);

  const bbox = bboxAround(lat, lng, input.halfSpanKm);
  const size = input.size ?? SNAPSHOT_PX;
  const beforeLayer = trueColorLayerForDay(beforeDate);
  const afterLayer = trueColorLayerForDay(afterDate);

  return {
    ok: true,
    lat,
    lng,
    bbox,
    beforeDate,
    afterDate,
    beforeLayer,
    afterLayer,
    beforeUrl: gibsSnapshotUrl({ date: beforeDate, bbox, layer: beforeLayer, size }),
    afterUrl: gibsSnapshotUrl({ date: afterDate, bbox, layer: afterLayer, size }),
    copernicusUrl: copernicusBrowserUrl({
      lat,
      lng,
      beforeDate,
      afterDate,
      halfSpanKm: input.halfSpanKm,
    }),
    attribution: GIBS_ATTRIBUTION,
    copernicusAttribution: COPERNICUS_ATTRIBUTION,
    dailyTrueColorAvailable: hasDailyTrueColor(beforeDate) && hasDailyTrueColor(afterDate),
  };
}

/** 화면에 그대로 놓는 해상도·한계 문구 */
export function satelliteLimits(lang: "ko" | "en"): string {
  return lang === "en"
    ? "250–500 m resolution · daily true colour — town-, airfield- and large-fire-scale change only; a single building is not visible. The satellite passes once a day, so the frame may be a few hours off the event."
    : "해상도 250–500m · 하루 한 장 트루컬러 — 마을·비행장·대형 화재 규모의 변화만 보이고 건물 한 채는 보이지 않습니다. 위성은 하루 한 번 지나가므로 촬영 시각이 사건과 몇 시간 어긋날 수 있습니다.";
}
