import { LAB_UI } from "@/lib/labFlag";
import type { LayerPrefs } from "@/lib/layerPrefs";

/**
 * 지도 백과 레이어 — 2026-11-10 제품에서 뺐다.
 * 발전소·철도·케이블·사일로·국경선처럼 속보와 맞춰 볼 원본이 아닌 층이다.
 * 데이터 파일은 저장소에서 지웠고, `NEXT_PUBLIC_LAB=1`로도 다시 켜지지 않는다.
 * 대만·북한 미사일 같은 미시 속보 핀 스위치도 체크박스에서는 숨긴다.
 * 소식 자체는 전장 핀(showConflictTheater*)으로 남긴다. 그 스위치는 여기 없다.
 *
 * 2026-12-27 — 관측창 우측 핵심 범례 11개(`src/lib/observeLegend.ts`)가 쓰는 LayerPrefs 키 20개 중
 * 이 목록에 남아 있던 16개를 해제했다(해저케이블·해상 항로·데이터센터·IXP·유·가스·해저 배관·
 * GEM 발전소 8종·LNG 터미널). 이 16개가 여기 있어서 운영 사이트에서 11개 중 7개가
 * `enforceLabTier`에 걸려 조용히 꺼졌다(필성 제보 「11개에서도 4개밖에 안켜짐」).
 * 121 전체 범례의 다른 실험실 키와 GEM 광산·산업 7종은 그대로 막아 둔다.
 *
 * 2026-12-27 (2) — 전술창(2키) 「전쟁의 양상」 해제. 실제 데이터가 들어오는 세 키만 풀었다:
 *  · showWarZones            — Natural Earth 분쟁 + 활성 전투 전선 38곳(실데이터)
 *  · showConflictZones       — Natural Earth 분쟁 + GDELT 전투 뉴스 밀집 휴리스틱(/api/layers/conflict-zones)
 *  · showEuropeDroneIncidents — 유럽·나토 영공 드론 침범(GDELT 속보 + 큐레이션 11건)
 * UCDP(showUcdpEvents)는 저장소에 실데이터가 없다(데모 15건·수집 미실행 → sourceCatalog blocked).
 * 북한 미사일·중국 대치 등 레거시 네온은 통합 전장 이벤트(showConflictEvents)로 대체돼
 * `stripLegacyConflictPrefs`가 항상 OFF로 내리므로 실험실에 그대로 둔다.
 */
export const LAB_LAYER_KEYS = [
  "showAlliedLogisticsCorridors",
  "showArmsEmbargo",
  "showAustraliaMilitaryBases",
  "showBriTradeConnectivity",
  "showChinaJapanIncidents",
  "showChinaPhilippinesIncidents",
  "showChinaTaiwanIncidents",
  "showCrinkInfraAeroway",
  "showCrinkInfraBorder",
  "showCrinkInfraCheckpoint",
  "showCrinkInfraDams",
  "showCrinkInfraHarbour",
  "showCrinkInfraPipeline",
  "showCrinkInfraPower",
  "showCrinkInfraPowerLine",
  "showCrinkInfraRail",
  "showCrinkInfraRoad",
  "showCstoBloc",
  "showCriticalNodes",
  "showCyberIncidents",
  "showDiplomaticTension",
  "showEastAsiaAdiz",
  "showEasternNatoMilitaryBases",
  "showEconomicCenters",
  "showElectionEvents",
  "showGdeltAlliance",
  "showGdeltDiplomatic",
  "showGdeltOceanCompetition",
  "showGdeltProtests",
  "showGemCement",
  "showGemChemicals",
  "showGemCoalMines",
  "showGemCoalTerminals",
  "showGemIronOre",
  "showGemOilGasExtraction",
  "showGemSteel",
  "showGscpiGauge",
  "showGtaInterventions",
  "showIntelHotspots",
  "showIslandChains",
  "showJapanMilitaryBases",
  "showLogisticsRisk",
  "showLogisticsStress",
  "showLsibBoundary",
  "showMissileSiloFields",
  "showMissileSilos",
  "showMissileTestSites",
  "showNorthKoreaMissileTests",
  "showNuclearSites",
  "showPhilippinesMilitaryBases",
  "showRailGlow",
  "showReconSatellites",
  "showReefWatch",
  "showRefugeeCamps",
  "showResources",
  "showRokMilitaryBases",
  "showSanctionsEntities",
  "showSanctionsEvasionCorridors",
  "showSesChip",
  "showSpaceLaunches",
  "showStrategicCorridors",
  "showStrategicMissileBases",
  "showSubmarineTunnels",
  "showTaiwanMilitaryBases",
  "showUcdpEvents",
  "showUsChinaIncidents",
  "showUsDfcSupplyChain",
  "showWeeklyShipMoves",
] as const satisfies readonly (keyof LayerPrefs)[];

const LAB_SET: ReadonlySet<string> = new Set(LAB_LAYER_KEYS);

export function isLabLayerKey(key: string): boolean {
  return LAB_SET.has(key);
}

/** 뺀 레이어는 항상 강제 OFF. lab 플래그로 되살리지 않는다. */
export function enforceLabTier(prefs: LayerPrefs, _lab: boolean = LAB_UI): LayerPrefs {
  void _lab;
  const rec = prefs as unknown as Record<string, unknown>;
  if (!LAB_LAYER_KEYS.some((k) => rec[k] === true)) return prefs;
  const next = { ...rec };
  for (const k of LAB_LAYER_KEYS) next[k] = false;
  return next as unknown as LayerPrefs;
}

/**
 * 레이어 패널 항목 id 중 실험실에 해당하는 것. 패널 항목은 여러 pref를 묶거나 이름이 달라
 * pref 키로 바로 환원되지 않아 id로 따로 적는다. (키 이름과 같은 id는 kebab-case 변환으로도 매칭됨)
 */
const LAB_PANEL_ITEM_IDS: ReadonlySet<string> = new Set([
  "china-taiwan-incidents", "china-japan-incidents", "china-philippines-incidents",
  "us-china-incidents", "nk-missile-tests", "lsib-boundary",
  "diplomatic-tension", "island-chains", "arms-embargo",
  "gdelt-diplomatic", "gdelt-ocean", "gdelt-protest", "resources",
  "gem-resources", "crink-osm-infra", "gta-interventions", "strategic-corridors",
  "allied-logistics-corridors", "sanctions-evasion-corridors", "logistics-stress", "gscpi-gauge",
  "weekly-ship-moves", "reef-watch", "missile-silos", "strategic-missile-bases",
  "missile-test-sites", "missile-silo-fields", "strategic-missile", "recon-satellites",
  "csto-bloc", "us-dfc-supply", "bri-trade", "ses-gauge", "tunnels",
  "sanctions", "refugee", "cyber", "election", "space",
  "military-bases-rok", "military-bases-japan", "military-bases-taiwan",
  "military-bases-philippines", "military-bases-australia", "military-bases-eastern-nato",
  "logistics-risk", "nuclear", "critical-nodes", "east-asia-adiz",
  "rail", "intel", "economic",
]);

export function isLabPanelItem(id: string, _lab: boolean = LAB_UI): boolean {
  void _lab;
  return LAB_PANEL_ITEM_IDS.has(id);
}
