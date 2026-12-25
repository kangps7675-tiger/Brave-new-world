"use client";

import { useEffect, useMemo, useState } from "react";
import { visibleInterval } from "@/lib/visibleInterval";
import {
  frictionEpisodeById,
  frictionEpisodeWarGeometry,
  episodeLat,
  episodeLng,
  hubColorForLens,
  type FrictionEpisode,
} from "@/data/frictionEpisodes";
import { frictionDeepDoc } from "@/data/frictionEpisodeDeep";
import { ECONOMY_OVERVIEW_CALLOUTS, economyAxisArrowPaths } from "@/data/economyOverviewFormations";
import { MARITIME_OVERVIEW_CALLOUTS, STRATEGIC_OVERVIEW_CALLOUTS } from "@/data/strategicFormations";
import type { MilitaryAircraft, AisVessel, TransportPath } from "@/data/geoTypes";
import type { NavSelection } from "@/data/navRegions";
import type {
  FrictionPinHtmlMarker,
  FrictionStageHtmlMarker,
} from "@/components/globe/types";
import { geometryToAccentOutlineAndHatch, TENSION_GRADE_STYLES } from "@/lib/disputeHatch";
import { buildPlaIncursionHeatPaths, type CrossStraitSignalPayload } from "@/lib/crossStraitSignal";
import { financialHubHtmlMarkers } from "@/lib/financialMarketHubMarkers";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { militaryExercisesToPaths } from "@/lib/militaryExerciseHatch";
import { militaryExerciseHtmlMarkers } from "@/lib/militaryExerciseMarkers";
import { dropEndedExercises, dropEndedWarningZones } from "@/lib/exerciseEnded";
import { applyRfTrackBoost, type MilitaryExercise } from "@/lib/militaryExercises";
import { navareaFeaturesToPaths, type NavareaFeaturePoint } from "@/lib/navareaHatch";
import { militaryZoneToPaths } from "@/lib/navareaHatch";
import { launchHazardZonesToPaths, type LaunchHazardZone } from "@/lib/launchHazardZones";
import {
  buildMilitaryWarningZones,
  generalNavareaFeatures,
} from "@/lib/militaryZonePolygons";
import type { ReefWatchPayload } from "@/lib/reefWatch";
import { reefWatchFeatureHtmlMarkers, reefWatchTrafficHtmlMarkers } from "@/lib/reefWatchMarkers";
import {
  isMapDisplayableShipObservation,
  shipMovementHtmlMarkers,
  shipMovementPulseRings,
  shipMovementTrailPaths,
} from "@/lib/shipMovements/globeOverlay";
import { observationsForGroupKey, type ShipTrailMode } from "@/lib/shipMovements/shipMovementBrief";
import type { PublicShipObservation } from "@/lib/shipMovements/types";
import { strategicPostureHtmlMarkers, strategicSupportArrowPaths } from "@/lib/strategicFormationMarkers";
import { isGlobalOverviewZoom } from "@/lib/globeGlobalChrome";
import { ukmtoIncidentToHatchPaths, ukmtoRadiusDegForZoom, type UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

export type UseEpisodePostureOverlaysOptions = {
  labelLanguage: LabelLanguage;
  isEconomyViewer: boolean;
  /** 해운 위험 첫 화면 — 지정학 개관(거점·전략태세 라벨)을 숨기고 길목 콜아웃으로 바꾼다 */
  isMaritimeView?: boolean;
  isConflictViewer: boolean;
  hubFocusMode: NavSelection["focusMode"] | null;

  /** friction 에피소드 선택 상태 */
  frictionEpisodeBrief: FrictionEpisode | null;
  regimeSelectedEpisodeId: string | null;
  frictionActiveStageId: string | null;

  /** ship moves / exercises / maritime hatch 입력 */
  shipMovesMap: PublicShipObservation[];
  shipMovesTimeline: PublicShipObservation[];
  shipMovesTrailMode: ShipTrailMode;
  shipMovesFocusGroupKey: string | null;
  showShipMovesLayer: boolean;
  crossStraitSignal: CrossStraitSignalPayload | null;
  militaryExercises: MilitaryExercise[];
  ukmtoIncidents: UkmtoIncidentPoint[];
  navareaFeatures: NavareaFeaturePoint[];
  /** 미사일·발사체 낙하 위험구역 — 레이어 ON일 때만 지구본에 그린다 */
  launchHazardZones: LaunchHazardZone[];
  milAircraft: MilitaryAircraft[];
  aisVessels: AisVessel[];
  reefWatch: ReefWatchPayload | null;

  showUkmtoIncidents: boolean;
  /** 지도 줌 — UKMTO 빗금 원이 줌인할수록 작아지게 한다 */
  mapZoom?: number;
  showNavareaWarnings: boolean;
  /** 군사훈련·실사격 통제구역 — 앰버 빗금 (일반 항행경보와 분리) */
  showMilitaryWarningZones: boolean;
  /** 미사일·발사체 낙하/탄착 위험구역 — 빨간 점선 경계 + 앰버 빗금 */
  showLaunchHazards: boolean;
  showMilitaryExercises: boolean;
  showEastAsiaAdiz: boolean;
  showMilitaryActivity: boolean;
  showAis: boolean;
  showReefWatch: boolean;
};

/**
 * 에피소드(마찰·영유권)·함정이동·훈련·전략태세 오버레이 memo 묶음 —
 * GlobeDashboard에서 추출 (분리 Phase D). useGlobeOverlayModel 상류 입력을 만든다.
 */
/** 끝난 훈련을 걸러 내는 기준 시각을 넘기는 간격(시작값) */
const EXERCISE_END_CHECK_MS = 10 * 60_000;

export function useEpisodePostureOverlays(opts: UseEpisodePostureOverlaysOptions) {
  const {
    labelLanguage,
    isEconomyViewer,
    isMaritimeView = false,
    isConflictViewer,
    hubFocusMode,
    frictionEpisodeBrief,
    regimeSelectedEpisodeId,
    frictionActiveStageId,
    shipMovesMap,
    shipMovesTimeline,
    shipMovesTrailMode,
    shipMovesFocusGroupKey,
    showShipMovesLayer,
    crossStraitSignal,
    militaryExercises,
    ukmtoIncidents,
    navareaFeatures,
    launchHazardZones,
    milAircraft,
    aisVessels,
    reefWatch,
    showUkmtoIncidents,
    mapZoom,
    showNavareaWarnings,
    showMilitaryWarningZones,
    showLaunchHazards,
    showMilitaryExercises,
    showEastAsiaAdiz,
    showMilitaryActivity,
    showAis,
    showReefWatch,
  } = opts;

  /**
   * 전역 뷰 판정 — 지구 전체가 한 화면일 때 전략태세 알약·개관 콜아웃·동맹 지원선은 끈다.
   * 겹친 라벨과 굵은 호가 대륙을 가려 지도가 안 읽힌다(줌 3.4부터 다시 켬).
   */
  const globalChromeHidden = isGlobalOverviewZoom(mapZoom);

  const [financialHubTick, setFinancialHubTick] = useState(0);
  /** 분쟁 외교사 선택 시 — 체크박스 없이 해당 좌표만 전쟁구역 빗금 */
  const activeFrictionEpisode = useMemo<FrictionEpisode | null>(() => {
    if (hubFocusMode !== "regime") return null;
    if (frictionEpisodeBrief) return frictionEpisodeBrief;
    if (regimeSelectedEpisodeId) return frictionEpisodeById(regimeSelectedEpisodeId) ?? null;
    return null;
  }, [frictionEpisodeBrief, hubFocusMode, regimeSelectedEpisodeId]);

  const frictionWarZonePaths = useMemo<TransportPath[]>(() => {
    if (!activeFrictionEpisode) return [];
    const style = TENSION_GRADE_STYLES.combat;
    return geometryToAccentOutlineAndHatch(
      `friction-war-${activeFrictionEpisode.id}`,
      activeFrictionEpisode.locationName,
      frictionEpisodeWarGeometry(activeFrictionEpisode),
      {
        outlineKind: "dispute-zone",
        hatchKind: "conflict-hatch",
        outlineColor: style.outline,
        hatchColor: style.hatch,
        pattern: style.pattern,
        preferDetailSegments: false,
      },
    );
  }, [activeFrictionEpisode]);

  const frictionPinMarkers = useMemo<FrictionPinHtmlMarker[]>(() => {
    if (!activeFrictionEpisode) return [];
    return [
      {
        markerId: `friction-pin-${activeFrictionEpisode.id}`,
        displayKind: "friction-pin",
        id: activeFrictionEpisode.id,
        lat: episodeLat(activeFrictionEpisode),
        lng: episodeLng(activeFrictionEpisode),
        label: `${activeFrictionEpisode.title} · ${activeFrictionEpisode.locationName}`,
        color: hubColorForLens(activeFrictionEpisode.lens),
      },
    ];
  }, [activeFrictionEpisode]);

  const frictionStageMarkers = useMemo<FrictionStageHtmlMarker[]>(() => {
    if (
      !activeFrictionEpisode ||
      (hubFocusMode !== "regime")
    ) {
      return [];
    }
    const deep = frictionDeepDoc(activeFrictionEpisode.id);
    if (!deep) return [];
    return deep.stages.map((stage) => ({
      markerId: `friction-stage-${stage.id}`,
      displayKind: "friction-stage" as const,
      id: stage.id,
      lat: stage.coordinates[1],
      lng: stage.coordinates[0],
      order: stage.order,
      active: stage.id === frictionActiveStageId,
      label:
        labelLanguage === "en"
          ? `${stage.order}. ${stage.titleEn}`
          : `${stage.order}. ${stage.titleKo}`,
    }));
  }, [activeFrictionEpisode, frictionActiveStageId, hubFocusMode, labelLanguage]);

  const combinedShipMovesMap = useMemo(() => {
    const byId = new Map<string, PublicShipObservation>();
    for (const item of shipMovesMap) byId.set(item.id, item);
    for (const item of crossStraitSignal?.shipObservations ?? []) byId.set(item.id, item);
    // 구 mapEligible=0 broad 등 — 타임라인에만 있어도 추정 해역으로 표시
    for (const item of shipMovesTimeline) {
      if (isMapDisplayableShipObservation(item)) byId.set(item.id, item);
    }
    return [...byId.values()];
  }, [crossStraitSignal?.shipObservations, shipMovesMap, shipMovesTimeline]);

  /** 추정 경로용 — 타임라인(다주 관측) + 맵 관측을 합쳐 함정별 이동을 잇는다 */
  const combinedShipMovesForTrails = useMemo(() => {
    const byId = new Map<string, PublicShipObservation>();
    for (const item of shipMovesTimeline) byId.set(item.id, item);
    for (const item of combinedShipMovesMap) byId.set(item.id, item);
    return [...byId.values()];
  }, [combinedShipMovesMap, shipMovesTimeline]);

  /**
   * 끝난 훈련을 내리는 기준 시각. 10분마다 한 칸씩만 넘어가서, 켜 둔 채로 훈련이 끝나도
   * 새로고침 없이 내려가고 평소에는 다시 그리지 않는다.
   */
  const [endedCheckBucket, setEndedCheckBucket] = useState(() => Math.floor(Date.now() / EXERCISE_END_CHECK_MS));
  useEffect(() => {
    // 탭이 숨은 동안은 멈추고, 돌아오면 바로 한 번 맞춘다
    return visibleInterval(
      () => setEndedCheckBucket(Math.floor(Date.now() / EXERCISE_END_CHECK_MS)),
      EXERCISE_END_CHECK_MS,
    );
  }, []);
  const endedCheckNowMs = endedCheckBucket * EXERCISE_END_CHECK_MS;

  const combinedMilitaryExercises = useMemo(() => {
    const byId = new Map<string, MilitaryExercise>();
    for (const item of militaryExercises) byId.set(item.id, item);
    for (const item of crossStraitSignal?.exercises ?? []) byId.set(item.id, item);
    const live = [...byId.values()].filter((item) => item.active);
    return dropEndedExercises(live, endedCheckNowMs);
  }, [crossStraitSignal?.exercises, endedCheckNowMs, militaryExercises]);

  const shipMovesLayerObservations = useMemo(() => {
    if (shipMovesTrailMode === "vessel") {
      if (!shipMovesFocusGroupKey) return [];
      return observationsForGroupKey(combinedShipMovesMap, shipMovesFocusGroupKey);
    }
    return combinedShipMovesMap;
  }, [combinedShipMovesMap, shipMovesFocusGroupKey, shipMovesTrailMode]);

  const shipMovesTrailObservations = useMemo(() => {
    if (shipMovesTrailMode === "vessel") {
      if (!shipMovesFocusGroupKey) return [];
      return observationsForGroupKey(combinedShipMovesForTrails, shipMovesFocusGroupKey);
    }
    return combinedShipMovesForTrails;
  }, [combinedShipMovesForTrails, shipMovesFocusGroupKey, shipMovesTrailMode]);

  const shipMoveHtmlMarkers = useMemo(
    () =>
      showShipMovesLayer && isConflictViewer
        ? shipMovementHtmlMarkers(shipMovesLayerObservations)
        : [],
    [isEconomyViewer, shipMovesLayerObservations, showShipMovesLayer],
  );

  const shipMovePulseRings = useMemo(
    () =>
      showShipMovesLayer && isConflictViewer
        ? shipMovementPulseRings(shipMovesLayerObservations)
        : [],
    [isEconomyViewer, shipMovesLayerObservations, showShipMovesLayer],
  );

  const shipMoveTrailPaths = useMemo(
    () =>
      showShipMovesLayer && isConflictViewer
        ? shipMovementTrailPaths(
            shipMovesTrailObservations,
            labelLanguage === "en" ? "en" : "ko",
          )
        : [],
    [isEconomyViewer, labelLanguage, shipMovesTrailObservations, showShipMovesLayer],
  );

  /** UKMTO 사건 → 검은 동그라미 빗금 박스 (강도별 흑↔백) — dispute-zone/conflict-hatch kind 재사용 */
  const ukmtoHatchPaths = useMemo<TransportPath[]>(() => {
    if (!showUkmtoIncidents || ukmtoIncidents.length === 0) return [];
    const radiusDeg = ukmtoRadiusDegForZoom(mapZoom ?? 0);
    const out: TransportPath[] = [];
    for (const incident of ukmtoIncidents) {
      // 복원 불가능한 육지 좌표(원천 오타)는 지도 핀만 찍지 않는다
      if (incident.pinHidden) continue;
      out.push(...ukmtoIncidentToHatchPaths(incident, radiusDeg));
    }
    return out;
  }, [showUkmtoIncidents, ukmtoIncidents, mapZoom]);

  /** 군사훈련·실사격 통제구역 — 같은 NAVAREA 스냅샷에서 군사성 경보만 뽑아 면으로 되살린다 */
  const allMilitaryWarningZones = useMemo(
    () => (showMilitaryWarningZones ? buildMilitaryWarningZones(navareaFeatures) : []),
    [navareaFeatures, showMilitaryWarningZones],
  );
  /** 끝난 구역은 내린다. 일반 항행경보 쪽에서는 그 구역에 묶인 피처를 계속 빼야 하므로 전체 목록은 따로 둔다. */
  const militaryWarningZones = useMemo(
    () => dropEndedWarningZones(allMilitaryWarningZones, endedCheckNowMs),
    [allMilitaryWarningZones, endedCheckNowMs],
  );

  /** NAVAREA → 보라색 폴리곤/선. 군사 구역에 묶인 피처는 뺀다 — 앰버 구역과 겹치지 않게 */
  const navareaHatchPaths = useMemo<TransportPath[]>(() => {
    if (!showNavareaWarnings || navareaFeatures.length === 0) return [];
    return navareaFeaturesToPaths(generalNavareaFeatures(navareaFeatures, allMilitaryWarningZones));
  }, [showNavareaWarnings, navareaFeatures, allMilitaryWarningZones]);

  /** 군사훈련 통제구역 → 앰버 외곽선 + 교차 빗금 */
  const militaryZonePaths = useMemo<TransportPath[]>(() => {
    if (!showMilitaryWarningZones || militaryWarningZones.length === 0) return [];
    return militaryWarningZones.flatMap((zone) => militaryZoneToPaths(zone));
  }, [militaryWarningZones, showMilitaryWarningZones]);

  /** 미사일·발사체 낙하 위험구역 → 빨간 점선 경계 + 앰버 교차 빗금 */
  const launchHazardPaths = useMemo<TransportPath[]>(() => {
    if (!showLaunchHazards || launchHazardZones.length === 0) return [];
    return launchHazardZonesToPaths(launchHazardZones);
  }, [launchHazardZones, showLaunchHazards]);

  /** 군사 훈련 → 해상(청록)·육상(주황)·합동(보라) 폴리곤 */
  const exerciseHatchPaths = useMemo<TransportPath[]>(() => {
    if (!showMilitaryExercises || combinedMilitaryExercises.length === 0) return [];
    return militaryExercisesToPaths(combinedMilitaryExercises);
  }, [combinedMilitaryExercises, showMilitaryExercises]);

  /** 최근 30일 PLA ADIZ 구역별 활동일 — 공식 경계/개별 항적이 아닌 개략 히트 구역 */
  const plaIncursionHeatPaths = useMemo<TransportPath[]>(() => {
    if (!showEastAsiaAdiz) return [];
    return buildPlaIncursionHeatPaths(
      crossStraitSignal?.incursions ?? [],
      labelLanguage === "en" ? "en" : "ko",
    );
  }, [crossStraitSignal?.incursions, labelLanguage, showEastAsiaAdiz]);

  /** 공시 + 뷰포트 항적 soft bump (표시·양피지용, DB 미갱신) */
  const displayMilitaryExercises = useMemo(() => {
    const tracks: Array<{ lat: number; lng: number }> = [];
    if (showMilitaryActivity) {
      for (const a of milAircraft) {
        if (Number.isFinite(a.lat) && Number.isFinite(a.lng)) {
          tracks.push({ lat: a.lat, lng: a.lng });
        }
      }
    }
    if (showAis) {
      for (const v of aisVessels) {
        if (Number.isFinite(v.lat) && Number.isFinite(v.lng)) {
          tracks.push({ lat: v.lat, lng: v.lng });
        }
      }
    }
    if (tracks.length === 0) return combinedMilitaryExercises;
    return combinedMilitaryExercises.map((ex) => applyRfTrackBoost(ex, tracks));
  }, [
    aisVessels,
    combinedMilitaryExercises,
    milAircraft,
    showAis,
    showMilitaryActivity,
  ]);

  /** 훈련 구역 작은 콜아웃 — 레이어를 끄면 마커도 함께 꺼진다. 줌에 맞춰 상위 활성 구역만. */
  const exerciseHtmlMarkers = useMemo(
    () =>
      showMilitaryExercises
        ? militaryExerciseHtmlMarkers(displayMilitaryExercises, { zoom: mapZoom })
        : [],
    [displayMilitaryExercises, mapZoom, showMilitaryExercises],
  );

  useEffect(() => {
    if (!isEconomyViewer) return;
    // 배경 탭에서는 멈춘다 — 금융 거점 마커 시각은 돌아올 때 한 번 바로 맞춘다
    return visibleInterval(() => setFinancialHubTick((n) => n + 1), 60_000, { immediateOnResume: false });
  }, [isEconomyViewer]);

  const financialHubMarkers = useMemo(
    () => (isEconomyViewer ? financialHubHtmlMarkers(new Date()) : []),
    // financialHubTick forces 1-min refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isEconomyViewer, financialHubTick],
  );

  /** 지정학 개관 — 핵심 거점(동맹/CRINK)·명명된 전략태세 라벨. 지경학 뷰·전역 줌에서는 숨김. */
  const strategicPostureMarkers = useMemo(
    () =>
      isEconomyViewer || isMaritimeView || globalChromeHidden
        ? []
        : strategicPostureHtmlMarkers(),
    [globalChromeHidden, isEconomyViewer, isMaritimeView],
  );

  /** 지정학 개관 상시 콜아웃 3건 / 지경학 개관 콜아웃 3건 — 기존 situation-callout 뱃지 재사용 */
  const strategicOverviewCalloutMarkers = useMemo(
    () =>
      globalChromeHidden
        ? []
        : (isEconomyViewer
        ? ECONOMY_OVERVIEW_CALLOUTS
        : isMaritimeView
          ? MARITIME_OVERVIEW_CALLOUTS
          : STRATEGIC_OVERVIEW_CALLOUTS
        ).map((c) => ({
          ...c,
          markerId: `${isEconomyViewer ? "economy" : isMaritimeView ? "maritime" : "strategic"}-overview-${c.id}`,
          displayKind: "situation-callout" as const,
        })),
    [globalChromeHidden, isEconomyViewer, isMaritimeView],
  );

  /** 지정학 전략지원 호 / 지경학 에너지·무역·결제 축 호 */
  const strategicSupportPaths = useMemo(() => {
    if (globalChromeHidden) return [];
    return isEconomyViewer
      ? economyAxisArrowPaths(labelLanguage)
      : strategicSupportArrowPaths(labelLanguage);
  }, [globalChromeHidden, isEconomyViewer, labelLanguage]);

  const reefWatchFeatureMarkers = useMemo(
    () =>
      showReefWatch && reefWatch?.featureStatus
        ? reefWatchFeatureHtmlMarkers(reefWatch.featureStatus)
        : [],
    [reefWatch?.featureStatus, showReefWatch],
  );

  const reefWatchTrafficMarkers = useMemo(
    () =>
      showReefWatch && reefWatch?.traffic
        ? reefWatchTrafficHtmlMarkers(reefWatch.traffic)
        : [],
    [reefWatch?.traffic, showReefWatch],
  );

  return {
    activeFrictionEpisode,
    frictionWarZonePaths,
    frictionPinMarkers,
    frictionStageMarkers,
    combinedShipMovesMap,
    combinedMilitaryExercises,
    shipMoveHtmlMarkers,
    shipMovePulseRings,
    shipMoveTrailPaths,
    ukmtoHatchPaths,
    navareaHatchPaths,
    militaryZonePaths,
    launchHazardPaths,
    exerciseHatchPaths,
    plaIncursionHeatPaths,
    displayMilitaryExercises,
    exerciseHtmlMarkers,
    financialHubMarkers,
    strategicPostureMarkers,
    strategicOverviewCalloutMarkers,
    strategicSupportPaths,
    reefWatchFeatureMarkers,
    reefWatchTrafficMarkers,
  };
}