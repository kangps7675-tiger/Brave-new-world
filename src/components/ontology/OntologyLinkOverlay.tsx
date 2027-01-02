"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { zc } from "@/lib/uiStack";
import { collectFloatingObstacles, placeCursorTooltip } from "@/lib/floatingPlacement";
import {
  buildEntityGraph,
  type OntologyBreakingInput,
  type OntologyBuildInput,
  type OntologyCableInput,
  type OntologyCountryInput,
  type OntologyEdgeKind,
  type OntologyEventInput,
  type OntologyGraph,
  type OntologyInfraInput,
  type OntologyMarketInput,
  type OntologyNode,
  type OntologyNodeKind,
} from "@/lib/ontology/buildEntityGraph";
import { selectOntologyFocus, type OntologyFocusView } from "@/lib/ontology/selectOntologyFocus";
import {
  buildOntologyMapFeatures,
  type OntologyMapLabel,
  type OntologyMapFeatures,
} from "@/lib/ontology/ontologyGeoJson";
import {
  SHOWREEL_INTERVAL_MS,
  formatShowreelKst,
  selectShowreelStops,
  type ShowreelStop,
} from "@/lib/showreel/selectShowreelStops";
import {
  lockOnZoom,
  planShowreelFlight,
  runShowreelFlight,
} from "@/lib/showreel/showreelCameraFlight";
import {
  makeReticleTarget,
  reticleCertaintyForNodeKind,
  reticleTargetFromShowreelStop,
  type ReticleTarget,
} from "@/lib/showreel/reconReticle";
import { ReconReticle } from "@/components/globe/ReconReticle";
import { OfficialVideoBadge, OfficialVideoCutIn } from "@/components/globe/OfficialVideoCutIn";
import {
  getRememberedSpotlightTargets,
  subscribeSpotlightTargets,
} from "@/lib/convergenceSpotlight";

/**
 * 팔란티어 1·4단계 — 온톨로지 1클릭 관계선 · 타임라인 역추적 · 스포트라이트 디밍 · 라이브 쇼릴.
 *
 *  - 클릭(또는 속보·사건 선택) 한 번에 `buildEntityGraph`가 이미 메모리 데이터로 만들어 둔
 *    관계 그래프에서 직접 이웃만 추려 MapLibre GeoJSON 레이어(발광 연결선·노드·포커스 링)로
 *    즉시 그린다. 추가 네트워크·유료 LLM 호출 없음.
 *  - D-7 ~ 현재 스크러버는 노드·엣지의 실제 타임스탬프(`at`)만 보고 그 시점까지 등장한 것만 남긴다.
 *  - 포커스 중에는 배경을 opacity 전이(GPU)로 28% 밝기까지 눌러 핵심 1건에 시선을 모은다.
 *  - 라이브 쇼릴은 기본 OFF. 켜면 실제 위험도·신선도 상위 1~3건을 12초 간격으로 순회한다.
 *    정류장마다 fly-out → 선회 → 내려꽂기(z 14.5~15.5, 지형 타일이 있을 때) 3단 비행을 돌리고
 *    열린 가운데 십자선 + 네 모서리 브래킷 조준경을 띄운다. 마우스·휠·키보드 입력 즉시 정지,
 *    ultraLite/reduced-motion/숨은 탭에서는 시작하지 않는다.
 *  - 정류장에 확인된 공식 공개(DVIDS) 영상이 붙으면 카드 맨 위에서 무음 플레이어로 바로 재생한다.
 *    재생 중에는 정류장을 넘기지 않고 기다린다.
 */

export const ONTOLOGY_LINK_SOURCE_ID = "ontology-links-src";
export const ONTOLOGY_NODE_SOURCE_ID = "ontology-nodes-src";
export const ONTOLOGY_FOCUS_SOURCE_ID = "ontology-focus-src";
export const ONTOLOGY_LINK_GLOW_LAYER_ID = "ontology-link-glow";
export const ONTOLOGY_LINK_LAYER_ID = "ontology-link-line";
export const ONTOLOGY_FOCUS_LAYER_ID = "ontology-focus-ring";
export const ONTOLOGY_NODE_GLOW_LAYER_ID = "ontology-node-glow";
export const ONTOLOGY_NODE_LAYER_ID = "ontology-node-dot";
/** 디밍 뒤 배경 밝기 = 1 - 0.72 = 28% (요구 25~30%) */
export const ONTOLOGY_DIM_ALPHA = 0.72;
export const ONTOLOGY_SCRUB_DAYS = 7;
const SCRUB_SPAN_MS = ONTOLOGY_SCRUB_DAYS * 86_400_000;
const SCRUB_PLAY_MS = 14_000;
/** 기존 레이어 중 이 아래에 깔아 마커·지명 라벨을 가리지 않는다 */
const ANCHORS = ["liveua-strikes", "flash-neon-hit", "map-labels-text"];

type OntologyMap = {
  getSource: (id: string) => { setData?: (data: unknown) => void } | undefined;
  getLayer: (id: string) => unknown;
  addSource: (id: string, spec: Record<string, unknown>) => unknown;
  addLayer: (spec: Record<string, unknown>, beforeId?: string) => unknown;
  on: (type: string, listener: (ev: unknown) => void) => unknown;
  off: (type: string, listener: (ev: unknown) => void) => unknown;
  project: (lngLat: [number, number]) => { x: number; y: number };
};

type EmptyFc = { type: "FeatureCollection"; features: never[] };
const EMPTY_FC: EmptyFc = { type: "FeatureCollection", features: [] };

const EMPTY_EVENTS: readonly OntologyEventInput[] = [];
const EMPTY_BREAKING: readonly OntologyBreakingInput[] = [];
const EMPTY_INFRA: readonly OntologyInfraInput[] = [];
const EMPTY_CABLES: readonly OntologyCableInput[] = [];
const EMPTY_MARKETS: readonly OntologyMarketInput[] = [];
const EMPTY_COUNTRIES: readonly OntologyCountryInput[] = [];
const EMPTY_LABELS: readonly OntologyMapLabel[] = [];

const KIND_LABEL_KO: Record<OntologyNodeKind, string> = {
  event: "사건",
  breaking: "속보",
  convergence: "수렴 경보",
  infra: "인프라",
  cable: "케이블",
  market: "예측시장",
  ticker: "티커",
};
const KIND_LABEL_EN: Record<OntologyNodeKind, string> = {
  event: "Event",
  breaking: "Breaking",
  convergence: "Convergence",
  infra: "Infra",
  cable: "Cable",
  market: "Market",
  ticker: "Ticker",
};
const EDGE_KIND_KO: Record<OntologyEdgeKind, string> = {
  proximity: "좌표 근접",
  keyword: "공통어",
  country: "국가 코드",
  ticker: "연동 자산",
  market: "예측시장",
  cable: "케이블 경로",
};
const EDGE_KIND_EN: Record<OntologyEdgeKind, string> = {
  proximity: "Proximity",
  keyword: "Shared keyword",
  country: "Country code",
  ticker: "Linked asset",
  market: "Prediction market",
  cable: "Cable route",
};

type FocusSource = "click" | "desk" | "selected" | "related" | "showreel";
type ShowreelBlockedReason = "lowSpec" | "reducedMotion" | null;

function getOntologyMap(globeRef: RefObject<MapGlobeMethods | null>): OntologyMap | null {
  try {
    const map = globeRef.current?.getMapLibreMap?.() ?? null;
    return (map as unknown as OntologyMap | null) ?? null;
  } catch {
    return null;
  }
}

