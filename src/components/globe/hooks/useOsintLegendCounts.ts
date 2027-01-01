import type { AisVessel } from "@/data/geoTypes";
import type { AppData } from "@/data/geoTypes";
import type { ConflictEvent } from "@/data/geoTypes";
import type { ConflictEventHtmlMarker } from "@/lib/conflictEvents/buildLayer";
import type { FirmsCrossCheckHtmlMarker } from "@/components/globe/types";
import type { FirmsFire } from "@/data/geoTypes";
import type { MilitaryAircraft } from "@/data/geoTypes";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { NeptunLiveThreat } from "@/lib/neptun";
import type { NewfeedsAttackPoint } from "@/lib/newfeeds";
import type { PublicShipObservation } from "@/lib/shipMovements/types";
import type { ReefWatchPayload } from "@/lib/reefWatch";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import type { TransportPath } from "@/data/geoTypes";
import type { TzevaAdomAlert } from "@/lib/tzevaAdom";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { UsCarrier } from "@/data/geoTypes";
import { useMemo } from "react";
import { type OsintLegendCounts } from "@/components/globe/OsintGroupedLegend";
import { isCombatHazard } from "@/lib/disputeHatch";

type OsintLegendCountsArgs = {
  visibleStaticPoints: import("@/data/geoTypes").StaticPoint[];
  crinkInfraPathCountByCategory: Partial<Record<import("@/lib/crinkInfraLayers").CrinkInfraCategory, number>>;
  visibleFirmsFires: FirmsFire[];
  conflictEventMarkers: ConflictEventHtmlMarker[];
  ukmtoIncidents: UkmtoIncidentPoint[];
  navareaFeatures: NavareaFeaturePoint[];
  militaryWarningZones: import("@/lib/militaryZonePolygons").MilitaryWarningZone[];
  launchHazardZones: import("@/lib/launchHazardZones").LaunchHazardZone[];
  combinedMilitaryExercises: MilitaryExercise[];
  tzevaAdomActive: TzevaAdomAlert[];
  visibleNeptunThreats: NeptunLiveThreat[];
  russiaStrikeIncidentMarkers: import("@/components/globe/types").RussiaStrikeIncidentHtmlMarker[];
  koreaMissileIncidentMarkers: import("@/components/globe/types").KoreaMissileIncidentHtmlMarker[];
  newfeedsAttacks: NewfeedsAttackPoint[];
  europeDroneIncidentMarkers: import("@/components/globe/types").EuropeDroneIncidentHtmlMarker[];
  data: AppData;
  visibleConflictZones: import("@/data/geoTypes").ConflictZoneFeature[];
  firmsCrossCheckMarkers: FirmsCrossCheckHtmlMarker[];
  escalationVisible: import("@/lib/escalationFeed").EscalationFeedItem[];
  telegramAlerts: TelegramAlert[];
  layerPanelGdeltCounts: { war: number; diplomatic: number; alliance: number; protest: number; };
  cyberEvents: ConflictEvent[];
  electionEvents: ConflictEvent[];
  chinaTheaterIncidentMarkers: import("@/components/globe/types").ChinaTheaterIncidentHtmlMarker[];
  reefWatch: ReefWatchPayload | null;
  combinedShipMovesMap: PublicShipObservation[];
  disguisedVessels: AisVessel[];
  milAircraft: MilitaryAircraft[];
  civAircraft: MilitaryAircraft[];
  usCarriers: UsCarrier[];
  visibleMilitaryBaseAreas: import("@/data/geoTypes").MilitaryBaseArea[];
  visibleMissileSiloFields: import("@/data/geoTypes").MissileSiloFieldArea[];
  reconSatelliteMarkers: import("@/lib/reconSatellitePropagate").ReconSatelliteMarker[];
  reconTleCount: number;
  gpsJamCellCount: number;
  aisVessels: AisVessel[];
  visibleShipping: TransportPath[];
  visibleCables: TransportPath[];
  visibleOilPipelines: TransportPath[];
  visibleGasPipelines: TransportPath[];
  visibleSubseaPipelines: TransportPath[];
};

/**
   * OSINT 우측 그룹 범례에 그대로 넘기는 실시간 건수 — 화면이 이미 들고 있는 목록 길이·필터 카운트만 쓴다.
   * 지어낸 숫자 0, 꺼졌거나 안 불러온 레이어는 범례가 「—」로 둔다.
   */
