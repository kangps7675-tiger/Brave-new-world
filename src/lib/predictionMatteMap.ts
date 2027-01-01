/**
 * 「2 예측」 모드 매트 흑백 지도 — 계산만 두는 순수 모듈(DOM·React 없음).
 *
 * 데이터는 `public/data/prediction-matte-map.json`(스크립트 `scripts/build-prediction-matte-map.mjs`가
 * `public/data/full/countries.json`을 줄여 구운 것)이다. 좌표를 지어내지 않고 원본 국가 윤곽만
 * 쓴다. 지도는 등장방형(plate carrée)에 중심 위도 보정(cos)만 곱해 그리고, 강조 국가가 있으면
 * 그 나라가 화면 가운데 크게 앉도록 시야를 좁힌다.
 */

export type MatteCountry = {
  /** ISO 3166-1 alpha-3 — `predictionCountries.ts`의 SUBJECT_COUNTRY_ISO3와 같은 코드 */
  id: string;
  name: string;
  /** [경도, 위도] 중심 (원본 countries.json center) */
  center: [number, number] | null;
  rings: Array<Array<[number, number]>>;
};

export type PredictionMatteMapData = {
  source: string;
  toleranceDeg: number;
  countries: MatteCountry[];
};

export type MatteMapView = {
  centerLng: number;
  centerLat: number;
  /** 화면 가로 폭이 담는 경도 범위(도) */
  spanLng: number;
  width: number;
  height: number;
};

export const MATTE_MAP_WIDTH = 1000;
export const MATTE_MAP_HEIGHT = 640;

/** 강조할 곳이 없을 때의 기본 시야 — 유럽·중동·아프리카가 한눈에 드는 각도(레퍼런스 4컷과 같은 구도) */
export const MATTE_MAP_DEFAULT_CENTER = { lat: 24, lng: 32 } as const;
export const MATTE_MAP_WORLD_SPAN = 150;
export const MATTE_MAP_FOCUS_SPAN = 64;

/** 중심 좌표 → 시야. 강조 국가가 있으면 그 좌표를 중심으로 64° 폭, 없으면 넓게 */
export function matteMapViewFor(
  focus: { lat: number | null; lng: number | null } | null | undefined,
  opts: { width?: number; height?: number } = {},
): MatteMapView {
  const width = opts.width ?? MATTE_MAP_WIDTH;
  const height = opts.height ?? MATTE_MAP_HEIGHT;
  const hasFocus =
    focus != null &&
    typeof focus.lat === "number" &&
    typeof focus.lng === "number" &&
    Number.isFinite(focus.lat) &&
    Number.isFinite(focus.lng);
  return {
    centerLng: hasFocus ? focus!.lng! : MATTE_MAP_DEFAULT_CENTER.lng,
    centerLat: hasFocus ? Math.max(-60, Math.min(70, focus!.lat!)) : MATTE_MAP_DEFAULT_CENTER.lat,
    spanLng: hasFocus ? MATTE_MAP_FOCUS_SPAN : MATTE_MAP_WORLD_SPAN,
    width,
    height,
  };
}

/** 경도 차이를 [-180, 180]으로 접는다 — 날짜변경선 너머 같은 곳을 가깝게 본다 */
export function wrapLngDelta(lng: number, centerLng: number): number {
  let d = lng - centerLng;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/** 경도·위도 → 화면 픽셀(viewBox 좌표). 중심 위도에서 cos만큼 가로를 줄여 실제 비율에 가깝게 */
export function projectLngLat(lng: number, lat: number, view: MatteMapView): { x: number; y: number } {
  const perDeg = view.width / view.spanLng;
  const cos = Math.max(0.35, Math.cos((view.centerLat * Math.PI) / 180));
  return {
    x: view.width / 2 + wrapLngDelta(lng, view.centerLng) * perDeg * cos,
    y: view.height / 2 - (lat - view.centerLat) * perDeg,
  };
}

/**
 * 국가 하나의 SVG path 문자열. 화면 밖이거나 너무 크게 넘치는 링뿐이면 null.
 * 좌표가 유한하지 않은 점은 건너뛰고, 점이 2개 미만인 링은 그리지 않는다.
 */
export function matteCountryPath(country: MatteCountry, view: MatteMapView): string | null {
  const parts: string[] = [];
  const pad = view.width * 0.15;
  for (const ring of country.rings) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const pts: string[] = [];
    let valid = 0;
    for (const p of ring) {
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      const { x, y } = projectLngLat(p[0], p[1], view);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
      valid += 1;
    }
    if (valid < 3) continue;
    // 화면 밖(여백 포함)이면 버린다
    if (maxX < -pad || minX > view.width + pad || maxY < -pad || minY > view.height + pad) continue;
    // 날짜변경선을 가로질러 화면 두 배를 덮는 링은 접지 못한 것이다 — 버린다
    if (maxX - minX > view.width * 1.6) continue;
    parts.push(`M${pts.join("L")}Z`);
  }
  return parts.length > 0 ? parts.join(" ") : null;
}

/** 강조 국가의 라벨을 붙일 기준점 — center가 있으면 그곳, 없으면 링 점들의 평균 */
export function matteCountryAnchor(country: MatteCountry): [number, number] | null {
  if (country.center && Number.isFinite(country.center[0]) && Number.isFinite(country.center[1])) {
    return country.center;
  }
  let sumLng = 0;
  let sumLat = 0;
  let n = 0;
  for (const ring of country.rings) {
    for (const p of ring) {
      if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      sumLng += p[0];
      sumLat += p[1];
      n += 1;
    }
  }
  return n > 0 ? [sumLng / n, sumLat / n] : null;
}

/** ISO3로 국가 찾기 — 강조 국가의 중심·윤곽 */
export function findMatteCountry(
  data: PredictionMatteMapData | null | undefined,
  iso3: string | null | undefined,
): MatteCountry | null {
  if (!data || !iso3) return null;
  return data.countries.find((c) => c.id === iso3) ?? null;
}

let matteCache: PredictionMatteMapData | null = null;
let matteInflight: Promise<PredictionMatteMapData | null> | null = null;

export const PREDICTION_MATTE_MAP_URL = "/data/prediction-matte-map.json";

/** 매트 지도 자료 — 한 번만 받아 모듈에 둔다. 실패는 캐시하지 않는다(다음에 다시 시도) */
export function loadPredictionMatteMap(
  fetcher: typeof fetch = fetch,
): Promise<PredictionMatteMapData | null> {
  if (matteCache) return Promise.resolve(matteCache);
  if (matteInflight) return matteInflight;
  matteInflight = fetcher(PREDICTION_MATTE_MAP_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`matte map HTTP ${res.status}`);
      return res.json() as Promise<PredictionMatteMapData>;
    })
    .then((data) => {
      if (!data || !Array.isArray(data.countries)) throw new Error("matte map invalid");
      matteCache = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      matteInflight = null;
    });
  return matteInflight;
}

/** 테스트용 — 받아 둔 지도 자료를 버린다 */
export function resetPredictionMatteMapCache(): void {
  matteCache = null;
  matteInflight = null;
}
