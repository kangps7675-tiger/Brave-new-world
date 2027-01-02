import { STRAITDESK_CONFIG } from "@/config/straitdesk.config";
import { CONFLICT_THEATER_PREF_KEY } from "@/lib/conflictEvents/theaterMeta";
import type { LayerPrefs } from "@/lib/layerPrefs";

/**
 * 레이어 동시 ON 캡 — 정본 `@/config/straitdesk.config`
 * - 일반: fullModeMaxLayers
 * - Ultra-Lite: ultraLiteMaxLayers
 */
export const ACTIVE_LAYER_CAP_DEFAULT = STRAITDESK_CONFIG.caps.fullModeMaxLayers;

/** ultra-lite — 무거운 폴링 레이어를 줄이는 소프트 상한 */
export const ACTIVE_LAYER_CAP_ULTRA = STRAITDESK_CONFIG.caps.ultraLiteMaxLayers;

/**
 * 캡 집계에서 제외:
 * - showNeptunPreviousTrails: NEPTUN 종속 옵션 (별도 슬롯 안 씀)
 * - showGscpiGauge: 지도 레이어가 아니라 우상단 UI 칩. 캡에 잡히면
 *   clamp에서 잘려 「전 세계 물류 혼잡도」가 사라짐.
 * - showLogisticsStress: 초크포인트 색상 모드 (showLogisticsRisk 종속)
 * - showConflictTheater*: 전장 이벤트 하위 칩 — 마스터(showConflictEvents)만 슬롯 1개
 */
const CAP_EXEMPT_KEYS = new Set<keyof LayerPrefs>([
  "labelLanguage",
  "showNeptunPreviousTrails",
  "showGscpiGauge",
  "showSesChip",
  "showLogisticsStress",
  /**
   * 지도에 선이 없는 「회랑」 탭 텍스트 토글 — 지도 레이어가 아니라 슬롯을 쓰지 않는다.
   * 기본값 true라 관측창 프리셋(30)이 상한을 넘겨 정유시설·GEM 발전소가 밀려나지 않게 한다(2026-12-27).
   */
  "showAxisNetwork",
  /** 레이어가 아니라 군사 항공기 안의 표시 필터 */
  "showMilitaryAirCoreOnly",
  /**
   * AIS 표시 안의 세부 필터 — `showAis`가 켜져 있을 때 군함만/상선만 고를 뿐
   * 따로 그려지는 레이어가 아니다. 레이어 슬롯을 쓰면 상한이 찰 때 가장 먼저 밀려
   * 둘 다 꺼지고, 한쪽만 꺼지면 군함(또는 상선)이 통째로 걸러졌다(2026-12-27).
   */
  "showAisMilitary",
  "showAisCommercial",
  /** 진영색 마스터 스위치 — 지도 데이터가 아니라 음영 표시를 한꺼번에 끄는 스위치 */
  "showFactionColors",
  /**
   * 밤 경계·야경 — 화면 위 데이터가 아니라 배경 조명이다. 슬롯을 쓰면 기본 ON이라
   * 모든 사용자가 레이어 하나를 잃는다(일반 30 · Ultra 16 상한).
   */
  "showNightSide",
  /** 비군사 전략 인프라 별 — 13곳짜리 근거 있는 짧은 목록이라 슬롯을 쓰지 않는다 */
  "showStrategicInfra",
  /** 밤 쪽 폭발 섬광 — 불꽃에 딸린 효과라 슬롯을 쓰지 않는다 */
  "showStrikeFlash",
  /** 발사·표적 지도 — 이미 켜진 공습 불꽃·속보를 다시 묶어 보여 주는 파생 요약이라 슬롯을 쓰지 않는다 */
  "showReportedStrikeMap",
  ...Object.values(CONFLICT_THEATER_PREF_KEY),
]);