export function useOsintLegendCounts({
  visibleStaticPoints,
  crinkInfraPathCountByCategory,
  visibleFirmsFires,
  conflictEventMarkers,
  ukmtoIncidents,
  navareaFeatures,
  militaryWarningZones,
  launchHazardZones,
  combinedMilitaryExercises,
  tzevaAdomActive,
  visibleNeptunThreats,
  russiaStrikeIncidentMarkers,
  koreaMissileIncidentMarkers,
  newfeedsAttacks,
  europeDroneIncidentMarkers,
  data,
  visibleConflictZones,
  firmsCrossCheckMarkers,
  escalationVisible,
  telegramAlerts,
  layerPanelGdeltCounts,
  cyberEvents,
  electionEvents,
  chinaTheaterIncidentMarkers,
  reefWatch,
  combinedShipMovesMap,
  disguisedVessels,
  milAircraft,
  civAircraft,
  usCarriers,
  visibleMilitaryBaseAreas,
  visibleMissileSiloFields,
  reconSatelliteMarkers,
  reconTleCount,
  gpsJamCellCount,
  aisVessels,
  visibleShipping,
  visibleCables,
  visibleOilPipelines,
  visibleGasPipelines,
  visibleSubseaPipelines,
}: OsintLegendCountsArgs) {
  return useMemo<OsintLegendCounts>(() => {
    const byKind: Record<string, number> = {};
    for (const p of visibleStaticPoints) {
      const k = `kind:${p.kind}`;
      byKind[k] = (byKind[k] ?? 0) + 1;
    }
    let crinkPaths = 0;
    for (const n of Object.values(crinkInfraPathCountByCategory)) crinkPaths += n ?? 0;
    return {
      ...byKind,
      firms: visibleFirmsFires.length,
      conflictEvents: conflictEventMarkers.length,
      ukmto: ukmtoIncidents.length,
      navarea: navareaFeatures.length,
      militaryWarningZones: militaryWarningZones.length,
      launchHazards: launchHazardZones.length,
      militaryExercises: combinedMilitaryExercises.length,
      tzevaAdom: tzevaAdomActive.length,
      neptun: visibleNeptunThreats.length,
      russiaStrikes: russiaStrikeIncidentMarkers.length,
      // 예멘–사우디·홍해 — 이 전장(theater)으로 분류된 전장 이벤트 수 / 홍해·아덴만 상자(10–30°N, 32–52°E)의 UKMTO 경보 수
      yemenEvents: conflictEventMarkers.filter((m) => m.theater === "yemen").length,
      yemenUkmto: ukmtoIncidents.filter(
        (u) => typeof u.lat === "number" && typeof u.lng === "number" && u.lat >= 10 && u.lat <= 30 && u.lng >= 32 && u.lng <= 52,
      ).length,
      nkMissile: koreaMissileIncidentMarkers.length,
      newfeeds: newfeedsAttacks.length,
      europeDrone: europeDroneIncidentMarkers.length,
      // 전술창 범례 — 실제 불러온 피처 수만: 전쟁·교전 구역(전투 등급 분쟁) / 교전 구역(API) 
      warZones: (data.disputes ?? []).filter((d) => isCombatHazard(d)).length,
      conflictZones: visibleConflictZones.length,
      firmsCrossCheck: firmsCrossCheckMarkers.length,
      escalation: escalationVisible.length,
      telegram: telegramAlerts.length,
      gdeltWar: layerPanelGdeltCounts.war,
      gdeltDiplomatic: layerPanelGdeltCounts.diplomatic,
      gdeltProtest: layerPanelGdeltCounts.protest,
      cyber: cyberEvents.length,
      election: electionEvents.length,
      chinaTaiwan: chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-taiwan").length,
      chinaJapan: chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-japan").length,
      chinaPhilippines: chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-philippines").length,
      usChina: chinaTheaterIncidentMarkers.filter((m) => m.dyad === "us-china").length,
      reefWatch: reefWatch?.overview.featureCount ?? 0,
      weeklyShipMoves: combinedShipMovesMap.length,
      disguisedVessels: disguisedVessels.length,
      milAircraft: milAircraft.length,
      civAircraft: civAircraft.length,
      usCarriers: usCarriers.length,
      militaryBases: visibleMilitaryBaseAreas.length,
      milMissileSiloFields: visibleMissileSiloFields.length,
      reconSat: reconSatelliteMarkers.length || reconTleCount,
      gpsJam: gpsJamCellCount,
      ais: aisVessels.length,
      shipping: visibleShipping.length,
      cables: visibleCables.length,
      oilPipelines: visibleOilPipelines.length,
      gasPipelines: visibleGasPipelines.length,
      subseaPipelines: visibleSubseaPipelines.length,
      logisticsRisk: visibleStaticPoints.filter((p) => p.kind === "chokepoint" || p.kind === "logistics-hub").length,
      crinkInfraPaths: crinkPaths,
    };
  }, [
    aisVessels.length,
    chinaTheaterIncidentMarkers,
    civAircraft.length,
    combinedMilitaryExercises.length,
    conflictEventMarkers,
    crinkInfraPathCountByCategory,
    cyberEvents.length,
    disguisedVessels.length,
    electionEvents.length,
    escalationVisible.length,
    europeDroneIncidentMarkers.length,
    visibleConflictZones.length,
    data.disputes,
    firmsCrossCheckMarkers.length,
    gpsJamCellCount,
    koreaMissileIncidentMarkers.length,
    launchHazardZones.length,
    layerPanelGdeltCounts,
    militaryWarningZones.length,
    milAircraft.length,
    navareaFeatures.length,
    newfeedsAttacks.length,
    reconSatelliteMarkers.length,
    reconTleCount,
    combinedShipMovesMap.length,
    reefWatch,
    russiaStrikeIncidentMarkers.length,
    telegramAlerts.length,
    tzevaAdomActive.length,
    ukmtoIncidents,
    usCarriers.length,
    visibleCables.length,
    visibleFirmsFires.length,
    visibleGasPipelines.length,
    visibleMilitaryBaseAreas.length,
    visibleMissileSiloFields.length,
    visibleNeptunThreats.length,
    visibleOilPipelines.length,
    visibleShipping.length,
    visibleStaticPoints,
    visibleSubseaPipelines.length,
  ]);
}
