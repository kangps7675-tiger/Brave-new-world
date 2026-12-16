"use client";

import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
  EARTH_RADIUS_KM,
  MOON_RADIUS_KM,
  SUN_RADIUS_KM,
  moonPoint,
  sunPoint,
  type CelestialPoint,
} from "@/lib/celestial";
import { cameraFromMap } from "@/lib/celestialCamera";
import {
  directionToScreen,
  projectWorld,
  worldToCamera,
  worldVector,
  type V3,
} from "@/lib/celestialView";

const RAD = Math.PI / 180;
/** 이보다 작게는 그리지 않는다(실제 겉보기 지름은 0.5도라 6~9px 남짓이다) */
const MIN_DISC_PX = 6;
const REFRESH_MS = 60_000;
/** 해 방향 표지의 지름(px) */
const BEACON_PX = 16;
const MOON_BEACON_PX = 12;
const SUN_GLOW =
  "0 0 10px 4px rgb(255 251 232 / 0.95), 0 0 36px 16px rgb(var(--cv-warn) / 0.6), 0 0 120px 56px rgb(var(--cv-warn) / 0.28)";

function bodyVector(p: CelestialPoint): V3 {
  return worldVector(p.lat, p.lng, p.distanceKm / EARTH_RADIUS_KM);
}

/** 달의 밝은 면. 오른쪽 가장자리를 밝게 그리고 해 쪽으로 돌린다. */
function moonPhasePath(separationDeg: number): string {
  const rx = Math.abs(Math.cos(separationDeg * RAD));
  const sweep = separationDeg < 90 ? 0 : 1;
  return `M0,-1 A1,1 0 0 1 0,1 A${rx.toFixed(4)},1 0 0 ${sweep} 0,-1 Z`;
}

/**
 * 지구본 둘레에 지금 실제 위치의 해와 달을 띄운다. 거리와 크기도 실제 비율이다.
 * 달은 지구에서 56~64 지구 반지름, 해는 약 2만 3천 반지름 밖에 있고 겉보기 지름은 둘 다 0.5도라서
 * 지구본 뒤쪽 하늘을 향해 볼 때만 화면에 걸린다. 지구본에 가려지는 자리에서는 숨긴다.
 * 달의 밝은 면은 카메라에서 본 위상각으로 그린다. 장식이라 클릭을 받지 않는다.
 * 카메라가 움직일 때마다 React를 다시 그리지 않고 DOM 위치만 직접 바꾼다.
 */
