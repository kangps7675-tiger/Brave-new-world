"use client";

import { useEffect } from "react";
import { useMap } from "react-map-gl/maplibre";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { OVERVIEW_DENSITY_MAX_ZOOM } from "@/lib/globeOverviewDensity";
import {
  buildFxFeatures,
  fxPanForLng,
  nearestFxEvent,
  canIdleReplay,
  canIdleSpin,
  fxNextGapMs,
  idleSpinLng,
  FX_FAST_GAP_MS,
  type FxEvent,
} from "@/lib/globeFx/model";
import { getFxEvents, subscribeGlobeFx } from "@/lib/globeFx/bus";
import {
  AUTO_CAMERA_EASE_MS,
  AUTO_CAMERA_HOLD_MS,
  AUTO_CAMERA_ZOOM,
  readAutoCamera,
  shouldAutoCamera,
} from "@/lib/globeFx/autoCamera";
import { getHoverGlobeCoords, subscribeHoverStore } from "@/lib/hoverPointerStore";
import { playFxPanPing } from "@/lib/arrivalSound";
import { getViinaReplayState, startViinaReplay, stopViinaReplay } from "@/lib/viinaReplayStore";

const SOURCE_ID = "globe-fx-src";
const LAYER_ID = "globe-fx-dots";
/** 속보 핀·불꽃 아이콘 아래, 지명 위에 깐다 */
const ANCHORS = ["liveua-strikes", "flash-neon-hit", "map-labels-text"];
/** 이 중 하나가 떠 있으면 자전·자동 재생을 멈춘다 */
const BLOCKER_SELECTOR =
  '[data-landing-covered="true"], [role="dialog"], [data-globe-pin-card], [data-dossier-side], [data-dossier-shell], [data-trader-situation-board]';
/** 자전 위치를 바꾸는 간격(ms). 카메라가 움직일 때마다 지도 쪽 처리가 돌아서 20Hz 안쪽으로 묶는다 */
const SPIN_TICK_MS = 66;

type FxMap = {
  getSource: (id: string) => { setData?: (data: unknown) => void } | undefined;
  getLayer: (id: string) => unknown;
  addSource: (id: string, spec: Record<string, unknown>) => void;
  addLayer: (spec: Record<string, unknown>, beforeId?: string) => void;
  getZoom: () => number;
  getCenter: () => { lng: number; lat: number };
  jumpTo: (opts: Record<string, unknown>) => void;
  easeTo: (opts: Record<string, unknown>) => void;
  isMoving: () => boolean;
  getContainer: () => HTMLElement;
};

