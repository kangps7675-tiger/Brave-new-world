import type { LayerPrefs } from "@/lib/layerPrefs";
import { infraStaticDataset } from "@/lib/infraStaticDatasets";

export type SourceCredit = { label: string; url?: string };

/** 공유 출처 상수 — 여러 레이어가 같은 출처를 쓰면 바에서 자동 중복 제거된다 */
const GDELT: SourceCredit = { label: "GDELT", url: "https://www.gdeltproject.org/" };
const GEM: SourceCredit = {
  label: "Global Energy Monitor",
  url: "https://globalenergymonitor.org/",
};
const ADSB: SourceCredit = { label: "항공기 실시간 항적(ADS-B)", url: "https://www.adsbexchange.com/" };
const OSM: SourceCredit = {
  label: "OpenStreetMap",
  url: "https://www.openstreetmap.org/copyright",
};
/** 인프라 정적 데이터셋의 표기 의무 문구를 그대로 쓴다 — 출처를 여기서 새로 지어내지 않는다 */
function infraDatasetCredit(id: string): SourceCredit | null {
  const def = infraStaticDataset(id);
  if (!def) return null;
  return { label: def.attribution, url: def.sourceUrl };
}
const CLIMATE_TRACE_REFINERIES = infraDatasetCredit("oil-refineries");
const GLOBAL_DAM_WATCH = infraDatasetCredit("dams");

/**
 * LayerPrefs 불리언 키 → 간결한 출처 크레딧.
 * 상시 노출 바가 짧게 유지되도록 라벨은 짧게, 같은 출처는 상수로 공유해 dedupe한다.
 * 매핑 없는 키(도시라벨·철도 등 기본 표시)는 표기 생략.
 */
