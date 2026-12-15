"use client";

import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { moonPoint, moonSunSeparation, sunPoint, type CelestialPoint } from "@/lib/celestial";
import { projectBody, type GlobeCamera } from "@/lib/celestialView";

const RAD = Math.PI / 180;
const SUN_DISTANCE = 2.6;
const MOON_DISTANCE = 1.7;
/** 지구본 반지름 대비 그림 크기(실제 비율이 아니라 보기 좋은 크기) */
const SUN_SIZE = 0.075;
const MOON_SIZE = 0.05;
const REFRESH_MS = 60_000;

/** 달의 밝은 면. 오른쪽 가장자리를 밝게 그리고 해 쪽으로 돌린다. */
function moonPhasePath(separationDeg: number): string {
  const rx = Math.abs(Math.cos(separationDeg * RAD));
  const sweep = separationDeg < 90 ? 0 : 1;
  return `M0,-1 A1,1 0 0 1 0,1 A${rx.toFixed(4)},1 0 0 ${sweep} 0,-1 Z`;
}

/**
 * 지구본 둘레에 지금 실제 위치의 해와 달을 띄운다. 장식이라 클릭을 받지 않고,
 * 지구본 가장자리에 걸릴 때만 보인다(지구본 앞뒤로 겹치는 자리에서는 숨긴다).
 * 카메라가 움직일 때마다 React를 다시 그리지 않고 DOM 위치만 직접 바꾼다.
 */
export default function CelestialOverlay() {
  const { current: mapRef } = useMap();
  const sunRef = useRef<HTMLDivElement>(null);
  const moonRef = useRef<HTMLDivElement>(null);
  const moonLitRef = useRef<SVGPathElement>(null);
  const moonSvgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;

    let sun: CelestialPoint = sunPoint(new Date());
    let moon: CelestialPoint = moonPoint(new Date());

    const place = () => {
      try {
        draw();
      } catch {
        /* 장식이다. 계산이 틀어져도 지도는 살린다 */
      }
    };

    const draw = () => {
      const sunEl = sunRef.current;
      const moonEl = moonRef.current;
      if (!sunEl || !moonEl) return;
      const canvas = map.getCanvas();
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      // MapLibre v6 지도 객체는 transform을 내놓지 않는다. 공개된 줌·시야각으로 같은 값을 만든다.
      const worldSize = 512 * Math.pow(2, map.getZoom());
      const fovRad = map.getVerticalFieldOfView() * RAD;
      const center = map.getCenter();
      const cam: GlobeCamera = {
        width,
        height,
        centerLat: center.lat,
        centerLng: center.lng,
        bearing: map.getBearing(),
        pitch: map.getPitch(),
        radiusPx: worldSize / (2 * Math.PI) / Math.max(0.01, Math.cos(center.lat * RAD)),
        cameraToCenterPx: height / 2 / Math.tan(fovRad / 2),
      };
      const s = projectBody(sun, SUN_DISTANCE, cam);
      const m = projectBody(moon, MOON_DISTANCE, cam);

      const put = (el: HTMLDivElement, b: typeof s, size: number) => {
        if (!b.visible) {
          el.style.opacity = "0";
          return;
        }
        const px = Math.max(8, cam.radiusPx * size * b.scale * 2);
        el.style.opacity = "1";
        el.style.width = `${px}px`;
        el.style.height = `${px}px`;
        el.style.transform = `translate3d(${b.x - px / 2}px, ${b.y - px / 2}px, 0)`;
      };
      put(sunEl, s, SUN_SIZE);
      put(moonEl, m, MOON_SIZE);

      if (m.visible && moonSvgRef.current) {
        const angle = Math.atan2(s.y - m.y, s.x - m.x) / RAD;
        moonSvgRef.current.style.transform = `rotate(${angle}deg)`;
      }
    };

    const refresh = () => {
      const now = new Date();
      sun = sunPoint(now);
      moon = moonPoint(now);
      moonLitRef.current?.setAttribute("d", moonPhasePath(moonSunSeparation(now)));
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
        className="absolute left-0 top-0 rounded-full bg-cv-warn"
        style={{ opacity: 0 }}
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
