import { clampGlobeAltitude, MIN_GLOBE_ALTITUDE } from "@/lib/globeCamera";
import {
  INTEL_VECTOR_STYLE_URL,
  styleUrlForBasemapMode,
  type BasemapMode,
} from "@/lib/basemapMode";

/** 인텔 기본 — Carto Dark Matter (레이어 가독용 다크 벡터) */
export const MAPLIBRE_STYLE_URL = INTEL_VECTOR_STYLE_URL;

export type MapLibreCamera = {
  longitude: number;
  latitude: number;
  zoom: number;
  pitch: number;
  bearing: number;
};

/** Globe projection에서 과도한 틸트 방지 (전망대 ~45–55°) */
export const MAPLIBRE_PITCH_MAX = 55;

/**
 * 지구본(적응형 globe — 줌 11 아래는 vertical-perspective) 타일 커버링이 살아 있는 줌 하한.
 * 0.85까지 열면(고도 12) 구는 남고 벡터 타일이 0건이 되어 베이스맵만 빈다.
 * 예전 궤도 상한 7.2 ≈ zoom 2.53 이 실사용에서 안전했다.
 */
export const MAPLIBRE_GLOBE_MIN_ZOOM = 2.2;

/**
 * 집·마당·건물 윤곽 수준(줌 22)까지 당길 수 있는 줌 상한. MapLibre 기본 최대 줌(22)과 같다.
 * 벡터 타일은 줌 14까지라 그 위는 확대(overzoom)이고, Esri 위성은 줌 19가 실측 타일 마지막이다.
 * 소스의 `maxzoom`은 그대로 두고 MapLibre가 마지막 타일을 확대해 채운다 — 타일 404는 나지 않는다.
 *
 * 예전에는 16에서 멈췄다 — 당시 모든 줌을 vertical-perspective(항상 구)로 고정했는데, 그 투영은
 * 줌 16.4부터 카메라 절두체가 NaN이 되어 타일이 통째로 사라졌기 때문이다(16.3까지 그려지고
 * 16.4에서 타일 0, 2026-12-19 재실측). 지금은 MapLibre 적응형 `globe`를 쓴다 — 줌 11~12부터
 * mercator로 넘어가고, mercator에서는 줌 20에서도 타일이 살아 있다(실측).
 * 2026-12-21 사용자 지시로 20 → 22 확장.
 */
export const MAPLIBRE_MAX_ZOOM = 22;
/**
 * 약한 기기·초경량 모드의 줌 상한. 3D 건물 그라데이션·무거운 불빛 레이어는 끈 채로 두지만
 * 줌인 자체는 막지 않는다(예전 14는 상공 수백 m에서 멈춰 건물 윤곽까지 들어가지 못했다).
 * 타일은 일반 모드와 같이 overzoom이라 새 타일 요청이 없다.
 */
export const MAPLIBRE_LITE_MAX_ZOOM = 20;

/**
 * 예전 고도↔줌 곡선(zoom = 9.25 − log2(alt + 0.06) × 2.35)이 시작되는 고도.
 * 이 위는 예전 곡선을 그대로 써서 기존 카메라·딥링크(altitude ≥ 0.08)의 좌표를 바꾸지 않는다.
 */
const LEGACY_ZOOM_CURVE_MIN_ALTITUDE = 0.08;

function legacyAltitudeToZoom(altitude: number): number {
  return 9.25 - Math.log2(altitude + 0.06) * 2.35;
}

/** 고도 0.08 → 약 15.9158 (예전 상한). 이 위 줌은 아래 선형 구간이 이어 받는다 */
function legacyCurveBaseZoom(): number {
  return legacyAltitudeToZoom(LEGACY_ZOOM_CURVE_MIN_ALTITUDE);
}

export function clampMapLibrePitch(pitch: number | undefined): number {
  if (pitch == null || !Number.isFinite(pitch)) return 0;
  return Math.max(0, Math.min(MAPLIBRE_PITCH_MAX, pitch));
}

function clampMapLibreZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 3.2;
  return Math.max(MAPLIBRE_GLOBE_MIN_ZOOM, Math.min(MAPLIBRE_MAX_ZOOM, zoom));
}

/** globe.gl altitude → MapLibre zoom (globe projection, 경험적 보정) */
export function globeViewToMapLibre(view: {
  lat: number;
  lng: number;
  altitude: number;
  pitch?: number;
  bearing?: number;
}): MapLibreCamera {
  const alt = clampGlobeAltitude(view.altitude);
  const lat = Number.isFinite(view.lat) ? view.lat : 0;
  const lng = Number.isFinite(view.lng) ? view.lng : 25;

  return {
    longitude: lng,
    latitude: lat,
    zoom: altitudeToMapLibreZoom(alt),
    pitch: clampMapLibrePitch(view.pitch),
    bearing: view.bearing != null && Number.isFinite(view.bearing) ? view.bearing : 0,
  };
}

/**
 * globe.gl altitude → MapLibre zoom.
 * 예전 곡선은 고도 0.08(줌 약 15.92)에서 멈춘다. 그 아래는 고도 0.08~MIN_GLOBE_ALTITUDE(0.004)를
 * 줌 약 15.92~22에 고르게 이어 붙인 선형 구간이다 — 집·건물 수준(줌 19~22)까지 당기려면 0.08 아래로
 * 내려가야 하는데, 예전 곡선은 alt→0에서도 줌 18.79에서 멈춰서 그 위에 닿지 않는다.
 */
export function altitudeToMapLibreZoom(altitude: number): number {
  const alt = clampGlobeAltitude(altitude);
  const base = legacyCurveBaseZoom();
  const z =
    alt >= LEGACY_ZOOM_CURVE_MIN_ALTITUDE
      ? legacyAltitudeToZoom(alt)
      : base +
        ((LEGACY_ZOOM_CURVE_MIN_ALTITUDE - alt) /
          (LEGACY_ZOOM_CURVE_MIN_ALTITUDE - MIN_GLOBE_ALTITUDE)) *
          (MAPLIBRE_MAX_ZOOM - base);
  return clampMapLibreZoom(z);
}

/** MapLibre zoom → globe.gl altitude (globeViewToMapLibre 역변환) */
export function mapLibreZoomToAltitude(zoom: number): number {
  const z = clampMapLibreZoom(zoom);
  const base = legacyCurveBaseZoom();
  if (z <= base) {
    return clampGlobeAltitude(2 ** ((9.25 - z) / 2.35) - 0.06);
  }
  return clampGlobeAltitude(
    LEGACY_ZOOM_CURVE_MIN_ALTITUDE -
      ((z - base) / (MAPLIBRE_MAX_ZOOM - base)) *
        (LEGACY_ZOOM_CURVE_MIN_ALTITUDE - MIN_GLOBE_ALTITUDE),
  );
}

export function getMapLibreStyleUrl(mode: BasemapMode = "intel"): string {
  return styleUrlForBasemapMode(mode);
}
