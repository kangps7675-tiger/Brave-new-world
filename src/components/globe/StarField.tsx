"use client";

import { useEffect, useRef } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { cameraFromMap } from "@/lib/celestialCamera";
import { drawSky, parseSkyData, skyFrameKey, type SkyData } from "@/lib/skyRender";

/** 이 줌보다 가까우면 지도가 화면을 다 덮어서 하늘을 그리지 않는다 */
const HIDE_ABOVE_ZOOM = 7;
/** 지구가 자전하는 만큼 하늘도 돌아간다. 30초에 0.125도(몇 px)라서 이 주기면 눈에 띄지 않는다. */
const REFRESH_MS = 30_000;

let skyPromise: Promise<SkyData> | null = null;

function loadSky(): Promise<SkyData> {
  if (!skyPromise) {
    skyPromise = Promise.all([
      fetch("/sky/stars.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error("stars")))),
      fetch("/sky/milkyway.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error("milkyway")))),
    ])
      .then(([stars, milkyWay]) => parseSkyData(stars, milkyWay))
      .catch((error) => {
        skyPromise = null;
        throw error;
      });
  }
  return skyPromise;
}

type Props = {
  mapRef: React.RefObject<MapRef | null>;
  mapLoaded: boolean;
  /** false면 캔버스는 그대로 두고 그리기와 하늘 파일 요청만 쉰다 */
  active?: boolean;
};

/**
 * 지구본 뒤쪽 우주에 깔리는 실제 하늘: Hipparcos 6등성까지의 별, 은하수, 수성~토성.
 * 지금 시각의 항성시와 세차를 반영해 지구본 카메라와 같은 방향으로 그린다. 지도 캔버스보다
 * 아래에 깔려서 지구본이 하늘을 가린다. 클릭을 받지 않는다.
 */
export default function StarField({ mapRef, mapLoaded, active = true }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const map = mapLoaded ? mapRef.current?.getMap() : null;
    if (!canvas || !map) return;
    if (!active) {
      canvas.style.display = "none";
      return;
    }

    let data: SkyData | null = null;
    let raf = 0;
    let disposed = false;
    /** 마지막으로 그린 카메라·시간 구간 키 — 같은 상태면 캔버스를 다시 그리지 않는다 */
    let lastFrameKey = "";

    const render = () => {
      raf = 0;
      if (disposed || !data) return;
      const cam = cameraFromMap(map);
      if (cam.width < 2 || cam.height < 2) return;
      if (map.getZoom() > HIDE_ABOVE_ZOOM) {
        canvas.style.display = "none";
        return;
      }
      canvas.style.display = "block";
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(cam.width * dpr);
      const h = Math.round(cam.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      // move 이벤트가 같은 카메라로 겹쳐 들어와도 캔버스를 헛되이 다시 그리지 않는다.
      // 30초 갱신 타이머는 시간 구간이 넘어가 새 키를 만들고, 크기 변경은 w×h로 잡는다.
      const frameKey = `${skyFrameKey(cam, Date.now(), REFRESH_MS)}|${w}x${h}`;
      if (frameKey === lastFrameKey) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      try {
        drawSky(ctx, cam, new Date(), data);
        lastFrameKey = frameKey;
      } catch {
        /* 배경 장식이다. 계산이 틀어져도 지도는 살린다 */
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };

    loadSky()
      .then((loaded) => {
        data = loaded;
        schedule();
      })
      .catch(() => {
        /* 별 목록을 못 받으면 하늘 없이 둔다 */
      });

    map.on("move", schedule);
    map.on("resize", schedule);
    const timer = window.setInterval(schedule, REFRESH_MS);
    return () => {
      disposed = true;
      map.off("move", schedule);
      map.off("resize", schedule);
      window.clearInterval(timer);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [mapRef, mapLoaded, active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ display: "none" }}
    />
  );
}
