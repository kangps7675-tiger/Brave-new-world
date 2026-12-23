"use client";

import { useMemo } from "react";
import type { AisVessel, MilitaryAircraft, UsCarrier } from "@/data/geoTypes";
import { chokeGlowRingSeed } from "@/data/logisticsRiskPoints";
import { pickFairByCell, pickFairVesselsByCell } from "@/lib/aisGlobalSample";
import { mergeCarriersWithAisPositions } from "@/lib/aisCarrierMatch";
import { hidesAisSubmarineOnGlobe } from "@/lib/aisVesselClass";
import { isDeepInlandPoint } from "@/lib/maritimeAlertCoords";
import type { GlobeLodTier } from "@/lib/globeLod";
import { isHtmlStaticKind } from "@/lib/infraStaticMarkers";
import {
  liveAirTrafficDisplayMax,
  liveAisDisplayMax,
  liveMilDisplayMax,
} from "@/lib/liveRenderGuard";
import { pickFairByKind } from "@/lib/staticGlobe";
import {
  carrierLabelOffsets,
  filterVisibleCarriers,
  isOperationalCarrier,
} from "@/lib/usCarrierMarkers";
import {
  FOREIGN_CARRIERS_SEED,
  filterVisibleForeignCarriers,
  type ForeignCarrier,
} from "@/data/foreignCarriers";
import { VIEWPORT_RADIUS_BY_TIER, pickInViewOrNearest } from "@/lib/viewportCull";
import { useIncidentVessels } from "@/components/globe/hooks/useIncidentVessels";
import type {
  AisGlobePoint,
  MilGlobePoint,
  PulseRingPoint,
  StaticGlobePoint,
  UsCarrierHtmlMarker,
  ViewState,
} from "@/components/globe/types";
import { INFRA_HTML_MARKER_CAP } from "@/components/globe/constants";

export type UseLiveOverlayMarkersOptions = {
  staticGlobePoints: StaticGlobePoint[];
  showLogisticsRisk: boolean;
  /** id → CSS color for choke glow rings (stress palette) */
  chokeGlowColorById?: Record<string, string>;
  usCarriers: UsCarrier[];
  /** 외국 항모·키로프급 — 없으면 정적 시드. 있으면 D1 오버라이드가 병합된 목록 */
  foreignCarriers?: readonly ForeignCarrier[];
  aisVessels: AisVessel[];
  disguisedVessels: AisVessel[];
  isEconomyViewer: boolean;
  /** 항적 모드 — AIS 군·민 모두 */
  isLiveViewer?: boolean;
  showUsCarriers: boolean;
  /** GPSJam 솔로 — 작전중 항모 잔여 표시까지 완전 숨김 */
  showGpsInterference?: boolean;
  showMilitaryActivity: boolean;
  showAirTraffic: boolean;
  showAis: boolean;
  /** AIS 세부 필터 — 군함 / 상선·민간 (기본 둘 다 켜짐) */
  showAisMilitary?: boolean;
  showAisCommercial?: boolean;
  showDisguisedVessels: boolean;
  milAircraft: MilitaryAircraft[];
  civAircraft: MilitaryAircraft[];
  globeLodTier: GlobeLodTier;
  layerViewState: ViewState;
  /** Ultra-Lite — HTML 마커 상한을 추가로 낮춘다 (liveRenderGuard.applyUltraLite) */
  ultraLite?: boolean;
};

const AIS_WORLD_RADIUS_DEG = 400; // 뷰포트 컷 해제 — 선박은 symbol 레이어라 LOD 상한까지 전 지구를 그린다

/**
 * 지구본 AIS 표시 후보 — 항모 AIS 병합분과 일반/국적 미상 AIS 잠수함을 뺀다.
 * 미·중·러 3대 핵잠은 공개 확인 72h NuclearSubLayer만 그린다.
 */
export function filterGlobeAisVessels(
  aisVessels: readonly AisVessel[],
  carrierMatchedMmsi: ReadonlySet<string>,
): AisVessel[] {
  return aisVessels.filter(
    (vessel) => !carrierMatchedMmsi.has(vessel.mmsi) && !hidesAisSubmarineOnGlobe(vessel),
  );
}

