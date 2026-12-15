/**
 * 태양 직하점(적위·경도)과 태양 고도 — 지구본 밤/낮 경계의 계산원.
 *
 * ── 태양 위치는 `celestial.ts` 것을 쓴다 ──────────────────────────
 * 해와 달을 지구본 둘레에 띄우는 `src/lib/celestial.ts`의 `sunPoint()`가 이미 같은
 * 저정밀 태양 위치(±0.01°)를 계산한다. 밤 경계가 그 값을 따로 계산하면 같은 시각에
 * 두 지구본 요소가 서로 다른 태양을 보게 되므로, 여기서는 그 함수를 그대로 쓴다.
 * 외부 호출은 0회다.
 *
 * ── 경계를 다각형으로 그리지 않는 이유 ────────────────────────────
 * 위경도 격자에서 밤 반구의 경계를 다각형으로 만들면 두 곳에서 반드시 깨진다.
 *  · 적도분점 무렵: 경계가 자오선 두 개(남북으로 선)라 경도에 대한 함수로 표현되지
 *    않는다. 위도 격자로 근사하면 극지에서 하루가 통째로 뒤집힌다.
 *  · 극점 감김: 밤 경계는 계절에 따라 남극이나 북극을 감싼다. 링을 극점으로 닫는
 *    순서가 한 번만 틀려도 그린란드 같은 극지가 대낮 색으로 남는다.
 * 그래서 경계는 **픽셀마다 태양 고도를 계산하는 래스터**(`nightSideLayer`)로 그리고,
 * 이 파일은 그 계산과 검증용 기준 곡선(`terminatorLatitude`)을 제공한다.
 *
 * ── 박명 폭 ─────────────────────────────────────────────────────
 * 태양 고도 sin 값 −0.19(약 −11°)에서 완전한 밤, +0.03(약 +1.7°)에서 완전한 낮.
 * 그 사이 12° 남짓을 부드럽게 넘긴다. 실제 박명(민간 −6°, 항해 −12°)과 같은 폭이라
 * 경계가 칼로 자른 듯한 띠로 보이지 않고 대기처럼 번진다.
 */

import { sunPoint } from "@/lib/celestial";

/** 태양이 바로 머리 위에 있는 지점 */
export type SubsolarPoint = {
  /** 적위(도) — 태양 직하점의 위도. 여름 +23.4, 겨울 −23.4 */
  lat: number;
  /** 경도(도, −180~180) */
  lon: number;
};

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * 시각(epoch ms) → 태양 직하점. `celestial.sunPoint()`를 이 레이어가 쓰는 이름으로 옮긴다.
 * 경도 이름만 `lng` → `lon`으로 맞춘다(지도 쪽 코드가 `lon`을 쓴다).
 */
export function subsolarPoint(atMs: number): SubsolarPoint {
  const point = sunPoint(new Date(atMs));
  return { lat: point.lat, lon: point.lng };
}

/** 태양 고도의 sin 값 — 단위 구면에서 직하점과의 내적 */
export function solarSinElevation(latDeg: number, lonDeg: number, sun: SubsolarPoint): number {
  const lat = latDeg * DEG;
  const hourAngle = (lonDeg - sun.lon) * DEG;
  const dec = sun.lat * DEG;
  return (
    Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hourAngle)
  );
}

/** 태양 고도(도). 화면 표시·검증용 */
export function solarElevationDeg(latDeg: number, lonDeg: number, sun: SubsolarPoint): number {
  return Math.asin(clamp(solarSinElevation(latDeg, lonDeg, sun), -1, 1)) * RAD;
}

/** 이보다 태양이 낮으면 완전한 밤 */
export const NIGHT_FADE_DEEP_SIN = -0.19;
/** 이보다 태양이 높으면 완전한 낮 */
export const NIGHT_FADE_DAY_SIN = 0.03;

/**
 * 태양 고도 sin → 밤의 정도(0=낮, 1=완전한 밤).
 * 경계를 넓게 넘기는 곡선이라 지구본 위에서 띠가 아니라 대기처럼 보인다.
 */
export function nightShadeWeight(sinElevation: number): number {
  return 1 - smoothstep(NIGHT_FADE_DEEP_SIN, NIGHT_FADE_DAY_SIN, sinElevation);
}

