import type { UkraineControlZone, UkraineSettlement } from "@/data/geoTypes";
import { getGlobeLod, type GlobeLodTier } from "@/lib/globeLod";
import {
  getUkraineSettlementTier,
  isUkraineSettlementLabelVisible,
  UA_SETTLEMENT_MAX_VISIBLE_ALTITUDE,
} from "@/lib/ukraineSettlementLabels";
import { filterViinaSettlementLabelsByViewport, VIINA_SETTLEMENT_LABEL_BUDGET } from "@/lib/viinaLod";
import { getLodEffectiveAltitude } from "@/lib/zoomScale";

type ViewState = { lat: number; lng: number; altitude: number };

function longitudeDistance(a: number, b: number) {
  const diff = Math.abs(a - b);
  return Math.min(diff, 360 - diff);
}

function pointDistanceDeg(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const latDist = Math.abs(a.lat - b.lat);
  const lngDist = longitudeDistance(a.lng, b.lng);
  return Math.sqrt(latDist ** 2 + lngDist ** 2);
}

function frontlineBufferDeg(altitude: number): number {
  const a = getLodEffectiveAltitude(altitude);
  if (a > UA_SETTLEMENT_MAX_VISIBLE_ALTITUDE) return 0.55;
  if (a > 0.1) return 0.32;
  return 0.2;
}

/** regional 이상 — 전선 인접 거주지 라벨 상한 */
function maxSettlementLabelCount(altitude: number, tier: GlobeLodTier): number {
  if (tier === "near") return VIINA_SETTLEMENT_LABEL_BUDGET.near;
  if (tier === "village") return VIINA_SETTLEMENT_LABEL_BUDGET.village;
  const a = getLodEffectiveAltitude(altitude);
  if (a <= 0.72) return 10;
  return 8;
}

function settlementViewportRadiusDeg(altitude: number, bufferDeg: number, tier: GlobeLodTier): number {
  if (tier === "near" || tier === "village") return 0;
  const a = getLodEffectiveAltitude(altitude);
  if (a <= 0.28) return bufferDeg + 0.22;
  return bufferDeg + 0.35;
}

const TIER_RANK = { megacity: 4, city: 3, town: 2, village: 1 } as const;

type RankedCombatSettlement = UkraineSettlement & { tierRank: number };

/**
 * 근접 티어 라벨용 tierRank 사본 — 부를 때마다 새 객체를 만들면
 * useStableArray가 같은 선택을 다른 목록으로 보고 마커를 매번 다시 만든다.
 * 원본 정착지 객체당 한 번만 만들어 재사용한다(내용은 그대로다).
 */
const rankedCombatSettlementCopies = new WeakMap<UkraineSettlement, RankedCombatSettlement>();
function asRankedCombatSettlement(settlement: UkraineSettlement): RankedCombatSettlement {
  const cached = rankedCombatSettlementCopies.get(settlement);
  if (cached) return cached;
  const ranked: RankedCombatSettlement = {
    ...settlement,
    tierRank: TIER_RANK[getUkraineSettlementTier(settlement.population)],
  };
  rankedCombatSettlementCopies.set(settlement, ranked);
  return ranked;
}

function buildHostileCenters(
  settlements: UkraineSettlement[],
  zones: UkraineControlZone[],
): { lat: number; lng: number }[] {
  const centers: { lat: number; lng: number }[] = [];
  for (const zone of zones) {
    if (zone.controlStatus === "RU" || zone.controlStatus === "CONTESTED") {
      centers.push(zone.center);
    }
  }
  for (const settlement of settlements) {
    if (settlement.controlStatus === "RU" || settlement.controlStatus === "CONTESTED") {
      centers.push({ lat: settlement.lat, lng: settlement.lng });
    }
  }
  return centers;
}

function isNearHostileFront(
  settlement: UkraineSettlement,
  hostileCenters: { lat: number; lng: number }[],
  bufferDeg: number,
): boolean {
  if (hostileCenters.length === 0) return false;
  const point = { lat: settlement.lat, lng: settlement.lng };
  return hostileCenters.some((center) => pointDistanceDeg(point, center) <= bufferDeg);
}

