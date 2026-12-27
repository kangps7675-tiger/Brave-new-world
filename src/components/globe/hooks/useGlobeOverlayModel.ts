"use client";

import { useDepsProbe } from "@/lib/useDepsProbe";
import { useMemo } from "react";
import type { ScoredEvent } from "@/data/eventTiers";
import type { TransportPath } from "@/data/geoTypes";
import { deconflictTheaterHtmlOverlays } from "@/lib/htmlOverlayDeconflict";
import { stripCorridorOverlayPaths } from "@/lib/corridorOverlayPolicy";
import type { GlobePoint, HtmlOverlayMarker } from "@/components/globe/types";

export type UseGlobeOverlayModelOptions = {
  /** globePoints inputs */
  gdeltTierPins: ScoredEvent[];
  scoredCyberEvents: ScoredEvent[];
  scoredElectionEvents: ScoredEvent[];
  showCyberIncidents: boolean;
  showElectionEvents: boolean;

  /** rawGlobePaths inputs — already-computed per-feature path arrays */
  visibleDisputeBoundaries: TransportPath[];
  visibleLsibBoundary: TransportPath[];
  disputeZonePaths: TransportPath[];
  frictionWarZonePaths: TransportPath[];
  eastAsiaAdizPaths: TransportPath[];
  plaIncursionHeatPaths: TransportPath[];
  axisNetworkPaths: TransportPath[];
  briTradePaths: TransportPath[];
  gtaTradePaths: TransportPath[];
  strategicCorridorPaths: TransportPath[];
  alliedLogisticsCorridorPaths: TransportPath[];
  sanctionsEvasionCorridorPaths: TransportPath[];
  usDfcSupplyPaths: TransportPath[];
  crinkInfraPaths: TransportPath[];
  visibleShipping: TransportPath[];
  maritimeRoutePaths: TransportPath[];
  visibleCables: TransportPath[];
  visibleOilPipelines: TransportPath[];
  visibleGasPipelines: TransportPath[];
  visibleSubseaPipelines: TransportPath[];
  railPaths: TransportPath[];
  armsEmbargoFramePaths: TransportPath[];
  ukmtoHatchPaths: TransportPath[];
  navareaHatchPaths: TransportPath[];
  /** 군사훈련·실사격 통제구역 (앰버 빗금) */
  militaryZonePaths: TransportPath[];
  /** 미사일·발사체 낙하/탄착 위험구역 (빨간 점선 경계 + 앰버 빗금) */
  launchHazardPaths: TransportPath[];
  exerciseHatchPaths: TransportPath[];
  shipMoveTrailPaths: TransportPath[];
  gevTrackPath: TransportPath | null;
  strategicSupportPaths: TransportPath[];

  /** htmlOverlayMarkers inputs — already-computed per-feature HTML marker arrays */
  airportPortHtmlMarkers: HtmlOverlayMarker[];
  situationCalloutMarkers: HtmlOverlayMarker[];
  visibleCasualtySkullMarkers: HtmlOverlayMarker[];
  nuclearStockpileMarkers: HtmlOverlayMarker[];
  ukraineSettlementHtmlMarkers: HtmlOverlayMarker[];
  usCarrierHtmlMarkers: HtmlOverlayMarker[];
  gdeltTagHtmlMarkers: HtmlOverlayMarker[];
  newsStreamNeonMarkers: HtmlOverlayMarker[];
  newsInsightCalloutMarkers: HtmlOverlayMarker[];
  telegramNeonMarkers: HtmlOverlayMarker[];
  neptunHtmlMarkers: HtmlOverlayMarker[];
  neptunImpactHtmlMarkers: HtmlOverlayMarker[];
  frictionPinMarkers: HtmlOverlayMarker[];
  frictionStageMarkers: HtmlOverlayMarker[];
  exerciseHtmlMarkers: HtmlOverlayMarker[];
  financialHubMarkers: HtmlOverlayMarker[];
  reefWatchFeatureMarkers: HtmlOverlayMarker[];
  reefWatchTrafficMarkers: HtmlOverlayMarker[];
  shipMoveHtmlMarkers: HtmlOverlayMarker[];
  navalActivityMarkers: HtmlOverlayMarker[];
  landActivityMarkers: HtmlOverlayMarker[];
  chinaTheaterIncidentMarkers: HtmlOverlayMarker[];
  koreaMissileIncidentMarkers: HtmlOverlayMarker[];
  russiaStrikeIncidentMarkers: HtmlOverlayMarker[];
  europeDroneIncidentMarkers: HtmlOverlayMarker[];
  conflictEventMarkers: HtmlOverlayMarker[];
  firmsCrossCheckMarkers: HtmlOverlayMarker[];
  reconSatelliteMarkers: HtmlOverlayMarker[];
  strategicPostureMarkers: HtmlOverlayMarker[];
  strategicOverviewCalloutMarkers: HtmlOverlayMarker[];
  /** 에너지 시설 지진·열점 이상 — 이상이 잡힌 시설 좌표에만 선다(평시 빈 배열) */
  energyAnomalyMarkers: HtmlOverlayMarker[];
};