/** 위도를 −90~90으로 접는다(자오선 해의 다른 가지) */
function wrapLatitude(deg: number): number {
  if (deg > 90) return deg - 180;
  if (deg < -90) return deg + 180;
  return deg;
}

/**
 * 주어진 경도에서 태양 고도가 0인 위도 — 경계 곡선의 기준 구현.
 *
 * 화면은 이 곡선을 직접 그리지 않고 `nightShadeWeight`로 픽셀을 칠한다. 이 함수는
 * 래스터 경계가 기하학적으로 맞는지 시험에서 대조하는 기준이고, 적도분점 무렵에도
 * (자오선 두 개가 되는 구간에서도) 정의된 값을 돌려준다.
 */
export function terminatorLatitude(lonDeg: number, sun: SubsolarPoint): number {
  const hourAngle = (lonDeg - sun.lon) * DEG;
  const dec = sun.lat * DEG;
  const a = Math.sin(dec);
  const b = Math.cos(dec) * Math.cos(hourAngle);
  if (Math.abs(a) < 1e-12 && Math.abs(b) < 1e-12) return 0;
  return wrapLatitude(Math.atan2(-b, a) * RAD);
}

/**
 * 메르카토르 타일 행 → 위도(도). z/x/y 타일의 row번째 행(0=타일 위) 기준.
 * (구름 레이어에도 같은 함수가 있다 — 그쪽은 극지 소거 계수까지 함께 다뤄
 *  분리해 두었고, 여기 것은 밤 경계·야경 두 레이어가 함께 쓴다.)
 */
export function latitudeForTileRow(z: number, y: number, row: number, height = 256): number {
  const tiles = Math.pow(2, z);
  const worldY = (y * height + row + 0.5) / (height * tiles);
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * worldY))) * RAD;
}

/** 메르카토르 타일 열 → 경도(도) */
export function longitudeForTileCol(z: number, x: number, col: number, width = 256): number {
  const tiles = Math.pow(2, z);
  return ((x * width + col + 0.5) / (width * tiles)) * 360 - 180;
}

/**
 * 타일 한 장의 픽셀별 태양 고도 sin 값 — 행·열을 따로 접어 곱셈·덧셈만으로 채운다.
 * 픽셀마다 asin/sin을 부르면 512px 타일에서 수십 ms가 걸린다.
 * 밤 음영과 낮 햇빛이 같은 값을 써서 두 층의 경계가 어긋날 수 없다.
 */
export function sinElevationForTile(
  z: number,
  x: number,
  y: number,
  width: number,
  height: number,
  sun: SubsolarPoint,
): Float32Array {
  const sines = new Float32Array(width * height);
  const dec = sun.lat * DEG;
  const sinDec = Math.sin(dec);
  const cosDec = Math.cos(dec);

  const rowA = new Float32Array(height);
  const rowB = new Float32Array(height);
  for (let row = 0; row < height; row += 1) {
    const lat = latitudeForTileRow(z, y, row, height) * DEG;
    rowA[row] = sinDec * Math.sin(lat);
    rowB[row] = cosDec * Math.cos(lat);
  }
  const colC = new Float32Array(width);
  for (let col = 0; col < width; col += 1) {
    const lon = longitudeForTileCol(z, x, col, width);
    colC[col] = Math.cos((lon - sun.lon) * DEG);
  }

  for (let row = 0; row < height; row += 1) {
    const a = rowA[row];
    const b = rowB[row];
    const offset = row * width;
    for (let col = 0; col < width; col += 1) {
      sines[offset + col] = a + b * colC[col];
    }
  }
  return sines;
}

/** 태양 고도 sin 배열 → 밤 정도 배열 */
export function nightWeightsFromSines(sines: Float32Array): Float32Array {
  const weights = new Float32Array(sines.length);
  for (let i = 0; i < sines.length; i += 1) weights[i] = nightShadeWeight(sines[i]);
  return weights;
}

/** 타일 한 장의 픽셀별 밤 정도(0~1) */
export function nightWeightForTile(
  z: number,
  x: number,
  y: number,
  width: number,
  height: number,
  sun: SubsolarPoint,
): Float32Array {
  return nightWeightsFromSines(sinElevationForTile(z, x, y, width, height, sun));
}