/**
 * 전선 인접 거주지만 라벨 표시 (요충지·대도시 자동 전역 표시 없음).
 */
export function isCombatRelevantSettlement(
  settlement: UkraineSettlement,
  hostileCenters: { lat: number; lng: number }[],
  altitude: number,
): boolean {
  const tier = getUkraineSettlementTier(settlement.population);
  if (!isUkraineSettlementLabelVisible(tier, altitude)) return false;

  if (settlement.controlStatus === "CONTESTED") {
    return isNearHostileFront(settlement, hostileCenters, frontlineBufferDeg(altitude));
  }

  const lod = getGlobeLod(altitude);
  if (
    (lod.tier === "near" || lod.tier === "village") &&
    settlement.controlStatus === "RU" &&
    isUkraineSettlementLabelVisible(tier, altitude)
  ) {
    return true;
  }

  const bufferDeg = frontlineBufferDeg(altitude);
  return isNearHostileFront(settlement, hostileCenters, bufferDeg);
}

export function isStrategicUkraineSettlement(
  settlement: Pick<UkraineSettlement, "name" | "population">,
): boolean {
  const tier = getUkraineSettlementTier(settlement.population);
  return tier === "megacity" || tier === "city";
}

/** 같은 zone 객체면 같은 라벨 객체를 돌려준다 — 호출마다 새 객체면 하류 목록 참조가 매번 바뀐다 */
const zoneSettlementLabels = new WeakMap<UkraineControlZone, UkraineSettlement>();

export function zoneToSettlementLabel(zone: UkraineControlZone): UkraineSettlement {
  const cached = zoneSettlementLabels.get(zone);
  if (cached) return cached;
  const label: UkraineSettlement = {
    geonameId: zone.geonameId || zone.id,
    name: zone.name,
    nameLong: zone.nameLong,
    lat: zone.center.lat,
    lng: zone.center.lng,
    adm1: zone.adm1 ?? null,
    adm2: zone.adm2 ?? null,
    population: zone.population ?? null,
    controlStatus: zone.controlStatus,
  };
  zoneSettlementLabels.set(zone, label);
  return label;
}

export function buildCombatSettlementCandidates(
  settlements: UkraineSettlement[],
  zones: UkraineControlZone[],
): UkraineSettlement[] {
  if (settlements.length > 0) return settlements;

  return zones
    .filter((zone) => zone.controlStatus === "RU" || zone.controlStatus === "CONTESTED")
    .map(zoneToSettlementLabel);
}

export function filterCombatSettlementsForView(
  settlements: UkraineSettlement[],
  zones: UkraineControlZone[],
  view: ViewState,
  altitude: number,
): UkraineSettlement[] {
  const candidates = buildCombatSettlementCandidates(settlements, zones);
  const hostileCenters = buildHostileCenters(settlements, zones);
  const bufferDeg = frontlineBufferDeg(altitude);
  const { tier } = getGlobeLod(altitude);
  const maxCount = maxSettlementLabelCount(altitude, tier);
  const viewportRadius = settlementViewportRadiusDeg(altitude, bufferDeg, tier);

  const filtered = candidates.filter((settlement) => {
    if (!isCombatRelevantSettlement(settlement, hostileCenters, altitude)) return false;
    if (tier === "near" || tier === "village") return true;
    return pointDistanceDeg(settlement, view) <= viewportRadius;
  });

  if (tier === "near" || tier === "village") {
    return filterViinaSettlementLabelsByViewport(
      filtered.map(asRankedCombatSettlement),
      tier,
      view.lat,
      view.lng,
    );
  }

  return filtered
    .slice()
    .sort((a, b) => {
      const tierDiff =
        TIER_RANK[getUkraineSettlementTier(b.population)] -
        TIER_RANK[getUkraineSettlementTier(a.population)];
      if (tierDiff !== 0) return tierDiff;
      return pointDistanceDeg(a, view) - pointDistanceDeg(b, view);
    })
    .slice(0, maxCount);
}
