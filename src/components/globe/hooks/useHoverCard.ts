"use client";

import { useMemo } from "react";
import type {
  DisputeArea,
  DisputeOverview,
  MilitaryAircraft,
  TransportPath,
  UsCarrier,
} from "@/data/geoTypes";
import type {
  GlobeDisplayPoint,
  GlobePoint,
  HoverCard,
  PolygonLayerFeature,
} from "@/components/globe/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NeptunLiveThreat } from "@/lib/neptun";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import { truncateOverview } from "@/components/globe/formatters";
import { emitHoverLayerId } from "@/lib/hoverLayerBridge";
import {
  HOVER,
  carrierStatusLabel,
  disputeCategoryLabel,
  eventTierLabel,
  hatchStyleLabelLocalized,
  corridorLegModeLabel,
  pathKindLabel,
  staticKindLabel,
  tensionLabel,
} from "@/lib/hoverLabels";
import {
  type AxisRelationKind,
  axisRelationKindBlurb,
  axisRelationKindLabel,
} from "@/data/axisNetwork";
import { corridorStatusLabel } from "@/data/strategicCorridors";
import { formatGfwEventTime, gfwKindLabel } from "@/lib/globalFishingWatch";
import { describeObservationTime } from "@/lib/feedFreshness";
import { classifyMilAircraft, milAircraftRoleLabel } from "@/lib/milAircraftKind";
import { classifyGovCommandAircraft, govCommandRoleBadge } from "@/lib/govCommandAircraft";
import { strategicReconById } from "@/lib/globalMissileWatch";
import { formatNeptunLocation, getNeptunTypeLabel } from "@/lib/neptun";
import { aisDisplayTypeLabel } from "@/lib/aisVesselClass";
import {
  firmsCauseBody,
  firmsCauseHint,
  firmsCauseTitle,
  firmsFireSoundLabel,
} from "@/lib/firmsSoundClassify";
import { evidenceTierLabel } from "@/components/EvidenceTierBadge";
import { formatReliabilityForHover } from "@/lib/layerReliability";
import {
  layerIdFromPathKind,
  layerIdFromStaticKind,
  withLayerExplain,
} from "@/lib/layerHoverExplain";
import { UCDP_ATTRIBUTION, UCDP_ATTRIBUTION_SHORT, UCDP_SOURCE_URL } from "@/lib/ucdp";
import { translateOrefTitle, tzevaUi } from "@/lib/tzevaAdomI18n";
import {
  NEWFEEDS_ATTRIBUTION_SHORT,
  severityHint,
  severityLabel,
} from "@/lib/newfeeds";
import {
  localizeNewfeedsCategory,
  localizeNewfeedsLocation,
  localizeNewfeedsSummary,
  localizeNewfeedsTitle,
  newfeedsUi,
} from "@/lib/newfeedsI18n";
import { CHINA_THEATER_DYAD_LABEL, CHINA_THEATER_SEA_LABEL } from "@/data/chinaTheaterIncidentsSeed";
import { KOREA_MISSILE_ANCHOR_LABEL, KOREA_MISSILE_KIND_LABEL } from "@/data/koreaMissileIncidentsSeed";
import { RUSSIA_STRIKE_KIND_LABEL } from "@/data/russiaStrikeIncidentsSeed";
import { DRONE_INCIDENT_KIND_LABEL } from "@/data/europeDroneIncursionSeed";
import { hoverCopyForCluster } from "@/lib/conflictEvents/buildLayer";
import {
  provenanceBadgeLabel,
  provenanceHintLine,
  provenanceMetaLine,
  type IncidentProvenance,
} from "@/lib/eventProvenance";
import { isMediazonaCasualtyId } from "@/lib/casualtySkullMarkers";
import { gdeltNewsAlertLabel, formatGdeltNewsHeadline } from "@/lib/gdeltNewsAlert";
import { gdeltLocationTagLabel } from "@/lib/gdeltLocationTags";
import { reconCountryLabel, reconSensorLabel } from "@/lib/reconSatellites";
import { isFreshEvent } from "@/data/eventTiers";
import { findNavareaFeature, isMilitaryZonePath } from "@/lib/navareaHatch";
import {
  LAUNCH_HAZARD_DISCLAIMER,
  findLaunchHazardZone,
  isLaunchHazardPath,
  launchHazardCardTitle,
  launchHazardHoverRows,
  launchHazardMetaLine,
  launchHazardWordingLabel,
  type LaunchHazardZone,
} from "@/lib/launchHazardZones";
import {
  buildMilitaryWarningZones,
  findMilitaryZone,
  militaryZoneHoverRows,
  militaryZoneMetaLine,
} from "@/lib/militaryZonePolygons";
import { findMilitaryExercise } from "@/lib/militaryExerciseHatch";
import {
  exerciseApproxNote,
  exerciseDomainLabel,
  militaryExerciseHoverRows,
} from "@/lib/militaryExerciseDisplay";
import { exerciseDomain } from "@/lib/militaryExercises";
import { findUkmtoIncident } from "@/lib/ukmtoHatch";
import { isCombatHazard, getDisputeHatchStyle } from "@/lib/disputeHatch";
import { lookupOceanName } from "@/lib/oceanNames";
import { gpsJamDisclaimer, gpsJamLevelLabel } from "@/lib/gpsJam";
import type { GpsJamContext } from "@/lib/spaceWeather";
import { isUkraineViinaPolygonLayer } from "@/components/globe/overlayPolygons";
import {
  alliedBlocAffiliationDetail,
  alliedBlocMeaning,
  axisHubDisplayName,
} from "@/lib/blocCountryHover";
import { buildSwingBlocHoverCard } from "@/lib/swingBlocCard";
import { buildForeignCarrierHoverCard } from "@/lib/foreignCarrierCard";
import {
  US_CARRIER_DECK_CLASS_LABELS,
  US_CARRIER_FULL_LOAD,
  usCarrierDeckClass,
} from "@/data/usCarrierDeckSilhouette";
import { SWING_BLOC_MODE_LABEL, swingBlocCountryByIso } from "@/data/swingBlocs";

export interface HoverCardParams {
  hoveredCarrier: UsCarrier | null;
  hoveredMilAircraft: MilitaryAircraft | null;
  civAircraft: MilitaryAircraft[];
  hoveredNeptunThreat: NeptunLiveThreat | null;
  hoveredPoint: GlobeDisplayPoint | null;
  hoveredPolygon: PolygonLayerFeature | null;
  hoveredPath: TransportPath | null;
  hoverGlobeCoords: { lat: number; lng: number } | null;
  labelLanguage: LabelLanguage;
  gpsJamDate: string | null;
  /** NOAA SWPC Kp · G 등급 — GPS 재밍 폴리곤 호버에 붙이는 오탐 판별 문구 */
  gpsJamSpaceWeather?: GpsJamContext | null;
  ukmtoIncidents: UkmtoIncidentPoint[];
  navareaFeatures: NavareaFeaturePoint[];
  /** 미사일·발사체 낙하 위험구역 — 경로 meta.launchHazardId 로 찾는다 */
  launchHazards?: LaunchHazardZone[];
  displayMilitaryExercises: MilitaryExercise[];
  disputeFromPath: (path: TransportPath) => DisputeArea | undefined;
  disputeOverviews: Map<string, DisputeOverview>;
}

