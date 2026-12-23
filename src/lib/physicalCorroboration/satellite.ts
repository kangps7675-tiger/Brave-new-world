/**
 * 사건일 광역 위성 뷰.
 *
 * 사건 파일의 「전 / 후」 카드가 15km 확대라면, 이 카드는 60km 넓이로 같은 날 장면을 보여 준다.
 * 쓰는 것은 NASA GIBS Worldview Snapshots 한 장이다. 퍼블릭 도메인이고 키가 없다.
 * 10m 확대는 센티널-2(Copernicus Browser)로 넘긴다.
 *
 * 날짜는 UTC 하루 단위다. 위성은 하루 한 번 지나가므로 촬영 시각이 사건과 몇 시간 어긋난다.
 * 아직 오지 않은 날은 장면이 없으니 사건일과 오늘 중 이른 쪽에서 멈춘다.
 */

import {
  COPERNICUS_ATTRIBUTION,
  GIBS_ATTRIBUTION,
  GIBS_LAYER_MODIS,
  GIBS_LAYER_VIIRS_NOAA20,
  bboxAround,
  copernicusBrowserUrl,
  gibsSnapshotUrl,
  hasDailyTrueColor,
  toUtcDay,
  trueColorLayerForDay,
  utcDayStartMs,
} from "@/lib/satelliteSnapshot";
import type { SatelliteView } from "./types";

/** 광역 카드의 한 변 절반(km). 항만·비행장·도시 하나가 통째로 들어오는 크기. */
export const PHYSICAL_SATELLITE_SPAN_KM = 60;
const SNAPSHOT_PX = 640;

export function validPoint(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function satelliteSourceName(layer: string): string {
  return layer === GIBS_LAYER_VIIRS_NOAA20 ? "NOAA-20 VIIRS" : "MODIS Terra";
}

/**
 * 사건일 광역 트루컬러 한 장.
 * 좌표가 틀리거나 그 날짜에 일별 트루컬러가 없으면 null이다(그림을 지어내지 않는다).
 */
export function buildSatelliteView(input: {
  lat: number;
  lng: number;
  at: number;
  /** 테스트·재현용 "오늘" (기본: Date.now()) */
  now?: number;
  halfSpanKm?: number;
}): SatelliteView | null {
  const { lat, lng, at } = input;
  if (!validPoint(lat, lng) || !Number.isFinite(at)) return null;
  const nowMs = input.now != null && Number.isFinite(input.now) ? input.now : Date.now();
  const halfSpanKm = input.halfSpanKm ?? PHYSICAL_SATELLITE_SPAN_KM;

  // 미래 날짜는 장면이 없다 — 사건일과 오늘 중 이른 쪽
  const afterMs = Math.min(utcDayStartMs(at), utcDayStartMs(nowMs));
  const date = toUtcDay(afterMs);
  if (!hasDailyTrueColor(date)) return null;

  const bbox = bboxAround(lat, lng, halfSpanKm);
  const layer = trueColorLayerForDay(date);
  return {
    date,
    layer,
    sourceName: satelliteSourceName(layer),
    url: gibsSnapshotUrl({ date, bbox, layer, size: SNAPSHOT_PX }),
    href: copernicusBrowserUrl({ lat, lng, beforeDate: date, afterDate: date, halfSpanKm }),
    attribution: `${GIBS_ATTRIBUTION} · ${COPERNICUS_ATTRIBUTION}`,
    halfSpanKm,
    resolution: "250–500 m",
  };
}

/** MODIS도 없는 아주 오래된 사건인지 화면이 가를 수 있게. */
export function dailyImageryAvailable(at: number): boolean {
  if (!Number.isFinite(at)) return false;
  return hasDailyTrueColor(toUtcDay(at));
}

export { GIBS_LAYER_MODIS };
