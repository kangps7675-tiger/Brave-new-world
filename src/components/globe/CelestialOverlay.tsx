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
import { visibleInterval } from "@/lib/visibleInterval";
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
  const moonRef = useRef<HTMLDivElement>(null);
  const moonLitRef = useRef<SVGPathElement>(null);
  const moonSvgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;

    let sunVec: V3 = bodyVector(sunPoint(new Date()));
    let moonVec: V3 = bodyVector(moonPoint(new Date()));

    /**
     * 지도를 끄는 동안 `move`는 프레임마다 온다 — 해·달은 장식이라 별·대기권(#1384)처럼
     * 150ms 트레일링으로만 다시 그리고, 이동이 끝나면(moveend) 바로 한 번 맞춘다.
     */
    const MOVE_THROTTLE_MS = 150;
    let raf = 0;
    let trailing = 0;
    let lastDrawAt = 0;
    let disposed = false;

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

    const runDraw = () => {
      try {
        draw();
      } catch {
        /* 장식이다. 계산이 틀어져도 지도는 살린다 */
      }
    };
    const schedule = (immediate: boolean) => {
      if (disposed) return;
      if (immediate) {
        if (trailing) {
          window.clearTimeout(trailing);
          trailing = 0;
        }
        if (raf === 0) {
          raf = window.requestAnimationFrame(() => {
            raf = 0;
            lastDrawAt = performance.now();
            runDraw();
          });
        }
        return;
      }
      const wait = MOVE_THROTTLE_MS - (performance.now() - lastDrawAt);
      if (wait > 0) {
        if (!trailing) {
          trailing = window.setTimeout(() => {
            trailing = 0;
            schedule(true);
          }, wait);
        }
        return;
      }
      schedule(true);
    };
    const onMove = () => schedule(false);
    const onMoveEnd = () => schedule(true);
    const onResize = () => schedule(true);

    const refresh = () => {
      const now = new Date();
      sunVec = bodyVector(sunPoint(now));
      moonVec = bodyVector(moonPoint(now));
      schedule(true);
    };

    refresh();
    map.on("move", onMove);
    map.on("moveend", onMoveEnd);
    map.on("resize", onResize);
    // 배경 탭에서는 60초 갱신을 멈추고, 돌아오면 한 번 바로 맞춘 뒤 재개한다
    const stop = visibleInterval(refresh, REFRESH_MS);
    return () => {
      disposed = true;
      map.off("move", onMove);
      map.off("moveend", onMoveEnd);
      map.off("resize", onResize);
      stop();
      if (raf) window.cancelAnimationFrame(raf);
      if (trailing) window.clearTimeout(trailing);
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
      <div ref={moonRef} className="absolute left-0 top-0" style={{ opacity: 0 }}>
        <svg ref={moonSvgRef} viewBox="-1 -1 2 2" className="h-full w-full">
          <circle r="1" className="fill-cv-layer2 stroke-cv-line" strokeWidth="0.06" />
          <path ref={moonLitRef} d={moonPhasePath(0)} className="fill-cv-text" />
        </svg>
      </div>
    </div>
  );
}