export type UseGlobeOverlayModelResult = {
  globePoints: GlobePoint[];
  rawGlobePaths: TransportPath[];
  htmlOverlayMarkers: HtmlOverlayMarker[];
};

/**
 * Extracted from GlobeDashboard.tsx (Stage 3 refactor): the "assembly" memos
 * that combine dozens of already-computed per-feature point/path/marker
 * arrays into the three top-level collections the globe/map renderer
 * consumes (`globePoints`, `rawGlobePaths`, `htmlOverlayMarkers`).
 *
 * NOTE — scope of this extraction: only the *combining* memos moved here.
 * Upstream per-feature memos remain in GlobeDashboard (or cluster hooks like
 * useLiveOverlayMarkers). Aircraft/AIS HTML markers are intentionally absent —
 * they render via MapLibre symbol layers.
 */
export function useGlobeOverlayModel(options: UseGlobeOverlayModelOptions): UseGlobeOverlayModelResult {
  const {
    gdeltTierPins,
    scoredCyberEvents,
    scoredElectionEvents,
    showCyberIncidents,
    showElectionEvents,

    visibleDisputeBoundaries,
    visibleLsibBoundary,
    disputeZonePaths,
    frictionWarZonePaths,
    eastAsiaAdizPaths,
    plaIncursionHeatPaths,
    axisNetworkPaths,
    briTradePaths,
    gtaTradePaths,
    strategicCorridorPaths,
    alliedLogisticsCorridorPaths,
    sanctionsEvasionCorridorPaths,
    usDfcSupplyPaths,
    crinkInfraPaths,
    visibleShipping,
    maritimeRoutePaths,
    visibleCables,
    visibleOilPipelines,
    visibleGasPipelines,
    visibleSubseaPipelines,
    railPaths,
    armsEmbargoFramePaths,
    ukmtoHatchPaths,
    navareaHatchPaths,
    militaryZonePaths,
    launchHazardPaths,
    exerciseHatchPaths,
    shipMoveTrailPaths,
    gevTrackPath,
    strategicSupportPaths,

    airportPortHtmlMarkers,
    situationCalloutMarkers,
    visibleCasualtySkullMarkers,
    nuclearStockpileMarkers,
    ukraineSettlementHtmlMarkers,
    usCarrierHtmlMarkers,
    gdeltTagHtmlMarkers,
    newsStreamNeonMarkers,
    newsInsightCalloutMarkers,
    telegramNeonMarkers,
    neptunHtmlMarkers,
    neptunImpactHtmlMarkers,
    frictionPinMarkers,
    frictionStageMarkers,
    exerciseHtmlMarkers,
    financialHubMarkers,
    reefWatchFeatureMarkers,
    reefWatchTrafficMarkers,
    shipMoveHtmlMarkers,
    navalActivityMarkers,
    landActivityMarkers,
    chinaTheaterIncidentMarkers,
    koreaMissileIncidentMarkers,
    russiaStrikeIncidentMarkers,
    europeDroneIncidentMarkers,
    conflictEventMarkers,
    firmsCrossCheckMarkers,
    reconSatelliteMarkers,
    strategicPostureMarkers,
    strategicOverviewCalloutMarkers,
    energyAnomalyMarkers,
  } = options;

  const globePoints = useMemo<GlobePoint[]>(() => {
    const core = gdeltTierPins.map((event) => ({
      ...event,
      markerId: `marker-${event.id}`,
      displayKind: "event" as const,
    }));

    const themed: GlobePoint[] = [];
    if (showCyberIncidents) {
      for (const event of scoredCyberEvents) {
        themed.push({
          ...event,
          markerId: `cyber-${event.id}`,
          displayKind: "event" as const,
        });
      }
    }
    if (showElectionEvents) {
      for (const event of scoredElectionEvents) {
        themed.push({
          ...event,
          markerId: `election-${event.id}`,
          displayKind: "event" as const,
        });
      }
    }

    return [...core, ...themed];
  }, [
    gdeltTierPins,
    scoredCyberEvents,
    scoredElectionEvents,
    showCyberIncidents,
    showElectionEvents,
  ]);

  const rawGlobePaths = useMemo<TransportPath[]>(
    // 전략 회랑 계열(점선 회랑·축 관계망·BRI·DFC 호)은 지도에 그리지 않는다 —
    // 데이터는 오른쪽 「회랑」 탭의 텍스트 목록(`CorridorTextPanel`)으로만 보여 준다.
    () => stripCorridorOverlayPaths([
      ...visibleDisputeBoundaries,
      ...visibleLsibBoundary,
      ...disputeZonePaths,
      ...frictionWarZonePaths,
      ...eastAsiaAdizPaths,
      ...plaIncursionHeatPaths,
      ...gtaTradePaths,
      ...crinkInfraPaths,
      ...visibleShipping,
      ...maritimeRoutePaths,
      ...visibleCables,
      ...visibleOilPipelines,
      ...visibleGasPipelines,
      ...visibleSubseaPipelines,
      ...railPaths,
      ...armsEmbargoFramePaths,
      ...ukmtoHatchPaths,
      ...navareaHatchPaths,
      ...militaryZonePaths,
      ...launchHazardPaths,
      ...exerciseHatchPaths,
      ...shipMoveTrailPaths,
      ...(gevTrackPath ? [gevTrackPath] : []),
      ...strategicSupportPaths,
    ]),
    [
      armsEmbargoFramePaths,
      axisNetworkPaths,
      briTradePaths,
      gtaTradePaths,
      strategicCorridorPaths,
      alliedLogisticsCorridorPaths,
      sanctionsEvasionCorridorPaths,
      usDfcSupplyPaths,
      crinkInfraPaths,
      disputeZonePaths,
      eastAsiaAdizPaths,
      plaIncursionHeatPaths,
      frictionWarZonePaths,
      railPaths,
      ukmtoHatchPaths,
      navareaHatchPaths,
      militaryZonePaths,
      launchHazardPaths,
      exerciseHatchPaths,
      shipMoveTrailPaths,
      gevTrackPath,
      strategicSupportPaths,
      visibleCables,
      visibleDisputeBoundaries,
      visibleLsibBoundary,
      visibleGasPipelines,
      visibleOilPipelines,
      visibleSubseaPipelines,
      visibleShipping,
      maritimeRoutePaths,
    ],
  );

  useDepsProbe("htmlOverlayMarkers", () => ({ airportPortHtmlMarkers, chinaTheaterIncidentMarkers, koreaMissileIncidentMarkers, russiaStrikeIncidentMarkers, europeDroneIncidentMarkers, conflictEventMarkers, firmsCrossCheckMarkers, reconSatelliteMarkers, visibleCasualtySkullMarkers, exerciseHtmlMarkers, financialHubMarkers, reefWatchFeatureMarkers, reefWatchTrafficMarkers, frictionPinMarkers, frictionStageMarkers, shipMoveHtmlMarkers, navalActivityMarkers, landActivityMarkers, gdeltTagHtmlMarkers, newsStreamNeonMarkers, newsInsightCalloutMarkers, telegramNeonMarkers, globePoints, neptunHtmlMarkers, neptunImpactHtmlMarkers, nuclearStockpileMarkers, situationCalloutMarkers, ukraineSettlementHtmlMarkers, usCarrierHtmlMarkers, strategicPostureMarkers, strategicOverviewCalloutMarkers, energyAnomalyMarkers }));

  const htmlOverlayMarkers = useMemo<HtmlOverlayMarker[]>(() => {
    // GDELT 위치 핀(globePoints·gdeltTagHtmlMarkers)과 군용기·민항기·선박(AIS)은 여기 없다 —
    // 모두 MapLibre symbol 레이어로 이전됐다(gdeltPinSymbols.ts · milAircraftSymbols.ts · aisVesselSymbols.ts).
    // 최대 164개의 GDELT 핀 DOM이 되살아나지 않게 다시 넣지 말 것.
    const markers: HtmlOverlayMarker[] = [
      ...airportPortHtmlMarkers,
      ...situationCalloutMarkers,
      ...visibleCasualtySkullMarkers,
      ...nuclearStockpileMarkers,
      ...ukraineSettlementHtmlMarkers,
      ...usCarrierHtmlMarkers,
      ...newsStreamNeonMarkers,
      ...newsInsightCalloutMarkers,
      ...telegramNeonMarkers,
      ...neptunHtmlMarkers,
      ...neptunImpactHtmlMarkers,
      ...frictionPinMarkers,
      ...frictionStageMarkers,
      ...exerciseHtmlMarkers,
      ...financialHubMarkers,
      ...reefWatchFeatureMarkers,
      ...reefWatchTrafficMarkers,
      ...shipMoveHtmlMarkers,
      ...navalActivityMarkers,
      ...landActivityMarkers,
      ...chinaTheaterIncidentMarkers,
      ...koreaMissileIncidentMarkers,
      ...russiaStrikeIncidentMarkers,
      ...europeDroneIncidentMarkers,
      ...conflictEventMarkers,
      ...firmsCrossCheckMarkers,
      ...reconSatelliteMarkers,
      ...strategicPostureMarkers,
      ...strategicOverviewCalloutMarkers,
      ...energyAnomalyMarkers,
    ];
    // MapLibre는 htmlAltitude 미지원 — 사망자·콜아웃·뉴스네온이 한 좌표에 묶이지 않게 분리
    // 좌표가 NaN/∞인 마커가 하나라도 <Marker>까지 가면 MapLibre setLngLat이 던져
    // ErrorBoundary(globe-boot)가 지구본 전체를 다시 띄운다 → 화면이 튄다. 여기서 걸러낸다.
    const valid = markers.filter((m) => {
      const lat = m.displayKind === "recon-sat-html" ? (m.orbitLat ?? m.lat) : m.lat;
      const lng = m.displayKind === "recon-sat-html" ? (m.orbitLng ?? m.lng) : m.lng;
      return Number.isFinite(lat) && Number.isFinite(lng);
    });
    return deconflictTheaterHtmlOverlays(valid);
  }, [
    airportPortHtmlMarkers,
    chinaTheaterIncidentMarkers,
    koreaMissileIncidentMarkers,
    russiaStrikeIncidentMarkers,
    europeDroneIncidentMarkers,
    conflictEventMarkers,
    firmsCrossCheckMarkers,
    reconSatelliteMarkers,
    visibleCasualtySkullMarkers,
    exerciseHtmlMarkers,
    financialHubMarkers,
    reefWatchFeatureMarkers,
    reefWatchTrafficMarkers,
    frictionPinMarkers,
    frictionStageMarkers,
    shipMoveHtmlMarkers,
    navalActivityMarkers,
    landActivityMarkers,
    newsStreamNeonMarkers,
    newsInsightCalloutMarkers,
    telegramNeonMarkers,
    neptunHtmlMarkers,
    neptunImpactHtmlMarkers,
    nuclearStockpileMarkers,
    situationCalloutMarkers,
    ukraineSettlementHtmlMarkers,
    usCarrierHtmlMarkers,
    strategicPostureMarkers,
    strategicOverviewCalloutMarkers,
    energyAnomalyMarkers,
  ]);

  return { globePoints, rawGlobePaths, htmlOverlayMarkers };
}
