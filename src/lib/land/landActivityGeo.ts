import type { CountryFeature } from "@/data/geoTypes";
import {
  continentForCountry,
  continentFromLatLng,
  countryNameFor,
  pointInPolygons,
  polygonBBox,
  type LandContinentId,
  type PolygonRings,
} from "@/lib/land/landMilitaryActivity";

/**
 * 좌표 → 나라. 지구본 API가 이미 쓰는 나라 폴리곤(Natural Earth 110m)을 그대로 쓴다.
 *
 * 왜 이렇게 하는가
 * - 육상 활동은 "어느 나라 땅인가"가 분류의 기준이다. 도시 이름 사전으로 추측하면
 *   국경 근처에서 나라를 틀린다.
 * - 폴리곤이 없으면(로컬에 정적 데이터가 없는 시험 환경) 나라는 비우고 대륙 상자로만
 *   떨어진다. 나라를 지어내지 않는다.
 */

const NE_CONTINENT: Record<string, LandContinentId> = {
  asia: "asia",
  europe: "europe",
  africa: "africa",
  "north america": "north-america",
  "south america": "south-america",
  oceania: "oceania",
};

export type CountryShape = {
  iso3: string;
  name: { ko: string; en: string };
  continent: LandContinentId | null;
  polygons: PolygonRings[];
  bbox: { minLat: number; maxLat: number; minLng: number; maxLng: number } | null;
  /** 폴리곤이 겹칠 때 좁은 쪽을 고르기 위한 넓이 */
  area: number;
};

export type LandCountryLocator = {
  locate: (lat: number, lng: number) => {
    iso3: string | null;
    name: { ko: string; en: string } | null;
    continent: LandContinentId | null;
  };
};

export function countryShape(country: CountryFeature): CountryShape | null {
  const iso3 = (country.isoA3 || "").toUpperCase();
  if (!iso3) return null;
  const geometry = country.geometry;
  if (!geometry) return null;
  let polygons: PolygonRings[] = [];
  if (geometry.type === "Polygon") polygons = [geometry.coordinates as PolygonRings];
  else if (geometry.type === "MultiPolygon") polygons = geometry.coordinates as PolygonRings[];
  if (!polygons.length) return null;
  const bbox = polygonBBox(polygons);
  const area = bbox
    ? Math.abs((bbox.maxLng - bbox.minLng) * (bbox.maxLat - bbox.minLat))
    : Number.POSITIVE_INFINITY;
  const continent = country.continent
    ? (NE_CONTINENT[country.continent.toLowerCase()] ?? null)
    : continentForCountry(iso3);
  return {
    iso3,
    name: countryNameFor(iso3) ?? { ko: country.name, en: country.nameLong || country.name },
    continent,
    polygons,
    bbox,
    area,
  };
}

/** 폴리곤 배열로 바로 로케이터를 만든다 — 시험에서 상자 몇 개로 검증할 수 있게 */
export function createLandCountryLocator(shapes: readonly CountryShape[]): LandCountryLocator {
  return {
    locate(lat, lng) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return { iso3: null, name: null, continent: null };
      }
      let best: CountryShape | null = null;
      for (const shape of shapes) {
        const box = shape.bbox;
        if (!box) continue;
        if (lat < box.minLat || lat > box.maxLat || lng < box.minLng || lng > box.maxLng) continue;
        if (!pointInPolygons(lng, lat, shape.polygons)) continue;
        if (!best || shape.area < best.area) best = shape;
      }
      if (best) {
        return {
          iso3: best.iso3,
          name: best.name,
          continent: best.continent ?? continentFromLatLng(lat, lng),
        };
      }
      return { iso3: null, name: null, continent: continentFromLatLng(lat, lng) };
    },
  };
}

/**
 * 정적 나라 폴리곤은 요청마다 다시 만들 이유가 없다.
 * 경계 상자·폴리곤 변환은 비싸므로 인스턴스 안에서 한 번만 만들어 재사용한다.
 */
let cachedLocator: Promise<LandCountryLocator> | null = null;

async function buildOnce(): Promise<LandCountryLocator> {
  try {
    const { loadAllCountries } = await import("@/lib/serverViewportLayers");
    const countries = await loadAllCountries();
    const shapes = countries
      .map(countryShape)
      .filter((shape): shape is CountryShape => Boolean(shape));
    return createLandCountryLocator(shapes);
  } catch {
    return createLandCountryLocator([]);
  }
}

/** 서비스용 — 정적 나라 폴리곤을 읽어 로케이터를 만든다 */
export async function buildLandCountryLocator(): Promise<LandCountryLocator> {
  if (!cachedLocator) cachedLocator = buildOnce();
  return cachedLocator;
}