/** 호버 대상 → sourceCatalog / 설명 키 */
export function resolveHoverLayerId(params: HoverCardParams): string | null {
  if (params.hoveredCarrier) return "us-carriers";
  if (params.hoveredMilAircraft) {
    const isCiv = params.civAircraft.some(
      (a) =>
        a.id === params.hoveredMilAircraft!.id || a.hex === params.hoveredMilAircraft!.hex,
    );
    return isCiv ? "air-traffic" : "military-activity";
  }
  if (params.hoveredNeptunThreat) return "neptun";
  const p = params.hoveredPoint;
  if (p) {
    if (p.displayKind === "ais") {
      return "disguised" in p && p.disguised ? "disguised-vessels" : "ais";
    }
    if (p.displayKind === "mil") return "military-activity";
    if (p.displayKind === "firms-fire") return "firms-fires";
    if (p.displayKind === "tzeva-adom") return "tzeva-adom";
    if (p.displayKind === "newfeeds-attack") return "newfeeds-iran";
    if (p.displayKind === "ukraine-theater-intensity") return "conflict-zones";
    if (p.displayKind === "china-theater-incident") return "china-theater-incidents";
    if (p.displayKind === "korea-missile-incident") return "korea-missile-incidents";
    if (p.displayKind === "russia-strike-incident") return "ukraine-strikes-russia";
    if (p.displayKind === "conflict-event") return "conflict-events";
    if (p.displayKind === "casualty-skull") {
      const id = "id" in p ? String(p.id) : "";
      if (isMediazonaCasualtyId(id)) return "mediazona-casualties";
      if (id.startsWith("ucdp")) return "ucdp-events";
      return null;
    }
    if (p.displayKind === "recon-sat-html") return "recon-satellites";
    if (p.displayKind === "telegram-neon") return "telegram-osint";
    if (p.displayKind === "gdelt-tag-html" || p.displayKind === "ukraine-gdelt-neon") {
      return "conflict-zones";
    }
    if (p.displayKind === "conflict-cluster") return "conflict-zones";
    if (p.displayKind === "static") {
      const kind = "kind" in p ? String((p as { kind?: string }).kind ?? "") : "";
      return layerIdFromStaticKind(kind);
    }
  }
  if (params.hoveredPolygon) {
    if (isUkraineViinaPolygonLayer(params.hoveredPolygon.polygonLayer)) {
      return "viina-ukraine-control";
    }
    const pl = String(params.hoveredPolygon.polygonLayer ?? "");
    // 국가 영토(country)는 호버 대상이 아니다 — 설명 카드가 지도를 가려서 뺐다(2026-12-19).
    if (pl === "allied-bloc") return "allied-blocs";
    if (pl === "swing-bloc") return "swing-blocs";
    if (pl === "axis-hub") return "axis-hub";
    if (pl === "axis-satellite") return "axis-satellite";
    if (pl.includes("ukmto")) return "ukmto-incidents";
    if (pl.includes("navarea")) return "navarea-warnings";
    if (pl.includes("exercise")) return "military-exercises";
    if (pl.includes("gps")) return "gps-interference";
    if (pl === "conflict-zone") return "conflict-zones";
    if (pl === "military-base") return "military-bases";
    if (pl === "resource-deposit") return "resource-deposits";
    if (pl === "missile-silo-field" || pl === "missile-belt") return "missile-silos";
  }
  if (params.hoveredPath) {
    // 미사일·발사체 낙하 위험구역 — 일반 항행경보·군사통제구역보다 먼저 본다
    if (typeof params.hoveredPath.meta?.launchHazardId === "string") {
      return "launch-impact-zones";
    }
    // 군사훈련 통제구역 — 일반 항행경보·분쟁구역이 아니라 자기 레이어로 센다
    if (typeof params.hoveredPath.meta?.militaryZoneId === "string") {
      return "military-warning-zones";
    }
    return layerIdFromPathKind(params.hoveredPath.kind);
  }
  return null;
}

function neonIncidentHoverExtras(
  point: {
    provenance?: IncidentProvenance;
    sourceUrl?: string;
    gdeltSourceUrl?: string | null;
  },
  lang: LabelLanguage,
  kindBadge: string,
): { badge: string; metaExtra?: string; hintExtra?: string } {
  if (!point.provenance) return { badge: kindBadge };
  const provBadge = provenanceBadgeLabel(point.provenance, lang);
  const url =
    point.provenance === "seed-source"
      ? point.sourceUrl
      : point.gdeltSourceUrl ?? point.sourceUrl;
  return {
    badge: `${kindBadge} · ${provBadge}`,
    metaExtra: provenanceMetaLine(point.provenance, lang, {
      seedSourceUrl: point.sourceUrl,
      gdeltSourceUrl: point.gdeltSourceUrl,
    }),
    hintExtra: provenanceHintLine(point.provenance, lang, url),
  };
}

/** 레이어 기본 신뢰(공통 스키마)를 호버 카드에 붙인다. 피처 confidence는 기존 meta에 유지. */
export function withLayerReliability(
  card: HoverCard,
  layerId: string | null,
  lang: LabelLanguage,
): HoverCard {
  if (!layerId || card.kind === "ocean") return card;
  const rel = formatReliabilityForHover(layerId, lang);
  if (!rel) return card;
  const layerLine =
    lang === "en" ? `Layer: ${rel.meta}` : `레이어: ${rel.meta}`;
  const meta = card.meta ? `${card.meta} · ${layerLine}` : layerLine;
  const hint = card.hint ? `${card.hint} · ${rel.hint}` : rel.hint;
  if (card.kind === "event" || card.kind === "static") {
    return {
      ...card,
      badge: card.badge ?? rel.badge,
      meta,
      hint,
    };
  }
  return {
    ...card,
    meta,
    hint,
  };
}

/** 지구본 호버 카드 콘텐츠 조립 — 순수 함수 (테스트·재사용 용이) */
export function buildHoverCard(params: HoverCardParams): HoverCard {
  const layerId = resolveHoverLayerId(params);
  emitHoverLayerId(layerId);
  const lang = params.labelLanguage;
  const withRel = withLayerReliability(buildHoverCardRaw(params), layerId, lang);
  /** 마우스 옆 카드에 “이게 뭔지” 평문 — body가 비었을 때만 채움 */
  return withLayerExplain(withRel, layerId, lang);
}

