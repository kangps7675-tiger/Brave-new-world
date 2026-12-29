"use client";

import { useEffect, useRef } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { cameraFromMap } from "@/lib/celestialCamera";
import { drawSky, parseSkyData, skyFrameKey, type SkyData } from "@/lib/skyRender";

/** 이 줌보다 가까우면 지도가 화면을 다 덮어서 하늘을 그리지 않는다 */
const HIDE_ABOVE_ZOOM = 7;
/** 지구가 자전하는 만큼 하늘도 돌아간다. 30초에 0.125도(몇 px)라서 이 주기면 눈에 띄지 않는다. */
const REFRESH_MS = 30_000;
/** 이동 중 별 5,000여 개를 매 프레임 다시 그리지 않도록 두는 트레일링 간격 — 드래그 중 2D 캔버스 재굽기 폭주를 막는다 */
const MOVE_THROTTLE_MS = 300;
/** 전체화면 2D 캔버스 해상도 상한 — 별·은하수는 2배까지 올릴 이유가 없다 */
const MAX_DPR = 1.5;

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
    let trailing = 0;
    let disposed = false;
    let lastRunAt = 0;
    /** 마지막으로 그린 카메라·시간 구간 키 — 같은 상태면 캔버스를 다시 그리지 않는다 */
    let lastFrameKey = "";

    const render = () => {
      raf = 0;
      if (disposed || !data) return;
      // 랜딩 덮임·숨은 탭에서는 그리지도, 다음 예약을 잡지도 않는다
      if (isCanvasSuppressed(canvas)) return;
      lastRunAt = performance.now();
      const cam = cameraFromMap(map);
      if (cam.width < 2 || cam.height < 2) return;
      if (map.getZoom() > HIDE_ABOVE_ZOOM) {
        canvas.style.display = "none";
        return;
      }
      canvas.style.display = "block";
      const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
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
    const queueRender = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };
    /** immediate=true면 이동이 끝났을 때처럼 바로 그린다. 아니면 MOVE_THROTTLE_MS 트레일링 */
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
      const wait = MOVE_THROTTLE_MS - (performance.now() - lastRunAt);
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

    loadSky()
      .then((loaded) => {
        data = loaded;
        schedule(true);
      })
      .catch(() => {
        /* 별 목록을 못 받으면 하늘 없이 둔다 */
      });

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