/** 캡 초과 시 잘라낼 때 우선 유지 (앞쪽일수록 유지) */
export const LAYER_CAP_KEEP_PRIORITY: Array<keyof LayerPrefs> = [
  // 2026-12-27 — 전술장(2키) 프리셋이 켜는 핵심 키(진영·러우전·예멘–사우디·전쟁의 양상)를 앞으로.
  // 상한(30)이 이미 찬 상태에서 2키를 눌러도 이 키들이 낮은 우선순위로 밀려 꺼지지 않는다.
  "showUkraineControl",
  "showUkraineStrikesOnRussia",
  "showNeptun",
  "showAlliedBlocs",
  "showConflictEvents",
  "showWarZones",
  "showConflictZones",
  "showEuropeDroneIncidents",
  "showUkmtoIncidents",
  "showFirmsFires",
  "showTzevaAdom",
  "showMilitaryActivity",
  "showMilitaryExercises",
  "showMilitaryWarningZones",
  "showLaunchHazards",
  "showUsCarriers",
  "showNuclearSubWatch",
  /** 전술장(2키) 전군 편제 — 우선순위 목록에 없어서 상한이 차면 가장 먼저 밀려났다(2026-12-27) */
  "showMajorMilitaryOob",
  "showAis",
  /** AIS 세부 필터 — 군함·상선. 상한이 차면 우선순위 밖이라 가장 먼저 밀려 꺼져 군함이 사라졌다(2026-12-27) */
  "showAisMilitary",
  "showAisCommercial",
  // 2026-12-27 — 1키(관측창) 핵심 범례 11개의 인프라 키(정유·IXP·GEM 발전소 8종·대형 댐).
  // 이 키들이 우선순위 밖이라, 상한이 차면 프리셋을 누를 때마다 정유시설·GEM 발전소가 먼저 밀려 꺼졌다.
  "showOilRefineries",
  "showInternetExchanges",
  "showDams",
  "showGemCoalPlants",
  "showGemNuclear",
  "showGemSolar",
  "showGemWind",
  "showGemHydro",
  "showGemGeothermal",
  "showGemBioenergy",
  "showGemOilGasPlants",
  // 2026-12-27 — 1키(관측창) 프리셋의 나머지 핵심 키도 앞으로: 해저케이블·항로·배관·LNG·데이터센터·IXP·GPS 교란·전략 핵시설·CRINK 기지 3D.
  // 전술창에서는 OSINT_INFRA_KEYS로 꺼지므로, 전술창 상한 경쟁에서 자리를 다투지 않는다.
  "showStrategicNuclearSites",
  "showCrinkBases",
  "showShippingLanes",
  "showOilPipelines",
  "showGasPipelines",
  "showSubseaPipelines",
  "showGpsInterference",
  "showAiDataCenters",
  "showSubmarineCables",
  "showLngTerminals",
  // 그 밖의 지정학·배경
  "showDiplomaticTension",
  "showEastAsiaAdiz",
  "showIslandChains",
  "showAxisNetwork",
  "showMissileSilos",
  "showStrategicMissileBases",
  "showGdeltWar",
  "showGdeltOceanCompetition",
  "showReefWatch",
  "showWeeklyShipMoves",
  "showNavareaWarnings",
  "showMilitaryBases",
  "showRokMilitaryBases",
  "showJapanMilitaryBases",
  "showTaiwanMilitaryBases",
  "showPhilippinesMilitaryBases",
  "showAustraliaMilitaryBases",
  "showEasternNatoMilitaryBases",
  "showLogisticsRisk",
  "showCrinkInfraPower",
  "showCrinkInfraBorder",
  "showCrinkInfraDams",
  "showCrinkInfraAeroway",
  "showCrinkInfraHarbour",
  "showCrinkInfraCheckpoint",
  "showCrinkInfraRail",
  "showCrinkInfraRoad",
  "showCrinkInfraPipeline",
  "showCrinkInfraPowerLine",
  "showReconSatellites",
  "showAirTraffic",
  "showDisguisedVessels",
  "showNewfeedsIranAttacks",
  "showChinaTaiwanIncidents",
  "showChinaJapanIncidents",
  "showChinaPhilippinesIncidents",
  "showUsChinaIncidents",
  "showNorthKoreaMissileTests",
  "showTelegramOsint",
  "showCriticalNodes",
  "showBriTradeConnectivity",
  "showStrategicCorridors",
  "showUsDfcSupplyChain",
  "showResources",
  "showGemOilGasExtraction",
  "showGemCoalMines",
  "showGemIronOre",
  "showNuclearSites",
  "showCityLabels",
  "showClouds",
  "showCelestial",
];

export function isLayerCapCountedKey(key: keyof LayerPrefs): boolean {
  if (CAP_EXEMPT_KEYS.has(key)) return false;
  return typeof key === "string" && key.startsWith("show");
}

export function countActiveLayers(prefs: LayerPrefs): number {
  let n = 0;
  for (const key of Object.keys(prefs) as Array<keyof LayerPrefs>) {
    if (!isLayerCapCountedKey(key)) continue;
    if (prefs[key] === true) n += 1;
  }
  return n;
}

export function activeLayerCap(ultraLite: boolean): number {
  return ultraLite ? ACTIVE_LAYER_CAP_ULTRA : ACTIVE_LAYER_CAP_DEFAULT;
}