function ensureLayer(map: FxMap) {
  if (!map.getSource(SOURCE_ID)) {
    map.addSource(SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  }
  if (map.getLayer(LAYER_ID)) return;
  const before = ANCHORS.find((id) => map.getLayer(id));
  map.addLayer(
    {
      id: LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      paint: {
        "circle-radius": ["get", "r"],
        "circle-color": ["get", "c"],
        "circle-opacity": ["get", "f"],
        "circle-blur": ["get", "b"],
        "circle-stroke-color": ["get", "c"],
        "circle-stroke-width": ["get", "w"],
        "circle-stroke-opacity": ["get", "a"],
        "circle-pitch-alignment": "viewport",
      },
    },
    before,
  );
}

function createVignette(container: HTMLElement): HTMLDivElement {
  const el = document.createElement("div");
  el.setAttribute("data-globe-fx-vignette", "");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText =
    "position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 140px 24px rgba(255,61,48,0.5);";
  container.appendChild(el);
  return el;
}

/**
 * 새 속보가 들어온 자리에서 충격파·불꽃 입자가 터지고, 가까운 곳에 몰리면 맥동하며, 신선도에 따라
 * 붉은 고리가 식어 간다. 가만히 두면 지구본이 천천히 돌고 72시간 재생이 스스로 돈다.
 *
 * 리렌더 차단: 이 컴포넌트는 state가 없다. 사건은 컴포넌트 밖 저장소(`globeFx/bus`)에서 받고, 프레임은
 * 지도 소스 `setData` 한 곳으로만 나가며, 그릴 게 없으면 루프가 스스로 멈춘다(사건이 없을 때 비용 0).
 * props는 불리언 둘뿐이라 부모가 렌더마다 새 객체를 넘길 수 없다. 지도를 죽이지 않도록 전체를 try/catch로 감싼다.
 */
export function GlobeFxLayer({ enabled = true, lite = false }: { enabled?: boolean; lite?: boolean }) {
  const { current: ref } = useMap();

  useEffect(() => {
    const map = ref?.getMap() as unknown as FxMap | undefined;
    if (!map || !enabled || typeof window === "undefined") return undefined;
    const reduced = prefersReducedMotion();

    let timer: number | null = null;
    let raf: number | null = null;
    let lastAct = performance.now();
    let spinTimer: number | null = null;
    let lastSpinAt = performance.now();
    let lastReplayEnd = performance.now();
    let autoReplay = false;
    let vignette: HTMLDivElement | null = null;
    let hoverId: string | null = null;
    let cameraBusy = false;
    let cameraBackTimer: number | null = null;

    const stopLoop = () => {
      if (timer != null) window.clearTimeout(timer);
      if (raf != null) window.cancelAnimationFrame(raf);
      timer = null;
      raf = null;
    };

    const frame = () => {
      timer = null;
      raf = null;
      try {
        if (document.hidden) return;
        const now = Date.now();
        const events = getFxEvents();
        ensureLayer(map);
        const features = buildFxFeatures(events, now, { zoom: map.getZoom(), lite, reduced, hoverId });
        map.getSource(SOURCE_ID)?.setData?.({ type: "FeatureCollection", features });
        const gap = fxNextGapMs(events, now);
        if (gap == null) return;
        if (gap <= FX_FAST_GAP_MS) raf = window.requestAnimationFrame(frame);
        else timer = window.setTimeout(frame, gap);
      } catch {
        stopLoop();
      }
    };

    const kick = () => {
      if (timer != null || raf != null) return;
      raf = window.requestAnimationFrame(frame);
    };

    const flashVignette = (event: FxEvent) => {
      if (event.sev < 3 || reduced || lite) return;
      try {
        vignette ??= createVignette(map.getContainer());
        vignette.animate([{ opacity: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 0 }], {
          duration: 1_400,
          easing: "ease-out",
        });
      } catch {
        /* 번쩍임이 안 떠도 지도는 그대로 */
      }
    };

    const blocked = () => document.querySelector(BLOCKER_SELECTOR) != null;

    // 경보급이면 사건 경도에 맞춰 좌우로 치우치는 짧은 소리를 낸다(음소거·모바일 무음 규칙은 소리 쪽이 지킨다)
    const pingFor = (event: FxEvent) => {
      if (event.sev >= 3 && !lite) playFxPanPing(fxPanForLng(event.lng));
    };

    // 자동 카메라(기본 꺼짐, 사용자가 켠 경우만): 잠깐 다가갔다가 원래 자리로 돌아온다
    const cameraFor = (event: FxEvent) => {
      try {
        if (
          !shouldAutoCamera({
            enabled: readAutoCamera(),
            sev: event.sev,
            idleMs: performance.now() - lastAct,
            lite,
            reduced,
            blocked: blocked(),
            busy: cameraBusy,
          })
        ) {
          return;
        }
        const prevCenter = map.getCenter();
        const prevZoom = map.getZoom();
        const startedAt = performance.now();
        cameraBusy = true;
        map.easeTo({
          center: [event.lng, event.lat],
          zoom: Math.max(prevZoom, AUTO_CAMERA_ZOOM),
          duration: AUTO_CAMERA_EASE_MS,
        });
        cameraBackTimer = window.setTimeout(() => {
          cameraBackTimer = null;
          cameraBusy = false;
          // 그 사이 사용자가 만졌으면 돌아가지 않는다
          if (lastAct > startedAt) return;
          map.easeTo({ center: [prevCenter.lng, prevCenter.lat], zoom: prevZoom, duration: AUTO_CAMERA_EASE_MS });
        }, AUTO_CAMERA_EASE_MS + AUTO_CAMERA_HOLD_MS);
      } catch {
        cameraBusy = false;
      }
    };

    const unsubscribe = subscribeGlobeFx((event) => {
      flashVignette(event);
      pingFor(event);
      cameraFor(event);
      kick();
    });

    // 마우스를 사건 근처에 올리면 그 사건에 흰 고리 한 겹. 가장 가까운 사건이 바뀔 때만 다시 그린다
    const unsubscribeHover = subscribeHoverStore(() => {
      try {
        const c = getHoverGlobeCoords();
        const next = c ? (nearestFxEvent(getFxEvents(), c.lat, c.lng, Date.now())?.id ?? null) : null;
        if (next === hoverId) return;
        hoverId = next;
        kick();
      } catch {
        /* 고리가 안 떠도 지도는 그대로 */
      }
    });

    // ── 유휴 자전과 72시간 자동 재생 ───────────────────────────────
    const touch = () => {
      lastAct = performance.now();
      if (autoReplay && getViinaReplayState().running) stopViinaReplay();
      autoReplay = false;
    };
    const activityEvents = ["pointerdown", "wheel", "keydown", "touchstart"] as const;
    for (const name of activityEvents) window.addEventListener(name, touch, { passive: true });

    const spinTick = () => {
      try {
        const nowMs = performance.now();
        const dt = nowMs - lastSpinAt;
        lastSpinAt = nowMs;
        if (!getViinaReplayState().running && autoReplay) {
          autoReplay = false;
          lastReplayEnd = nowMs;
        }
        if (map.isMoving()) lastAct = nowMs;
        const input = {
          zoom: map.getZoom(),
          overviewMaxZoom: OVERVIEW_DENSITY_MAX_ZOOM,
          idleMs: nowMs - lastAct,
          lite,
          reduced,
          hidden: document.hidden,
          blocked: blocked(),
        };
        if (canIdleSpin(input)) {
          const c = map.getCenter();
          map.jumpTo({ center: [idleSpinLng(c.lng, dt), c.lat] });
        }
        const replay = getViinaReplayState();
        if (
          canIdleReplay({
            ...input,
            replayAvailable: replay.available,
            replayRunning: replay.running,
            sinceReplayMs: nowMs - lastReplayEnd,
          })
        ) {
          autoReplay = true;
          startViinaReplay();
        }
      } catch {
        /* 자전이 안 돌아도 지도는 그대로 */
      }
    };
    if (!lite && !reduced) spinTimer = window.setInterval(spinTick, SPIN_TICK_MS);

    const onVisible = () => {
      if (!document.hidden) {
        lastSpinAt = performance.now();
        kick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    kick();

    return () => {
      unsubscribe();
      unsubscribeHover();
      if (cameraBackTimer != null) window.clearTimeout(cameraBackTimer);
      stopLoop();
      if (spinTimer != null) window.clearInterval(spinTimer);
      for (const name of activityEvents) window.removeEventListener(name, touch);
      document.removeEventListener("visibilitychange", onVisible);
      if (autoReplay && getViinaReplayState().running) stopViinaReplay();
      vignette?.remove();
      try {
        map.getSource(SOURCE_ID)?.setData?.({ type: "FeatureCollection", features: [] });
      } catch {
        /* 스타일 교체 중 */
      }
    };
  }, [ref, enabled, lite]);

  return null;
}
