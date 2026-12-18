"use client";

import { useEffect, useRef } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { cameraFromMap } from "@/lib/celestialCamera";
import { atmosphereFrameKey, drawAtmosphere } from "@/lib/atmosphereScatter";

/** 이 줌보다 가까우면 지구본 윤곽이 화면 밖이라 그리지 않는다 */
const HIDE_ABOVE_ZOOM = 5.5;
/** 해는 1분에 0.25도 움직인다. 이 주기면 눈에 띄지 않는다. */
const REFRESH_MS = 60_000;
/** 약한 기기에서 지도가 움직이는 동안 다시 그리는 최소 간격 */
const LITE_MOVE_INTERVAL_MS = 200;

type Props = {
  mapRef: React.RefObject<MapRef | null>;
  mapLoaded: boolean;
  /** false면 캔버스를 숨기고 그리기를 쉰다 */
  active?: boolean;
  /** 약한 기기. 해상도를 1배로 묶고 움직이는 동안 0.2초에 한 번만 다시 그린다 */
  lite?: boolean;
};

/**
 * 지구본 윤곽을 따라 번지는 대기 산란. 해 쪽은 푸른 빛, 낮밤 경계는 옅은 앰버·피치, 밤 쪽은 거의 꺼진다.
 * 지도 캔버스 위에 `screen` 혼합으로 얹고 클릭을 받지 않는다. 계산은 `src/lib/atmosphereScatter.ts`.
 */
export default function AtmosphereGlow({ mapRef, mapLoaded, active = true, lite = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const map = mapLoaded ? mapRef.current?.getMap() : null;
    if (!canvas || !map) return;
    if (!active) {
      canvas.style.display = "none";
      return;
    }

    let raf = 0;
    let disposed = false;
    let lastKey = "";

    const render = () => {
      raf = 0;
      if (disposed) return;
      if (map.getZoom() > HIDE_ABOVE_ZOOM) {
        canvas.style.display = "none";
        lastKey = "";
        return;
      }
      const cam = cameraFromMap(map);
      if (cam.width < 2 || cam.height < 2) return;
      const dpr = lite ? 1 : Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(cam.width * dpr);
      const h = Math.round(cam.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        lastKey = "";
      }
      const key = `${atmosphereFrameKey(cam, Date.now())}|${w}x${h}`;
      if (key === lastKey) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      try {
        const drawn = drawAtmosphere(ctx, cam, new Date());
        canvas.style.display = drawn ? "block" : "none";
        lastKey = key;
      } catch {
        /* 장식이다. 계산이 틀어져도 지도는 살린다 */
        canvas.style.display = "none";
      }
    };
    let lastRunAt = 0;
    let trailing = 0;
    const schedule = () => {
      if (lite) {
        const wait = LITE_MOVE_INTERVAL_MS - (performance.now() - lastRunAt);
        if (wait > 0) {
          if (!trailing) {
            trailing = window.setTimeout(() => {
              trailing = 0;
              schedule();
            }, wait);
          }
          return;
        }
        lastRunAt = performance.now();
      }
      if (!raf) raf = requestAnimationFrame(render);
    };

    schedule();
    map.on("move", schedule);
    map.on("resize", schedule);
    const timer = window.setInterval(schedule, REFRESH_MS);
    return () => {
      disposed = true;
      map.off("move", schedule);
      map.off("resize", schedule);
      window.clearInterval(timer);
      if (raf) cancelAnimationFrame(raf);
      if (trailing) window.clearTimeout(trailing);
    };
  }, [mapRef, mapLoaded, active, lite]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ display: "none", mixBlendMode: "screen", zIndex: 1 }}
    />
  );
}