/** 끄기(false)는 항상 OK. ON은 일반 30 / Ultra 16 상한. */
export function canEnableLayer(
  prefs: LayerPrefs,
  key: keyof LayerPrefs,
  ultraLite: boolean,
): boolean {
  if (!isLayerCapCountedKey(key)) return true;
  if (prefs[key] === true) return true;
  return countActiveLayers(prefs) < activeLayerCap(ultraLite);
}

/**
 * 캡이 남아 있으면 ON. 초과면 prefs 그대로(호출측에서 거부·경고).
 * 자리 비우기가 필요하면 enableLayerEvictingCap 사용 (일반·Ultra 공통, P2-2).
 */
export function enableLayerWithCap(
  prefs: LayerPrefs,
  key: keyof LayerPrefs,
  ultraLite: boolean,
): LayerPrefs {
  if (!isLayerCapCountedKey(key)) {
    return { ...prefs, [key]: true } as LayerPrefs;
  }
  if (prefs[key] === true) return prefs;
  if (!canEnableLayer(prefs, key, ultraLite)) return prefs;
  return { ...prefs, [key]: true } as LayerPrefs;
}

/**
 * 캡 초과 시 우선순위 낮은 레이어를 끄고 새 레이어 ON (일반·Ultra 공통).
 */
export function enableLayerEvictingCap(
  prefs: LayerPrefs,
  key: keyof LayerPrefs,
  ultraLite: boolean,
): LayerPrefs {
  const next = { ...prefs, [key]: true } as LayerPrefs;
  if (!isLayerCapCountedKey(key)) return next;
  if (prefs[key] === true) return prefs;

  const cap = activeLayerCap(ultraLite);
  if (countActiveLayers(next) <= cap) return next;

  const priorityIndex = new Map(
    LAYER_CAP_KEEP_PRIORITY.map((k, index) => [k, index] as const),
  );
  const victims = (Object.keys(next) as Array<keyof LayerPrefs>).filter(
    (k) => k !== key && isLayerCapCountedKey(k) && next[k] === true,
  );
  victims.sort((a, b) => {
    const pa = priorityIndex.get(a) ?? 10_000;
    const pb = priorityIndex.get(b) ?? 10_000;
    if (pa !== pb) return pb - pa;
    return String(b).localeCompare(String(a));
  });

  for (const victim of victims) {
    if (countActiveLayers(next) <= cap) break;
    (next as Record<string, boolean | string>)[victim as string] = false;
  }
  return next;
}

/**
 * prefs를 **임의 상한**으로 자른다 — 우선순위(LAYER_CAP_KEEP_PRIORITY) 앞쪽을 남긴다.
 *
 * 첫 화면 예산처럼 일반 캡보다 훨씬 작은 값이 필요할 때 쓴다.
 */
export function clampPrefsToLimit(prefs: LayerPrefs, limit: number): LayerPrefs {
  if (!Number.isFinite(limit) || countActiveLayers(prefs) <= limit) return prefs;

  const next = { ...prefs };
  const onKeys = (Object.keys(next) as Array<keyof LayerPrefs>).filter(
    (key) => isLayerCapCountedKey(key) && next[key] === true,
  );

  const priorityIndex = new Map(
    LAYER_CAP_KEEP_PRIORITY.map((key, index) => [key, index] as const),
  );
  onKeys.sort((a, b) => {
    const pa = priorityIndex.get(a) ?? 10_000;
    const pb = priorityIndex.get(b) ?? 10_000;
    if (pa !== pb) return pa - pb;
    return String(a).localeCompare(String(b));
  });

  for (let i = limit; i < onKeys.length; i += 1) {
    const key = onKeys[i];
    (next as Record<string, boolean | string>)[key as string] = false;
  }
  return next;
}

/**
 * prefs가 캡을 넘으면 우선순위 밖·뒤쪽 ON을 끈다.
 *
 * ⚠️ **클램프는 항상 마지막이어야 한다.**
 * 클램프 뒤에 `ensure*Layers` 같은 강제 ON을 실행하면 방금 자른 것이 되살아나
 * 상한이 무의미해진다. 실제로 `buildDomainOverviewPrefs`가 그 구조라
 * 부팅 시 30개(=상한 전부)가 한꺼번에 켜져 저사양 기기에서 프론트가 죽었다.
 */
export function clampPrefsToActiveCap(
  prefs: LayerPrefs,
  ultraLite: boolean,
): LayerPrefs {
  return clampPrefsToLimit(prefs, activeLayerCap(ultraLite));
}
