import type { GlobeCamera } from "./celestialView";

const RAD = Math.PI / 180;

/** `GlobeCamera`를 만드는 데 쓰는 MapLibre 지도 객체의 부분 */
export type CameraSource = {
  getCanvas(): { clientWidth: number; clientHeight: number };
  getZoom(): number;
  getVerticalFieldOfView(): number;
  getCenter(): { lat: number; lng: number };
  getBearing(): number;
  getPitch(): number;
};

/**
 * 공개된 줌·시야각·중심으로 지구본 카메라를 다시 만든다. MapLibre v6 지도 객체는 transform을 내놓지 않는다.
 */
export function cameraFromMap(map: CameraSource): GlobeCamera {
  const canvas = map.getCanvas();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const worldSize = 512 * Math.pow(2, map.getZoom());
  const fovRad = map.getVerticalFieldOfView() * RAD;
  const center = map.getCenter();
  return {
    width,
    height,
    centerLat: center.lat,
    centerLng: center.lng,
    bearing: map.getBearing(),
    pitch: map.getPitch(),
    radiusPx: worldSize / (2 * Math.PI) / Math.max(0.01, Math.cos(center.lat * RAD)),
    cameraToCenterPx: height / 2 / Math.tan(fovRad / 2),
  };
}