function ensureOntologyLayers(map: OntologyMap): void {
  if (!map.getSource(ONTOLOGY_LINK_SOURCE_ID)) {
    map.addSource(ONTOLOGY_LINK_SOURCE_ID, { type: "geojson", data: EMPTY_FC });
  }
  if (!map.getSource(ONTOLOGY_NODE_SOURCE_ID)) {
    map.addSource(ONTOLOGY_NODE_SOURCE_ID, { type: "geojson", data: EMPTY_FC });
  }
  if (!map.getSource(ONTOLOGY_FOCUS_SOURCE_ID)) {
    map.addSource(ONTOLOGY_FOCUS_SOURCE_ID, { type: "geojson", data: EMPTY_FC });
  }
  const before = ANCHORS.find((id) => map.getLayer(id));
  if (!map.getLayer(ONTOLOGY_LINK_GLOW_LAYER_ID)) {
    map.addLayer(
      {
        id: ONTOLOGY_LINK_GLOW_LAYER_ID,
        type: "line",
        source: ONTOLOGY_LINK_SOURCE_ID,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "c"],
          "line-width": 9,
          "line-blur": 6,
          "line-opacity": ["*", ["get", "a"], 0.3],
        },
      },
      before,
    );
  }
  if (!map.getLayer(ONTOLOGY_LINK_LAYER_ID)) {
    map.addLayer(
      {
        id: ONTOLOGY_LINK_LAYER_ID,
        type: "line",
        source: ONTOLOGY_LINK_SOURCE_ID,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "c"],
          "line-width": ["get", "w"],
          "line-opacity": ["get", "a"],
        },
      },
      before,
    );
  }
  if (!map.getLayer(ONTOLOGY_FOCUS_LAYER_ID)) {
    map.addLayer(
      {
        id: ONTOLOGY_FOCUS_LAYER_ID,
        type: "circle",
        source: ONTOLOGY_FOCUS_SOURCE_ID,
        paint: {
          "circle-radius": ["get", "r"],
          "circle-color": ["get", "c"],
          "circle-opacity": 0.08,
          "circle-stroke-color": ["get", "c"],
          "circle-stroke-width": 2,
          "circle-stroke-opacity": ["get", "a"],
          "circle-pitch-alignment": "viewport",
        },
      },
      before,
    );
  }
  if (!map.getLayer(ONTOLOGY_NODE_GLOW_LAYER_ID)) {
    map.addLayer(
      {
        id: ONTOLOGY_NODE_GLOW_LAYER_ID,
        type: "circle",
        source: ONTOLOGY_NODE_SOURCE_ID,
        paint: {
          "circle-radius": ["*", ["get", "r"], 2.4],
          "circle-color": ["get", "c"],
          "circle-opacity": ["*", ["get", "a"], 0.22],
          "circle-blur": 1,
          "circle-pitch-alignment": "viewport",
        },
      },
      before,
    );
  }
  if (!map.getLayer(ONTOLOGY_NODE_LAYER_ID)) {
    map.addLayer(
      {
        id: ONTOLOGY_NODE_LAYER_ID,
        type: "circle",
        source: ONTOLOGY_NODE_SOURCE_ID,
        paint: {
          "circle-radius": ["get", "r"],
          "circle-color": ["get", "c"],
          "circle-opacity": ["get", "a"],
          "circle-stroke-color": "#05080f",
          "circle-stroke-width": 1.2,
          "circle-stroke-opacity": 0.9,
          "circle-pitch-alignment": "viewport",
        },
      },
      before,
    );
  }
}

type LayerData = { nodes: unknown; edges: unknown; focus: unknown };

function applyOntologyData(map: OntologyMap | null, data: LayerData): void {
  if (!map) return;
  try {
    ensureOntologyLayers(map);
    map.getSource(ONTOLOGY_LINK_SOURCE_ID)?.setData?.(data.edges);
    map.getSource(ONTOLOGY_NODE_SOURCE_ID)?.setData?.(data.nodes);
    map.getSource(ONTOLOGY_FOCUS_SOURCE_ID)?.setData?.(data.focus);
  } catch {
    /* 지도가 아직 없거나 스타일 전환 중 — 지도는 그대로 둔다 */
  }
}

function findNodeByIdentity(
  graph: OntologyGraph,
  refId: string,
  kinds: readonly OntologyNodeKind[],
): OntologyNode | null {
  for (const kind of kinds) {
    const found = graph.nodes.find((n) => n.kind === kind && n.refId === refId);
    if (found) return found;
  }
  return null;
}

function haversineRoughKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat1 - lat2) * 111;
  const dLng = (lng1 - lng2) * 111 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.hypot(dLat, dLng);
}

/** 지금 카메라 위치를 읽어 조준 비행 계획을 만든다. 지도가 없으면 null */
function buildFlightPlanFromGlobe(
  globe: MapGlobeMethods | null,
  lat: number,
  lng: number,
  satelliteTiles: boolean,
  reducedMotion: boolean,
) {
  if (!globe) return null;
  let from: { lat: number; lng: number; altitude: number; bearing: number } = {
    lat: 0,
    lng: 0,
    altitude: 1.4,
    bearing: 0,
  };
  try {
    const cur = globe.pointOfView();
    if (cur && Number.isFinite(cur.lat) && Number.isFinite(cur.lng)) {
      from = { lat: cur.lat, lng: cur.lng, altitude: cur.altitude, bearing: cur.bearing ?? 0 };
    }
  } catch {
    /* 지도가 아직 없으면 기본 카메라에서 출발한다 */
  }
  return planShowreelFlight({ from, target: { lat, lng }, satelliteTiles, reducedMotion });
}

/* ── 순수 화면(SSR 테스트용) ──────────────────────────────────── */

export type OntologyLinkOverlayViewProps = {
  en: boolean;
  isCompactUi: boolean;
  enabled: boolean;
  showreelOn: boolean;
  showreelBlockedReason: ShowreelBlockedReason;
  stopsCount: number;
  stopIndex: number;
  stop: ShowreelStop | null;
  scrubHours: number;
  scrubLabel: string;
  scrubPlaying: boolean;
  notice: string | null;
  focusNode: OntologyNode | null;
  focusHidden: boolean;
  view: OntologyFocusView | null;
  labels: readonly OntologyMapLabel[];
  dimLayerRef?: RefObject<HTMLDivElement>;
  cardRef?: RefObject<HTMLElement>;
  onToggleEnabled: () => void;
  onToggleShowreel: () => void;
  onCloseFocus: () => void;
  onScrubChange: (hours: number) => void;
  onToggleScrubPlay: () => void;
  onSelectRelated: (nodeId: string) => void;
  /** 조준경 목표 — 쇼릴 정류장·직접 조준한 포커스 노드. 없으면 그리지 않는다 */
  reticleTarget?: ReticleTarget | null;
  reticleState?: "locking" | "locked";
  /** 모션 감소·저사양 — 조준경 펄스 정지 */
  reticleCalm?: boolean;
  /** 조준 캡션 — `위성 z 15.0` */
  reticleZoomLabel?: string;
  /** 쇼릴 영상이 재생 중인가 — 정류장 자동 넘김을 멈춘다 */
  stopVideoPlaying?: boolean;
  /** 포커스 노드에 좌표가 있고 지금 바로 조준할 수 있는가 */
  canLockOnFocus?: boolean;
  onLockOnFocus?: () => void;
  onStopVideoPlay?: () => void;
  onStopVideoPause?: () => void;
};

