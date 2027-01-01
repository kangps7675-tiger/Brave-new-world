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
  FX_CALM_GAP_MS,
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
import { getFlashAlertState, subscribeFlashAlert, type FlashAlert } from "@/lib/flashAlert";
import { FX_CHIP_STYLE, fxChipFromAlert } from "@/lib/globeFx/chip";
import {
  buildFxWaveFeatures,
  getFxWaves,
  hasActiveFxWaves,
  subscribeFxWaves,
} from "@/lib/globeFx/sourceWaves";
import {
  buildFxArcFeatures,
  getFxArcs,
  hasActiveFxArcs,
  subscribeFxArcs,
} from "@/lib/globeFx/arcs";
import {
  buildTrafficTailFeatures,
  getGlobeFxTrafficTails,
  subscribeGlobeFxTrafficTails,
} from "@/lib/globeFx/trafficTails";
import {
  STRAIT_FLOW_MIN_ZOOM,
  buildStraitFlowFeatures,
  getGlobeFxStraitFlows,
  subscribeGlobeFxStraitFlows,
} from "@/lib/globeFx/straitFlow";
import {
  FRONTLINE_FLOW_GAP_MS,
  FRONTLINE_FLOW_MIN_ZOOM,
  buildFrontlineFlowFeatures,
  getGlobeFxFrontlines,
  setGlobeFxFrontlines,
  subscribeGlobeFxFrontlines,
} from "@/lib/globeFx/frontlineFlow";
import {
  FLOW_PATH_GAP_MS,
  buildFlowPathFeatures,
  getGlobeFxFlowPaths,
  subscribeGlobeFxFlowPaths,
} from "@/lib/globeFx/flowPaths";
import {
  HIGHLIGHT_TOUR_DWELL_MS,
  HIGHLIGHT_TOUR_EASE_MS,
  HIGHLIGHT_TOUR_ZOOM,
  getHighlightRecords,
  getHighlightTourEnabled,
  planHighlightTour,
  recordHighlightFromUpgrade,
  setHighlightTourEnabled,
  subscribeHighlightRecords,
  subscribeHighlightTour,
  type HighlightRecord,
} from "@/lib/globeFx/highlights";
import { subscribeVerdictUpgrades } from "@/lib/verdictUpgradeStore";

const SOURCE_ID = "globe-fx-src";
const LAYER_ID = "globe-fx-dots";
const TAIL_SOURCE_ID = "globe-fx-tail-src";
const TAIL_LAYER_ID = "globe-fx-tails";
/** 속보 핀·불꽃 아이콘 아래, 지명 위에 깐다 */
const ANCHORS = ["liveua-strikes", "flash-neon-hit", "map-labels-text"];
/** 이 중 하나가 떠 있으면 자전·자동 재생·하이라이트 투어를 멈춘다 */
const BLOCKER_SELECTOR =
  '[data-landing-covered="true"], [role="dialog"], [data-globe-pin-card], [data-dossier-side], [data-dossier-shell], [data-trader-situation-board]';
/** 자전 위치를 바꾸는 간격(ms). 카메라가 움직일 때마다 지도 쪽 처리가 돌아서 20Hz 안쪽으로 묶는다 */
const SPIN_TICK_MS = 66;
/** 시세 칩 최대 동시 표시 수 */
const FX_CHIP_MAX = 4;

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
  project?: (lngLat: [number, number]) => { x: number; y: number };
  on?: (event: string, cb: () => void) => void;
  off?: (event: string, cb: () => void) => void;
};

const EMPTY_FC = { type: "FeatureCollection", features: [] as unknown[] };