function buildHoverCardRaw(params: HoverCardParams): HoverCard {
  const {
    hoveredCarrier,
    hoveredMilAircraft,
    civAircraft,
    hoveredNeptunThreat,
    hoveredPoint,
    hoveredPolygon,
    hoveredPath,
    hoverGlobeCoords,
    labelLanguage,
    gpsJamDate,
    gpsJamSpaceWeather,
    ukmtoIncidents,
    navareaFeatures,
    launchHazards,
    displayMilitaryExercises,
    disputeFromPath,
    disputeOverviews,
  } = params;

  const lang = labelLanguage;
  if (hoveredCarrier) {
    // 주요국 항모·러시아 키로프급 기함 — 라벨을 숨긴 대신 호버 상세 카드로 모든 사실을 보여 준다
    const foreignCard = buildForeignCarrierHoverCard(hoveredCarrier, lang);
    if (foreignCard) return foreignCard;
    const operational = hoveredCarrier.status === "deployed";
    const deckClass = usCarrierDeckClass(hoveredCarrier);
    const classLabel = US_CARRIER_DECK_CLASS_LABELS[deckClass][lang === "en" ? "en" : "ko"];
    const fullLoad = US_CARRIER_FULL_LOAD[deckClass][lang === "en" ? "en" : "ko"];
    return {
      kind: "static",
      title: hoveredCarrier.name,
      detail: HOVER.usCarrierDetail(carrierStatusLabel(hoveredCarrier.status, lang), lang),
      badge: operational ? HOVER.operational(lang) : undefined,
      meta: `${hoveredCarrier.hull} · ${classLabel} · ${hoveredCarrier.location} · ${
        lang === "en" ? "Full load" : "만재배수량"
      } ${fullLoad}`,
    };
  }
  if (hoveredMilAircraft) {
    const kind = classifyMilAircraft(hoveredMilAircraft);
    const isCiv = civAircraft.some(
      (a) => a.id === hoveredMilAircraft.id || a.hex === hoveredMilAircraft.hex,
    );
    // 전략 정찰 · 핵지휘기 — 기종 이름과 임무를 먼저 적는다(위치 스냅샷이며 출동 목적은 미확인)
    const recon =
      !isCiv && hoveredMilAircraft.strategicRecon
        ? strategicReconById(hoveredMilAircraft.strategicRecon)
        : null;
    const reconDetail = recon
      ? `${lang === "en" ? recon.labelEn : recon.labelKo} · ${lang === "en" ? recon.missionEn : recon.missionKo}`
      : null;
    // 정부 지휘기·전용기(E-4B · VC-25 · Il-96PU …) — 기종·콜사인만으로 가려 특별 배지를 먼저 적는다
    const govCommand = isCiv
      ? null
      : classifyGovCommandAircraft({ type: hoveredMilAircraft.type, callsign: hoveredMilAircraft.callsign });
    const govDetail = govCommand
      ? `${lang === "en" ? govCommand.label : govCommand.labelKo} · ${govCommandRoleBadge(govCommand, lang)}`
      : null;
    return {
      kind: "event",
      title: hoveredMilAircraft.callsign || hoveredMilAircraft.hex.toUpperCase(),
      detail: govDetail
        ? `${govDetail} · ${milAircraftRoleLabel(kind, lang)}`
        : reconDetail
          ? `${reconDetail} · ${milAircraftRoleLabel(kind, lang)}`
          : `${milAircraftRoleLabel(kind, lang)} · ${
              isCiv ? HOVER.civAircraft(lang) : HOVER.milAircraft(lang)
            }`,
      meta: [
        hoveredMilAircraft.type,
        hoveredMilAircraft.altitude != null ? `${hoveredMilAircraft.altitude} ft` : null,
        hoveredMilAircraft.groundSpeed != null ? `${hoveredMilAircraft.groundSpeed} kn` : null,
        hoveredMilAircraft.track != null ? `${Math.round(hoveredMilAircraft.track)}°` : null,
      ]
        .filter(Boolean)
        .join(" · ") || undefined,
      hint: HOVER.hintDetail(lang),
    };
  }
  if (hoveredNeptunThreat) {
    return {
      kind: "event",
      title: getNeptunTypeLabel(hoveredNeptunThreat.type, lang),
      detail: HOVER.neptunTrack(lang),
      meta: [
        formatNeptunLocation(hoveredNeptunThreat),
        hoveredNeptunThreat.confidenceLevel,
        hoveredNeptunThreat.velocity?.speedKmh
          ? `${Math.round(hoveredNeptunThreat.velocity.speedKmh)} km/h`
          : null,
        hoveredNeptunThreat.predictedHeading != null
          ? HOVER.heading(Math.round(hoveredNeptunThreat.predictedHeading), lang)
          : null,
      ]
        .filter(Boolean)
        .join(" · ") || undefined,
      body: hoveredNeptunThreat.explanationShort || undefined,
    };
  }
  if (hoveredPoint) {
    if (hoveredPoint.displayKind === "static") {
      if (
        hoveredPoint.kind === "chokepoint" ||
        hoveredPoint.kind === "logistics-hub" ||
        hoveredPoint.kind === "submarine-tunnel"
      ) {
        const riskNote = hoveredPoint.meta?.riskNote;
        const relatedTickers = hoveredPoint.meta?.relatedTickers;
        const throughput = hoveredPoint.meta?.throughput;
        return {
          kind: "static",
          title: hoveredPoint.name,
          detail: staticKindLabel(hoveredPoint.kind, lang),
          body: typeof riskNote === "string" ? riskNote : undefined,
          meta:
            [
              typeof throughput === "string" ? throughput : null,
              typeof relatedTickers === "string"
                ? HOVER.relatedTickers(relatedTickers, lang)
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || undefined,
          hint: HOVER.hintFlyZone(lang),
        };
      }
      if (hoveredPoint.kind === "ucdp-event") {
        const m = hoveredPoint.meta ?? {};
        const deaths =
          typeof m.fatalities_best === "number"
            ? m.fatalities_best
            : typeof m.deaths === "number"
              ? m.deaths
              : null;
        const year = typeof m.year === "number" ? m.year : null;
        const vType =
          typeof m.violenceType === "string"
            ? m.violenceType
            : typeof m.type === "string"
              ? m.type
              : null;
        const country = typeof m.country === "string" ? m.country : null;
        const date = typeof m.date === "string" ? m.date : null;
        const version =
          typeof m.sourceDatasetVersion === "string" ? m.sourceDatasetVersion : null;
        return {
          kind: "static",
          title: hoveredPoint.name,
          detail: staticKindLabel(hoveredPoint.kind, lang),
          body:
            [
              country,
              date || (year != null ? String(year) : null),
              vType,
              deaths != null
                ? lang === "en"
                  ? `fatalities (best) ${deaths}`
                  : `사망(추정) ${deaths}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || undefined,
          meta: `${UCDP_ATTRIBUTION_SHORT}${version ? ` ${version}` : ""} · ${UCDP_ATTRIBUTION}`,
          hint: lang === "en" ? `Source: ${UCDP_SOURCE_URL}` : `출처: ${UCDP_SOURCE_URL}`,
        };
      }
      const firstMeta = hoveredPoint.meta
        ? Object.entries(hoveredPoint.meta).find(([, value]) => value != null && value !== "")
        : null;
      return {
        kind: "static",
        title: hoveredPoint.name,
        detail:
          hoveredPoint.kind === "military-base"
            ? HOVER.militaryBase(lang, hoveredPoint.meta?.country)
            : staticKindLabel(hoveredPoint.kind, lang),
        meta:
          hoveredPoint.kind === "military-base"
            ? [
                hoveredPoint.meta?.branch,
                hoveredPoint.meta?.operator,
                hoveredPoint.meta?.hostCountry || hoveredPoint.meta?.state,
                hoveredPoint.meta?.country,
              ]
                .filter(Boolean)
                .join(" · ") || undefined
            : firstMeta
              ? `${firstMeta[0]}: ${firstMeta[1]}`
              : undefined,
      };
    }
    if (hoveredPoint.displayKind === "mil") {
      const pointGov = classifyGovCommandAircraft({
        type: hoveredPoint.type,
        callsign: hoveredPoint.callsign,
      });
      return {
        kind: "event",
        title: hoveredPoint.callsign || hoveredPoint.hex || "Military aircraft",
        detail: pointGov
          ? `${lang === "en" ? pointGov.label : pointGov.labelKo} · ${govCommandRoleBadge(pointGov, lang)} · ${HOVER.milAircraft(lang)}`
          : HOVER.milAircraft(lang),
        meta: [
          hoveredPoint.type,
          hoveredPoint.registration,
          hoveredPoint.altitude != null ? `${hoveredPoint.altitude} ft` : null,
          hoveredPoint.groundSpeed != null ? `${hoveredPoint.groundSpeed} kn` : null,
          hoveredPoint.squawk ? `SQK ${hoveredPoint.squawk}` : null,
          hoveredPoint.bellingcatMilitary
            ? "Bellingcat adsb-history mil hex"
            : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
        hint: HOVER.hintDetail(lang),
      };
    }
    if (hoveredPoint.displayKind === "ais") {
      const gfw = hoveredPoint.gfwEvent;
      if (gfw) {
        const counterpartText = gfw.counterpartName
          ? lang === "en"
            ? `Other vessel ${gfw.counterpartName}${gfw.counterpartFlag ? ` (${gfw.counterpartFlag})` : ""}`
            : `상대 선박 ${gfw.counterpartName}${gfw.counterpartFlag ? ` (${gfw.counterpartFlag})` : ""}`
          : null;
        return {
          kind: "static",
          title: hoveredPoint.shipName || gfw.vesselSsvid || "Global Fishing Watch event",
          detail: `Global Fishing Watch · ${gfwKindLabel(gfw.kind, lang === "en" ? "en" : "ko")}`,
          badge: lang === "en" ? "GFW algorithmic estimate" : "GFW 알고리즘 추정",
          meta:
            [
              gfw.vesselFlag,
              gfw.vesselSsvid ? `MMSI ${gfw.vesselSsvid}` : null,
              `${lang === "en" ? "Start" : "시작"} ${formatGfwEventTime(gfw.start)}`,
              gfw.durationHours != null
                ? lang === "en"
                  ? `${gfw.durationHours}h`
                  : `${gfw.durationHours}시간`
                : null,
              gfw.encounterType,
              counterpartText,
              gfw.potentialRisk
                ? lang === "en"
                  ? "GFW flags potential risk"
                  : "GFW 위험 가능성 표시"
                : null,
              gfw.attribution,
            ]
              .filter(Boolean)
              .join(" · ") || undefined,
          hint:
            lang === "en"
              ? "Algorithmic estimate from AIS tracks — not proof of intentional disabling or transshipment."
              : "AIS 궤적으로 추정한 값이며 의도적 차단·환적의 확정이 아닙니다.",
        };
      }
      const kind = hoveredPoint.disguised
        ? hoveredPoint.disguisedKind === "arsenal-ship"
          ? "위장·무기고 개조 선박"
          : "위장·다크플리트 선박"
        : hoveredPoint.category === "military"
          ? "군용 함정"
          : hoveredPoint.category === "commercial"
            ? "민간 선박"
            : "선박";
      const typeLabel = aisDisplayTypeLabel(hoveredPoint, lang);
      // 위치 시각을 그대로 보여 준다 — D1 스테일·백필 위치를 "지금"으로 오해하지 않게
      const positionNote = hoveredPoint.disguised
        ? lang === "en"
          ? "fixed seed · no position time"
          : "고정 시드 · 위치 시각 없음"
        : describeObservationTime(hoveredPoint.timestamp, lang, {
            label: lang === "en" ? "pos." : "위치",
          }) ?? (lang === "en" ? "position time unknown" : "위치 시각 미확인");
      return {
        kind: "static",
        title: hoveredPoint.shipName || `MMSI ${hoveredPoint.mmsi}`,
        detail: hoveredPoint.disguised
          ? `AIS_Tracker · ${kind}`
          : `AIS · ${kind}`,
        meta: [
          typeLabel,
          positionNote,
          hoveredPoint.speedOverGround != null ? `${hoveredPoint.speedOverGround} kn` : null,
          hoveredPoint.sanctionsMatch
            ? `제재 확인 · ${hoveredPoint.sanctionsMatch.list} · ${hoveredPoint.sanctionsMatch.entityName} · 스냅샷 ${hoveredPoint.sanctionsMatch.asOf} 기준`
            : null,
          hoveredPoint.disguised
            ? "출처 https://github.com/arandomguyhere/AIS_Tracker.git"
            : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
        hint: HOVER.hintDetail(lang),
      };
    }
    if (hoveredPoint.displayKind === "firms-fire") {
      const soundKind = hoveredPoint.soundKind;
      const acq =
        [hoveredPoint.acqDate, hoveredPoint.acqTime].filter(Boolean).join(" ") || null;
      return {
        kind: "static",
        title: firmsCauseTitle(soundKind, lang),
        detail: firmsCauseBody(soundKind, lang),
        badge: `${lang === "en" ? "NASA Satellite Thermal" : "미 항공우주국(NASA) 위성 열점"} · ${firmsFireSoundLabel(soundKind, lang)} · ${evidenceTierLabel("observed", lang)}`,
        meta: [
          hoveredPoint.frp != null ? `FRP ${hoveredPoint.frp} MW` : null,
          hoveredPoint.confidence ? `신뢰도 ${hoveredPoint.confidence}` : null,
          hoveredPoint.satellite ? `위성 ${hoveredPoint.satellite}` : null,
          hoveredPoint.daynight === "N"
            ? lang === "en"
              ? "Night"
              : "야간"
            : hoveredPoint.daynight === "D"
              ? lang === "en"
                ? "Day"
                : "주간"
              : null,
          acq,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
        hint: firmsCauseHint(soundKind, lang),
      };
    }
    if (hoveredPoint.displayKind === "conflict-cluster") {
      return {
        kind: "polygon",
        title: hoveredPoint.name,
        detail: HOVER.aiWarZone(tensionLabel(hoveredPoint.tension, lang), lang),
        meta: HOVER.countSuffix(hoveredPoint.eventCount, lang),
        hint: HOVER.hintDetail(lang),
      };
    }
    if (hoveredPoint.displayKind === "tzeva-adom") {
      return {
        kind: "event",
        title: translateOrefTitle(hoveredPoint.title || hoveredPoint.region, labelLanguage),
        detail: tzevaUi("brand", labelLanguage),
        meta: hoveredPoint.active ? HOVER.active(lang) : hoveredPoint.alertDate,
      };
    }
    if (hoveredPoint.displayKind === "newfeeds-attack") {
      const sev = hoveredPoint.severity;
      const langKey = labelLanguage === "en" ? "en" : "ko";
      return {
        kind: "event",
        badge: severityLabel(sev, langKey),
        title: localizeNewfeedsTitle(hoveredPoint.title, labelLanguage),
        detail: [
          severityHint(sev, langKey),
          localizeNewfeedsCategory(hoveredPoint.category, labelLanguage),
          localizeNewfeedsLocation(hoveredPoint.location, labelLanguage),
        ]
          .filter(Boolean)
          .join(" · "),
        body: localizeNewfeedsSummary(hoveredPoint.summary, labelLanguage) || undefined,
        meta: `${hoveredPoint.sourceName} · ${NEWFEEDS_ATTRIBUTION_SHORT}`,
        hint: newfeedsUi("hoverHint", labelLanguage),
      };
    }
    if (hoveredPoint.displayKind === "ukraine-theater-intensity") {
      const sev = hoveredPoint.severity;
      const langKey = labelLanguage === "en" ? "en" : "ko";
      return {
        kind: "event",
        badge: severityLabel(sev, langKey),
        title: hoveredPoint.title,
        detail: [
          lang === "en" ? "Ukraine front intensity" : "우크라 전장 강도",
        ]
          .filter(Boolean)
          .join(" · "),
      };
    }
    if (hoveredPoint.displayKind === "china-theater-incident") {
      const dyad = CHINA_THEATER_DYAD_LABEL[hoveredPoint.dyad][lang];
      const sea = CHINA_THEATER_SEA_LABEL[hoveredPoint.sea][lang];
      const prov = neonIncidentHoverExtras(hoveredPoint, lang, dyad);
      return {
        kind: "event",
        badge: prov.badge,
        title: lang === "en" ? hoveredPoint.titleEn : hoveredPoint.titleKo,
        detail: sea,
        body: lang === "en" ? hoveredPoint.bodyEn : hoveredPoint.bodyKo,
        meta: [prov.metaExtra, "IRONSIGHT dens · SCS / ECS / WestPac"].filter(Boolean).join(" · "),
        hint: prov.hintExtra ?? (lang === "en" ? "Click to fly to location" : "클릭하면 해당 위치로 이동"),
      };
    }
    if (hoveredPoint.displayKind === "korea-missile-incident") {
      const kind = KOREA_MISSILE_KIND_LABEL[hoveredPoint.kind][lang];
      const anchor = KOREA_MISSILE_ANCHOR_LABEL[hoveredPoint.anchor][lang];
      const prov = neonIncidentHoverExtras(hoveredPoint, lang, kind);
      return {
        kind: "event",
        badge: prov.badge,
        title: lang === "en" ? hoveredPoint.titleEn : hoveredPoint.titleKo,
        detail: anchor,
        body: lang === "en" ? hoveredPoint.bodyEn : hoveredPoint.bodyKo,
        meta: [
          prov.metaExtra,
          lang === "en"
            ? "DPRK launch / event dens (no confirmed splash)"
            : "북한 발사·시험 발생지 (탄착 미확정)",
        ]
          .filter(Boolean)
          .join(" · "),
        hint: prov.hintExtra ?? (lang === "en" ? "Click to fly to location" : "클릭하면 해당 위치로 이동"),
      };
    }
    if (hoveredPoint.displayKind === "russia-strike-incident") {
      const kind = RUSSIA_STRIKE_KIND_LABEL[hoveredPoint.kind][lang];
      const prov = neonIncidentHoverExtras(hoveredPoint, lang, kind);
      return {
        kind: "event",
        badge: prov.badge,
        title: lang === "en" ? hoveredPoint.titleEn : hoveredPoint.titleKo,
        detail: lang === "en" ? "reported · unverified" : "보도 · 미확인",
        body: lang === "en" ? hoveredPoint.bodyEn : hoveredPoint.bodyKo,
        meta: [
          prov.metaExtra,
          lang === "en"
            ? "Ukraine → Russia strike hotspot (no confirmed trajectory)"
            : "우크라 → 러 타격 핫스팟 (궤적 미확정)",
        ]
          .filter(Boolean)
          .join(" · "),
        hint: prov.hintExtra ?? (lang === "en" ? "Click to fly to location" : "클릭하면 해당 위치로 이동"),
      };
    }
    if (hoveredPoint.displayKind === "europe-drone-incident") {
      const kind = DRONE_INCIDENT_KIND_LABEL[hoveredPoint.kind][lang];
      const prov = neonIncidentHoverExtras(hoveredPoint, lang, kind);
      return {
        kind: "event",
        badge: prov.badge,
        title: lang === "en" ? hoveredPoint.titleEn : hoveredPoint.titleKo,
        detail: lang === "en" ? "reported · unverified" : "보도 · 미확인",
        body: lang === "en" ? hoveredPoint.bodyEn : hoveredPoint.bodyKo,
        meta: [
          prov.metaExtra,
          lang === "en"
            ? "NATO airspace / airport drone incidents (attribution often unclear)"
            : "나토 영공·공항 드론 사건 (출처 불명·미확인 다수)",
        ]
          .filter(Boolean)
          .join(" · "),
        hint: prov.hintExtra ?? (lang === "en" ? "Click to fly to location" : "클릭하면 해당 위치로 이동"),
      };
    }
    if (hoveredPoint.displayKind === "conflict-event") {
      const copy = hoverCopyForCluster(hoveredPoint, labelLanguage);
      return {
        kind: "event",
        badge: copy.badge,
        title: copy.title,
        detail: copy.detail,
        body: copy.body,
        meta: copy.meta,
        hint: lang === "en" ? "Click to open a source / fly to location" : "클릭하면 출처를 열거나 해당 위치로 이동합니다",
      };
    }
    if (hoveredPoint.displayKind === "casualty-skull") {
      const place = hoveredPoint.admin1Name || hoveredPoint.id;
      if (isMediazonaCasualtyId(hoveredPoint.id)) {
        return {
          kind: "static",
          title: lang === "en" ? "Ukraine · named casualties" : "우크라 · 명의 사상자",
          detail: hoveredPoint.sourceAttribution || "Mediazona × BBC · CSIS",
          body: hoveredPoint.sourceHint,
          meta: hoveredPoint.killedLabel,
          hint:
            lang === "en"
              ? "Named RU KIA lower bound · CSIS WIA estimate"
              : "명의 확인 전사(하한) · CSIS 부상 추정",
        };
      }
      return {
        kind: "static",
        title: lang === "en" ? `Casualties · ${place}` : `사상자 · ${place}`,
        detail: hoveredPoint.sourceAttribution || hoveredPoint.sourceHint,
        body: hoveredPoint.sourceHint,
        meta: hoveredPoint.killedLabel,
        hint: lang === "en" ? "Casualty estimate" : "사상자 추정",
      };
    }
    if (hoveredPoint.displayKind === "ukraine-gdelt-neon") {
      return {
        kind: "event",
        badge: gdeltNewsAlertLabel(lang),
        title: formatGdeltNewsHeadline(hoveredPoint),
        detail: gdeltLocationTagLabel(hoveredPoint.eventTier, lang),
        meta: [hoveredPoint.country, hoveredPoint.eventDate].filter(Boolean).join(" · ") || undefined,
        hint: HOVER.hintView(lang),
      };
    }
    if (hoveredPoint.displayKind === "recon-sat-html") {
      const langKey = lang === "en" ? "en" : "ko";
      return {
        kind: "static",
        title: hoveredPoint.name,
        detail: [
          reconCountryLabel(hoveredPoint.country, langKey),
          reconSensorLabel(hoveredPoint.sensor, langKey),
          `${hoveredPoint.altKm.toFixed(0)} km`,
        ].join(" · "),
        hint:
          langKey === "en"
            ? "Theoretical horizon only — not imaging activity"
            : "이론상 가시권만 — 촬영 활동 아님",
      };
    }
    if (hoveredPoint.displayKind === "telegram-neon") {
      return {
        kind: "event",
        title: hoveredPoint.title || hoveredPoint.label,
        detail:
          lang === "en"
            ? `Telegram OSINT · ${hoveredPoint.label}`
            : `텔레그램 OSINT · ${hoveredPoint.label}`,
        meta: `@${hoveredPoint.id}`,
        hint: lang === "en" ? "Click to fly · half preview in Intel" : "클릭하면 이동 · 전문은 인텔 탭",
      };
    }
    if (hoveredPoint.displayKind === "gdelt-tag-html") {
      return {
        kind: "event",
        badge: `${gdeltNewsAlertLabel(lang)} · ${evidenceTierLabel("unverified", lang)}`,
        title: formatGdeltNewsHeadline(hoveredPoint),
        detail: gdeltLocationTagLabel(hoveredPoint.eventTier, lang),
        meta: [hoveredPoint.country, hoveredPoint.eventDate].filter(Boolean).join(" · ") || undefined,
        hint: HOVER.hintView(lang),
      };
    }

    const gdeltPoint = hoveredPoint as GlobePoint;
    return {
      kind: "event",
      badge: `${gdeltNewsAlertLabel(lang)} · ${evidenceTierLabel("unverified", lang)}`,
      title: formatGdeltNewsHeadline(gdeltPoint),
      detail: `${eventTierLabel(gdeltPoint.eventTier ?? "war", lang)}${
        isFreshEvent(gdeltPoint) ? HOVER.freshBreaking(lang) : ""
      }`,
      meta: gdeltPoint.country || gdeltPoint.category,
    };
  }

  if (hoveredPolygon) {
    // 국가 영토(country) 호버 카드는 띄우지 않는다 — 카드가 지도를 가린다(2026-12-19 필성 지시).
    // HoverCardLayer가 숨기는 기본(ocean) 카드로 돌려보낸다. 진영·기지·자원·재밍 등 다른 폴리곤 카드는 그대로 둔다.
    if (hoveredPolygon.polygonLayer === "country") {
      return {
        kind: "ocean",
        title: HOVER.ocean(lang),
        detail: HOVER.oceanDetail(lang),
      };
    }
    if (hoveredPolygon.polygonLayer === "allied-bloc") {
      const affiliation = alliedBlocAffiliationDetail(hoveredPolygon.bloc, lang);
      return {
        kind: "polygon",
        title: hoveredPolygon.name,
        detail: affiliation,
        badge: lang === "en" ? "Alliance bloc" : "진영 블록",
        meta: [
          hoveredPolygon.iso,
          hoveredPolygon.disputed
            ? lang === "en"
              ? "membership disputed / inactive"
              : "소속 논쟁·사실상 정지"
            : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
        body: alliedBlocMeaning(hoveredPolygon.bloc, lang),
        hint: HOVER.hintDetail(lang),
      };
    }
    if (hoveredPolygon.polygonLayer === "swing-bloc") {
      const country = swingBlocCountryByIso(hoveredPolygon.iso);
      if (country) return buildSwingBlocHoverCard(country, lang);
      return {
        kind: "polygon",
        title: hoveredPolygon.name,
        detail: lang === "en" ? SWING_BLOC_MODE_LABEL.en : SWING_BLOC_MODE_LABEL.ko,
        badge: lang === "en" ? "Swing · BRICS+ · hedging basket" : "스윙 · BRICS+ · 실리 한 묶음",
        meta: hoveredPolygon.iso,
        body:
          lang === "en"
            ? "Amber fill marks a Swing · BRICS+ country — a hedging basket separate from the adversarial West / Anti-West mode."
            : "앰버 채움은 서방 / 반서방 대항 구도와 다른 「스윙 및 브릭스」 한 묶음(실리·줄타기)임을 표시합니다.",
        hint: HOVER.hintDetail(lang),
      };
    }
    if (hoveredPolygon.polygonLayer === "axis-hub") {
      const title = axisHubDisplayName(hoveredPolygon.iso, hoveredPolygon.name, lang);
      return {
        kind: "polygon",
        title,
        detail:
          lang === "en"
            ? "CRINK axis hub country"
            : "CRINK 축 허브 국가",
        badge: lang === "en" ? "Axis hub" : "축 허브",
        meta: hoveredPolygon.iso,
        body:
          lang === "en"
            ? "One of the four CRINK hubs (China, Russia, Iran, North Korea). Red fill marks the hub outline — not a formal alliance treaty."
            : "CRINK 네 나라(중국·러시아·이란·북한) 축 허브입니다. 빨간 면은 허브 윤곽이며, 공식 동맹 조약 표시가 아닙니다.",
        hint: HOVER.hintDetail(lang),
      };
    }
    if (hoveredPolygon.polygonLayer === "axis-satellite") {
      return {
        kind: "polygon",
        title: hoveredPolygon.name,
        detail:
          lang === "en"
            ? "CRINK-aligned partner / spoke"
            : "CRINK 축 연계·협력국",
        badge: lang === "en" ? "Axis partner" : "축 연계국",
        meta: hoveredPolygon.iso,
        body:
          lang === "en"
            ? "Painted in the same red family as CRINK hubs, but lighter — a partner/spoke in the axis sketch, not a formal CRINK member."
            : "CRINK 허브와 같은 빨강 계열이지만 더 옅게 칠합니다. 축 관계망의 연계·협력국이며, CRINK 본국은 아닙니다.",
        hint: HOVER.hintDetail(lang),
      };
    }
    if (hoveredPolygon.polygonLayer === "military-base") {
      return {
        kind: "polygon",
        title: hoveredPolygon.name,
        detail: HOVER.militaryBase(lang, hoveredPolygon.country),
        meta: [hoveredPolygon.component, hoveredPolygon.state, hoveredPolygon.country]
          .filter(Boolean)
          .join(" · ") || undefined,
      };
    }
    if (hoveredPolygon.polygonLayer === "resource-deposit") {
      return {
        kind: "polygon",
        title: hoveredPolygon.name,
        detail: hoveredPolygon.mineral,
        meta: [
          hoveredPolygon.country,
          lang === "en" ? "deposit footprint" : "매장 윤곽",
        ]
          .filter(Boolean)
          .join(" · "),
        hint:
          lang === "en"
            ? "Approximate deposit extent (curated outline)"
            : "매장 범위 개략 윤곽 (큐레이션)",
      };
    }
    if (hoveredPolygon.polygonLayer === "missile-silo-field") {
      return {
        kind: "polygon",
        title: hoveredPolygon.gridId || hoveredPolygon.name,
        detail: lang === "en" ? "PLARF survey grid cell" : "PLARF 후보 조사 격자",
        meta: lang === "en" ? "not a confirmed silo" : "확인 사일로 아님",
        hint:
          lang === "en"
            ? "Area screened for candidate sites — disjoint from known silo fields"
            : "새 후보지 탐색 범위 · 확인된 사일로군과 겹치지 않음",
      };
    }
    if (hoveredPolygon.polygonLayer === "missile-belt") {
      const isNavalDomain = hoveredPolygon.domain === "naval";
      const theaterLabel = isNavalDomain
        ? lang === "en"
          ? "Russia Northern Fleet (naval)"
          : "러시아 북방함대 (해군)"
        : hoveredPolygon.theater === "china"
          ? lang === "en"
            ? "China PLARF belt"
            : "중국 PLARF 벨트"
          : hoveredPolygon.theater === "russia"
            ? lang === "en"
              ? "Russia RVSN belt"
              : "러시아 RVSN 벨트"
            : hoveredPolygon.theater === "iran"
              ? lang === "en"
                ? "Iran missile belt"
                : "이란 미사일 벨트"
              : lang === "en"
                ? "North Korea missile belt"
                : "북한 미사일 벨트";
      const metaLabel = isNavalDomain
        ? lang === "en"
          ? "naval bastion / strike-range sector (not RVSN)"
          : "해군 벤트·사거리권 (RVSN 아님)"
        : hoveredPolygon.theater === "china"
          ? lang === "en"
            ? "confirmed silo-field complex"
            : "확인 사일로군 단지"
          : hoveredPolygon.theater === "russia"
            ? lang === "en"
              ? "RVSN army / division garrison belt"
              : "RVSN 군단·사단 주둔 벨트"
            : lang === "en"
              ? "evaluative basing belt"
              : "평가용 배치 벨트";
      return {
        kind: "polygon",
        title: lang === "en" ? hoveredPolygon.nameEn : hoveredPolygon.name,
        detail: theaterLabel,
        meta: metaLabel,
        hint: lang === "en" ? hoveredPolygon.noteEn : hoveredPolygon.noteKo,
      };
    }
    if (hoveredPolygon.polygonLayer === "conflict-zone") {
      return {
        kind: "polygon",
        title: hoveredPolygon.name,
        detail: HOVER.aiWarZone(tensionLabel(hoveredPolygon.tension, lang), lang),
        meta: HOVER.countSuffix(hoveredPolygon.eventCount, lang),
      };
    }
    if (hoveredPolygon.polygonLayer === "gps-jam") {
      const pct = Math.round(hoveredPolygon.ratio * 100);
      const sw = gpsJamSpaceWeather ?? null;
      const swBadge = sw ? (lang === "en" ? sw.badgeEn : sw.badgeKo) : undefined;
      const swWarning = sw ? (lang === "en" ? sw.warningEn : sw.warningKo) : null;
      return {
        kind: "polygon",
        title:
          lang === "en"
            ? `GPS interference · ${pct}%`
            : `GPS 재밍 추정 · ${pct}%`,
        detail: gpsJamLevelLabel(hoveredPolygon.level, lang),
        badge: swBadge,
        meta:
          lang === "en"
            ? `${hoveredPolygon.total} aircraft · H3 · ${gpsJamDate ?? "—"}`
            : `관측 ${hoveredPolygon.total}대 · H3 · ${gpsJamDate ?? "—"}`,
        hint: swWarning ? `${swWarning} · ${gpsJamDisclaimer(lang)}` : gpsJamDisclaimer(lang),
      };
    }
    if (isUkraineViinaPolygonLayer(hoveredPolygon.polygonLayer)) {
      const status =
        hoveredPolygon.polygonLayer === "ukraine-ru"
          ? HOVER.uaRu(lang)
          : hoveredPolygon.polygonLayer === "ukraine-ua"
            ? HOVER.uaUa(lang)
            : HOVER.uaContested(lang);
      return {
        kind: "polygon",
        title: hoveredPolygon.name || status,
        detail: HOVER.ukraineFront(status, lang),
        meta: hoveredPolygon.adm1 || hoveredPolygon.nameLong || undefined,
        hint: HOVER.hintView(lang),
      };
    }
  }

  if (hoveredPath) {
    // 미사일·발사체 낙하 위험구역 경로는 일반 항행경보·군사통제구역보다 먼저 본다
    if (isLaunchHazardPath(hoveredPath)) {
      const zone = findLaunchHazardZone(launchHazards ?? [], hoveredPath);
      if (zone) {
        const lang = labelLanguage === "en" ? "en" : "ko";
        return {
          kind: "military-zone",
          title: launchHazardCardTitle(zone, lang),
          badge: launchHazardWordingLabel(zone.kind, lang),
          rows: launchHazardHoverRows(zone, lang),
          meta: launchHazardMetaLine(zone, lang) ?? undefined,
          hint: `${LAUNCH_HAZARD_DISCLAIMER[lang]} · ${lang === "en" ? "Click for brief" : "클릭 · 전문"}`,
          tone: "tactical",
        };
      }
    }
    // 군사훈련·통제구역 경로는 일반 항행경보보다 먼저 본다 — 같은 보라색 카드로 묶이면 안 된다
    if (isMilitaryZonePath(hoveredPath)) {
      const zone = findMilitaryZone(buildMilitaryWarningZones(navareaFeatures), hoveredPath);
      if (zone) {
        return {
          kind: "military-zone",
          title: zone.waters || `NAVAREA ${zone.region}`,
          badge: labelLanguage === "en" ? "Military exercise zone" : "군사훈련 통제구역",
          rows: militaryZoneHoverRows(zone, labelLanguage),
          meta: militaryZoneMetaLine(zone, labelLanguage) ?? undefined,
          hint: labelLanguage === "en" ? "Click for brief" : "클릭 · 전문 브리프",
        };
      }
    }
    const navareaHit = findNavareaFeature(navareaFeatures, hoveredPath);
    if (navareaHit) {
      const shortDesc =
        navareaHit.description.length > 160
          ? `${navareaHit.description.slice(0, 157)}â¦`
          : navareaHit.description;
      return {
        kind: "path",
        title: `NAVAREA ${navareaHit.region} · ${navareaHit.id}`,
        detail:
          labelLanguage === "en"
            ? "In-force navigational warning"
            : "항행경보 · 보라색 구역",
        body: navareaHit.areaHint || shortDesc || undefined,
        meta: [navareaHit.source.toUpperCase(), navareaHit.geometryType]
          .filter(Boolean)
          .join(" · "),
        hint: labelLanguage === "en" ? "Click for brief" : "클릭 · 전보 브리프",
      };
    }
    const exerciseHit = findMilitaryExercise(displayMilitaryExercises, hoveredPath);
    if (exerciseHit) {
      const lang = labelLanguage === "en" ? "en" : "ko";
      const domain = exerciseDomain(exerciseHit);
      return {
        kind: "military-zone",
        title: exerciseHit.title,
        badge: exerciseDomainLabel(domain, lang),
        rows: militaryExerciseHoverRows(exerciseHit, lang),
        meta: exerciseApproxNote(lang),
        hint: lang === "en" ? "Click for brief" : "클릭 · 전보 브리프",
        tone: domain,
      };
    }
    const ukmtoHit = findUkmtoIncident(ukmtoIncidents, hoveredPath);
    if (ukmtoHit) {
      return {
        kind: "path",
        title: `UKMTO · ${ukmtoHit.incidentTypeName}`,
        detail:
          labelLanguage === "en"
            ? "Merchant vessel security warning"
            : "상선 보안 경보 · 흑백 빗금",
        body: ukmtoHit.place || ukmtoHit.detail || undefined,
        meta: [ukmtoHit.vesselType, ukmtoHit.pinColour].filter(Boolean).join(" · ") || undefined,
        hint: labelLanguage === "en" ? "Click for brief" : "클릭 · 전보 브리프",
      };
    }
    const dispute =
      hoveredPath.kind === "dispute-zone" || hoveredPath.kind === "dispute-hatch"
        ? disputeFromPath(hoveredPath)
        : undefined;
    if (dispute) {
      const overview = disputeOverviews.get(dispute.id);
      const overviewText = overview?.overviewKo
        ? truncateOverview(overview.overviewKo)
        : dispute.note || undefined;
      return {
        kind: "path",
        title: dispute.name,
        detail: HOVER.disputeBorder(
          hatchStyleLabelLocalized(getDisputeHatchStyle(dispute), lang, Boolean(dispute && isCombatHazard(dispute))),
          lang,
        ),
        body: overviewText,
        meta: `${isCombatHazard(dispute) ? HOVER.combatPrefix(lang) : ""}${HOVER.tensionPrefix(
          tensionLabel(dispute.tension, lang),
          lang,
        )}${
          dispute.categories.length ? ` · ${dispute.categories.map((category) => disputeCategoryLabel(category, lang)).join(" · ")}` : ""
        }${overview?.parties?.length ? ` · ${overview.parties.join(" · ")}` : ""}`,
        hint: HOVER.hintDetail(lang),
      };
    }

    /** CRINK 축 점선 — 마우스 옆에서 관계 종류·상대를 바로 읽게 */
    if (hoveredPath.kind === "axis-link") {
      const meta = hoveredPath.meta ?? {};
      const mode = meta.mode === "arms" ? "arms" : "network";
      const relationRaw = typeof meta.relationKind === "string" ? meta.relationKind : "";
      const relationKind = (
        ["patronage", "arms", "energy", "hybrid", "diplomatic"] as const
      ).includes(relationRaw as AxisRelationKind)
        ? (relationRaw as AxisRelationKind)
        : mode === "arms"
          ? "arms"
          : null;
      const fromName =
        typeof meta.fromName === "string" && meta.fromName
          ? meta.fromName
          : typeof meta.from === "string"
            ? meta.from
            : "";
      const toName =
        typeof meta.toName === "string" && meta.toName
          ? meta.toName
          : typeof meta.to === "string"
            ? meta.to
            : "";
      const pair =
        fromName && toName ? `${fromName} â ${toName}` : undefined;
      const kindLabel = relationKind
        ? axisRelationKindLabel(relationKind, labelLanguage === "en" ? "en" : "ko")
        : null;
      const statusLabel = corridorStatusLabel(
        typeof meta.status === "string" ? meta.status : null,
        labelLanguage === "en" ? "en" : "ko",
      );

      if (mode === "arms") {
        const category =
          typeof meta.category === "string" && meta.category ? meta.category : null;
        const tiv = typeof meta.tiv === "number" ? meta.tiv : null;
        const count = typeof meta.count === "number" ? meta.count : null;
        const years = typeof meta.years === "string" ? meta.years : null;
        const metaBits = [
          pair,
          statusLabel,
          tiv != null ? `TIV ${tiv}` : null,
          count != null
            ? labelLanguage === "en"
              ? `${count} deals`
              : `${count}건`
            : null,
          years,
        ].filter(Boolean);
        return {
          kind: "path",
          title:
            fromName && toName
              ? `${fromName} â ${toName}`
              : hoveredPath.name || pathKindLabel("axis-link", lang),
          detail:
            labelLanguage === "en"
              ? `Axis arms transfer${category ? ` · ${category}` : ""}${statusLabel ? ` · ${statusLabel}` : ""}`
              : `축 무기이전${category ? ` · ${category}` : ""}${statusLabel ? ` · ${statusLabel}` : ""}`,
          body:
            statusLabel && meta.status === "under-construction"
              ? labelLanguage === "en"
                ? "Route geometry is mapped, but this corridor is still under construction — no completion glint."
                : "실측 경로로 표시하지만 아직 건설중이라 완공 글린트는 없습니다."
              : labelLanguage === "en"
                ? "Dashed arc · registered conventional transfer summary between axis partners."
                : "점선 · 축 파트너 사이 등록된 재래식 이전 요약입니다.",
          meta: metaBits.length ? metaBits.join(" · ") : undefined,
        };
      }

      const distanceMeta =
        hoveredPath.lengthKm && Number.isFinite(hoveredPath.lengthKm)
          ? HOVER.pathLength(hoveredPath.lengthKm.toLocaleString(), lang)
          : undefined;
      return {
        kind: "path",
        title: hoveredPath.name || pathKindLabel("axis-link", lang),
        detail:
          labelLanguage === "en"
            ? `Axis link${kindLabel ? ` · ${kindLabel}` : ""}${statusLabel ? ` · ${statusLabel}` : ""}`
            : `축 관계망 점선${kindLabel ? ` · ${kindLabel}` : ""}${statusLabel ? ` · ${statusLabel}` : ""}`,
        body:
          statusLabel && meta.status === "under-construction"
            ? labelLanguage === "en"
              ? "Mapped corridor still under construction — shown without completion glint."
              : "실측 회랑이지만 아직 건설중 — 완공 글린트 없이 표시합니다."
            : relationKind
              ? axisRelationKindBlurb(relationKind, labelLanguage === "en" ? "en" : "ko")
              : labelLanguage === "en"
                ? "Dashed arc linking CRINK hubs and partners."
                : "CRINK 허브·파트너를 잇는 점선입니다.",
        meta: [pair, statusLabel, distanceMeta].filter(Boolean).join(" · ") || undefined,
      };
    }

    if (hoveredPath.kind === "strategic-corridor") {
      const meta = hoveredPath.meta ?? {};
      const statusLabel = corridorStatusLabel(
        typeof meta.status === "string" ? meta.status : null,
        labelLanguage === "en" ? "en" : "ko",
      );
      const category =
        typeof meta.category === "string" ? meta.category : null;
      const rank =
        typeof meta.scalerank === "number"
          ? meta.scalerank
          : typeof hoveredPath.scalerank === "number"
            ? hoveredPath.scalerank
            : null;
      const legMode =
        typeof meta.legMode === "string" ? meta.legMode : null;
      const legLabel = corridorLegModeLabel(legMode, lang);
      const distanceMeta =
        hoveredPath.lengthKm && Number.isFinite(hoveredPath.lengthKm)
          ? HOVER.pathLength(hoveredPath.lengthKm.toLocaleString(), lang)
          : undefined;
      const categoryLabel =
        category === "military-logistics"
          ? labelLanguage === "en"
            ? "Military logistics"
            : "군수 이송"
          : category === "sanctions-evasion"
            ? labelLanguage === "en"
              ? "Sanctions evasion"
              : "제재 우회"
            : labelLanguage === "en"
              ? "Logistics corridor"
              : "전략 물류 회랑";
      return {
        kind: "path",
        title:
          hoveredPath.name ||
          pathKindLabel("strategic-corridor", lang, {
            legMode: legMode ?? undefined,
          }),
        detail: [
          categoryLabel,
          statusLabel,
          rank != null ? `rank ${rank}` : null,
          legLabel,
          meta.gaugeBreak === 1
            ? labelLanguage === "en"
              ? "gauge-break"
              : "궤간변경"
            : meta.euRailGateway === 1
              ? labelLanguage === "en"
                ? "EU gateway"
                : "EU 게이트웨이"
              : null,
        ]
          .filter(Boolean)
          .join(" · "),
        body:
          statusLabel && meta.status === "under-construction"
            ? labelLanguage === "en"
              ? "Mapped corridor still under construction — shown without completion glint."
              : "실측 회랑이지만 아직 건설중 — 완공 글린트 없이 표시합니다."
            : legMode === "sea"
              ? labelLanguage === "en"
                ? "Sea leg of a strategic logistics corridor — not a commercial shipping lane."
                : "전략 물류 회랑의 해상 구간입니다. 상업 해상 항로와는 다릅니다."
              : labelLanguage === "en"
                ? "Land / rail logistics corridor — click for ton-km · Comtrade dual signal."
                : "육상·철도 물류 회랑입니다. 클릭 시 ton-km · Comtrade 이중 신호.",
        meta: distanceMeta,
        hint: HOVER.hintDetail(lang),
      };
    }

    if (hoveredPath.kind === "strategic-support-arrow") {
      const mode =
        typeof hoveredPath.meta?.mode === "string"
          ? hoveredPath.meta.mode
          : null;
      const isEconomy = mode === "economy-axis";
      return {
        kind: "path",
        title:
          hoveredPath.name ||
          pathKindLabel("strategic-support-arrow", lang, {
            mode: mode ?? undefined,
          }),
        detail: isEconomy
          ? labelLanguage === "en"
            ? "Geo-economy axis"
            : "지경학 축"
          : labelLanguage === "en"
            ? "Strategic support link"
            : "전략지원 축",
        body: isEconomy
          ? labelLanguage === "en"
            ? "Energy · trade · payment axis between hubs."
            : "허브 간 에너지·무역·결제 축입니다."
          : labelLanguage === "en"
            ? "Allied posture support link between facilities."
            : "동맹 거점 간 전략지원 연결입니다.",
        hint: HOVER.hintDetail(lang),
      };
    }

    if (
      hoveredPath.kind === "shipping-lane" ||
      hoveredPath.kind === "maritime-route"
    ) {
      return {
        kind: "path",
        title: hoveredPath.name || pathKindLabel(hoveredPath.kind, lang),
        detail: pathKindLabel(hoveredPath.kind, lang),
        body:
          labelLanguage === "en"
            ? "Commercial shipping lane — not a land logistics corridor."
            : "상업 해상 항로입니다. 육상·전략 물류 회랑과 다릅니다.",
        meta:
          hoveredPath.lengthKm && Number.isFinite(hoveredPath.lengthKm)
            ? HOVER.pathLength(hoveredPath.lengthKm.toLocaleString(), lang)
            : undefined,
        hint: HOVER.hintDetail(lang),
      };
    }

    const detail = pathKindLabel(hoveredPath.kind, lang, {
      legMode:
        typeof hoveredPath.meta?.legMode === "string"
          ? hoveredPath.meta.legMode
          : undefined,
      mode:
        typeof hoveredPath.meta?.mode === "string"
          ? hoveredPath.meta.mode
          : undefined,
    });
    const distanceMeta =
      hoveredPath.lengthKm && Number.isFinite(hoveredPath.lengthKm)
        ? HOVER.pathLength(hoveredPath.lengthKm.toLocaleString(), lang)
        : undefined;
    if (
      hoveredPath.kind === "neptun-trail" ||
      hoveredPath.kind === "neptun-projection" ||
      hoveredPath.kind === "neptun-trail-archived"
    ) {
      return {
        kind: "path",
        title: hoveredPath.name || detail,
        detail,
        meta: distanceMeta,
        body:
          hoveredPath.kind === "neptun-projection"
            ? HOVER.neptunProjection(lang)
            : HOVER.neptunTrailBody(lang),
      };
    }
    return {
      kind: "path",
      title: hoveredPath.name || detail,
      detail,
      meta: distanceMeta,
    };
  }
  if (hoverGlobeCoords) {
    const ocean = lookupOceanName(
      hoverGlobeCoords.lat,
      hoverGlobeCoords.lng,
      labelLanguage,
    );
    return {
      kind: "ocean",
      title: ocean.title,
      detail: ocean.detail,
    };
  }

  return {
    kind: "ocean",
    title: HOVER.ocean(lang),
    detail: HOVER.oceanDetail(lang),
  };
}

/** 지구본 호버 카드 — buildHoverCard 순수 함수를 useMemo로 감싼 얇은 훅 */
export function useHoverCard(params: HoverCardParams): HoverCard {
  const {
    disputeFromPath,
    disputeOverviews,
    hoveredCarrier,
    hoveredMilAircraft,
    civAircraft,
    hoverGlobeCoords,
    hoveredNeptunThreat,
    hoveredPath,
    hoveredPoint,
    hoveredPolygon,
    labelLanguage,
    gpsJamDate,
    gpsJamSpaceWeather,
    ukmtoIncidents,
    navareaFeatures,
    displayMilitaryExercises,
  } = params;

  return useMemo<HoverCard>(
    () =>
      buildHoverCard({
        disputeFromPath,
        disputeOverviews,
        hoveredCarrier,
        hoveredMilAircraft,
        civAircraft,
        hoverGlobeCoords,
        hoveredNeptunThreat,
        hoveredPath,
        hoveredPoint,
        hoveredPolygon,
        labelLanguage,
        gpsJamDate,
        gpsJamSpaceWeather,
        ukmtoIncidents,
        navareaFeatures,
        displayMilitaryExercises,
      }),
    [
      disputeFromPath,
      disputeOverviews,
      hoveredCarrier,
      hoveredMilAircraft,
      civAircraft,
      hoverGlobeCoords,
      hoveredNeptunThreat,
      hoveredPath,
      hoveredPoint,
      hoveredPolygon,
      labelLanguage,
      gpsJamDate,
      gpsJamSpaceWeather,
      ukmtoIncidents,
      navareaFeatures,
      displayMilitaryExercises,
    ],
  );
}
