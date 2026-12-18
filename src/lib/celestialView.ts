/**
 * 해·달·별을 지구본 화면 좌표로 옮기는 계산. MapLibre 지구본 카메라 행렬과 같은 순서로 맞췄다:
 * 중심점 → 방위(bearing) → 기울기(pitch) → 카메라 거리 → 원근.
 *
 * 천체는 지구 중심에서 지구 반지름 단위로 잰 실제 거리에 놓는다(달 56~64, 해 약 2만 3천).
 * 별은 무한히 먼 방향이라 `projectDirection`으로 방향만 옮긴다.
 */
import type { CelestialPoint } from "./celestial";

const RAD = Math.PI / 180;

export type GlobeCamera = {
  /** 화면 폭·높이(px) */
  width: number;
  height: number;
  /** 지구본 중심 위경도(도) */
  centerLat: number;
  centerLng: number;
  bearing: number;
  pitch: number;
  /** 지구본 반지름(px). `worldSize / 2π / cos(centerLat)` */
  radiusPx: number;
  /** 카메라에서 화면 중심 표면점까지 거리(px). MapLibre `cameraToCenterDistance` */
  cameraToCenterPx: number;
};

export type ScreenBody = {
  x: number;
  y: number;
  /** 원근으로 줄어든 배율. 1이면 지구본 중심 표면점과 같은 깊이 */
  scale: number;
  /** 지구본 둘레에 가려지거나 화면 밖이라 그리지 않는다 */
  visible: boolean;
};

export type V3 = [number, number, number];

/** 지구 중심 좌표(x 동쪽, y 북쪽, z 경도 0 쪽)를 카메라 방향으로 돌린다. 이동은 넣지 않는다. */
function rotateToCamera(v: V3, cam: GlobeCamera): V3 {
  let [x, y, z] = v;
  const cl = Math.cos(-cam.centerLng * RAD);
  const sl = Math.sin(-cam.centerLng * RAD);
  [x, z] = [x * cl + z * sl, -x * sl + z * cl];
  const cp = Math.cos(cam.centerLat * RAD);
  const sp = Math.sin(cam.centerLat * RAD);
  [y, z] = [y * cp - z * sp, y * sp + z * cp];
  return [x, y, z];
}

/** 방위·기울기를 적용한다. 이동 뒤에 부른다. */
function tiltToCamera(v: V3, cam: GlobeCamera): V3 {
  let [x, y, z] = v;
  // 방위: 화면 평면에서 시계 반대로 돌린다(북쪽이 왼쪽으로 기운다)
  const b = cam.bearing * RAD;
  [x, y] = [x * Math.cos(b) - y * Math.sin(b), x * Math.sin(b) + y * Math.cos(b)];
  // 기울기: 위쪽이 뒤로 눕는다
  const p = cam.pitch * RAD;
  [y, z] = [y * Math.cos(p) + z * Math.sin(p), -y * Math.sin(p) + z * Math.cos(p)];
  return [x, y, z];
}

/**
 * 지구 중심 좌표의 점(지구 반지름 단위)을 카메라 좌표(px)로 옮긴다.
 * 카메라가 원점이고 -z가 앞이다.
 */
export function worldToCamera(v: V3, cam: GlobeCamera): V3 {
  const [rx, ry, rz] = rotateToCamera(v, cam);
  const r = cam.radiusPx;
  const [x, y, z] = tiltToCamera([rx * r, ry * r, rz * r - r], cam);
  return [x, y, z - cam.cameraToCenterPx];
}

/** 위경도와 지구 중심 거리(지구 반지름 단위)로 지구 중심 좌표를 만든다 */
export function worldVector(lat: number, lng: number, dist: number): V3 {
  const phi = lat * RAD;
  const lam = lng * RAD;
  return [Math.cos(phi) * Math.sin(lam) * dist, Math.sin(phi) * dist, Math.cos(phi) * Math.cos(lam) * dist];
}

/**
 * 지구 중심 좌표계(x 동쪽, y 북쪽, z 경도 0 쪽)의 방향을 카메라 방향으로 돌리는 3×3 행렬(행 우선).
 * 별처럼 무한히 먼 방향에만 쓴다.
 */
export function directionMatrix(cam: GlobeCamera): number[] {
  const col = (v: V3) => tiltToCamera(rotateToCamera(v, cam), cam);
  const ex = col([1, 0, 0]);
  const ey = col([0, 1, 0]);
  const ez = col([0, 0, 1]);
  return [ex[0], ey[0], ez[0], ex[1], ey[1], ez[1], ex[2], ey[2], ez[2]];
}

/** 방향(카메라 좌표)을 화면으로. 카메라 앞이 아니면 null */
export function directionToScreen(
  cx: number,
  cy: number,
  cz: number,
  cam: GlobeCamera,
): { x: number; y: number; depth: number } | null {
  const depth = -cz;
  if (!(depth > 1e-3)) return null;
  const f = cam.cameraToCenterPx;
  return { x: cam.width / 2 + (f * cx) / depth, y: cam.height / 2 - (f * cy) / depth, depth };
}

export function projectBody(
  point: Pick<CelestialPoint, "lat" | "lng">,
  distanceInRadii: number,
  cam: GlobeCamera,
): ScreenBody {
  return projectWorld(worldVector(point.lat, point.lng, distanceInRadii), cam);
}

/**
 * 화면에 보이는 지구본 원판: 중심의 투영점과, 카메라에서 접선으로 본 윤곽 반지름(px).
 * 카메라가 지구본 안에 있으면(거리 <= 반지름) 반지름은 0이다. `dist`는 카메라에서 지구 중심까지 px 거리다.
 */
export function globeDisc(cam: GlobeCamera): { x: number; y: number; radius: number; dist: number } {
  const f = cam.cameraToCenterPx;
  const cz = -cam.radiusPx * Math.cos(cam.pitch * RAD) - f;
  const cy = -cam.radiusPx * Math.sin(cam.pitch * RAD);
  const cdepth = -cz;
  const dist = Math.hypot(cy, cz);
  const radius = dist > cam.radiusPx ? (f * cam.radiusPx) / Math.sqrt(dist * dist - cam.radiusPx * cam.radiusPx) : 0;
  return { x: cam.width / 2, y: cam.height / 2 - (f * cy) / cdepth, radius, dist };
}

/** 지구 중심 좌표의 점을 화면으로 옮기고, 지구본에 가려지는지 본다 */
export function projectWorld(v: V3, cam: GlobeCamera): ScreenBody {
  const f = cam.cameraToCenterPx;
  const [x, y, z] = worldToCamera(v, cam);
  const depth = -z;
  if (!(depth > 1)) return { x: 0, y: 0, scale: 0, visible: false };
  const sx = cam.width / 2 + (f * x) / depth;
  const sy = cam.height / 2 - (f * y) / depth;

  // 지구본 그림자 원: 중심의 투영점과, 접선 시선이 만드는 반지름
  const { x: gx, y: gy, radius: silhouette } = globeDisc(cam);
  const insideGlobe = Math.hypot(sx - gx, sy - gy) < silhouette;

  const margin = 40;
  const onScreen = sx > -margin && sx < cam.width + margin && sy > -margin && sy < cam.height + margin;
  return { x: sx, y: sy, scale: f / depth, visible: onScreen && !insideGlobe };
}