function buttonClass(active: boolean): string {
  return `h-6 rounded-[2px] border px-1.5 font-mono text-micro font-semibold transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber disabled:cursor-not-allowed disabled:opacity-40 ${
    active
      ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
      : "border-cv-termLine text-cv-text2 hover:border-cv-amber/60 hover:text-cv-amberText"
  }`;
}

export function OntologyLinkOverlayView({
  en,
  isCompactUi,
  enabled,
  showreelOn,
  showreelBlockedReason,
  stopsCount,
  stopIndex,
  stop,
  scrubHours,
  scrubLabel,
  scrubPlaying,
  notice,
  focusNode,
  focusHidden,
  view,
  labels,
  dimLayerRef,
  cardRef,
  onToggleEnabled,
  onToggleShowreel,
  onCloseFocus,
  onScrubChange,
  onToggleScrubPlay,
  onSelectRelated,
  reticleTarget = null,
  reticleState = "locked",
  reticleCalm = false,
  reticleZoomLabel = "",
  stopVideoPlaying = false,
  canLockOnFocus = false,
  onLockOnFocus,
  onStopVideoPlay,
  onStopVideoPause,
}: OntologyLinkOverlayViewProps) {
  const dimVisible = view != null;
  const activeStop = showreelOn ? stop : null;
  const cardOpen = Boolean(focusNode || activeStop);
  const kindLabel = focusNode
    ? en
      ? KIND_LABEL_EN[focusNode.kind]
      : KIND_LABEL_KO[focusNode.kind]
    : "";

  return (
    <>
      {/* 스포트라이트 디밍 — 배경을 28% 밝기로 누르고(--ont-x/y 주변만 뚫림), 전이는 opacity(GPU)만 */}
      <div
        ref={dimLayerRef}
        data-ontology-dim
        data-ontology-dim-active={dimVisible ? "1" : "0"}
        data-ontology-dim-alpha={ONTOLOGY_DIM_ALPHA}
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[10] transition-opacity duration-300 motion-reduce:transition-none ${
          dimVisible ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background: `radial-gradient(circle at var(--ont-x, 50vw) var(--ont-y, 50vh), rgba(0,0,0,0) 0, rgba(0,0,0,0) calc(var(--ont-r, 190px) * 0.5), rgba(3,6,12,${ONTOLOGY_DIM_ALPHA}) var(--ont-r, 190px), rgba(3,6,12,${ONTOLOGY_DIM_ALPHA}) 100%)`,
        }}
      >
        {labels.map((label) => (
          <span
            key={label.edgeId}
            data-ont-label
            data-edge-id={label.edgeId}
            data-ont-lat={label.lat}
            data-ont-lng={label.lng}
            className="absolute left-0 top-0 whitespace-nowrap rounded-[2px] border border-cv-amber/60 bg-cv-termBg/90 px-1 py-px font-mono text-micro font-semibold text-cv-amberText shadow-[0_4px_12px_rgba(0,0,0,0.6)]"
            style={{ display: "none" }}
          >
            {en ? label.textEn || label.textKo : label.textKo}
          </span>
        ))}
        {reticleTarget ? (
          <ReconReticle
            en={en}
            target={reticleTarget}
            state={reticleState}
            calm={reticleCalm}
            position={{ cssVarX: "--ret-x", cssVarY: "--ret-y" }}
          />
        ) : null}
      </div>

      {/* 온톨로지 · 쇼릴 · 타임라인 컨트롤 한 줄 */}
      <div
        data-ontology-controls
        data-floating-obstacle="ontology-controls"
        data-ontology-enabled={enabled ? "1" : "0"}
        data-showreel-state={showreelOn ? "on" : "off"}
        className={`pointer-events-auto fixed ${zc("mapControl")}`}
        style={{
          left: isCompactUi ? "0.9rem" : "4.75rem",
          top: isCompactUi
            ? "calc(var(--hover-nav-visible-height, 4.5rem) + 4.75rem)"
            : "calc(var(--hover-nav-visible-height, 4.5rem) + 0.45rem + 2.55rem)",
        }}
      >
        <div className="flex flex-wrap items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg/95 px-1.5 py-1 shadow-[0_10px_28px_rgba(0,0,0,0.55)]">
          <span className="px-1 font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
            ◎ {en ? "Ontology" : "온톨로지"}
          </span>
          <button
            type="button"
            data-ontology-toggle
            aria-pressed={enabled}
            onClick={onToggleEnabled}
            title={en ? "Toggle ontology relation links" : "온톨로지 관계선 켜기/끄기"}
            className={buttonClass(enabled)}
          >
            {en ? (enabled ? "ON" : "OFF") : enabled ? "켜짐" : "꺼짐"}
          </button>
          <button
            type="button"
            data-showreel-toggle
            aria-pressed={showreelOn}
            disabled={showreelBlockedReason != null}
            onClick={onToggleShowreel}
            title={
              showreelBlockedReason === "lowSpec"
                ? en
                  ? "Showreel stops on low-spec mode"
                  : "저사양 모드에서는 쇼릴이 자동 정지됩니다"
                : showreelBlockedReason === "reducedMotion"
                  ? en
                    ? "Showreel stops with reduced motion"
                    : "모션 감소 설정에서는 쇼릴이 자동 정지됩니다"
                  : en
                    ? "Auto tour top 3 live signals every 12s"
                    : "실시간 상위 3건을 12초 간격으로 자동 순회"
            }
            className={buttonClass(showreelOn)}
          >
            ▶ {en ? "Showreel" : "쇼릴"}
          </button>
          {showreelBlockedReason ? (
            <span data-showreel-blocked className="font-mono text-micro text-cv-termMuted">
              {showreelBlockedReason === "lowSpec"
                ? en
                  ? "auto-stop · lite"
                  : "저사양 자동정지"
                : en
                  ? "auto-stop · reduced motion"
                  : "모션 감소 자동정지"}
            </span>
          ) : null}
          <span aria-hidden className="mx-0.5 h-4 w-px bg-cv-termLine" />
          <span className="font-mono text-micro tabular-nums text-cv-termMuted">D-7</span>
          <input
            type="range"
            data-ontology-scrubber
            min={0}
            max={ONTOLOGY_SCRUB_DAYS * 24}
            step={0.25}
            value={scrubHours}
            disabled={!enabled}
            onChange={(event) => onScrubChange(Number(event.target.value))}
            aria-label={en ? "Rewind timeline up to 7 days" : "타임라인 7일 역추적"}
            className="h-1 w-24 cursor-pointer accent-cv-amber disabled:cursor-not-allowed disabled:opacity-40"
          />
          <button
            type="button"
            data-ontology-scrub-play
            aria-pressed={scrubPlaying}
            disabled={!enabled}
            onClick={onToggleScrubPlay}
            aria-label={en ? "Play timeline rewind" : "타임라인 역추적 재생"}
            className={buttonClass(scrubPlaying)}
          >
            {scrubPlaying ? "❚❚" : "▶"}
          </button>
          <span
            data-ontology-scrub-label
            className="min-w-[4.4rem] font-mono text-micro tabular-nums text-cv-termMuted"
          >
            {scrubLabel}
          </span>
        </div>
        {notice ? (
          <p
            data-ontology-notice
            role="status"
            className="mt-1 max-w-[19rem] rounded-[2px] border border-cv-amber/50 bg-cv-termBg/95 px-2 py-1 font-sans text-micro leading-snug text-cv-amberText"
          >
            {notice}
          </p>
        ) : null}
      </div>

      {/* 포커스/쇼릴 카드 — 지도 위에서 포커스 좌표 옆에 뜬다(fixed, JS가 자리 계산) */}
      {cardOpen ? (
        <section
          ref={cardRef}
          data-ontology-card
          data-ontology-card-mode={activeStop ? "showreel" : "focus"}
          data-floating-obstacle="ontology-card"
          data-showreel-keep={activeStop ? "1" : undefined}
          aria-label={en ? "Ontology relations" : "온톨로지 관계"}
          className={`pointer-events-auto fixed left-0 top-0 w-[min(21.5rem,calc(100vw-1rem))] rounded-[2px] border border-cv-amber/70 bg-cv-termBg p-2 text-cv-text shadow-[0_12px_32px_rgba(0,0,0,0.7)] ${zc("panel")}`}
          style={{ display: "none" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
              <span className="truncate">
                {activeStop
                  ? `▶ ${en ? "LIVE SHOWREEL" : "라이브 쇼릴"} ${stopIndex + 1}/${Math.max(1, stopsCount)}`
                  : `◎ ${en ? "ONTOLOGY" : "온톨로지"}${kindLabel ? ` · ${kindLabel}` : ""}`}
              </span>
              {activeStop?.officialVideo ? (
                <OfficialVideoBadge en={en} video={activeStop.officialVideo} />
              ) : null}
            </span>
            <button
              type="button"
              data-ontology-close
              onClick={onCloseFocus}
              aria-label={en ? "Release ontology focus (Esc)" : "온톨로지 포커스 해제 (Esc)"}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border border-cv-termLine font-mono text-micro text-cv-text2 transition hover:border-cv-amber/70 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber motion-reduce:transition-none"
            >
              ✕
            </button>
          </div>

          {activeStop ? (
            <div
              data-showreel-summary
              className="mt-1.5 rounded-[2px] border border-cv-amber/40 bg-cv-amber/5 p-1.5"
            >
              {activeStop.officialVideo ? (
                <div className="mb-1.5" data-showreel-video>
                  <OfficialVideoCutIn
                    en={en}
                    video={activeStop.officialVideo}
                    tone="terminal"
                    size="prominent"
                    onPlay={onStopVideoPlay}
                    onPause={onStopVideoPause}
                    onEnded={onStopVideoPause}
                  />
                </div>
              ) : null}
              <p data-showreel-title className="font-sans text-body font-bold leading-tight text-cv-text">
                {en ? activeStop.titleEn : activeStop.title}
              </p>
              <p data-showreel-line className="mt-0.5 break-words font-mono text-micro leading-snug text-cv-amberText">
                {en ? activeStop.summaryEn : activeStop.summaryKo}
              </p>
              <p className="mt-0.5 font-mono text-micro text-cv-termMuted">
                {stopIndex + 1}/{Math.max(1, stopsCount)} · {Math.round(SHOWREEL_INTERVAL_MS / 1000)}
                {en ? "s interval" : "초 간격"} · {en ? "any input stops" : "아무 입력이나 하면 정지"}
                {stopVideoPlaying
                  ? en
                    ? " · video playing — auto-advance held"
                    : " · 영상 재생 중 — 자동 넘김 멈춤"
                  : ""}
              </p>
            </div>
          ) : null}

          {focusNode ? (
            <>
              <p
                data-ontology-focus-title
                className="mt-1.5 break-words font-sans text-body font-bold leading-tight text-cv-text"
              >
                {en ? focusNode.labelEn || focusNode.label : focusNode.label}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-micro text-cv-termMuted">
                <span data-ontology-focus-kind className="rounded-[2px] border border-cv-termLine px-1 text-cv-text2">
                  {kindLabel}
                </span>
                {focusNode.at != null ? (
                  <span data-ontology-focus-time>{formatShowreelKst(focusNode.at)}</span>
                ) : null}
                {focusNode.source ? <span data-ontology-focus-source>{focusNode.source}</span> : null}
                {focusNode.place ? <span>{focusNode.place}</span> : null}
              </div>
              {focusNode.summary ? (
                <p data-ontology-focus-summary className="mt-1 break-words font-sans text-micro leading-snug text-cv-text2">
                  {focusNode.summary}
                </p>
              ) : null}
            </>
          ) : null}

          {focusHidden ? (
            <p data-ontology-hidden-by-timeline className="mt-1 font-sans text-micro leading-snug text-cv-termMuted">
              {en
                ? "Not yet observed at this point on the timeline. Move the scrubber to the right."
                : "이 시점에는 아직 이 사건이 없습니다. 스크러버를 오른쪽으로 밀어 보세요."}
            </p>
          ) : null}

          {view && view.edges.length > 0 ? (
            <ul data-ontology-evidence-list className="mt-1.5 flex max-h-[11.5rem] flex-col gap-1 overflow-y-auto pr-0.5">
              {view.edges.slice(0, 12).map((edge) => {
                const otherId = edge.from === view.focus.id ? edge.to : edge.from;
                const other = view.nodes.find((n) => n.id === otherId);
                if (!other) return null;
                return (
                  <li key={edge.id}>
                    <button
                      type="button"
                      data-ontology-evidence={edge.kind}
                      onClick={() => onSelectRelated(other.id)}
                      className="w-full rounded-[2px] border border-cv-termLine/70 bg-black/20 px-1.5 py-1 text-left transition hover:border-cv-amber/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber motion-reduce:transition-none"
                    >
                      <span className="flex items-center justify-between gap-1">
                        <span className="font-mono text-micro font-semibold text-cv-amberText">
                          {en ? edge.evidenceShortEn : edge.evidenceShort}
                        </span>
                        <span className="font-mono text-micro text-cv-termMuted">
                          {en ? EDGE_KIND_EN[edge.kind] : EDGE_KIND_KO[edge.kind]}
                        </span>
                      </span>
                      <span className="mt-0.5 block break-words font-sans text-micro leading-snug text-cv-text">
                        {en ? other.labelEn || other.label : other.label}
                      </span>
                      <span className="mt-0.5 block break-words font-mono text-micro leading-snug text-cv-termMuted">
                        {en ? edge.evidenceEn : edge.evidence}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-micro text-cv-termMuted">
            <span data-ontology-counts>
              {view
                ? en
                  ? `${view.nodes.length} nodes · ${view.edges.length} relations`
                  : `노드 ${view.nodes.length} · 관계 ${view.edges.length}`
                : en
                  ? "No relation at this time"
                  : "이 시점 관계 없음"}
              {view && view.omittedNeighbors > 0
                ? en
                  ? ` · +${view.omittedNeighbors} more`
                  : ` · 외 ${view.omittedNeighbors}`
                : ""}
            </span>
            <span>{en ? "rule-based · no LLM" : "규칙 기반 · LLM 호출 없음"}</span>
          </div>

          {view && view.edges.length === 0 ? (
            <p className="mt-1 font-sans text-micro leading-snug text-cv-termMuted">
              {en
                ? "No relation found within the rules (320km proximity · shared keyword · country code)."
                : "근접 320km · 공통 키워드 · 국가 코드 규칙 안에 연결되는 실제 데이터가 없습니다."}
            </p>
          ) : null}

          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <button
              type="button"
              data-ontology-release
              onClick={onCloseFocus}
              className="h-6 rounded-[2px] border border-cv-amber/70 px-2 font-mono text-micro font-semibold text-cv-amberText transition hover:border-cv-amber focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber motion-reduce:transition-none"
            >
              {en ? "Release (Esc)" : "해제 (Esc)"}
            </button>
            {!activeStop && canLockOnFocus && onLockOnFocus ? (
              <button
                type="button"
                data-recon-lockon-trigger
                onClick={onLockOnFocus}
                title={
                  en
                    ? "Fly out, spin and dive onto this coordinate with the recon reticle"
                    : "이 좌표로 비행해 조준경을 띄웁니다"
                }
                className="h-6 rounded-[2px] border border-cv-amber bg-cv-amber/15 px-2 font-mono text-micro font-semibold text-cv-amberText transition hover:border-cv-amber focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber motion-reduce:transition-none"
              >
                ◎ {en ? "Lock-on" : "조준 보기"}
              </button>
            ) : null}
            {reticleTarget && reticleZoomLabel ? (
              <span data-reticle-zoom-caption className="font-mono text-micro tabular-nums text-cv-termMuted">
                {reticleZoomLabel}
              </span>
            ) : null}
            {activeStop ? (
              <button
                type="button"
                data-showreel-stop
                onClick={onToggleShowreel}
                className="h-6 rounded-[2px] border border-cv-termLine px-2 font-mono text-micro font-semibold text-cv-text2 transition hover:border-cv-amber/70 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber motion-reduce:transition-none"
              >
                {en ? "Stop showreel" : "쇼릴 정지"}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
    </>
  );
}

/* ── 컨테이너 ────────────────────────────────────────────────── */

export type OntologyLinkOverlayProps = {
  globeRef: RefObject<MapGlobeMethods | null>;
  active: boolean;
  en: boolean;
  ultraLite: boolean;
  isPhoneUi: boolean;
  isCompactUi: boolean;
  deskOpenId: string | null;
  /** 지도에서 지금 선택된 원본 객체 id (사건·인프라 등) */
  selectedNodeId: string | null;
  events?: readonly OntologyEventInput[];
  breaking?: readonly OntologyBreakingInput[];
  infra?: readonly OntologyInfraInput[];
  cables?: readonly OntologyCableInput[];
  markets?: readonly OntologyMarketInput[];
  marketLinks?: OntologyBuildInput["marketLinks"];
  tickers?: OntologyBuildInput["tickers"];
  countries?: readonly OntologyCountryInput[];
  /** 지형(위성) 바탕이 켜져 있는가 — 켜져 있으면 조준 비행이 z 14.5~15.5 까지 내려간다 */
  satelliteTiles?: boolean;
};

export function OntologyLinkOverlay({
  globeRef,
  active,
  en,
  ultraLite,
  isPhoneUi,
  isCompactUi,
  deskOpenId,
  selectedNodeId,
  events = EMPTY_EVENTS,
  breaking = EMPTY_BREAKING,
  infra = EMPTY_INFRA,
  cables = EMPTY_CABLES,
  markets = EMPTY_MARKETS,
  marketLinks,
  tickers,
  countries = EMPTY_COUNTRIES,
  satelliteTiles = false,
}: OntologyLinkOverlayProps) {
  const [enabled, setEnabled] = useState(true);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [scrubMs, setScrubMs] = useState<number | null>(null);
  const [scrubPlaying, setScrubPlaying] = useState(false);
  const [showreelOn, setShowreelOn] = useState(false);
  const [showreelIndex, setShowreelIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** 「조준 보기」로 직접 띄운 조준경 목표 — 사용자 입력이 들어오면 바로 지운다 */
  const [lockOn, setLockOn] = useState<ReticleTarget | null>(null);
  const [reticlePhase, setReticlePhase] = useState<"locking" | "locked">("locked");
  /** 쇼릴에 붙은 공식 영상이 재생 중인가 — 그동안 정류장을 넘기지 않는다 */
  const [stopVideoPlaying, setStopVideoPlaying] = useState(false);

  const dimRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const focusIdRef = useRef<string | null>(null);
  focusIdRef.current = focusId;
  const focusSourceRef = useRef<FocusSource | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  /** 진행 중인 쇼릴 비행 — 같은 정류장이면 데이터가 새로 와도 끊기지 않게 키로 지킨다 */
  const flightRef = useRef<{ key: string; handle: ReturnType<typeof runShowreelFlight> } | null>(null);
  const scrubRunRef = useRef<{ at: number; wall: number; end: number } | null>(null);
  const latestDataRef = useRef<LayerData>({ nodes: EMPTY_FC, edges: EMPTY_FC, focus: EMPTY_FC });

  const convergenceTargets = useSyncExternalStore(
    subscribeSpotlightTargets,
    getRememberedSpotlightTargets,
    getRememberedSpotlightTargets,
  );

  const [fallbackNow] = useState(() => Date.now());

  const graph = useMemo<OntologyGraph | null>(() => {
    if (!active || (!enabled && !showreelOn)) return null;
    return buildEntityGraph({
      now: Date.now(),
      events,
      breaking,
      convergence: convergenceTargets,
      infra,
      cables,
      markets,
      marketLinks,
      tickers,
      countries,
    });
  }, [
    active,
    enabled,
    showreelOn,
    events,
    breaking,
    convergenceTargets,
    infra,
    cables,
    markets,
    marketLinks,
    tickers,
    countries,
  ]);
  const graphRef = useRef<OntologyGraph | null>(null);
  graphRef.current = graph;
  const hasGraph = graph != null;

  const nowMs = graph?.builtAt ?? fallbackNow;
  const minMs = nowMs - SCRUB_SPAN_MS;
  const viewAt = scrubMs == null ? nowMs : Math.max(minMs, Math.min(nowMs, scrubMs));
  const viewAtRef = useRef(viewAt);
  viewAtRef.current = viewAt;

  const view = useMemo(
    () => (graph && focusId ? selectOntologyFocus(graph, focusId, { at: viewAt }) : null),
    [graph, focusId, viewAt],
  );
  const mapFeatures = useMemo<OntologyMapFeatures | null>(
    () => (view ? buildOntologyMapFeatures(view) : null),
    [view],
  );
  const focusNode = useMemo(
    () => (graph && focusId ? (graph.nodes.find((n) => n.id === focusId) ?? null) : null),
    [graph, focusId],
  );
  const focusHidden = Boolean(
    focusNode && !view && scrubMs != null && focusNode.at != null && focusNode.at > viewAt,
  );

  const stops = useMemo(
    () => selectShowreelStops({ now: nowMs, convergence: convergenceTargets, breaking, events }),
    [nowMs, convergenceTargets, breaking, events],
  );
  const stopIndex = stops.length > 0 ? showreelIndex % stops.length : 0;
  const currentStop = showreelOn && stops.length > 0 ? stops[stopIndex] ?? null : null;

  const showreelBlockedReason: ShowreelBlockedReason = ultraLite
    ? "lowSpec"
    : reducedMotion
      ? "reducedMotion"
      : null;

  const reticleCalm = ultraLite || reducedMotion;
  const reticleZoom = lockOnZoom(satelliteTiles);
  /** 쇼릴 정류장의 조준경 목표 */
  const stopReticleTarget = useMemo(
    () => (currentStop ? reticleTargetFromShowreelStop(currentStop, en, reticleZoom) : null),
    [currentStop, en, reticleZoom],
  );
  /** 포커스 노드에 「조준 보기」를 눌렀을 때 겨냥할 목표 — 좌표·등급이 없으면 null */
  const focusNodeLockOnTarget = useMemo(() => {
    if (!focusNode || showreelOn || focusNode.lat == null || focusNode.lng == null) return null;
    const certainty = reticleCertaintyForNodeKind(focusNode.kind);
    if (!certainty) return null;
    return makeReticleTarget({
      id: focusNode.id,
      lat: focusNode.lat,
      lng: focusNode.lng,
      label: en ? focusNode.labelEn || focusNode.label : focusNode.label,
      labelEn: focusNode.labelEn,
      source: focusNode.source ?? (en ? "Ontology" : "온톨로지"),
      certainty,
      zoom: reticleZoom,
    });
  }, [focusNode, showreelOn, en, reticleZoom]);
  const reticleTarget: ReticleTarget | null = showreelOn ? stopReticleTarget : lockOn;
  const reticleRef = useRef<{ lat: number; lng: number } | null>(null);
  reticleRef.current = reticleTarget ? { lat: reticleTarget.lat, lng: reticleTarget.lng } : null;
  const stopVideoPlayingRef = useRef(false);
  const reticleZoomLabel = reticleTarget
    ? `${satelliteTiles ? (en ? "SAT" : "위성") : en ? "MAP" : "지도"} z ${reticleZoom.toFixed(1)}`
    : "";

  const clearFocus = useCallback(() => {
    focusSourceRef.current = null;
    setFocusId(null);
  }, []);

  const flashNotice = useCallback((text: string) => {
    setNotice(text);
    if (typeof window !== "undefined") {
      if (noticeTimerRef.current != null) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => {
        setNotice(null);
        noticeTimerRef.current = null;
      }, 4000);
    }
  }, []);

  useEffect(
    () => () => {
      if (typeof window !== "undefined" && noticeTimerRef.current != null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    },
    [],
  );

  /* ── reduced-motion · 탭 숨김 ─────────────────────────────── */
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(Boolean(mq.matches));
    sync();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const onVisibility = () => {
      if (document.hidden) {
        setShowreelOn(false);
        setScrubPlaying(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  /* ── 쇼릴: 자동 정지 조건 · 12초 순회 · flyTo ──────────────── */
  useEffect(() => {
    if (!showreelOn) return;
    if (ultraLite || reducedMotion) {
      setShowreelOn(false);
    }
  }, [showreelOn, ultraLite, reducedMotion]);

  useEffect(() => {
    if (!showreelOn || stops.length === 0) return undefined;
    const timer = window.setInterval(() => {
      // 공식 영상이 재생 중이면 정류장을 넘기지 않는다 — 한 편을 다 볼 시간을 준다(dwell 연장)
      if (stopVideoPlayingRef.current) return;
      setShowreelIndex((i) => (i + 1) % stops.length);
    }, SHOWREEL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [showreelOn, stops.length]);

  // 정류장이 바뀌면 영상 재생 표시를 내린다
  useEffect(() => {
    stopVideoPlayingRef.current = false;
    setStopVideoPlaying(false);
  }, [stopIndex, showreelOn]);

  const onStopVideoPlay = useCallback(() => {
    stopVideoPlayingRef.current = true;
    setStopVideoPlaying(true);
  }, []);
  const onStopVideoPause = useCallback(() => {
    stopVideoPlayingRef.current = false;
    setStopVideoPlaying(false);
  }, []);

  // 정류장이 바뀔 때만 카메라를 옮긴다(데이터 폴링으로 stops 참조가 바뀌어도 같은 정류장이면 유지).
  // fly-out → 선회 → 내려꽂기 3단 비행. 정류장이 바뀌거나 꺼지면 남은 단계를 즉시 버린다.
  useEffect(() => {
    if (!showreelOn || !currentStop || ultraLite || reducedMotion) {
      if (flightRef.current) {
        flightRef.current.handle.cancel();
        flightRef.current = null;
      }
      return;
    }
    const key = `${stopIndex}:${currentStop.id}`;
    if (flightRef.current?.key === key) return;
    if (flightRef.current) {
      flightRef.current.handle.cancel();
      flightRef.current = null;
    }
    const globe = globeRef.current;
    const plan = buildFlightPlanFromGlobe(globe, currentStop.lat, currentStop.lng, satelliteTiles, false);
    if (!globe || !plan || plan.phases.length === 0) return;
    const handle = runShowreelFlight(plan, {
      pointOfView: (pov, ms) => globe.pointOfView(pov, ms),
      onPhase: (status) => setReticlePhase(status === "dive" || status === "done" ? "locked" : "locking"),
    });
    flightRef.current = { key, handle };
  }, [showreelOn, currentStop, stopIndex, ultraLite, reducedMotion, satelliteTiles, globeRef]);

  // 언마운트할 때 남은 비행 단계를 버린다
  useEffect(
    () => () => {
      flightRef.current?.handle.cancel();
      flightRef.current = null;
    },
    [],
  );

  // 정류장의 온톨로지 노드에 포커스(데이터가 늦게 와도 맞춘다)
  useEffect(() => {
    if (!showreelOn || !currentStop || !graph) return;
    let target: OntologyNode | null = graph.nodes.find((n) => n.id === currentStop.nodeId) ?? null;
    if (!target) {
      let bestKm = Number.POSITIVE_INFINITY;
      for (const n of graph.nodes) {
        if (n.lat == null || n.lng == null) continue;
        const km = haversineRoughKm(n.lat, n.lng, currentStop.lat, currentStop.lng);
        if (km <= 1.5 && km < bestKm) {
          bestKm = km;
          target = n;
        }
      }
    }
    if (target) {
      focusSourceRef.current = "showreel";
      setFocusId(target.id);
    } else {
      focusSourceRef.current = "showreel";
      setFocusId(null);
    }
  }, [showreelOn, currentStop, graph]);

  // 쇼릴 중 유저 입력(마우스·휠·키보드·터치) → 즉시 종료. 쇼릴 토글 단추·쇼릴 카드(영상 조작)는 예외
  useEffect(() => {
    if (!showreelOn) return undefined;
    const stop = (ev: Event) => {
      const target = ev.target as Element | null;
      if (
        target &&
        typeof target.closest === "function" &&
        target.closest("[data-showreel-toggle],[data-showreel-keep]")
      ) {
        return;
      }
      setShowreelOn(false);
    };
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("wheel", stop, { capture: true, passive: true });
    window.addEventListener("keydown", stop, true);
    window.addEventListener("touchstart", stop, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("wheel", stop, true);
      window.removeEventListener("keydown", stop, true);
      window.removeEventListener("touchstart", stop, true);
    };
  }, [showreelOn]);

  /* ── 「조준 보기」 직접 조준 — 같은 3단 비행 + 조준경, 입력이 오면 즉시 물러난다 ── */
  useEffect(() => {
    if (!lockOn) return undefined;
    const globe = globeRef.current;
    if (!globe) {
      setLockOn(null);
      return undefined;
    }
    const plan = buildFlightPlanFromGlobe(globe, lockOn.lat, lockOn.lng, satelliteTiles, reducedMotion);
    if (!plan || plan.phases.length === 0) {
      setLockOn(null);
      return undefined;
    }
    setReticlePhase(reducedMotion ? "locked" : "locking");
    const handle = runShowreelFlight(plan, {
      pointOfView: (pov, ms) => globe.pointOfView(pov, ms),
      onPhase: (status) => setReticlePhase(status === "dive" || status === "done" || status === "instant" ? "locked" : "locking"),
    });
    return () => handle.cancel();
  }, [lockOn, satelliteTiles, reducedMotion, globeRef]);

  // 조준 중 유저 입력(팬·줌·클릭·키) → 남은 비행과 조준경을 바로 거둔다. 조준 단추 자체는 예외
  useEffect(() => {
    if (!lockOn) return undefined;
    const yieldToUser = (ev: Event) => {
      const target = ev.target as Element | null;
      if (target && typeof target.closest === "function" && target.closest("[data-recon-lockon-trigger]")) {
        return;
      }
      setLockOn(null);
    };
    window.addEventListener("pointerdown", yieldToUser, true);
    window.addEventListener("wheel", yieldToUser, { capture: true, passive: true });
    window.addEventListener("keydown", yieldToUser, true);
    window.addEventListener("touchstart", yieldToUser, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", yieldToUser, true);
      window.removeEventListener("wheel", yieldToUser, true);
      window.removeEventListener("keydown", yieldToUser, true);
      window.removeEventListener("touchstart", yieldToUser, true);
    };
  }, [lockOn]);

  /* ── 타임라인 재생 ─────────────────────────────────────────── */
  useEffect(() => {
    if (!scrubPlaying) return undefined;
    const timer = window.setInterval(() => {
      const run = scrubRunRef.current;
      if (!run) return;
      const nowWall = typeof performance !== "undefined" ? performance.now() : Date.now();
      const p = Math.min(1, (nowWall - run.wall) / SCRUB_PLAY_MS);
      if (p >= 1) {
        setScrubMs(null);
        setScrubPlaying(false);
        scrubRunRef.current = null;
        return;
      }
      setScrubMs(run.at + (run.end - run.at) * p);
    }, 120);
    return () => window.clearInterval(timer);
  }, [scrubPlaying]);

  /* ── 속보·사건 선택 → 온톨로지 포커스 자동 연동 ────────────── */
  useEffect(() => {
    if (!enabled || !hasGraph) return;
    const g = graphRef.current;
    if (!g) return;
    if (deskOpenId == null) {
      if (focusSourceRef.current === "desk") {
        focusSourceRef.current = null;
        setFocusId(null);
      }
      return;
    }
    const node = findNodeByIdentity(g, deskOpenId, ["breaking", "event"]);
    if (node) {
      focusSourceRef.current = "desk";
      setFocusId(node.id);
    }
  }, [deskOpenId, enabled, hasGraph]);

  useEffect(() => {
    if (!enabled || !hasGraph) return;
    const g = graphRef.current;
    if (!g) return;
    if (selectedNodeId == null) {
      if (focusSourceRef.current === "selected") {
        focusSourceRef.current = null;
        setFocusId(null);
      }
      return;
    }
    const node = findNodeByIdentity(g, selectedNodeId, ["event", "infra", "cable", "market", "convergence"]);
    if (node) {
      focusSourceRef.current = "selected";
      setFocusId(node.id);
    }
  }, [selectedNodeId, enabled, hasGraph]);

  /* ── Esc → 즉시 해제 ──────────────────────────────────────── */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (focusIdRef.current == null) return;
      event.preventDefault();
      focusSourceRef.current = null;
      setFocusId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ── 지도 레이어(GeoJSON) ─────────────────────────────────── */
  useEffect(() => {
    const data: LayerData = mapFeatures
      ? { nodes: mapFeatures.nodes, edges: mapFeatures.edges, focus: mapFeatures.focus }
      : { nodes: EMPTY_FC, edges: EMPTY_FC, focus: EMPTY_FC };
    latestDataRef.current = data;
    if (!active) return;
    applyOntologyData(getOntologyMap(globeRef), data);
  }, [mapFeatures, active, enabled, globeRef]);

  useEffect(() => {
    if (!active) return undefined;
    const map = getOntologyMap(globeRef);
    if (!map) return undefined;
    const onStyle = () => {
      applyOntologyData(map, latestDataRef.current);
    };
    try {
      map.on("styledata", onStyle);
    } catch {
      return undefined;
    }
    // 지도가 막 준비됐을 때 이미 포커스가 있으면 한 번 깔아 둔다
    if (latestDataRef.current.edges !== EMPTY_FC) onStyle();
    return () => {
      try {
        map.off("styledata", onStyle);
      } catch {
        /* ignore */
      }
    };
  }, [active, enabled, globeRef]);

  /* ── 지도 클릭 → 가장 가까운 실제 노드 포커스(≈26px) ───────── */
  useEffect(() => {
    if (!active || !enabled) return undefined;
    const map = getOntologyMap(globeRef);
    if (!map) return undefined;
    const onClick = (ev: unknown) => {
      const e = ev as { point?: { x?: number; y?: number } } | null;
      if (!e?.point || typeof e.point.x !== "number" || typeof e.point.y !== "number") return;
      const g = graphRef.current;
      if (!g) return;
      const at = viewAtRef.current;
      let best: { id: string; d: number } | null = null;
      for (const node of g.nodes) {
        if (node.lat == null || node.lng == null) continue;
        if (node.at != null && node.at > at) continue;
        let p: { x: number; y: number };
        try {
          p = map.project([node.lng, node.lat]);
        } catch {
          continue;
        }
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        const d = Math.hypot(p.x - (e.point.x as number), p.y - (e.point.y as number));
        if (d <= 26 && (!best || d < best.d)) best = { id: node.id, d };
      }
      if (best) {
        focusSourceRef.current = "click";
        setFocusId(best.id);
      } else if (focusIdRef.current != null) {
        focusSourceRef.current = null;
        setFocusId(null);
      }
    };
    try {
      map.on("click", onClick);
    } catch {
      return undefined;
    }
    return () => {
      try {
        map.off("click", onClick);
      } catch {
        /* ignore */
      }
    };
  }, [active, enabled, hasGraph, globeRef]);

  /* ── 디밍 중심·근거 라벨·카드 자리 — 지도 move 때만 rAF로 계산 ── */
  useEffect(() => {
    if (!active) return undefined;
    if (!view && !focusNode && !showreelOn) return undefined;
    let stopped = false;
    let raf = 0;

    const apply = () => {
      if (stopped) return;
      const root = dimRef.current;
      const card = cardRef.current;
      const methods = globeRef.current;
      let map: OntologyMap | null = null;
      let rect: { left: number; top: number } | null = null;
      try {
        map = getOntologyMap(globeRef);
        const canvas = methods?.renderer?.()?.domElement ?? null;
        if (canvas) rect = canvas.getBoundingClientRect();
      } catch {
        map = null;
      }
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      const project = (lat: number, lng: number): { x: number; y: number } | null => {
        if (!map || !rect) return null;
        try {
          const p = map.project([lng, lat]);
          if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            return { x: rect.left + p.x, y: rect.top + p.y };
          }
        } catch {
          /* ignore */
        }
        return null;
      };

      let fx = vw / 2;
      let fy = vh / 2;
      let focusOn = false;
      if (view && view.focus.lat != null && view.focus.lng != null) {
        const p = project(view.focus.lat, view.focus.lng);
        if (p) {
          fx = p.x;
          fy = p.y;
          focusOn = p.x >= -40 && p.y >= -40 && p.x <= vw + 40 && p.y <= vh + 40;
        }
      }
      if (root) {
        root.style.setProperty("--ont-x", `${Math.round(fx)}px`);
        root.style.setProperty("--ont-y", `${Math.round(fy)}px`);
        root.dataset.ontVisible = focusOn ? "1" : "0";
        root.dataset.ontMapVisible = map && rect ? "1" : "0";
        // 조준경은 목표 자체(정류장·조준한 노드 좌표)를 따라간다 — 비행 중에도 화면 좌표를 갱신한다
        const rt = reticleRef.current;
        if (rt) {
          const rp = project(rt.lat, rt.lng);
          if (rp) {
            root.style.setProperty("--ret-x", `${Math.round(rp.x)}px`);
            root.style.setProperty("--ret-y", `${Math.round(rp.y)}px`);
          }
        }
        const labelEls = root.querySelectorAll<HTMLElement>("[data-ont-label]");
        labelEls.forEach((el) => {
          const lat = Number(el.dataset.ontLat);
          const lng = Number(el.dataset.ontLng);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            el.style.display = "none";
            return;
          }
          const p = project(lat, lng);
          if (!p || p.x < -30 || p.y < -30 || p.x > vw + 30 || p.y > vh + 30) {
            el.style.display = "none";
            return;
          }
          el.style.display = "";
          el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -50%)`;
        });
      }
      if (card) {
        const w = card.offsetWidth || 344;
        const h = card.offsetHeight || 220;
        const obstacles = collectFloatingObstacles(card).map((box) => ({
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
        }));
        const anchorX = focusOn || view ? fx : vw * 0.35;
        const anchorY = focusOn || view ? fy : vh * 0.35;
        const next = placeCursorTooltip({
          x: anchorX,
          y: anchorY,
          width: w,
          height: h,
          viewport: { width: vw, height: vh },
          obstacles,
          offset: 18,
          padding: 10,
        });
        card.style.left = `${Math.round(next.left)}px`;
        card.style.top = `${Math.round(next.top)}px`;
        card.style.display = "";
      }
    };

    const schedule = () => {
      if (stopped || raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        apply();
      });
    };

    schedule();
    let map: OntologyMap | null = null;
    try {
      map = getOntologyMap(globeRef);
      map?.on("move", schedule);
      map?.on("resize", schedule);
    } catch {
      map = null;
    }
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      stopped = true;
      if (raf) window.cancelAnimationFrame(raf);
      try {
        map?.off("move", schedule);
        map?.off("resize", schedule);
      } catch {
        /* ignore */
      }
      window.removeEventListener("resize", schedule);
    };
  }, [active, view, focusNode, showreelOn, currentStop, reticleTarget?.id, globeRef]);

  /* ── 핸들러 ───────────────────────────────────────────────── */
  const onToggleEnabled = useCallback(() => {
    if (enabled) {
      setEnabled(false);
      setShowreelOn(false);
      setScrubPlaying(false);
      setLockOn(null);
      focusSourceRef.current = null;
      setFocusId(null);
    } else {
      setEnabled(true);
    }
  }, [enabled]);

  const onToggleShowreel = useCallback(() => {
    if (showreelOn) {
      setShowreelOn(false);
      return;
    }
    if (showreelBlockedReason != null || !active) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (stops.length === 0) {
      flashNotice(en ? "No live event to feature right now" : "쇼릴에 담을 실시간 사건이 없습니다");
      return;
    }
    setLockOn(null);
    setEnabled(true);
    setScrubMs(null);
    setScrubPlaying(false);
    setShowreelIndex(0);
    setShowreelOn(true);
  }, [showreelOn, showreelBlockedReason, active, stops.length, en, flashNotice]);

  const onCloseFocus = useCallback(() => {
    if (showreelOn) setShowreelOn(false);
    setLockOn(null);
    clearFocus();
  }, [showreelOn, clearFocus]);

  const onSelectRelated = useCallback((nodeId: string) => {
    focusSourceRef.current = "related";
    setLockOn(null);
    setFocusId(nodeId);
  }, []);

  /** 「조준 보기」 — 포커스 노드 좌표로 3단 비행을 돌리고 조준경을 띄운다 */
  const onLockOnFocus = useCallback(() => {
    if (!focusNodeLockOnTarget) return;
    if (showreelOn) setShowreelOn(false);
    setReticlePhase("locking");
    // 같은 노드를 다시 눌러도 새 비행으로 다시 날아가게 새 객체로 넣는다
    setLockOn({ ...focusNodeLockOnTarget });
  }, [focusNodeLockOnTarget, showreelOn]);

  const scrubHours =
    scrubMs == null ? ONTOLOGY_SCRUB_DAYS * 24 : Math.max(0, Math.min(ONTOLOGY_SCRUB_DAYS * 24, ((viewAt - minMs) / Math.max(1, nowMs - minMs)) * ONTOLOGY_SCRUB_DAYS * 24));
  const scrubLabel = scrubMs == null ? (en ? "LIVE" : "실시간") : formatShowreelKst(viewAt);

  const onScrubChange = useCallback(
    (hours: number) => {
      if (showreelOn) setShowreelOn(false);
      setScrubPlaying(false);
      scrubRunRef.current = null;
      const maxHours = ONTOLOGY_SCRUB_DAYS * 24;
      if (!Number.isFinite(hours) || hours >= maxHours) {
        setScrubMs(null);
        return;
      }
      const clamped = Math.max(0, hours);
      setScrubMs(minMs + (clamped / maxHours) * (nowMs - minMs));
    },
    [showreelOn, minMs, nowMs],
  );

  const onToggleScrubPlay = useCallback(() => {
    if (scrubPlaying) {
      setScrubPlaying(false);
      return;
    }
    if (showreelOn) setShowreelOn(false);
    if (!enabled) return;
    const startAt = scrubMs == null || scrubMs >= nowMs - 1000 ? minMs : scrubMs;
    scrubRunRef.current = {
      at: startAt,
      wall: typeof performance !== "undefined" ? performance.now() : Date.now(),
      end: nowMs,
    };
    setScrubMs(startAt);
    setScrubPlaying(true);
  }, [scrubPlaying, showreelOn, enabled, scrubMs, nowMs, minMs]);

  if (isPhoneUi || !active) return null;

  return (
    <OntologyLinkOverlayView
      en={en}
      isCompactUi={isCompactUi}
      enabled={enabled}
      showreelOn={showreelOn}
      showreelBlockedReason={showreelBlockedReason}
      stopsCount={stops.length}
      stopIndex={stopIndex}
      stop={currentStop}
      scrubHours={scrubHours}
      scrubLabel={scrubLabel}
      scrubPlaying={scrubPlaying}
      notice={notice}
      focusNode={focusNode}
      focusHidden={focusHidden}
      view={view}
      labels={mapFeatures?.labels ?? EMPTY_LABELS}
      dimLayerRef={dimRef}
      cardRef={cardRef}
      onToggleEnabled={onToggleEnabled}
      onToggleShowreel={onToggleShowreel}
      onCloseFocus={onCloseFocus}
      onScrubChange={onScrubChange}
      onToggleScrubPlay={onToggleScrubPlay}
      onSelectRelated={onSelectRelated}
      reticleTarget={reticleTarget}
      reticleState={reticlePhase}
      reticleCalm={reticleCalm}
      reticleZoomLabel={reticleZoomLabel}
      stopVideoPlaying={stopVideoPlaying}
      canLockOnFocus={Boolean(focusNodeLockOnTarget) && !showreelOn}
      onLockOnFocus={onLockOnFocus}
      onStopVideoPlay={onStopVideoPlay}
      onStopVideoPause={onStopVideoPause}
    />
  );
}
