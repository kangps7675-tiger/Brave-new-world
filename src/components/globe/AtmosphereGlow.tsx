"use client";

import { useEffect, useRef } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { cameraFromMap } from "@/lib/celestialCamera";
import { atmosphereFrameKey, drawAtmosphere, type AtmosphereScratch } from "@/lib/atmosphereScatter";

/** 이 줌보다 가까우면 지구본 윤곽이 화면 밖이라 그리지 않는다 */
const HIDE_ABOVE_ZOOM = 5.5;
/** 해는 1분에 0.25도 움직인다. 이 주기면 눈에 띄지 않는다. */
const REFRESH_MS = 60_000;
/** 약한 기기에서 지도가 움직이는 동안 다시 그리는 최소 간격 */
const LITE_MOVE_INTERVAL_MS = 320;
/** 일반 모드에서도 이동 중에는 이 간격으로만 다시 그린다(300ms 트레일링) — 드래그 중 2D 캔버스 재굽기 폭주를 막는다 */
const MOVE_THROTTLE_MS = 300;

/** 랜딩이 대시보드를 덮고 있거나 탭이 숨었으면 다시 그리지 않는다 */
function isCanvasSuppressed(canvas: HTMLCanvasElement): boolean {
  if (typeof document !== "undefined" && document.hidden) return true;
  try {
    return Boolean(canvas.closest('[data-landing-covered="true"]'));
  } catch {
    return false;
  }
}

type Props = {
  mapRef: React.RefObject<MapRef | null>;
  mapLoaded: boolean;
  /** false면 캔버스를 숨기고 그리기를 쉰다 */
  active?: boolean;
  /** 약한 기기. 해상도를 1배로 묶고 움직이는 동안 0.32초에 한 번만 다시 그린다 */
  lite?: boolean;
};

/**
 * 지구본 윤곽을 따라 번지는 대기 산란. 대류권·성층권·중간권·열권을 층마다 따로 칠하고, 해 쪽은 푸른 빛,
 * 낮밤 경계는 층마다 다른 노을색(아래부터 주황·크림·파랑), 밤 쪽은 거의 꺼지되 고도 95km에 초록 대기광이 걸린다.
 * 지도 캔버스 위에 `screen` 혼합으로 얹고 클릭을 받지 않는다. 계산은 `src/lib/atmosphereScatter.ts`.
 */
export default function AtmosphereGlow({ mapRef, mapLoaded, active = true, lite = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** 고도 층을 한 장씩 그려 본 캔버스에 쌓는 보조 캔버스. 화면에는 붙이지 않는다 */
  const scratchRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const map = mapLoaded ? mapRef.current?.getMap() : null;
    if (!canvas || !map) return;
    if (!active) {
      canvas.style.display = "none";
      return;
    }

    let raf = 0;
    let trailing = 0;
    let disposed = false;
    let lastKey = "";
    let lastRunAt = 0;
    const moveIntervalMs = lite ? LITE_MOVE_INTERVAL_MS : MOVE_THROTTLE_MS;

    const render = () => {
      raf = 0;
      if (disposed) return;
      if (isCanvasSuppressed(canvas)) return;
      lastRunAt = performance.now();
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
        let scratch: AtmosphereScratch | undefined;
        if (typeof document !== "undefined") {
          const sc = scratchRef.current ?? (scratchRef.current = document.createElement("canvas"));
          if (sc.width !== w || sc.height !== h) {
            sc.width = w;
            sc.height = h;
          }
          const sctx = sc.getContext("2d");
          if (sctx) {
            sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            scratch = { canvas: sc, ctx: sctx };
          }
        }
        const drawn = drawAtmosphere(ctx, cam, new Date(), { scratch, lite });
        canvas.style.display = drawn ? "block" : "none";
        lastKey = key;
      } catch {
        /* 장식이다. 계산이 틀어져도 지도는 살린다 */
        canvas.style.display = "none";
      }
    };
    const queueRender = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };
    /** immediate=true면 이동이 끝난 뒤 한 번 정밀하게 그린다 */
    const schedule = (immediate: boolean) => {
      if (disposed) return;
      if (isCanvasSuppressed(canvas)) return;
      if (immediate) {
        if (trailing) {
          window.clearTimeout(trailing);
          trailing = 0;
        }
        queueRender();
        return;
      }
      const wait = moveIntervalMs - (performance.now() - lastRunAt);
      if (wait > 0) {
        if (!trailing) {
          trailing = window.setTimeout(() => {
            trailing = 0;
            queueRender();
          }, wait);
        }
        return;
      }
      queueRender();
    };
    const onMove = () => schedule(false);
    const onMoveEnd = () => schedule(true);
    const onResize = () => schedule(true);

    schedule(true);
    map.on("move", onMove);
    map.on("moveend", onMoveEnd);
    map.on("resize", onResize);
    const timer = window.setInterval(() => schedule(true), REFRESH_MS);
    const onVisibility = () => {
      if (!document.hidden) schedule(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    // 랜딩 덮임이 풀리면 그 자리에서 한 번 그린다
    const coveredRoot = canvas.closest("[data-landing-covered]");
    const observer =
      coveredRoot && typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            if (!isCanvasSuppressed(canvas)) schedule(true);
          })
        : null;
    observer?.observe(coveredRoot as Node, {
      attributes: true,
      attributeFilter: ["data-landing-covered"],
    });
    return () => {
      scratchRef.current = null;
      disposed = true;
      map.off("move", onMove);
      map.off("moveend", onMoveEnd);
      map.off("resize", onResize);
      window.clearInterval(timer);
      if (raf) cancelAnimationFrame(raf);
      if (trailing) window.clearTimeout(trailing);
      document.removeEventListener("visibilitychange", onVisibility);
      observer?.disconnect();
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