function ensureLayer(map: FxMap) {
  const before = ANCHORS.find((id) => map.getLayer(id));
  if (!map.getSource(SOURCE_ID)) {
    map.addSource(SOURCE_ID, { type: "geojson", data: EMPTY_FC });
  }
  if (!map.getLayer(LAYER_ID)) {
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
  if (!map.getSource(TAIL_SOURCE_ID)) {
    map.addSource(TAIL_SOURCE_ID, { type: "geojson", data: EMPTY_FC });
  }
  if (!map.getLayer(TAIL_LAYER_ID)) {
    map.addLayer(
      {
        id: TAIL_LAYER_ID,
        type: "line",
        source: TAIL_SOURCE_ID,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "c"],
          "line-opacity": ["get", "a"],
          "line-width": ["get", "w"],
        },
      },
      before,
    );
  }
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
 * 새 속보가 들어온 자리에서 충격파·불꽃 입자가 터지고, 가까운 곳에 몰리면 맥동하며,
 * 신선도에 따라 고리가 식어 가고(6시간까지 단계별 엇박자 맥박), 가만히 두면 지구본이 천천히 돌고
 * 72시간 재생이 스스로 돈다. 지진·열점 물결, 케이블·항로 알갱이, AIS 해협 흐름, 활전선 흐름,
 * 항공기·선박 꼬리, 발사지→착탄지 호(양끝 좌표가 실제로 있을 때만), 시세 칩, 하이라이트 투어도 여기서 그린다.
 *
 * 리렌더 차단: 이 컴포넌트는 state가 없다. 사건은 컴포넌트 밖 저장소(`globeFx/*`)에서 받고, 프레임은
 * 지도 소스 `setData` 한 곳으로만 나가며, 그릴 게 없으면 루프가 스스로 멈춘다(사건이 없을 때 비용 0).
 * props는 불리언 둘과 활전선 지오데이터 하나뿐이라 부모가 렌더마다 새 객체를 넘길 수 없다.
 * 지도를 죽이지 않도록 전체를 try/catch로 감싸고, 언마운트 때 구독·타이머·DOM·소스를 모두 정리한다.
 */