const PREF_SOURCE: Partial<Record<keyof LayerPrefs, SourceCredit | SourceCredit[]>> = {
  // 실시간·이벤트
  showFirmsFires: { label: "미 항공우주국(NASA) 위성 열점", url: "https://firms.modaps.eosdis.nasa.gov/" },
  showMilitaryActivity: ADSB,
  showAirTraffic: ADSB,
  showAis: { label: "Open Waters AIS", url: "https://openwaters.io/" },
  showDisguisedVessels: [
    { label: "AIS_Tracker (OSINT)" },
    { label: "Powered by Global Fishing Watch.", url: "https://globalfishingwatch.org" },
  ],
  showUcdpEvents: { label: "UCDP", url: "https://ucdp.uu.se/" },
  showGdeltWar: GDELT,
  showGdeltDiplomatic: GDELT,
  showGdeltAlliance: GDELT,
  showGdeltProtests: GDELT,
  showGdeltOceanCompetition: GDELT,
  showConflictZones: { label: "Natural Earth · GDELT" },
  showCyberIncidents: GDELT,
  showElectionEvents: GDELT,
  showChinaTaiwanIncidents: GDELT,
  showChinaJapanIncidents: GDELT,
  showChinaPhilippinesIncidents: GDELT,
  showUsChinaIncidents: GDELT,
  showNorthKoreaMissileTests: GDELT,
  showUkraineStrikesOnRussia: GDELT,
  // 우크라이나·중동
  showUkraineControl: {
    label: "Liveuamap · VIINA (ODbL)",
    url: "https://liveuamap.com/",
  },
  showNeptun: { label: "NEPTUN", url: "https://neptun.in.ua/" },
  showTzevaAdom: { label: "Israel Home Front Command" },
  showNewfeedsIranAttacks: { label: "NewFeeds" },
  showUkmtoIncidents: { label: "UKMTO (Royal Navy)" },
  showNavareaWarnings: { label: "NGA · JHOD NAVAREA" },
  showMilitaryWarningZones: { label: "NGA · JHOD NAVAREA (훈련·사격 구역)" },
  showMilitaryExercises: { label: "NAVAREA · open reporting" },
  showTelegramOsint: { label: "Telegram (IRONSIGHT)" },
  showReefWatch: { label: "ReefWatch · 항공기 실시간 항적(OpenSky)" },
  showClouds: {
    label: "NOAA/NESDIS GMGSI",
    url: "https://www.ospo.noaa.gov/products/imagery/gmgsi/",
  },
  showNightSide: [
    {
      label: "Natural Earth",
      url: "https://www.naturalearthdata.com/",
    },
    {
      // 도시 점·면적·길의 밝기 비율(e)에 쓴 위성 값
      label: "NASA Black Marble VNP46A4 · Román 외 2018",
      url: "https://blackmarble.gsfc.nasa.gov/",
    },
    {
      // 나라별 불빛 보정(전력 접근률)에 쓴 자료
      label: "World Bank 전력 접근률 SDG 7.1.1 (CC BY 4.0)",
      url: "https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS",
    },
  ],
  // 우주·간섭
  showReconSatellites: { label: "CelesTrak", url: "https://celestrak.org/" },
  showSpaceLaunches: { label: "The Space Devs", url: "https://thespacedevs.com/" },
  showGpsInterference: { label: "GPSJam.org", url: "https://gpsjam.org/" },
  // 물류·경제
  showLogisticsRisk: { label: "국제통화기금(IMF) 항만 물동량", url: "https://portwatch.imf.org/" },
  showLogisticsStress: { label: "국제통화기금(IMF) 항만 물동량 · UKMTO" },
  showGscpiGauge: {
    label: "NY Fed GSCPI",
    url: "https://www.newyorkfed.org/research/policy/gscpi",
  },
  showCriticalNodes: { label: "Critical Node Atlas" },
  showStrategicCorridors: {
    label: "Strategic corridors · BRI WPS8614",
    url: "https://www.worldbank.org/",
  },
  showEconomicCenters: { label: "Wikidata · World Bank" },
  showAiDataCenters: { label: "Wikidata · OSM" },
  showSanctionsEntities: { label: "OFAC · UN · EU · UK" },
  showArmsEmbargo: { label: "UN · EU · UK · US" },
  // 에너지 (GEM)
  showOilPipelines: GEM,
  showGasPipelines: GEM,
  showLngTerminals: GEM,
  /** 정유공장 — Climate TRACE v6 (CC BY 4.0), infraStaticDatasets.ts */
  ...(CLIMATE_TRACE_REFINERIES ? { showOilRefineries: CLIMATE_TRACE_REFINERIES } : {}),
  /** 대형 댐 — Global Dam Watch v1.0 (CC BY 4.0), infraStaticDatasets.ts */
  ...(GLOBAL_DAM_WATCH ? { showDams: GLOBAL_DAM_WATCH } : {}),
  showSubseaPipelines: GEM,
  showGemCoalPlants: GEM,
  showGemCoalMines: GEM,
  showGemCoalTerminals: GEM,
  showGemNuclear: GEM,
  showGemSolar: GEM,
  showGemWind: GEM,
  showGemHydro: GEM,
  showGemGeothermal: GEM,
  showGemBioenergy: GEM,
  showGemOilGasPlants: GEM,
  showGemOilGasExtraction: GEM,
  showGemIronOre: GEM,
  showGemCement: GEM,
  showGemSteel: GEM,
  showGemChemicals: GEM,
  // 미사일·핵
  showMissileSilos: { label: "PLARF Silo Study" },
  showStrategicMissileBases: { label: "open-source OOB" },
  showMissileTestSites: { label: "NTI / CNS" },
  showStrategicNuclearSites: {
    label: "FAS Nuclear Notebook · NTI · IAEA · 38 North · NNSA",
    url: "https://fas.org/initiative/fas-nuclear-notebook/",
  },
  showNuclearSubWatch: {
    label: "공식 발표만 — 국방부·해군·통합막료감부 (실시간 위치 아님)",
    url: "https://www.navy.mil/",
  },
  showStrategicInfra: {
    label: "Wikipedia 문서별 출처 · 확인일 2026-12-25 (시설 목록은 사건 근거용 짧은 표)",
    url: "https://en.wikipedia.org/wiki/Ras_Tanura",
  },
  showMajorMilitaryOob: {
    label: "각국 국방부·Wikipedia 문서 · Wikidata P625 좌표 · 확인일 2026-12-25 (북한은 공개 추정)",
    url: "https://en.wikipedia.org/wiki/United_States_Indo-Pacific_Command",
  },
  showReportedStrikeMap: {
    label: "실시간 타격 보도(Liveuamap·NewFeeds·UKMTO·RSS) 규칙 요약 — 좌표를 새로 만들지 않음",
  },
  showCrinkBases: {
    label: "Wikipedia · Wikidata 공개 좌표 (추정·비공개 시설 미포함)",
    url: "https://en.wikipedia.org/wiki/List_of_People%27s_Liberation_Army_Air_Force_airbases",
  },
  // 정적·공개
  showMilitaryBases: OSM,
  showRokMilitaryBases: OSM,
  showJapanMilitaryBases: OSM,
  showTaiwanMilitaryBases: OSM,
  showPhilippinesMilitaryBases: OSM,
  showAustraliaMilitaryBases: OSM,
  showEasternNatoMilitaryBases: OSM,
  showSubmarineCables: { label: "public datasets" },
  showNuclearSites: { label: "IAEA · NTI" },
  showResources: { label: "미 지질조사국(USGS)" },
  showRefugeeCamps: { label: "UNHCR" },
  // ⚠️ shipped 데이터가 PeeringDB 로 교체될 때까지 표기하지 않는다 (P0-3).
  // `npm run peeringdb:fetch` 실행 후 label 을 "PeeringDB (CC BY 4.0)" 로 되돌릴 것.
  showInternetExchanges: { label: "(출처 미연결)" },
  showShippingLanes: {
    label: "Shipping Lanes · Benden 2022 (CC BY 4.0)",
    url: "https://doi.org/10.5281/zenodo.6361763",
  },
};

/** 한 레이어 키의 출처 크레딧 — 범례 상세 카드가 쓴다. 미연결이면 null */
export function prefSourceCredit(
  key: keyof LayerPrefs,
): SourceCredit | SourceCredit[] | null {
  return PREF_SOURCE[key] ?? null;
}

/** 현재 켜진 레이어들의 출처 크레딧 (라벨 기준 중복 제거, 정의 순서 유지) */
export function activeSourceCredits(prefs: LayerPrefs | null | undefined): SourceCredit[] {
  if (!prefs) return [];
  const seen = new Set<string>();
  const out: SourceCredit[] = [];
  for (const [key, entry] of Object.entries(PREF_SOURCE)) {
    if (!entry || (prefs as Record<string, unknown>)[key] !== true) continue;
    for (const credit of Array.isArray(entry) ? entry : [entry]) {
      if (seen.has(credit.label)) continue;
      seen.add(credit.label);
      out.push(credit);
    }
  }
  return out;
}