export function useLiveOverlayMarkers(opts: UseLiveOverlayMarkersOptions) {
  const {
    staticGlobePoints,
    showLogisticsRisk,
    usCarriers,
    foreignCarriers = FOREIGN_CARRIERS_SEED,
    aisVessels,
    disguisedVessels,
    isEconomyViewer,
    showUsCarriers,
    showGpsInterference = false,
    chokeGlowColorById,
    showAis,
    showAisMilitary = true,
    showAisCommercial = true,
    showDisguisedVessels,
    showMilitaryActivity,
    showAirTraffic,
    milAircraft,
    civAircraft,
    globeLodTier,
    layerViewState,
    ultraLite,
  } = opts;
  // AIS·ADS-B는 지정학 지도(MapLibre)에서만 그린다. 세슘(위성)은 지도 레이어를 그리지 않는다.

  /** 인프라 HTML 실루엣 마커 (공항·항구·DC·핵·초크 등) — DOM 비용 때문에 강하게 캡 */
  const airportPortHtmlMarkers = useMemo<StaticGlobePoint[]>(() => {
    const html = staticGlobePoints.filter((point) => isHtmlStaticKind(point.kind));
    if (html.length <= INFRA_HTML_MARKER_CAP) return html;
    // 자원·에너지 마커가 공항·항구 뒤에 밀려 전부 잘리지 않도록 우선 확보
    const priorityKinds = new Set([
      "resource",
      "lng-terminal",
      "nuclear-site",
      "chokepoint",
      "logistics-hub",
      "critical-node",
    ]);
    const priority = html.filter((p) => priorityKinds.has(p.kind));
    const rest = html.filter((p) => !priorityKinds.has(p.kind));
    const priorityBudget = Math.min(
      priority.length,
      Math.max(36, Math.floor(INFRA_HTML_MARKER_CAP * 0.55)),
    );
    // kind별 라운드로빈 — 한 kind(예: 공항)가 예산을 독식해 다른 ON 레이어가
    // 안 보이던 문제 방지 (radius 0 = 뷰포트 필터는 상류에서 이미 적용됨)
    const centerView = { lat: 0, lng: 0 };
    const pickedPriority = pickFairByKind(priority, centerView, 0, priorityBudget);
    const restBudget = Math.max(0, INFRA_HTML_MARKER_CAP - pickedPriority.length);
    return [...pickedPriority, ...pickFairByKind(rest, centerView, 0, restBudget)];
  }, [staticGlobePoints]);

  const chokeGlowRings = useMemo<PulseRingPoint[]>(() => {
    if (!showLogisticsRisk) return [];
    return chokeGlowRingSeed(undefined, (id) => chokeGlowColorById?.[id]).map((p) => ({
      pulseKind: "choke-glow" as const,
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      glow: p.glow,
      radiusScale: p.radiusScale,
      markerId: `choke-glow-${p.id}`,
      ...(p.color ? { color: p.color } : {}),
    }));
  }, [showLogisticsRisk, chokeGlowColorById]);

  const carrierAisMerge = useMemo(
    () => mergeCarriersWithAisPositions(usCarriers, aisVessels),
    [aisVessels, usCarriers],
  );

  const visibleUsCarriers = useMemo(
    () =>
      isEconomyViewer || showGpsInterference
        ? []
        : filterVisibleCarriers(carrierAisMerge.carriers, showUsCarriers),
    [carrierAisMerge.carriers, isEconomyViewer, showGpsInterference, showUsCarriers],
  );

  /*
   * 주요국 항모·러시아 키로프급 기함 — 시드가 기본값이고, `/api/us-carriers`가 D1 오버라이드를
   * 병합해 내려 주면 그 목록을 쓴다. AIS 매칭(`carrierAisMerge`)은 미 항모에만 걸고,
   * 여기 좌표는 공개 발표·모항 기준 그대로 둔다.
   */
  const visibleForeignCarriers = useMemo(
    () =>
      isEconomyViewer || showGpsInterference
        ? []
        : filterVisibleForeignCarriers(foreignCarriers, showUsCarriers),
    [foreignCarriers, isEconomyViewer, showGpsInterference, showUsCarriers],
  );

  const markerCarriers = useMemo<UsCarrier[]>(
    () => [...visibleUsCarriers, ...visibleForeignCarriers],
    [visibleUsCarriers, visibleForeignCarriers],
  );

  const deployedCarrierCount = useMemo(
    () => usCarriers.filter(isOperationalCarrier).length,
    [usCarriers],
  );

  const usCarrierLabelOffsets = useMemo(
    () => carrierLabelOffsets(markerCarriers),
    [markerCarriers],
  );

  const usCarrierHtmlMarkers = useMemo<UsCarrierHtmlMarker[]>(
    () =>
      markerCarriers.map((carrier) => ({
        ...carrier,
        markerId: `carrier-html-${carrier.id}`,
        displayKind: "us-carrier-html" as const,
      })),
    [markerCarriers],
  );

  // ADS-B(군용) — 지정학 지도 심볼 레이어. LOD 티어 상한(최대 1,200대) 안에서 화면 안(없으면 가까운 순)으로 추린다.
  const milDisplayPoints = useMemo<MilGlobePoint[]>(
    () =>
      showMilitaryActivity
        ? pickInViewOrNearest(
            milAircraft,
            layerViewState,
            VIEWPORT_RADIUS_BY_TIER[globeLodTier] + 4,
            liveMilDisplayMax(globeLodTier, ultraLite),
          ).map((aircraft) => ({
            ...aircraft,
            markerId: `mil-${aircraft.hex || aircraft.id}`,
            displayKind: "mil" as const,
          }))
        : [],
    [globeLodTier, layerViewState, milAircraft, showMilitaryActivity, ultraLite],
  );

  /*
   * milHtmlMarkers / civHtmlMarkers 는 제거됨.
   * 항공기는 DOM Marker가 아니라 symbol 레이어로 그린다 (milAircraftSymbols.ts) —
   * GlobeDashboard가 milDisplayPoints/civDisplayPoints 를 직접 받아
   * buildAircraftSymbolModel 에 넘긴다. 사본을 만들 이유가 없어졌다.
   */

  // ADS-B(민간) — 지정학 지도 심볼 레이어.
  // 전역뷰는 한 대륙 공항에 몰리지 않게 위경도 셀 균등 표본, 확대하면 화면 안(없으면 가까운 순).
  const civDisplayPoints = useMemo<MilitaryAircraft[]>(() => {
    if (!showAirTraffic) return [];
    const displayMax = liveAirTrafficDisplayMax(globeLodTier, ultraLite);
    if (globeLodTier === "global") return pickFairByCell(civAircraft, displayMax);
    return pickInViewOrNearest(
      civAircraft,
      layerViewState,
      VIEWPORT_RADIUS_BY_TIER[globeLodTier] + 4,
      displayMax,
    );
  }, [civAircraft, globeLodTier, layerViewState, showAirTraffic, ultraLite]);

  // AIS — 지정학 지도(MapLibre) 전용. 모드는 하나라 군함·상선을 모두 보이고,
  // 군/민 세부 토글(showAisMilitary/showAisCommercial)로만 거른다. 바닷길 보기도 같은 경로.
  const incidentVessels = useIncidentVessels(showAis);
  const aisDisplayPoints = useMemo<AisGlobePoint[]>(() => {
    // 군·민 세부 토글이 둘 다 꺼진 저장값은 의도된 상태가 아니다 — 전부 걸러 빈 화면이 되므로 둘 다 켠 것으로 본다
    const subBothOff = !showAisMilitary && !showAisCommercial;
    const displayMax = liveAisDisplayMax(globeLodTier, ultraLite);
    const liveFiltered = filterGlobeAisVessels(aisVessels, carrierAisMerge.matchedMmsi).filter(
      (vessel) =>
        subBothOff || (vessel.category === "military" ? showAisMilitary : showAisCommercial),
    );
    // 전역뷰는 유럽·동아시아 같은 빽빽한 해역이 400자리를 다 먹지 않게 위경도 셀 균등 표본으로 고른다.
    // 확대(대륙·지역·근접)에서는 카메라 화면 안 우선 → 가까운 순을 그대로 쓴다.
    const live = showAis
      ? globeLodTier === "global"
        ? pickFairVesselsByCell(liveFiltered, displayMax)
        : pickInViewOrNearest(liveFiltered, layerViewState, AIS_WORLD_RADIUS_DEG, displayMax)
      : [];
    const disguised = showDisguisedVessels
      ? pickInViewOrNearest(
          disguisedVessels,
          layerViewState,
          VIEWPORT_RADIUS_BY_TIER[globeLodTier] + 12,
          liveAisDisplayMax(globeLodTier, ultraLite),
        )
      : [];
    // 사건에 걸린 배는 필터·개수 컷과 상관없이 항상 넣고(같은 MMSI 는 사건 쪽으로 교체) incident 표시를 단다
    const incidentMmsi = new Set(incidentVessels.map((v) => v.mmsi));
    const seen = new Set(live.map((v) => v.mmsi));
    const base = [...live, ...disguised.filter((v) => !seen.has(v.mmsi))].filter((v) => !incidentMmsi.has(v.mmsi));
    // 사건에 걸린 배라도 좌표가 명백히 내륙 깊숙이 있으면(원천 오타) 지도 핀으로 찍지 않는다
    const incidentSea = incidentVessels.filter(
      (v) => !isDeepInlandPoint(v.lat, v.lng) && !hidesAisSubmarineOnGlobe(v),
    );
    return [...base, ...(showAis ? incidentSea : [])].map((vessel) => ({
      ...vessel,
      markerId: vessel.disguised ? `disguised-${vessel.mmsi}` : `ais-${vessel.mmsi}`,
      displayKind: "ais" as const,
    }));
  }, [
    aisVessels,
    carrierAisMerge.matchedMmsi,
    disguisedVessels,
    globeLodTier,
    incidentVessels,
    layerViewState,
    showAis,
    showAisCommercial,
    showAisMilitary,
    showDisguisedVessels,
    ultraLite,
  ]);

  /*
   * aisHtmlMarkers 는 제거됨 (항공기와 동일 이유).
   * 선박도 이제 DOM Marker가 아니라 symbol 레이어로 그린다 (aisVesselSymbols.ts) —
   * MapGlobeView가 aisDisplayPoints를 직접 받아 buildAisSymbolModel에 넘긴다.
   */

  return {
    airportPortHtmlMarkers,
    chokeGlowRings,
    carrierAisMerge,
    visibleUsCarriers,
    deployedCarrierCount,
    usCarrierLabelOffsets,
    usCarrierHtmlMarkers,
    milDisplayPoints,
    civDisplayPoints,
    aisDisplayPoints,
  };
}