export default function CelestialOverlay() {
  const { current: mapRef } = useMap();
  const sunRef = useRef<HTMLDivElement>(null);
  const beaconRef = useRef<HTMLDivElement>(null);
  const moonBeaconRef = useRef<HTMLDivElement>(null);
  const moonRef = useRef<HTMLDivElement>(null);
  const moonLitRef = useRef<SVGPathElement>(null);
  const moonSvgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;

    let sunVec: V3 = bodyVector(sunPoint(new Date()));
    let moonVec: V3 = bodyVector(moonPoint(new Date()));

    const place = () => {
      try {
        draw();
      } catch {
        /* 장식이다. 계산이 틀어져도 지도는 살린다 */
      }
    };

    /**
     * 진짜 해·달이 화면에 안 걸릴 때 그 천체가 있는 쪽 지구본 가장자리에 빛 방향 표지를 띄운다.
     * 위치는 지구 중심에서 해로 향하는 방향을 화면에 옮긴 것이고 거리는 실제 비율이 아니다.
     */
    const placeBeacon = (
      el: HTMLDivElement | null,
      vec: V3,
      realSunVisible: boolean,
      px: number,
    ) => {
      if (!el) return;
      if (realSunVisible) {
        el.style.opacity = "0";
        return;
      }
      const cam = cameraFromMap(map);
      const f = cam.cameraToCenterPx;
      const c = worldToCamera([0, 0, 0], cam);
      const sc = worldToCamera(vec, cam);
      const depth = -c[2];
      if (!(depth > 1)) {
        el.style.opacity = "0";
        return;
      }
      const dx = sc[0] - c[0];
      const dy = sc[1] - c[1];
      const dz = sc[2] - c[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      // 해가 지구본 뒤쪽이어야(밤 반구가 카메라를 향할 때만) 표지를 보인다. 낮 쪽을 볼 때 해는 카메라 뒤다.
      if (dz >= 0) {
        el.style.opacity = "0";
        return;
      }
      let ux = dx / len;
      let uy = dy / len;
      let flat = Math.hypot(ux, uy);
      if (flat < 0.02) {
        // 해가 정면이거나 정반대라 화면 방향이 없다. 위쪽에 둔다.
        ux = 0;
        uy = 1;
        flat = 1;
      }
      const rScreen = (cam.radiusPx * f) / depth;
      const cxs = cam.width / 2 + (f * c[0]) / depth;
      const cys = cam.height / 2 - (f * c[1]) / depth;
      // 해가 정확히 뒤에 가까울수록 가장자리에서 조금 더 떨어뜨린다
      const reach = rScreen * (1.04 + 0.1 * (-dz / len));
      const bx = cxs + (ux / flat) * reach;
      const by = cys - (uy / flat) * reach;
      el.style.opacity = "1";
      el.style.transform = `translate3d(${bx - px / 2}px, ${by - px / 2}px, 0)`;
    };

    const draw = () => {
      const sunEl = sunRef.current;
      const moonEl = moonRef.current;
      if (!sunEl || !moonEl) return;
      const cam = cameraFromMap(map);
      const s = projectWorld(sunVec, cam);
      const m = projectWorld(moonVec, cam);

      const put = (el: HTMLDivElement, b: typeof s, radiusInEarthRadii: number) => {
        if (!b.visible) {
          el.style.opacity = "0";
          return;
        }
        const px = Math.max(MIN_DISC_PX, 2 * radiusInEarthRadii * cam.radiusPx * b.scale);
        el.style.opacity = "1";
        el.style.width = `${px}px`;
        el.style.height = `${px}px`;
        el.style.transform = `translate3d(${b.x - px / 2}px, ${b.y - px / 2}px, 0)`;
      };
      put(sunEl, s, SUN_RADIUS_KM / EARTH_RADIUS_KM);
      placeBeacon(beaconRef.current, sunVec, s.visible, BEACON_PX);
      placeBeacon(moonBeaconRef.current, moonVec, m.visible, MOON_BEACON_PX);
      put(moonEl, m, MOON_RADIUS_KM / EARTH_RADIUS_KM);

      if (m.visible && moonSvgRef.current) {
        // 카메라에서 본 위상: 달에서 카메라로, 달에서 해로 가는 두 방향 사이 각이 위상각이다.
        const mc = worldToCamera(moonVec, cam);
        const sc = worldToCamera(sunVec, cam);
        const toSun: V3 = [sc[0] - mc[0], sc[1] - mc[1], sc[2] - mc[2]];
        const toSunLen = Math.hypot(...toSun) || 1;
        const toCamLen = Math.hypot(...mc) || 1;
        const cosPhase = -(toSun[0] * mc[0] + toSun[1] * mc[1] + toSun[2] * mc[2]) / (toSunLen * toCamLen);
        const phaseDeg = Math.acos(Math.min(1, Math.max(-1, cosPhase))) / RAD;
        moonLitRef.current?.setAttribute("d", moonPhasePath(180 - phaseDeg));
        // 밝은 쪽이 화면에서 향하는 방향: 달 위치와, 달에서 해 쪽으로 조금 간 점의 화면 좌표를 비교한다
        const step = 0.05 * cam.radiusPx;
        const ahead = directionToScreen(
          mc[0] + (toSun[0] / toSunLen) * step,
          mc[1] + (toSun[1] / toSunLen) * step,
          mc[2] + (toSun[2] / toSunLen) * step,
          cam,
        );
        if (ahead) {
          const angle = Math.atan2(ahead.y - m.y, ahead.x - m.x) / RAD;
          moonSvgRef.current.style.transform = `rotate(${angle}deg)`;
        }
      }
    };

    const refresh = () => {
      const now = new Date();
      sunVec = bodyVector(sunPoint(now));
      moonVec = bodyVector(moonPoint(now));
      place();
    };

    refresh();
    map.on("move", place);
    map.on("resize", place);
    const timer = window.setInterval(refresh, REFRESH_MS);
    return () => {
      map.off("move", place);
      map.off("resize", place);
      window.clearInterval(timer);
    };
  }, [mapRef]);

  return (
    <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden" aria-hidden>
      <div
        ref={sunRef}
        className="absolute left-0 top-0 rounded-full"
        style={{
          opacity: 0,
          background: "#fffbe8",
          boxShadow:
            "0 0 10px 4px rgb(255 251 232 / 0.95), 0 0 36px 16px rgb(var(--cv-warn) / 0.6), 0 0 120px 56px rgb(var(--cv-warn) / 0.28)",
        }}
      />
      <div
        ref={beaconRef}
        className="absolute left-0 top-0 rounded-full"
        style={{
          opacity: 0,
          width: BEACON_PX,
          height: BEACON_PX,
          background: "#fffbe8",
          boxShadow: SUN_GLOW,
        }}
        data-sun-beacon
      />
      <div
        ref={moonBeaconRef}
        className="absolute left-0 top-0 rounded-full"
        style={{
          opacity: 0,
          width: MOON_BEACON_PX,
          height: MOON_BEACON_PX,
          background: "#e8edf5",
          boxShadow: "0 0 8px 3px rgb(232 237 245 / 0.7), 0 0 28px 10px rgb(232 237 245 / 0.25)",
        }}
        data-moon-beacon
      />
      <div ref={moonRef} className="absolute left-0 top-0" style={{ opacity: 0 }}>
        <svg ref={moonSvgRef} viewBox="-1 -1 2 2" className="h-full w-full">
          <circle r="1" className="fill-cv-layer2 stroke-cv-line" strokeWidth="0.06" />
          <path ref={moonLitRef} d={moonPhasePath(0)} className="fill-cv-text" />
        </svg>
      </div>
    </div>
  );
}
