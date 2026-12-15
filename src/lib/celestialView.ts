/**
 * 해·달을 지구본 화면 좌표로 옮기는 계산. MapLibre 지구본 카메라 행렬과 같은 순서로 맞췄다:
 * 중심점 → 방위(bearing) → 기울기(pitch) → 카메라 거리 → 원근.
 *
 * 천체는 지구 중심에서 `distanceInRadii`배 떨어진 점에 놓는다. 실제 거리(해 약 2만 3천 반지름)로 두면
 * 화면 밖으로 나가 버리므로 둥근 테두리 곁에 걸리는 거리로 줄였다. 그림만 있고 값은 없는 장식이다.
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

type V3 = [number, number, number];

function toCameraSpace(lat: number, lng: number, dist: number, cam: GlobeCamera): V3 {
  const phi = lat * RAD;
  const lam = lng * RAD;
  // 지구 중심을 원점으로 한 단위 벡터: x 동쪽, y 북쪽, z 경도 0 쪽
  let x = Math.cos(phi) * Math.sin(lam);
  let y = Math.sin(phi);
  let z = Math.cos(phi) * Math.cos(lam);
  // 화면 중심 경도가 +z를 보게 돌린다
  const cl = Math.cos(-cam.centerLng * RAD);
  const sl = Math.sin(-cam.centerLng * RAD);
  [x, z] = [x * cl + z * sl, -x * sl + z * cl];
  // 화면 중심 위도가 적도로 오게 돌린다
  const cp = Math.cos(cam.centerLat * RAD);
  const sp = Math.sin(cam.centerLat * RAD);
  [y, z] = [y * cp - z * sp, y * sp + z * cp];
  // 반지름 단위로 늘리고 중심 표면점을 원점으로 옮긴다
  const r = cam.radiusPx;
  x *= r * dist;
  y *= r * dist;
  z = z * r * dist - r;
  // 방위: 화면 평면에서 시계 반대로 돌린다(북쪽이 왼쪽으로 기운다)
  const b = cam.bearing * RAD;
  [x, y] = [x * Math.cos(b) - y * Math.sin(b), x * Math.sin(b) + y * Math.cos(b)];
  // 기울기: 위쪽이 뒤로 눕는다
  const p = cam.pitch * RAD;
  [y, z] = [y * Math.cos(p) + z * Math.sin(p), -y * Math.sin(p) + z * Math.cos(p)];
  return [x, y, z - cam.cameraToCenterPx];
}

export function projectBody(
  point: Pick<CelestialPoint, "lat" | "lng">,
  distanceInRadii: number,
  cam: GlobeCamera,
): ScreenBody {
  const f = cam.cameraToCenterPx;
  const [x, y, z] = toCameraSpace(point.lat, point.lng, distanceInRadii, cam);
  const depth = -z;
  if (!(depth > 1)) return { x: 0, y: 0, scale: 0, visible: false };
  const sx = cam.width / 2 + (f * x) / depth;
  const sy = cam.height / 2 - (f * y) / depth;

  // 지구본 그림자 원: 중심의 투영점과, 접선 시선이 만드는 반지름
  const cz = -cam.radiusPx * Math.cos(cam.pitch * RAD) - f;
  const cy = -cam.radiusPx * Math.sin(cam.pitch * RAD);
  const cdepth = -cz;
  const dist = Math.hypot(cy, cz);
  const silhouette = dist > cam.radiusPx ? (f * cam.radiusPx) / Math.sqrt(dist * dist - cam.radiusPx * cam.radiusPx) : 0;
  const gx = cam.width / 2;
  const gy = cam.height / 2 - (f * cy) / cdepth;
  const insideGlobe = Math.hypot(sx - gx, sy - gy) < silhouette;

  const margin = 40;
  const onScreen = sx > -margin && sx < cam.width + margin && sy > -margin && sy < cam.height + margin;
  return { x: sx, y: sy, scale: f / depth, visible: onScreen && !insideGlobe };
}