export function GlobeFxLayer({
  enabled = true,
  lite = false,
  frontline = null,
}: {
  enabled?: boolean;
  lite?: boolean;
  /** 전선 GeoJSON(활전선 흐름용) — GlobeFxLayer는 이 참조가 바뀔 때만 읽는다 */
  frontline?: unknown;
}) {
  const { current: ref } = useMap();

  // 활전선 지오메트리를 컴포넌트 밖 저장소로 넘긴다(리렌더 없음)
  useEffect(() => {
    if (!enabled) return;
    setGlobeFxFrontlines(frontline);
  }, [enabled, frontline]);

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

    // 시세 칩·하이라이트 투어 정리용
    const chips = new Set<HTMLElement>();
    const chipTimers = new Set<number>();
    let tourTimer: number | null = null;
    let tourRunning = false;
    let tourPlan: HighlightRecord[] = [];
    let tourIndex = 0;
    let tourSaved: { lng: number; lat: number; zoom: number } | null = null;

    const stopLoop = () => {
      if (timer != null) window.clearTimeout(timer);
      if (raf != null) window.cancelAnimationFrame(raf);
      timer = null;
      raf = null;
    };

    const applyTails = () => {
      try {
        ensureLayer(map);
        map.getSource(TAIL_SOURCE_ID)?.setData?.(buildTrafficTailFeatures(getGlobeFxTrafficTails(), { lite }));
      } catch {
        /* 꼬리가 안 떠도 지도는 그대로 */
      }
    };

    const frame = () => {
      timer = null;
      raf = null;
      try {
        if (document.hidden) return;
        const now = Date.now();
        const events = getFxEvents();
        ensureLayer(map);
        const zoom = map.getZoom();
        const features = buildFxFeatures(events, now, { zoom, lite, reduced, hoverId });
        const waves = getFxWaves(now);
        const arcs = getFxArcs(now);
        const flows = getGlobeFxStraitFlows();
        const frontlines = getGlobeFxFrontlines();
        const flowPaths = getGlobeFxFlowPaths();
        if (waves.length > 0) features.push(...buildFxWaveFeatures(waves, now, { lite, reduced }));
        if (arcs.length > 0) features.push(...buildFxArcFeatures(arcs, now, { lite, reduced }));
        if (flows.length > 0) features.push(...buildStraitFlowFeatures(flows, now, zoom, { lite, reduced }));
        if (frontlines.length > 0) features.push(...buildFrontlineFlowFeatures(frontlines, now, zoom, { lite, reduced }));
        if (flowPaths.length > 0) features.push(...buildFlowPathFeatures(flowPaths, now, { lite, reduced }));
        map.getSource(SOURCE_ID)?.setData?.({ type: "FeatureCollection", features });

        const gaps: number[] = [];
        const base = fxNextGapMs(events, now, { reduced });
        if (base != null) gaps.push(base);
        if (!lite && !reduced) {
          if (hasActiveFxWaves(now)) gaps.push(FX_FAST_GAP_MS);
          if (hasActiveFxArcs(now)) gaps.push(FX_FAST_GAP_MS);
          if (flows.length > 0 && zoom >= STRAIT_FLOW_MIN_ZOOM) gaps.push(FX_CALM_GAP_MS);
          if (frontlines.length > 0 && zoom >= FRONTLINE_FLOW_MIN_ZOOM) gaps.push(FRONTLINE_FLOW_GAP_MS);
          if (flowPaths.length > 0) gaps.push(FLOW_PATH_GAP_MS);
        }
        if (gaps.length === 0) return;
        const gap = Math.min(...gaps);
        if (gap <= FX_FAST_GAP_MS) raf = window.requestAnimationFrame(frame);
        else timer = window.setTimeout(frame, gap);
      } catch {
        stopLoop();
      }
    };

    const kick = () => {
      if (document.hidden) return;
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

    // ── 시세 칩: 실제 좌표 + 실제 시세·확률 값이 붙은 FlashAlert만 사건 점 위에 띄운다 ──
    const removeChip = (el: HTMLElement) => {
      el.remove();
      chips.delete(el);
    };
    const maybeChip = (alert: FlashAlert | null | undefined) => {
      if (!alert || lite || reduced || document.hidden) return;
      const spec = fxChipFromAlert(alert);
      if (!spec || typeof map.project !== "function") return;
      try {
        const container = map.getContainer();
        const pt = map.project([spec.lng, spec.lat]);
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (pt.x < -40 || pt.y < -40 || pt.x > w + 40 || pt.y > h + 40) return;
        if (chips.size >= FX_CHIP_MAX) {
          const oldest = chips.values().next().value;
          if (oldest) removeChip(oldest);
        }
        const style = FX_CHIP_STYLE[spec.tone];
        const el = document.createElement("div");
        el.setAttribute("data-globe-fx-chip", spec.tone);
        el.setAttribute("aria-hidden", "true");
        el.textContent = spec.text;
        el.style.cssText = `position:absolute;left:${pt.x}px;top:${pt.y}px;transform:translate(-50%,-140%);pointer-events:none;padding:1px 6px;border:1px solid ${style.border};background:rgba(7,12,20,0.92);color:${style.color};font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:0.02em;white-space:nowrap;border-radius:2px;z-index:5;will-change:transform,opacity;`;
        container.appendChild(el);
        chips.add(el);
        try {
          const anim = el.animate(
            [
              { transform: "translate(-50%,-100%) scale(0.7)", opacity: 0 },
              { transform: "translate(-50%,-185%) scale(1.04)", opacity: 1, offset: 0.22 },
              { transform: "translate(-50%,-230%) scale(1)", opacity: 1, offset: 0.7 },
              { transform: "translate(-50%,-270%) scale(0.98)", opacity: 0 },
            ],
            { duration: 2_000, easing: "cubic-bezier(0.2,0.8,0.3,1)" },
          );
          anim.onfinish = () => removeChip(el);
          anim.oncancel = () => removeChip(el);
        } catch {
          /* WAAPI가 없어도 칩은 잠깐 떠 있다 사라진다 */
        }
        const t = window.setTimeout(() => {
          chipTimers.delete(t);
          removeChip(el);
        }, 2_600);
        chipTimers.add(t);
      } catch {
        /* 칩이 안 떠도 지도는 그대로 */
      }
    };

    let seenBannerSeq = getFlashAlertState().bannerSeq;
    let seenEdgeSeq = getFlashAlertState().edgeSeq;
    const unsubscribeAlert = subscribeFlashAlert(() => {
      try {
        const st = getFlashAlertState();
        if (st.bannerSeq !== seenBannerSeq) {
          seenBannerSeq = st.bannerSeq;
          seenEdgeSeq = st.edgeSeq;
          maybeChip(st.banner);
        } else if (st.edgeSeq !== seenEdgeSeq) {
          seenEdgeSeq = st.edgeSeq;
          maybeChip(st.edge);
        }
      } catch {
        /* 알림 구독 오류 무시 */
      }
    });

    // ── 하이라이트 자동 투어: 지난 24시간 승급 기록을 실제 좌표로 차례로 비춘다 ──
    const stopTour = (restore: boolean) => {
      if (tourTimer != null) {
        window.clearTimeout(tourTimer);
        tourTimer = null;
      }
      tourRunning = false;
      tourPlan = [];
      tourIndex = 0;
      if (restore && tourSaved) {
        try {
          map.easeTo({ center: [tourSaved.lng, tourSaved.lat], zoom: tourSaved.zoom, duration: HIGHLIGHT_TOUR_EASE_MS });
        } catch {
          /* 지도가 스타일 교체 중이면 복귀만 건너뛴다 */
        }
      }
      tourSaved = null;
    };
    const runTourStep = () => {
      tourTimer = null;
      if (!tourRunning) return;
      if (document.hidden) {
        tourTimer = window.setTimeout(runTourStep, 2_000);
        return;
      }
      if (blocked()) {
        stopTour(false);
        setHighlightTourEnabled(false);
        return;
      }
      if (tourIndex >= tourPlan.length) {
        stopTour(true);
        setHighlightTourEnabled(false);
        return;
      }
      const item = tourPlan[tourIndex]!;
      tourIndex += 1;
      try {
        map.easeTo({
          center: [item.lng, item.lat],
          zoom: Math.max(map.getZoom(), HIGHLIGHT_TOUR_ZOOM),
          duration: HIGHLIGHT_TOUR_EASE_MS,
        });
      } catch {
        /* 한 곳을 못 비추면 다음으로 넘어간다 */
      }
      tourTimer = window.setTimeout(runTourStep, HIGHLIGHT_TOUR_DWELL_MS);
    };
    const startTour = () => {
      if (tourRunning || lite || reduced || blocked()) return;
      const plan = planHighlightTour(getHighlightRecords(), Date.now());
      if (plan.length === 0) return;
      const c = map.getCenter();
      tourSaved = { lng: c.lng, lat: c.lat, zoom: map.getZoom() };
      tourPlan = plan;
      tourIndex = 0;
      tourRunning = true;
      runTourStep();
    };
    const syncTour = () => {
      if (getHighlightTourEnabled()) startTour();
      else if (tourRunning) stopTour(true);
    };

    const unsubscribeFx = subscribeGlobeFx((event) => {
      flashVignette(event);
      pingFor(event);
      cameraFor(event);
      kick();
    });
    const unsubscribeWaves = subscribeFxWaves(kick);
    const unsubscribeArcs = subscribeFxArcs(kick);
    const unsubscribeStrait = subscribeGlobeFxStraitFlows(kick);
    const unsubscribeFrontlines = subscribeGlobeFxFrontlines(kick);
    const unsubscribeFlowPaths = subscribeGlobeFxFlowPaths(kick);
    const unsubscribeTails = subscribeGlobeFxTrafficTails(applyTails);
    const unsubscribeUpgrades = subscribeVerdictUpgrades((upgrade) => {
      if (upgrade.to === "confirmed" || upgrade.to === "likely") {
        recordHighlightFromUpgrade(upgrade, Date.now());
      }
    });
    const unsubscribeHighlightRecords = subscribeHighlightRecords(syncTour);
    const unsubscribeTour = subscribeHighlightTour(syncTour);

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
      // 사용자가 만지면 하이라이트 투어를 멈추고 다시 켜지 않는다(카메라가 사람과 다투지 않게)
      if (tourRunning || getHighlightTourEnabled()) {
        stopTour(true);
        setHighlightTourEnabled(false);
      }
    };
    const activityEvents = ["pointerdown", "wheel", "keydown", "touchstart"] as const;
    // 투어 단추를 누를 때는 touch가 먼저 투어를 끄고 클릭이 다시 켜는 일이 없게 건너뛴다
    const onActivity = (ev: Event) => {
      const target = ev.target;
      if (target instanceof Element && target.closest("[data-globe-fx-tour]")) return;
      touch();
    };
    for (const name of activityEvents) window.addEventListener(name, onActivity, { passive: true });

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
        applyTails();
        kick();
        syncTour();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    // 줌이 흐름 문턱을 넘나들 때 루프를 다시 켠다
    const onZoomEnd = () => {
      if (
        !lite &&
        !reduced &&
        (getGlobeFxStraitFlows().length > 0 || getGlobeFxFrontlines().length > 0)
      ) {
        kick();
      }
    };
    // 바탕 전환이나 스타일 재장착으로 소스·레이어가 사라지면 다시 올리고 꼬리도 다시 칠한다
    const onStyleLoad = () => {
      try {
        ensureLayer(map);
        applyTails();
        kick();
      } catch {
        /* 스타일 교체 중 */
      }
    };
    try {
      map.on?.("zoomend", onZoomEnd);
      map.on?.("style.load", onStyleLoad);
    } catch {
      /* 이벤트 등록 실패해도 나머지는 그대로 */
    }

    // 스타일이 아직 다 올라오기 전에는 addSource/addLayer가 던질 수 있다 — style.load에서 다시 올린다
    try {
      ensureLayer(map);
      applyTails();
    } catch {
      /* 스타일 로드 전 — onStyleLoad가 다시 시도한다 */
    }
    syncTour();
    kick();

    return () => {
      unsubscribeFx();
      unsubscribeWaves();
      unsubscribeArcs();
      unsubscribeStrait();
      unsubscribeFrontlines();
      unsubscribeFlowPaths();
      unsubscribeTails();
      unsubscribeUpgrades();
      unsubscribeHighlightRecords();
      unsubscribeTour();
      unsubscribeAlert();
      unsubscribeHover();
      if (cameraBackTimer != null) window.clearTimeout(cameraBackTimer);
      stopLoop();
      if (spinTimer != null) window.clearInterval(spinTimer);
      for (const name of activityEvents) window.removeEventListener(name, onActivity);
      document.removeEventListener("visibilitychange", onVisible);
      try {
        map.off?.("zoomend", onZoomEnd);
        map.off?.("style.load", onStyleLoad);
      } catch {
        /* 이미 정리됐을 수 있다 */
      }
      if (autoReplay && getViinaReplayState().running) stopViinaReplay();
      stopTour(false);
      for (const el of [...chips]) removeChip(el);
      for (const t of chipTimers) window.clearTimeout(t);
      chipTimers.clear();
      vignette?.remove();
      try {
        map.getSource(SOURCE_ID)?.setData?.(EMPTY_FC);
        map.getSource(TAIL_SOURCE_ID)?.setData?.(EMPTY_FC);
      } catch {
        /* 스타일 교체 중 */
      }
    };
  }, [ref, enabled, lite]);

  return null;
}
