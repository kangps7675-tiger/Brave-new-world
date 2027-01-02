/**
 * OSINT 관측창 시각 체계 — 3계열 색·굵기 위계와 우측 그룹 범례, 보기별(관측창/지형) 기본값.
 *
 * 이 파일은 React·네트워크·DOM 이 없는 순수 계산만 둔다. 지구본 화면(OsintGroupedLegend)과
 * 첫 진입·보기 전환 기본값(layerPrefs·GlobeDashboard), 테스트가 같은 표를 읽는다.
 *
 * ── 3계열 (사용자 지시 2026-12-27) ──────────────────────────────────────────
 *  · signal  — 살아 있는 위협 신호(화재·전장 이벤트·경보): 따뜻한 주황/빨강, 굵고 밝게, 맨 위.
 *  · network — 해저 케이블·해상 항로·인터넷 교환점·데이터센터: 시안/스카이블루, 가늘고 옅게.
 *  · energy  — 송유관·가스관·발전소·광산·LNG: 무광 골드, 가늘고 옅게.
 *  · military/context 는 보조 계열이다(군사=따뜻한 호박, 배경·기준=회색).
 *
 * ── 보기 역할 분리 ─────────────────────────────────────────────────────────
 *  · 관측창(관측 모드·다크 인텔) — 시안 통일: 신호 3(FIRMS·군용기·GPS 교란) + 네트워크 4(케이블·항로·
 *    데이터센터·IXP) + 에너지 4(파이프라인·전력망·정유·LNG) + 댐·항모·훈련구역·사건 콜아웃. 야경 OFF.
 *  · 지형(지형 베이스맵) — 전쟁 속보 중심. 인프라 선·점(케이블·배관·전력·데이터센터·정유)은 기본 OFF.
 *  · 모바일(좁은 화면) 첫 진입 — 가벼운 핵심 신호만 ON, 무거운 인프라 선은 OFF.
 *
 * 모든 목록은 이 저장소에 실제로 있는 토글(`LayerPrefs` 불리언 키)만 가리킨다. 새 가짜 레이어·유료 API 0건.
 * 지역·국가 하드코딩 0건(전 세계 공통).
 */

import type { LayerPrefs } from "@/lib/layerPrefs";
import { INFRA_CALLOUT_WHY } from "@/lib/infraStaticCallout";

export type OsintFamily = "signal" | "military" | "maritime" | "network" | "energy" | "infra" | "context";

export type OsintGroupId = "signals" | "military" | "maritime" | "network" | "energy" | "infra" | "context";

/** 범례 스와치 모양 — 지도에 실제로 그려지는 마커 모양과 맞춘다 */
export type OsintSwatchShape =
  | "glow" // 번지는 점(불꽃·핫스팟)
  | "dot" // 작은 점
  | "ring" // 안쪽 빈 고리
  | "diamond" // 다이아몬드
  | "square" // 사각 점
  | "line" // 가는 실선
  | "dash" // 점선
  | "hatch" // 빗금 면
  | "fill" // 채운 면
  | "aircraft" // 기체 실루엣
  | "ship" // 선박 실루엣
  | "star" // 별
  | "triangle" // 삼각형(댐)
  | "arc"; // 호·궤적

/** 3계열 기준색 — 지도 `layerColorGroups.ts`·`shippingLaneStyle.ts`·`constants.ts`도 이 값을 쓴다 */
export const OSINT_FAMILY_HEX: Record<OsintFamily, string> = {
  /** 살아 있는 위협 신호 — 따뜻한 주황 */
  signal: "#ff6a2b",
  /** 군사 표시 — 따뜻한 호박 */
  military: "#ff8a4c",
  /** 해상 항로 — 시안보다 한 단계 하늘색 */
  maritime: "#2fc4ff",
  /** 해저 케이블·통신망 — 시안 */
  network: "#38d6ff",
  /** 에너지·배관·발전 — 무광 골드 */
  energy: "#e3b34c",
  /** 기반 시설 — 옅은 하늘 */
  infra: "#7dd3fc",
  /** 배경·기준 — 회색 */
  context: "#94a3b8",
};

/** 3계열 선 투명도(옅게 뒤로 물러선다) */
export const OSINT_FAMILY_LINE_OPACITY: Record<"signal" | "maritime" | "network" | "energy", number> = {
  signal: 0.92,
  maritime: 0.36,
  network: 0.36,
  energy: 0.42,
};

/** 신호 점 번짐 — 범례 스와치와 지도 glow가 같은 색감을 쓴다 */
export const OSINT_SIGNAL_GLOW = "rgba(255, 106, 43, 0.55)";

export type OsintGroupDef = {
  id: OsintGroupId;
  ko: string;
  en: string;
  /** 그룹 머리표 점 색 — 3계열 위계 */
  accent: string;
};

/** 그룹 순서 — 화면에 이 순서로 선다 */
export const OSINT_GROUPS: readonly OsintGroupDef[] = [
  { id: "signals", ko: "신호", en: "SIGNALS", accent: OSINT_FAMILY_HEX.signal },
  { id: "military", ko: "군사 · 항공", en: "MILITARY & AIR", accent: OSINT_FAMILY_HEX.military },
  { id: "maritime", ko: "해상", en: "MARITIME", accent: OSINT_FAMILY_HEX.maritime },
  { id: "network", ko: "네트워크", en: "NETWORK", accent: OSINT_FAMILY_HEX.network },
  { id: "energy", ko: "에너지", en: "ENERGY", accent: OSINT_FAMILY_HEX.energy },
  { id: "infra", ko: "기반 시설", en: "INFRA", accent: OSINT_FAMILY_HEX.infra },
  { id: "context", ko: "배경 · 기준", en: "CONTEXT", accent: OSINT_FAMILY_HEX.context },
];

/** 실시간 건수를 화면 상태에서 읽을 때 쓰는 키 — GlobeDashboard가 실제 값으로 채운다 */
export type OsintCountKey =
  | "firms"
  | "conflictEvents"
  | "ukmto"
  | "navarea"
  | "militaryWarningZones"
  | "launchHazards"
  | "militaryExercises"
  | "tzevaAdom"
  | "neptun"
  | "russiaStrikes"
  | "nkMissile"
  | "newfeeds"
  | "europeDrone"
  | "escalation"
  | "telegram"
  | "gdeltWar"
  | "gdeltDiplomatic"
  | "gdeltOcean"
  | "gdeltProtest"
  | "cyber"
  | "election"
  | "chinaTaiwan"
  | "chinaJapan"
  | "chinaPhilippines"
  | "usChina"
  | "reefWatch"
  | "weeklyShipMoves"
  | "disguisedVessels"
  | "milAircraft"
  | "civAircraft"
  | "usCarriers"
  | "militaryBases"
  | "milMissileSilos"
  | "milStrategicMissile"
  | "milMissileTestSites"
  | "milMissileSiloFields"
  | "reconSat"
  | "gpsJam"
  | "ais"
  | "shipping"
  | "cables"
  | "lngTerminals"
  | "oilRefineries"
  | "dams"
  | "oilPipelines"
  | "gasPipelines"
  | "subseaPipelines"
  | "logisticsRisk"
  | "criticalNodes"
  | "submarineTunnels"
  | "ixp"
  | "aiDataCenters"
  | "economicCenters"
  | "sanctions"
  | "gemResources"
  | "resources"
  | "nuclearSites"
  | "refugeeCamps"
  | "crinkInfraPaths";

export type OsintLayerItem = {
  /** 범례 행 id — 가능하면 레이어 패널 id와 같게 둬 설명 툴팁(`LAYER_ITEM_DESCRIPTIONS`)을 그대로 쓴다 */
  id: string;
  prefKey: keyof LayerPrefs;
  group: OsintGroupId;
  ko: string;
  en: string;
  shape: OsintSwatchShape;
  color: string;
  glow?: boolean;
  /** 화면 상태에서 읽는 실시간 건수 키 (없으면 건수 없이 표시) */
  countKey?: OsintCountKey;
  /** 정적 포인트 kind — 있으면 counts의 `kind:<kind>` 값을 그 레이어의 건수로 쓴다 */
  staticKind?: string;
  /** 출처 크레딧 조회에 쓰는 LayerPrefs 키 — 없으면 prefKey 그대로 */
  sourceKey?: keyof LayerPrefs;
  /** 설명 툴팁 키 — 없으면 id 그대로 */
  descId?: string;
  /** 관측창(데스크톱) 첫 진입 OSINT 프리셋에 켜는 레이어 */
  observePreset?: boolean;
  /** 모바일 좁은 화면 첫 진입에 켜는 가벼운 핵심 레이어 */
  compactCore?: boolean;
  /** 지형(베이스맵)의 전쟁 속보 중심 기본값에 켜는 레이어 */
  terrainWar?: boolean;
  /** 인프라 선·점 — 지형 보기에서는 기본 OFF로 내린다 */
  infra?: boolean;
  /** 관측창에서 기본 OFF로 두는 배경(야경 등) */
  observeOff?: boolean;
};

const S = OSINT_FAMILY_HEX.signal;
const M = OSINT_FAMILY_HEX.military;
const MAR = OSINT_FAMILY_HEX.maritime;
const NET = OSINT_FAMILY_HEX.network;
const EN = OSINT_FAMILY_HEX.energy;
const INF = OSINT_FAMILY_HEX.infra;
const CTX = OSINT_FAMILY_HEX.context;

/**
 * 지구본 위에 실제로 그려지는 전 레이어 목록(전 세계 공통).
 *
 * 빠진 것을 원하지 않는다는 사용자 지시(2026-12-27 「일단 가지고 있는 것들 더 디테일하게 채워라」)로
 * 레이어 패널의 모든 항목과 지도 토글(`showNightSide` 등)을 빠짐없이 이 표에 올렸다.
 * 지도에서 선이 제거되어 「회랑」 탭 텍스트로만 남은 항목(showAxisNetwork·showStrategicCorridors·
 * showAlliedLogisticsCorridors·showSanctionsEvasionCorridors·showUsDfcSupplyChain·showBriTradeConnectivity)은
 * 지도 레이어가 아니므로 범례에서 뺐고 PR 본문에 그렇게 적었다.
 */
export const OSINT_LAYER_ITEMS: readonly OsintLayerItem[] = [
  // ── SIGNALS — 살아 있는 위협 신호 (따뜻한 주황/빨강, 맨 위) ─────────────────
  {
    id: "firms",
    prefKey: "showFirmsFires",
    group: "signals",
    ko: "위성 화재·폭발 징후 (FIRMS)",
    en: "Satellite fire & blast signs (FIRMS)",
    shape: "glow",
    color: S,
    glow: true,
    countKey: "firms",
    compactCore: true,
    terrainWar: true,
    observePreset: true,
  },
  {
    id: "conflict-events",
    prefKey: "showConflictEvents",
    group: "signals",
    ko: "전장 이벤트",
    en: "Battlefield events",
    shape: "glow",
    color: S,
    glow: true,
    countKey: "conflictEvents",
    observePreset: true,
    compactCore: true,
    terrainWar: true,
  },
  {
    id: "ukmto-incidents",
    prefKey: "showUkmtoIncidents",
    group: "signals",
    ko: "UKMTO 상선 피습·나포",
    en: "UKMTO merchant vessel alerts",
    shape: "ring",
    color: S,
    countKey: "ukmto",
    compactCore: true,
    terrainWar: true,
  },
  {
    id: "navarea-warnings",
    prefKey: "showNavareaWarnings",
    group: "signals",
    ko: "해상 항행경보 (NAVAREA)",
    en: "NAVAREA navigation warnings",
    shape: "hatch",
    color: S,
    countKey: "navarea",
    compactCore: true,
    terrainWar: true,
  },
  {
    id: "military-warning-zones",
    prefKey: "showMilitaryWarningZones",
    group: "signals",
    ko: "군사훈련 통제구역",
    en: "Military warning zones",
    shape: "hatch",
    color: S,
    countKey: "militaryWarningZones",
    observePreset: true,
    terrainWar: true,
  },
  {
    id: "launch-impact-zones",
    prefKey: "showLaunchHazards",
    group: "signals",
    ko: "미사일·발사체 탄착군",
    en: "Launch impact zones",
    shape: "dash",
    color: S,
    countKey: "launchHazards",
    terrainWar: true,
  },
  {
    id: "military-exercises",
    prefKey: "showMilitaryExercises",
    group: "signals",
    ko: "군사 훈련 구역",
    en: "Military exercise zones",
    shape: "hatch",
    color: S,
    countKey: "militaryExercises",
    observePreset: true,
    terrainWar: true,
  },
  {
    id: "tzeva-adom",
    prefKey: "showTzevaAdom",
    group: "signals",
    ko: "이스라엘 로켓·공습 경보",
    en: "Israel rocket & air raid alerts",
    shape: "dot",
    color: S,
    glow: true,
    countKey: "tzevaAdom",
    terrainWar: true,
  },
  {
    id: "neptun",
    prefKey: "showNeptun",
    group: "signals",
    ko: "우크라이나 공중 위협 (NEPTUN)",
    en: "Ukraine air threats (NEPTUN)",
    shape: "arc",
    color: S,
    countKey: "neptun",
    terrainWar: true,
  },
  {
    id: "ukraine-strikes-russia",
    prefKey: "showUkraineStrikesOnRussia",
    group: "signals",
    ko: "우크라→러시아 타격 보도",
    en: "Ukraine strikes on Russia (reported)",
    shape: "dot",
    color: S,
    countKey: "russiaStrikes",
    terrainWar: true,
  },
  {
    id: "nk-missile-tests",
    prefKey: "showNorthKoreaMissileTests",
    group: "signals",
    ko: "북한 미사일·무기 시험",
    en: "North Korea missile & weapons tests",
    shape: "dot",
    color: S,
    countKey: "nkMissile",
    terrainWar: true,
  },
  {
    id: "newfeeds-iran",
    prefKey: "showNewfeedsIranAttacks",
    group: "signals",
    ko: "이란·중동 공격 소식",
    en: "Iran & Middle East attack news",
    shape: "dot",
    color: S,
    countKey: "newfeeds",
    terrainWar: true,
  },
  {
    id: "europe-drone-incidents",
    prefKey: "showEuropeDroneIncidents",
    group: "signals",
    ko: "유럽 드론·영공 침범",
    en: "European drone & airspace incursions",
    shape: "dot",
    color: S,
    countKey: "europeDrone",
  },
  {
    id: "escalation-signals",
    prefKey: "showEscalationSignals",
    group: "signals",
    ko: "주목할 보도 (확전 신호)",
    en: "Notable news alerts (escalation)",
    shape: "dot",
    color: S,
    countKey: "escalation",
    terrainWar: true,
  },
  {
    id: "telegram-osint",
    prefKey: "showTelegramOsint",
    group: "signals",
    ko: "텔레그램 전장 소식",
    en: "Telegram battlefield updates",
    shape: "dot",
    color: S,
    countKey: "telegram",
    terrainWar: true,
  },
  {
    id: "gdelt-war",
    prefKey: "showGdeltWar",
    group: "signals",
    ko: "뉴스 · 전투·충돌",
    en: "News · combat & clashes",
    shape: "dot",
    color: S,
    countKey: "gdeltWar",
  },
  {
    id: "gdelt-diplomatic",
    prefKey: "showGdeltDiplomatic",
    group: "signals",
    ko: "뉴스 · 외교 긴장",
    en: "News · diplomatic tension",
    shape: "dot",
    color: S,
    countKey: "gdeltDiplomatic",
  },
  {
    id: "gdelt-ocean",
    prefKey: "showGdeltOceanCompetition",
    group: "signals",
    ko: "뉴스 · 대양 경쟁",
    en: "News · ocean competition",
    shape: "dot",
    color: S,
    countKey: "gdeltOcean",
  },
  {
    id: "gdelt-protest",
    prefKey: "showGdeltProtests",
    group: "signals",
    ko: "뉴스 · 시위",
    en: "News · protests",
    shape: "dot",
    color: S,
    countKey: "gdeltProtest",
  },
  {
    id: "cyber",
    prefKey: "showCyberIncidents",
    group: "signals",
    ko: "사이버 공격",
    en: "Cyber attacks",
    shape: "dot",
    color: S,
    countKey: "cyber",
  },
  {
    id: "election",
    prefKey: "showElectionEvents",
    group: "signals",
    ko: "선거 사건",
    en: "Election events",
    shape: "dot",
    color: S,
    countKey: "election",
  },
  {
    id: "space",
    prefKey: "showSpaceLaunches",
    group: "signals",
    ko: "우주 발사",
    en: "Space launches",
    shape: "dot",
    color: S,
  },
  {
    id: "war-zones",
    prefKey: "showWarZones",
    group: "signals",
    ko: "전쟁·교전 구역",
    en: "Active war zones",
    shape: "hatch",
    color: S,
    terrainWar: true,
  },
  {
    id: "diplomatic-tension",
    prefKey: "showDiplomaticTension",
    group: "signals",
    ko: "외교 긴장 구역",
    en: "Diplomatic tension zones",
    shape: "hatch",
    color: S,
  },
  {
    id: "china-taiwan-incidents",
    prefKey: "showChinaTaiwanIncidents",
    group: "signals",
    ko: "중국–대만 대치",
    en: "China–Taiwan standoffs",
    shape: "dot",
    color: S,
    countKey: "chinaTaiwan",
  },
  {
    id: "china-japan-incidents",
    prefKey: "showChinaJapanIncidents",
    group: "signals",
    ko: "중국–일본 대치",
    en: "China–Japan standoffs",
    shape: "dot",
    color: S,
    countKey: "chinaJapan",
  },
  {
    id: "china-philippines-incidents",
    prefKey: "showChinaPhilippinesIncidents",
    group: "signals",
    ko: "중국–필리핀 해상 충돌",
    en: "China–Philippines maritime clashes",
    shape: "dot",
    color: S,
    countKey: "chinaPhilippines",
  },
  {
    id: "us-china-incidents",
    prefKey: "showUsChinaIncidents",
    group: "signals",
    ko: "미국–중국 군사 마찰",
    en: "US–China military friction",
    shape: "dot",
    color: S,
    countKey: "usChina",
  },
  {
    id: "ukraine",
    prefKey: "showUkraineControl",
    group: "signals",
    ko: "우크라이나 전선·통제면",
    en: "Ukraine front & control",
    shape: "fill",
    color: S,
    terrainWar: true,
  },
  {
    id: "reef-watch",
    prefKey: "showReefWatch",
    group: "signals",
    ko: "남중국해 인공섬·암초",
    en: "South China Sea reefs & islands",
    shape: "dot",
    color: S,
    countKey: "reefWatch",
  },
  {
    id: "weekly-ship-moves",
    prefKey: "showWeeklyShipMoves",
    group: "signals",
    ko: "주간 함선 동향",
    en: "Weekly ship movements",
    shape: "ship",
    color: S,
    countKey: "weeklyShipMoves",
  },
  {
    id: "disguised-vessels",
    prefKey: "showDisguisedVessels",
    group: "signals",
    ko: "위장·그림자 함대",
    en: "Spoofed & shadow fleet",
    shape: "ship",
    color: S,
    countKey: "disguisedVessels",
  },
  {
    id: "ucdp",
    prefKey: "showUcdpEvents",
    group: "signals",
    ko: "분쟁·전쟁 기록 (UCDP)",
    en: "Conflict & war records (UCDP)",
    shape: "dot",
    color: S,
  },
  {
    id: "conflict-zones",
    prefKey: "showConflictZones",
    group: "signals",
    ko: "추정 분쟁 지역 (데모)",
    en: "Estimated conflict zones (demo)",
    shape: "fill",
    color: S,
  },
  {
    id: "arms-embargo",
    prefKey: "showArmsEmbargo",
    group: "signals",
    ko: "무기 금수 국가",
    en: "Arms embargo states",
    shape: "fill",
    color: S,
  },

  // ── MILITARY & AIR — 군사·항공 (따뜻한 호박) ─────────────────────────────
  {
    id: "military-air",
    prefKey: "showMilitaryActivity",
    group: "military",
    ko: "군용기 (ADS-B)",
    en: "Military aircraft (ADS-B)",
    shape: "aircraft",
    color: M,
    glow: true,
    countKey: "milAircraft",
    terrainWar: true,
    observePreset: true,
  },
  {
    id: "military-air-core",
    prefKey: "showMilitaryAirCoreOnly",
    group: "military",
    ko: "핵심 작전 기체만",
    en: "Core combat aircraft only",
    shape: "aircraft",
    color: M,
  },
  {
    id: "air-traffic",
    prefKey: "showAirTraffic",
    group: "military",
    ko: "민항기",
    en: "Civil aircraft",
    shape: "aircraft",
    color: M,
    countKey: "civAircraft",
  },
  {
    id: "us-carriers",
    prefKey: "showUsCarriers",
    group: "military",
    ko: "미 항공모함",
    en: "US carriers",
    shape: "ship",
    color: M,
    countKey: "usCarriers",
    /** 관측창에서 남기는 유일한 군사 레이어 — 항모 소재(미·외국 항모 함께) */
    observePreset: true,
  },
  {
    id: "military-bases-us",
    prefKey: "showMilitaryBases",
    group: "military",
    ko: "미군 기지",
    en: "US forces bases",
    shape: "diamond",
    color: M,
    countKey: "militaryBases",
  },
  {
    id: "military-bases-rok",
    prefKey: "showRokMilitaryBases",
    group: "military",
    ko: "한국군 기지",
    en: "South Korea bases",
    shape: "diamond",
    color: M,
    sourceKey: "showRokMilitaryBases",
  },
  {
    id: "military-bases-japan",
    prefKey: "showJapanMilitaryBases",
    group: "military",
    ko: "자위대 기지",
    en: "Japan Self-Defense bases",
    shape: "diamond",
    color: M,
  },
  {
    id: "military-bases-taiwan",
    prefKey: "showTaiwanMilitaryBases",
    group: "military",
    ko: "대만군 기지",
    en: "Taiwan bases",
    shape: "diamond",
    color: M,
  },
  {
    id: "military-bases-philippines",
    prefKey: "showPhilippinesMilitaryBases",
    group: "military",
    ko: "필리핀군 기지",
    en: "Philippines bases",
    shape: "diamond",
    color: M,
  },
  {
    id: "military-bases-australia",
    prefKey: "showAustraliaMilitaryBases",
    group: "military",
    ko: "호주군 기지",
    en: "Australia bases",
    shape: "diamond",
    color: M,
  },
  {
    id: "military-bases-eastern-nato",
    prefKey: "showEasternNatoMilitaryBases",
    group: "military",
    ko: "동유럽 NATO 기지",
    en: "Eastern NATO bases",
    shape: "diamond",
    color: M,
  },
  {
    id: "missile-silos",
    prefKey: "showMissileSilos",
    group: "military",
    staticKind: "missile-silo",
    ko: "중국 미사일 사일로",
    en: "Chinese missile silos",
    shape: "diamond",
    color: M,
    countKey: "milMissileSilos",
  },
  {
    id: "strategic-missile-bases",
    prefKey: "showStrategicMissileBases",
    group: "military",
    staticKind: "strategic-missile-base",
    ko: "러시아 전략미사일 부대",
    en: "Russian strategic missile bases",
    shape: "diamond",
    color: M,
    countKey: "milStrategicMissile",
  },
  {
    id: "missile-test-sites",
    prefKey: "showMissileTestSites",
    group: "military",
    staticKind: "missile-test-site",
    ko: "인도·파키스탄 미사일 시험장",
    en: "India–Pakistan missile test sites",
    shape: "diamond",
    color: M,
    countKey: "milMissileTestSites",
  },
  {
    id: "missile-silo-fields",
    prefKey: "showMissileSiloFields",
    group: "military",
    ko: "중국 사일로 후보 조사지",
    en: "Chinese silo survey grids",
    shape: "diamond",
    color: M,
    countKey: "milMissileSiloFields",
  },
  {
    id: "strategic-nuclear-sites",
    prefKey: "showStrategicNuclearSites",
    group: "military",
    ko: "전략 핵시설 (군사)",
    en: "Strategic nuclear sites",
    shape: "star",
    color: M,
    /** 2026-12-27 — 전략시설 3D 기본 ON(「전략시설은 기본적으로 3d로 보여야」). 관측창 데스크톱 프리셋에 넣는다 */
    observePreset: true,
  },
  {
    id: "nuclear-sub-watch",
    prefKey: "showNuclearSubWatch",
    group: "military",
    ko: "3대 핵잠 (공개 확인 72h)",
    en: "Nuclear subs (public 72h)",
    shape: "ship",
    color: M,
    /** 2026-12-27 필성 지시 「항모는 관측과 전술에서 모두 보이는걸오」·「항모 및 주요함선」 — 관측창 데스크톱 프리셋에도 항모·핵잠을 남긴다 */
    observePreset: true,
  },
  {
    id: "crink-bases",
    prefKey: "showCrinkBases",
    group: "military",
    ko: "CRINK 공개 핵심 기지 3D",
    en: "CRINK key bases 3D",
    shape: "square",
    color: M,
    /** 2026-12-27 — 군사시설 3D 기본 ON(「군사시설도 마찬가지」). 관측창 데스크톱 프리셋에 넣는다(모바일은 첫 화면 OFF 유지) */
    observePreset: true,
  },
  {
    id: "nuclear-stockpiles",
    prefKey: "showNuclearStockpiles",
    group: "military",
    ko: "핵탄두 보유량",
    en: "Nuclear warhead stockpiles",
    shape: "star",
    color: M,
  },
  {
    id: "strategic-infra",
    prefKey: "showStrategicInfra",
    group: "military",
    ko: "전략 인프라 (비군사)",
    en: "Strategic infrastructure",
    shape: "star",
    color: EN,
  },
  {
    id: "major-military-oob",
    prefKey: "showMajorMilitaryOob",
    group: "military",
    ko: "주요국 전군 편제",
    en: "Major country order of battle",
    shape: "diamond",
    color: M,
    /** 2026-12-27 — 관측창에서도 주요 함정·편제를 함께 본다(「항모 및 주요함선」) */
    observePreset: true,
  },
  {
    id: "reported-strike-map",
    prefKey: "showReportedStrikeMap",
    group: "military",
    ko: "발사·표적 지도",
    en: "Reported launch–target map",
    shape: "dot",
    color: M,
  },
  {
    id: "intel",
    prefKey: "showIntelHotspots",
    group: "military",
    ko: "정보·감시 거점",
    en: "Intel & surveillance sites",
    shape: "dot",
    color: M,
  },
  {
    id: "recon-satellites",
    prefKey: "showReconSatellites",
    group: "military",
    ko: "정찰위성",
    en: "Reconnaissance satellites",
    shape: "dot",
    color: M,
    countKey: "reconSat",
  },
  {
    id: "gps-interference",
    prefKey: "showGpsInterference",
    group: "military",
    ko: "GPS 교란 구역",
    en: "GPS interference zones",
    shape: "hatch",
    color: S,
    glow: true,
    countKey: "gpsJam",
    observePreset: true,
  },
  {
    id: "refugee",
    prefKey: "showRefugeeCamps",
    group: "military",
    staticKind: "refugee-camp",
    ko: "난민 캠프",
    en: "Refugee camps",
    shape: "dot",
    color: M,
    countKey: "refugeeCamps",
  },
  {
    id: "faction-colors",
    prefKey: "showFactionColors",
    group: "military",
    ko: "진영색",
    en: "Faction colors",
    shape: "fill",
    color: M,
  },
  {
    id: "allied-blocs",
    prefKey: "showAlliedBlocs",
    group: "military",
    ko: "① 서방 / 반서방 블록",
    en: "West / counter-West blocs",
    shape: "fill",
    color: M,
  },
  {
    id: "csto-bloc",
    prefKey: "showCstoBloc",
    group: "military",
    ko: "CSTO (러시아 주도)",
    en: "CSTO bloc",
    shape: "fill",
    color: M,
  },

  // ── MARITIME — 해상 (시안·스카이, 가늘고 옅게) ──────────────────────────
  {
    id: "ais",
    prefKey: "showAis",
    group: "maritime",
    ko: "선박 (AIS)",
    en: "Vessels (AIS)",
    shape: "ship",
    color: MAR,
    countKey: "ais",
    /** 2026-12-27 필성 지시 「항모 및 주요함선」 — 관측창에서도 군함 AIS를 본다 */
    observePreset: true,
  },
  {
    id: "ais-military",
    prefKey: "showAisMilitary",
    group: "maritime",
    ko: "군함 (AIS)",
    en: "Military vessels (AIS)",
    shape: "ship",
    color: MAR,
    /** 2026-12-27 — 관측창 기본 ON(상선 AIS는 관측창에서 끈 채 군함만) */
    observePreset: true,
  },
  {
    id: "ais-commercial",
    prefKey: "showAisCommercial",
    group: "maritime",
    ko: "상선 (AIS)",
    en: "Merchant vessels (AIS)",
    shape: "ship",
    color: MAR,
  },
  {
    id: "shipping",
    prefKey: "showShippingLanes",
    group: "maritime",
    ko: "해상 항로",
    en: "Shipping lanes",
    shape: "line",
    color: MAR,
    countKey: "shipping",
    observePreset: true,
    infra: true,
  },
  {
    id: "logistics-risk",
    prefKey: "showLogisticsRisk",
    group: "maritime",
    ko: "해상 요충지·협로",
    en: "Maritime chokepoints & hubs",
    shape: "diamond",
    color: MAR,
    countKey: "logisticsRisk",
    infra: true,
  },
  {
    id: "logistics-stress",
    prefKey: "showLogisticsStress",
    group: "maritime",
    ko: "혼잡·위험 해협 표시",
    en: "Color risky & congested straits",
    shape: "diamond",
    color: S,
  },
  {
    id: "tunnels",
    prefKey: "showSubmarineTunnels",
    group: "maritime",
    staticKind: "submarine-tunnel",
    ko: "해저터널",
    en: "Subsea tunnels",
    shape: "line",
    color: MAR,
    countKey: "submarineTunnels",
    infra: true,
  },
  {
    id: "critical-nodes",
    prefKey: "showCriticalNodes",
    group: "maritime",
    staticKind: "critical-node",
    ko: "핵심 인프라 노드",
    en: "Critical infrastructure nodes",
    shape: "diamond",
    color: MAR,
    countKey: "criticalNodes",
    infra: true,
  },

  // ── NETWORK — 해저 케이블·통신 (시안) ───────────────────────────────────
  {
    id: "cables",
    prefKey: "showSubmarineCables",
    group: "network",
    ko: "해저 케이블",
    en: "Submarine cables",
    shape: "line",
    color: NET,
    countKey: "cables",
    observePreset: true,
    infra: true,
  },
  {
    id: "ixp",
    prefKey: "showInternetExchanges",
    group: "network",
    staticKind: "internet-exchange",
    ko: "인터넷 교환소 (IXP)",
    en: "Internet exchanges (IXP)",
    shape: "square",
    color: NET,
    countKey: "ixp",
    observePreset: true,
    infra: true,
  },
  {
    id: "ai-dc",
    prefKey: "showAiDataCenters",
    group: "network",
    staticKind: "ai-data-center",
    ko: "AI 데이터센터",
    en: "AI data centers",
    shape: "square",
    color: NET,
    countKey: "aiDataCenters",
    observePreset: true,
    infra: true,
  },
  {
    id: "economic",
    prefKey: "showEconomicCenters",
    group: "network",
    staticKind: "economic-center",
    ko: "경제 중심지",
    en: "Economic hubs",
    shape: "diamond",
    color: NET,
    countKey: "economicCenters",
    infra: true,
  },
  {
    id: "sanctions",
    prefKey: "showSanctionsEntities",
    group: "network",
    staticKind: "sanctions-entity",
    ko: "제재 대상",
    en: "Sanctioned entities",
    shape: "dot",
    color: NET,
    countKey: "sanctions",
  },

  // ── ENERGY — 에너지·자원 (무광 골드, 가늘고 옅게) ───────────────────────
  {
    id: "oil-pipelines",
    prefKey: "showOilPipelines",
    group: "energy",
    ko: "파이프라인 (원유)",
    en: "Oil pipelines",
    shape: "line",
    color: EN,
    countKey: "oilPipelines",
    observePreset: true,
    infra: true,
  },
  {
    id: "gas-pipelines",
    prefKey: "showGasPipelines",
    group: "energy",
    ko: "파이프라인 (가스)",
    en: "Gas pipelines",
    shape: "line",
    color: EN,
    countKey: "gasPipelines",
    observePreset: true,
    infra: true,
  },
  {
    id: "subsea-pipelines",
    prefKey: "showSubseaPipelines",
    group: "energy",
    ko: "해저 파이프라인",
    en: "Subsea pipelines",
    shape: "line",
    color: EN,
    countKey: "subseaPipelines",
    observePreset: true,
    infra: true,
  },
  {
    id: "lng-terminals",
    prefKey: "showLngTerminals",
    group: "energy",
    staticKind: "lng-terminal",
    ko: "LNG 수출입 기지",
    en: "LNG terminals",
    shape: "diamond",
    color: EN,
    countKey: "lngTerminals",
    observePreset: true,
    infra: true,
  },
  {
    id: "oil-refineries",
    prefKey: "showOilRefineries",
    group: "energy",
    staticKind: "oil-refinery",
    ko: "정유시설",
    en: "Oil refineries",
    shape: "dot",
    color: EN,
    countKey: "oilRefineries",
    observePreset: true,
    infra: true,
  },
  {
    id: "dams",
    prefKey: "showDams",
    group: "energy",
    staticKind: "dam",
    ko: "대형 댐",
    en: "Large dams",
    shape: "triangle",
    color: EN,
    countKey: "dams",
    observePreset: true,
    infra: true,
  },
  {
    id: "gem-coal-plants",
    prefKey: "showGemCoalPlants",
    group: "energy",
    staticKind: "gem-coal-plant",
    ko: "석탄 발전소",
    en: "Coal plants",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
    observePreset: true,
  },
  {
    id: "gem-coal-mines",
    prefKey: "showGemCoalMines",
    group: "energy",
    staticKind: "gem-coal-mine",
    ko: "석탄 광산",
    en: "Coal mines",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
  },
  {
    id: "gem-coal-terminals",
    prefKey: "showGemCoalTerminals",
    group: "energy",
    staticKind: "gem-coal-terminal",
    ko: "석탄 터미널",
    en: "Coal terminals",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
  },
  {
    id: "gem-nuclear",
    prefKey: "showGemNuclear",
    group: "energy",
    staticKind: "gem-nuclear",
    ko: "원자력 발전",
    en: "Nuclear power",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
    observePreset: true,
  },
  {
    id: "gem-solar",
    prefKey: "showGemSolar",
    group: "energy",
    staticKind: "gem-solar",
    ko: "태양광 발전",
    en: "Solar",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
    observePreset: true,
  },
  {
    id: "gem-wind",
    prefKey: "showGemWind",
    group: "energy",
    staticKind: "gem-wind",
    ko: "풍력 발전",
    en: "Wind",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
    observePreset: true,
  },
  {
    id: "gem-hydro",
    prefKey: "showGemHydro",
    group: "energy",
    staticKind: "gem-hydro",
    ko: "수력 발전",
    en: "Hydro",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
    observePreset: true,
  },
  {
    id: "gem-geothermal",
    prefKey: "showGemGeothermal",
    group: "energy",
    staticKind: "gem-geothermal",
    ko: "지열 발전",
    en: "Geothermal",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
    observePreset: true,
  },
  {
    id: "gem-bioenergy",
    prefKey: "showGemBioenergy",
    group: "energy",
    staticKind: "gem-bioenergy",
    ko: "바이오에너지",
    en: "Bioenergy",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
    observePreset: true,
  },
  {
    id: "gem-oil-gas-plants",
    prefKey: "showGemOilGasPlants",
    group: "energy",
    staticKind: "gem-oil-gas-plant",
    ko: "석유·가스 발전",
    en: "Oil & gas plants",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
    observePreset: true,
  },
  {
    id: "gem-oil-gas-extraction",
    prefKey: "showGemOilGasExtraction",
    group: "energy",
    staticKind: "gem-oil-gas-extraction",
    ko: "석유·가스 채굴",
    en: "Oil & gas extraction",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
  },
  {
    id: "gem-iron-ore",
    prefKey: "showGemIronOre",
    group: "energy",
    staticKind: "gem-iron-ore",
    ko: "철광",
    en: "Iron ore",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
  },
  {
    id: "gem-cement",
    prefKey: "showGemCement",
    group: "energy",
    staticKind: "gem-cement",
    ko: "시멘트 공장",
    en: "Cement",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
  },
  {
    id: "gem-steel",
    prefKey: "showGemSteel",
    group: "energy",
    staticKind: "gem-steel",
    ko: "철강 공장",
    en: "Steel",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
  },
  {
    id: "gem-chemicals",
    prefKey: "showGemChemicals",
    group: "energy",
    staticKind: "gem-chemical",
    ko: "화학 공장",
    en: "Chemicals",
    shape: "dot",
    color: EN,
    countKey: "gemResources",
    infra: true,
  },
  {
    id: "resources",
    prefKey: "showResources",
    group: "energy",
    staticKind: "resource",
    ko: "광물·자원 매장지",
    en: "Mineral & resource deposits",
    shape: "dot",
    color: EN,
    countKey: "resources",
    infra: true,
  },
  {
    id: "nuclear",
    prefKey: "showNuclearSites",
    group: "energy",
    staticKind: "nuclear-site",
    ko: "원자력 시설",
    en: "Nuclear facilities",
    shape: "dot",
    color: EN,
    countKey: "nuclearSites",
    infra: true,
  },

  // ── INFRA — 기반 시설 (옅은 하늘) ────────────────────────────────────────
  {
    id: "crink-power",
    prefKey: "showCrinkInfraPower",
    group: "infra",
    ko: "CRINK 전력",
    en: "CRINK power",
    shape: "line",
    color: EN,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-border",
    prefKey: "showCrinkInfraBorder",
    group: "infra",
    ko: "CRINK 국경",
    en: "CRINK border",
    shape: "line",
    color: INF,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-dams",
    prefKey: "showCrinkInfraDams",
    group: "infra",
    ko: "CRINK 댐",
    en: "CRINK dams",
    shape: "line",
    color: EN,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-aeroway",
    prefKey: "showCrinkInfraAeroway",
    group: "infra",
    ko: "CRINK 활주로",
    en: "CRINK aeroways",
    shape: "line",
    color: INF,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-harbour",
    prefKey: "showCrinkInfraHarbour",
    group: "infra",
    ko: "CRINK 항만",
    en: "CRINK harbours",
    shape: "line",
    color: MAR,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-checkpoint",
    prefKey: "showCrinkInfraCheckpoint",
    group: "infra",
    ko: "CRINK 검문소",
    en: "CRINK checkpoints",
    shape: "line",
    color: INF,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-rail",
    prefKey: "showCrinkInfraRail",
    group: "infra",
    ko: "CRINK 철도",
    en: "CRINK railways",
    shape: "line",
    color: INF,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-road",
    prefKey: "showCrinkInfraRoad",
    group: "infra",
    ko: "CRINK 도로",
    en: "CRINK roads",
    shape: "line",
    color: INF,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-pipeline",
    prefKey: "showCrinkInfraPipeline",
    group: "infra",
    ko: "CRINK 파이프라인",
    en: "CRINK pipelines",
    shape: "line",
    color: EN,
    countKey: "crinkInfraPaths",
    infra: true,
  },
  {
    id: "crink-power-line",
    prefKey: "showCrinkInfraPowerLine",
    group: "infra",
    ko: "전력망 (CRINK 송전선)",
    en: "Power grid (CRINK lines)",
    shape: "line",
    color: EN,
    countKey: "crinkInfraPaths",
    infra: true,
  },

  // ── CONTEXT — 배경·기준 (회색) ───────────────────────────────────────────
  {
    id: "night-side",
    prefKey: "showNightSide",
    group: "context",
    ko: "밤의 지구 · 야경",
    en: "Night lights",
    shape: "fill",
    color: CTX,
    observeOff: true,
    sourceKey: "showNightSide",
  },
  {
    id: "strike-flash",
    prefKey: "showStrikeFlash",
    group: "context",
    ko: "밤 쪽 폭발 섬광",
    en: "Night strike flash",
    shape: "glow",
    color: S,
    glow: true,
  },
  {
    id: "city-labels",
    prefKey: "showCityLabels",
    group: "context",
    ko: "도시명",
    en: "City labels",
    shape: "dot",
    color: CTX,
  },
  {
    id: "rail",
    prefKey: "showRailGlow",
    group: "context",
    ko: "철도",
    en: "Railways",
    shape: "line",
    color: CTX,
  },
  {
    id: "clouds",
    prefKey: "showClouds",
    group: "context",
    ko: "실시간 구름",
    en: "Live clouds",
    shape: "fill",
    color: CTX,
  },
  {
    id: "celestial",
    prefKey: "showCelestial",
    group: "context",
    ko: "해와 달 위치",
    en: "Sun & moon position",
    shape: "dot",
    color: CTX,
  },
  {
    id: "lsib-boundary",
    prefKey: "showLsibBoundary",
    group: "context",
    ko: "국제 국경선",
    en: "International boundaries",
    shape: "line",
    color: CTX,
  },
  {
    id: "east-asia-adiz",
    prefKey: "showEastAsiaAdiz",
    group: "context",
    ko: "방공식별구역",
    en: "Air defense zones",
    shape: "line",
    color: CTX,
  },
  {
    id: "island-chains",
    prefKey: "showIslandChains",
    group: "context",
    ko: "도련선·미군 방어선",
    en: "Island chains & US defense lines",
    shape: "line",
    color: CTX,
  },
  {
    id: "ses-gauge",
    prefKey: "showSesChip",
    group: "context",
    ko: "제재 회피 강도 (우상단 칩)",
    en: "Sanctions evasion index (chip)",
    shape: "dot",
    color: CTX,
  },
  {
    id: "gscpi-gauge",
    prefKey: "showGscpiGauge",
    group: "context",
    ko: "공급망 압력 (상단 칩)",
    en: "Supply-chain pressure (chip)",
    shape: "dot",
    color: CTX,
  },
  {
    id: "gta-interventions",
    prefKey: "showGtaInterventions",
    group: "context",
    ko: "GTA 무역조치",
    en: "Global Trade Alert interventions",
    shape: "arc",
    color: CTX,
  },
];

const ITEMS_BY_GROUP = new Map<OsintGroupId, OsintLayerItem[]>();
for (const g of OSINT_GROUPS) ITEMS_BY_GROUP.set(g.id, []);
for (const item of OSINT_LAYER_ITEMS) ITEMS_BY_GROUP.get(item.group)?.push(item);

export function osintItemsForGroup(group: OsintGroupId): OsintLayerItem[] {
  return ITEMS_BY_GROUP.get(group) ?? [];
}

/** 이 레이어가 지금 켜져 있나 */
export function isOsintItemOn(prefs: Partial<LayerPrefs>, item: OsintLayerItem): boolean {
  return (prefs as Record<string, unknown>)[item.prefKey as string] === true;
}

/** 그룹별 켜짐/전체 — 범례 머리표의 `N/M` 카운터 */
export function osintGroupCounts(
  prefs: Partial<LayerPrefs>,
  group: OsintGroupId,
): { on: number; total: number } {
  const items = osintItemsForGroup(group);
  let on = 0;
  for (const item of items) if (isOsintItemOn(prefs, item)) on += 1;
  return { on, total: items.length };
}

/** 전체 켜짐/전체 — 접힌 칩의 `범례 N/M` */
export function osintOverallCounts(prefs: Partial<LayerPrefs>): { on: number; total: number } {
  let on = 0;
  let total = 0;
  for (const item of OSINT_LAYER_ITEMS) {
    total += 1;
    if (isOsintItemOn(prefs, item)) on += 1;
  }
  return { on, total };
}

/** 관측창(데스크톱) 프리셋에서 켜는 레이어 키 */
export const OSINT_OBSERVE_PRESET_ON: readonly (keyof LayerPrefs)[] = OSINT_LAYER_ITEMS.filter(
  (item) => item.observePreset,
).map((item) => item.prefKey);

/** 모바일 좁은 화면 첫 진입에서 켜는 가벼운 핵심 레이어 키 */
export const OSINT_COMPACT_CORE_ON: readonly (keyof LayerPrefs)[] = OSINT_LAYER_ITEMS.filter(
  (item) => item.compactCore,
).map((item) => item.prefKey);

/** 지형(지형 베이스맵) 보기에서 켜는 전쟁 속보 중심 레이어 키 */
export const OSINT_TERRAIN_WAR_ON: readonly (keyof LayerPrefs)[] = OSINT_LAYER_ITEMS.filter(
  (item) => item.terrainWar,
).map((item) => item.prefKey);

/** 인프라 레이어 키 — 지형 보기·모바일 첫 진입에서는 기본 OFF */
export const OSINT_INFRA_KEYS: readonly (keyof LayerPrefs)[] = OSINT_LAYER_ITEMS.filter(
  (item) => item.infra,
).map((item) => item.prefKey);

/** 관측창에서 기본 OFF로 두는 배경 레이어(야경 등) */
export const OSINT_OBSERVE_OFF_KEYS: readonly (keyof LayerPrefs)[] = OSINT_LAYER_ITEMS.filter(
  (item) => item.observeOff,
).map((item) => item.prefKey);

export type OsintViewRole = "observe-intel" | "observe-compact" | "terrain-war";

/**
 * 보기·기기별 기본 패치 — 사용자 지시(2026-12-27)의 세 역할.
 *
 *  · observe-intel   — 관측창(관측 모드·다크 인텔). 야경 끔. 신호+인프라 ON(3계열 위계).
 *  · observe-compact — 모바일 좁은 화면(<768px). 가벼운 핵심 신호만 ON. 무거운 인프라 선 OFF. 야경 끔.
 *  · terrain-war     — 지형 보기. 전쟁 속보 중심. 인프라 선·점 OFF. 야경 끔.
 */
export function osintViewRole(input: { compact: boolean; terrain: boolean; weak?: boolean }): OsintViewRole {
  // 2026-12-27 수정 — 예전엔 `weak`(코어 4개 이하 추정) 노트북도 모바일 프리셋으로 떨어져
  // 데스크톱 첫 진입에서 인프라·해양 선이 통째로 꺼졌다. 모바일 경량 코어는 좀은 화면(compact)만.
  // (weak 기기 장식 레이어 감축은 firstScreenLayers.withLowSpecFirstVisitOff 가 따로 맡는다)
  if (input.terrain) return "terrain-war";
  return input.compact ? "observe-compact" : "observe-intel";
}

/** 보기 역할에 맞는 LayerPrefs 패치 — 지정한 키만 바꾼다 */
export function osintViewPatch(role: OsintViewRole): Partial<LayerPrefs> {
  const patch: Record<string, boolean> = {};
  // 야경은 관측창·지형 모두 기본 OFF (관측창에서 야경을 끄고 인프라를 넣는다)
  for (const key of OSINT_OBSERVE_OFF_KEYS) patch[key as string] = false;
  if (role === "observe-intel") {
    // 관측창(인텔 다크) — 2026-12-27 최종 시안(「무조건 요런 형태로」 + 「지구본에 나오게 해」).
    // 남기는 레이어: ① 11개 핵심 범례 — FIRMS 위성 화재 · 군용기 · GPS 교란 · 해저케이블 · 해상 항로 ·
    //    데이터센터 · IXP · 파이프라인(유·가스·해저) · 전력망(GEM 발전소 8종) · 정유시설 · LNG 터미널
    // ② 대형 댐 ③ 항공모함 위치 ④ 군사훈련 구역·통제구역 ⑤ 사건 콜아웃(전장 이벤트).
    // 나머지 신호(UKMTO·NAVAREA·체바 아돔·NEPTUN·확전 신호 등)와 배경(야경·구름·도시명·해와 달·섬광)은
    // 전부 내린다 — 범례에서 개별로 다시 켤 수 있다.
    // 2026-12-27 추가(「전략시설은 기본적으로 3d로 보여야」·「군사시설도 마찬가지」): 전략 핵시설(검은 3D 매스)과
    // CRINK 공개 핵심 기지 3D를 더한다 — 군사·전략시설 3D 블록이 데스크톱 기본 화면에서 바로 보인다.
    // 켜지는 레이어 27개(11핵심 + 댐·항모·훈련2·사건 + 전략 핵시설 + CRINK 기지 3D)로 레이어 상한(30) 안에 머문다.
    for (const item of OSINT_LAYER_ITEMS) {
      patch[item.prefKey as string] = item.observePreset === true;
    }
  } else if (role === "observe-compact") {
    for (const key of OSINT_INFRA_KEYS) patch[key as string] = false;
    for (const key of OSINT_COMPACT_CORE_ON) patch[key as string] = true;
  } else {
    // 지형 — 전쟁 속보 중심, 인프라 선·점은 내린다
    for (const key of OSINT_INFRA_KEYS) patch[key as string] = false;
    for (const key of OSINT_TERRAIN_WAR_ON) patch[key as string] = true;
  }
  return patch as Partial<LayerPrefs>;
}

/**
 * 지형 보기로 바꿀 때의 패치 — 전쟁 속보 중심 패치에 더해, 사양이 되는 기기(`cloudsFit`)에서는 구름을 켠다.
 * 모드 프리셋이 구름을 끄고 시작하고 지형 패치는 구름 키를 건드리지 않아, 지형으로 바꿔도 구름이 안 뜨던 것을 고쳤다
 * (2026-01-01 필성 제보). 초경량·약한 기기(`cloudsFit` false)는 그대로 둔다 — 사용자가 직접 켠 값도 끄지 않는다.
 */
export function applyTerrainViewPatch<T extends Partial<LayerPrefs>>(prefs: T, cloudsFit: boolean): T {
  const next = applyOsintViewPatch(prefs, "terrain-war");
  // 야경은 보기 패치가 기본 OFF로 내리지만, 사용자가 켜 둔 값은 지형으로 바꿀 때 지킨다(2027-01-02 「지형일때도 야경뷰 가능하도록」)
  const keepNight = prefs.showNightSide === true ? { showNightSide: true } : {};
  return cloudsFit ? { ...next, ...keepNight, showClouds: true } : { ...next, ...keepNight };
}

/** prefers-reduced-motion 등과 무관한 순수 적용 */
export function applyOsintViewPatch<T extends Partial<LayerPrefs>>(prefs: T, role: OsintViewRole): T {
  return { ...prefs, ...osintViewPatch(role) };
}

/**
 * 레이어별 한 줄 「왜 중요한가」 — 어려운 용어 없이 평문으로. 매수·매도 의견 없음.
 * 범례 행 툴팁과 상세 카드에 보인다. 모든 항목(OSINT_LAYER_ITEMS)에 한 줄씩 있다.
 */
export const OSINT_LAYER_WHY: Record<string, { ko: string; en: string }> = {
  "ai-dc": {
    ko: "AI 데이터센터 — 대형 AI 연산이 몰린 시설.",
    en: "AI data centers — where large-scale AI compute is concentrated.",
  },
  "air-traffic": {
    ko: "민간 항공기 항적. 공역이 비었는지 막혔는지 봅니다.",
    en: "Civil aircraft tracks — whether airspace is open or disrupted.",
  },
  "ais": {
    ko: "공개 선박 항적(AIS). 배가 어디로 몰리는지 봅니다.",
    en: "Public vessel tracks (AIS) — where ships are massing.",
  },
  "ais-commercial": {
    ko: "AIS 가운데 상선·민간 선박만 보여 줍니다.",
    en: "Only merchant and civilian vessels from AIS.",
  },
  "ais-military": {
    ko: "AIS 가운데 군함만 보여 줍니다.",
    en: "Only military vessels from AIS.",
  },
  "allied-blocs": {
    ko: "서방·반서방 블록 음영. 어느 나라가 어느 편에 서는지 봅니다.",
    en: "West vs counter-West bloc shading — which side each country leans to.",
  },
  "arms-embargo": {
    ko: "유엔·주요국이 무기 수출을 금지한 나라.",
    en: "Countries under UN or major-state arms embargoes.",
  },
  "cables": {
    ko: "해저케이블 — 끊기면 국제 인터넷·금융 지연.",
    en: "Subsea cables — if cut, international internet and finance slow down.",
  },
  "celestial": {
    ko: "지금 실제 해·달 위치.",
    en: "Real-time sun and moon positions.",
  },
  "china-japan-incidents": {
    ko: "동중국해·센카쿠에서 중국과 일본이 부딪힌 지점.",
    en: "China–Japan standoff points in the East China Sea and Senkaku area.",
  },
  "china-philippines-incidents": {
    ko: "남중국해에서 중국과 필리핀 선박이 충돌·대치한 지점.",
    en: "China–Philippines maritime clash points in the South China Sea.",
  },
  "china-taiwan-incidents": {
    ko: "대만해협·남중국해에서 중국과 대만이 부딪힌 지점.",
    en: "China–Taiwan standoff points in the Taiwan Strait and South China Sea.",
  },
  "city-labels": {
    ko: "주요 도시 이름.",
    en: "Major city names.",
  },
  "clouds": {
    ko: "NOAA 위성 적외 구름(약 3시간 전). 확대하면 사라집니다.",
    en: "NOAA infrared clouds (~3h old); fades out when zoomed in.",
  },
  "conflict-events": {
    ko: "여러 보도를 묶은 전장 공격·교전 지점. 어디서 싸움이 벌어지는지 한눈에 봅니다.",
    en: "Cross-reported attack and clash sites — where fighting is happening now.",
  },
  "conflict-zones": {
    ko: "뉴스 밀도로 추정한 분쟁 지역(참고용). 확정된 구역이 아닙니다.",
    en: "Conflict areas estimated from news density — reference only, not confirmed.",
  },
  "crink-aeroway": {
    ko: "활주로·공항. 전력을 보낼 수 있는 거점.",
    en: "Aeroways and airfields — bases for power projection.",
  },
  "crink-bases": {
    ko: "중·러·이란·북한의 공개 핵심 기지. clicks하면 7일 OSINT 보고서.",
    en: "Public key bases of China, Russia, Iran and North Korea.",
  },
  "crink-border": {
    ko: "중·러·이란·북한 국경선(OSM).",
    en: "Borders of China, Russia, Iran and North Korea (OSM).",
  },
  "crink-checkpoint": {
    ko: "국경 검문소. 사람과 물자가 오가는 문.",
    en: "Border checkpoints — gates for people and goods.",
  },
  "crink-dams": {
    ko: "댐 — 전력과 물 공급을 동시에 쥡니다.",
    en: "Dams — they control both power and water.",
  },
  "crink-harbour": {
    ko: "항만. 해상 수송의 출발점.",
    en: "Harbours — starting points for sea transport.",
  },
  "crink-pipeline": {
    ko: "가스·석유 파이프라인(OSM).",
    en: "Gas and oil pipelines (OSM).",
  },
  "crink-power": {
    ko: "중·러·이란·북한의 발전 시설(OSM).",
    en: "Power generation in China, Russia, Iran and North Korea (OSM).",
  },
  "crink-power-line": {
    ko: "전력망 — 공습 시 도시·공장 마비 핵심.",
    en: "Power grid — strikes on it can paralyze cities and factories.",
  },
  "crink-rail": {
    ko: "철도. 대량 군수·물류를 옮기는 길.",
    en: "Railways — the route for bulk military logistics.",
  },
  "crink-road": {
    ko: "도로. 보급과 이동의 기본 망.",
    en: "Roads — the base network for supply and movement.",
  },
  "critical-nodes": {
    ko: "해상·케이블·에너지·금융 핵심 인프라 병목.",
    en: "Critical bottlenecks in maritime, cable, energy and finance networks.",
  },
  "csto-bloc": {
    ko: "러시아 주도 집단안보조약기구(CSTO) 국가 음영.",
    en: "Collective Security Treaty Organization (Russia-led) shading.",
  },
  "cyber": {
    ko: "사이버 공격·침해 보도 위치. 네트워크 공격이 어디서 보고되는지 봅니다.",
    en: "Where cyber attacks and breaches are reported.",
  },
  "diplomatic-tension": {
    ko: "무력 충돌은 아니지만 외교적으로 팽팽한 지역.",
    en: "Diplomatically tense areas without active fighting.",
  },
  "disguised-vessels": {
    ko: "위치를 속이거나 신호를 끈 ‘그림자 함대’. 제재 우회·불법 환적 단서입니다.",
    en: "Spoofed or dark vessels — clues to sanctions evasion and illicit transfers.",
  },
  "east-asia-adiz": {
    ko: "한·일·대만·중·북의 방공식별구역.",
    en: "Air defense identification zones in East Asia.",
  },
  "economic": {
    ko: "금융·무역 중심지. 돈과 상품이 모이는 거점.",
    en: "Finance and trade hubs where capital and goods concentrate.",
  },
  "election": {
    ko: "선거·정치 리스크 관련 사건 위치.",
    en: "Election and political-risk event locations.",
  },
  "escalation-signals": {
    ko: "이웃 침범·새 무기·핵 경보처럼 한 칸 커지는 보도만 따로 올립니다.",
    en: "Only reports that cross a threshold — incursions, new weapons, nuclear alerts.",
  },
  "europe-drone-incidents": {
    ko: "유럽 공항·기지·국경 상공에 드론이 들어왔다는 보고.",
    en: "Reports of drones over European airports, bases and borders.",
  },
  "faction-colors": {
    ko: "진영별 국가 색깔을 켜고 끄는 스위치.",
    en: "Master switch for country shading by bloc.",
  },
  "firms": {
    ko: "위성으로 본 화재·폭발 열점. 평소 같던 곳이 갑자기 뜨거우면 폭격·방화 가능성을 먼저 봅니다.",
    en: "Satellite heat anomalies. A place that suddenly turns hot hints at strikes or arson.",
  },
  "gas-pipelines": {
    ko: "파이프라인 — 막히면 가스 가격 직결.",
    en: "Gas pipelines — a blockage feeds straight into gas prices.",
  },
  "gdelt-diplomatic": {
    ko: "뉴스에 나온 외교·회담 위치. 협상과 긴장이 어디서 오가는지 봅니다.",
    en: "Where news reports diplomacy and talks — where tension is negotiated.",
  },
  "gdelt-ocean": {
    ko: "태평양·대서양·북극해 경쟁 관련 뉴스 위치.",
    en: "News locations on Pacific, Atlantic and Arctic competition.",
  },
  "gdelt-protest": {
    ko: "뉴스에 나온 시위·사회 불안 위치.",
    en: "Where news reports protests and unrest.",
  },
  "gdelt-war": {
    ko: "뉴스에 나온 전투·충돌 위치. 사건이 얼마나 널리 보도됐는지 셉니다.",
    en: "Where news reports combat and clashes — how widely an event is covered.",
  },
  "gem-bioenergy": {
    ko: "바이오에너지 발전 시설.",
    en: "Bioenergy plants.",
  },
  "gem-cement": {
    ko: "시멘트 공장. 재건과 요새화의 지표.",
    en: "Cement plants — a gauge of rebuilding and fortification.",
  },
  "gem-chemicals": {
    ko: "화학 공장. 폭약·산업 원료 생산.",
    en: "Chemical plants — explosives and industrial inputs.",
  },
  "gem-coal-mines": {
    ko: "석탄 광산. 연료 공급의 출발점입니다.",
    en: "Coal mines — the start of the fuel supply.",
  },
  "gem-coal-plants": {
    ko: "석탄 발전소. 전력의 상당 부분을 책임집니다.",
    en: "Coal power plants — a large share of electricity.",
  },
  "gem-coal-terminals": {
    ko: "석탄 수출입 터미널.",
    en: "Coal export/import terminals.",
  },
  "gem-geothermal": {
    ko: "지열 발전소.",
    en: "Geothermal plants.",
  },
  "gem-hydro": {
    ko: "수력 발전소.",
    en: "Hydroelectric plants.",
  },
  "gem-iron-ore": {
    ko: "철광산. 철강·무기의 원료.",
    en: "Iron ore mines — raw material for steel and arms.",
  },
  "gem-nuclear": {
    ko: "원자력 발전소(민수).",
    en: "Civilian nuclear power plants.",
  },
  "gem-oil-gas-extraction": {
    ko: "석유·가스 채굴 지역.",
    en: "Oil and gas extraction areas.",
  },
  "gem-oil-gas-plants": {
    ko: "석유·가스 화력 발전소.",
    en: "Oil and gas power plants.",
  },
  "gem-solar": {
    ko: "태양광 발전 단지.",
    en: "Solar power farms.",
  },
  "gem-steel": {
    ko: "철강 공장. 무기·함선 생산의 바탕.",
    en: "Steel mills — the base for weapons and shipbuilding.",
  },
  "gem-wind": {
    ko: "풍력 발전 단지.",
    en: "Wind power farms.",
  },
  "gps-interference": {
    ko: "항공기 GNSS 이상 보고를 모은 GPS 교란 구역. 재머 위치 자체는 아닙니다.",
    en: "GPS interference zones from aircraft GNSS anomaly reports — not jammer locations.",
  },
  "gscpi-gauge": {
    ko: "상단 공급망 압력 게이지(NY Fed).",
    en: "Supply-chain pressure gauge (NY Fed) at top.",
  },
  "gta-interventions": {
    ko: "관세·보조금·수출제한 조치(시행국→대상국).",
    en: "Tariffs, subsidies and export controls (from country to target).",
  },
  "intel": {
    ko: "정찰·감시 거점. 정보 수집이 어디서 이뤄지는지 봅니다.",
    en: "Reconnaissance and surveillance sites.",
  },
  "island-chains": {
    ko: "중국 도련선과 미군 인도·태평양 방어선.",
    en: "China's island chains and US Indo-Pacific defense lines.",
  },
  "ixp": {
    ko: "인터넷 교환소(IXP) — 나라와 나라의 인터넷이 서로 주고받는 지점.",
    en: "Internet exchange points — where countries swap internet traffic.",
  },
  "launch-impact-zones": {
    ko: "미사일·발사체가 떨어질 수 있다고 공지된 곳. 비행·항해 위험을 알려 줍니다.",
    en: "Notified missile or launch-vehicle drop zones. Flight and shipping hazard.",
  },
  "lng-terminals": {
    ko: "LNG 수출입 기지 — 가스가 배로 오가는 항구.",
    en: "LNG import/export terminals — where gas enters and leaves by ship.",
  },
  "logistics-risk": {
    ko: "해협·운하 같은 해상 요충지와 물류 거점. 병목이 여기서 생깁니다.",
    en: "Maritime chokepoints and logistics hubs — where bottlenecks form.",
  },
  "logistics-stress": {
    ko: "위험하거나 막힌 해협을 붉게 표시(UKMTO·IMF 물동량 기준).",
    en: "Color risky or congested straits (UKMTO, IMF port flows).",
  },
  "lsib-boundary": {
    ko: "미 국무부 공식 국경선과 분쟁 경계.",
    en: "US State Department official boundaries and disputed lines.",
  },
  "major-military-oob": {
    ko: "주요국 지휘부·전구·함대 조직. 누가 어디를 지휘하는지 봅니다.",
    en: "Major-country command headquarters, theaters and fleets.",
  },
  "military-air": {
    ko: "공개 항적(ADS-B)으로 본 군용기 위치. 정찰·급유·전투기가 어디를 도는지 봅니다.",
    en: "Military aircraft positions from public ADS-B — where recon, tankers and fighters fly.",
  },
  "military-air-core": {
    ko: "헬기·경량기를 빼고 정찰·급유·수송·전투기만 남깁니다.",
    en: "Filter out helicopters and light aircraft; keep recon, tankers, transport and fighters.",
  },
  "military-bases-australia": {
    ko: "호주군(ADF) 거점.",
    en: "Australian Defence Force bases.",
  },
  "military-bases-eastern-nato": {
    ko: "폴란드·발트·핀란드 등 동유럽 NATO 1선 기지.",
    en: "Eastern NATO front-line bases (Poland, Baltics, Finland and more).",
  },
  "military-bases-japan": {
    ko: "자위대 전선 공군·해군 거점(OSM).",
    en: "Japan Self-Defense Force front-line bases (OSM).",
  },
  "military-bases-philippines": {
    ko: "필리핀군 1선 기지.",
    en: "Philippine military front-line bases.",
  },
  "military-bases-rok": {
    ko: "한국군 전선 공군·해군 거점(OSM).",
    en: "Republic of Korea front-line air and naval bases (OSM).",
  },
  "military-bases-taiwan": {
    ko: "대만군 전선 거점.",
    en: "Taiwan military front-line bases.",
  },
  "military-bases-us": {
    ko: "미군 기지(본토·해외). 전력을 얼마나 멀리까지 보낼 수 있는지 봅니다.",
    en: "US military bases at home and abroad — how far power can be projected.",
  },
  "military-exercises": {
    ko: "각국 군사 훈련이 실제로 열리는 구역. 긴장이 어디로 옮겨 가는지 보입니다.",
    en: "Where military drills are actually happening. Shows where tension shifts.",
  },
  "military-warning-zones": {
    ko: "실사격·위험 작전으로 막아 둔 바다. 민간 선박이 들어가면 위험한 곳입니다.",
    en: "Sea areas closed for live fire or risky operations. Dangerous for civilian ships.",
  },
  "missile-silo-fields": {
    ko: "중국이 새 사일로 후보지를 찾으려 훑은 조사 격자(확인된 사일로 아님).",
    en: "Survey grids China scanned for new silo candidates — not confirmed silos.",
  },
  "missile-silos": {
    ko: "중국 미사일 사일로 위치(위성 판독). 공식 확인은 아닙니다.",
    en: "Chinese missile silos from satellite reading — not officially confirmed.",
  },
  "missile-test-sites": {
    ko: "인도·파키스탄 미사일 시험장.",
    en: "India–Pakistan missile test sites.",
  },
  "navarea-warnings": {
    ko: "각국이 고시한 해상 통행 금지·경고 구역. 우회 항로를 판단하는 기본 자료입니다.",
    en: "Official maritime navigation warnings. The base for judging detour routes.",
  },
  "neptun": {
    ko: "우크라이나에 날아오는 드론·미사일의 실제 궤적. 공습이 어디로 향하는지 봅니다.",
    en: "Live drone and missile tracks heading into Ukraine — where air raids are going.",
  },
  "newfeeds-iran": {
    ko: "이란 국영·공식 매체가 전한 공격 소식. 같은 사건의 다른 면을 봅니다.",
    en: "Attack reports from Iranian state media — the other side of the same story.",
  },
  "night-side": {
    ko: "밤의 지구·도시 불빛. 인프라 화면에서는 기본 OFF(신호·인프라가 묻히지 않게).",
    en: "Night lights — OFF by default in the Infra view so signals stay clear.",
  },
  "nk-missile-tests": {
    ko: "북한이 미사일·무기를 시험한 발사·실험 장소.",
    en: "Where North Korea has test-fired missiles or weapons.",
  },
  "nuclear": {
    ko: "원자력 발전소·연구 시설(IAEA·NTI).",
    en: "Civilian nuclear power and research facilities (IAEA, NTI).",
  },
  "nuclear-stockpiles": {
    ko: "나라별 핵탄두 보유량(OWID). 누가 얼마나 갖고 있는지 봅니다.",
    en: "Nuclear warhead stockpiles by country (OWID).",
  },
  "nuclear-sub-watch": {
    ko: "미·중·러 핵잠이 공식 확인된 항구·해협 통과만 72시간 보여 줍니다(가짜 위치 없음).",
    en: "Only officially confirmed 72h port visits or strait transits of nuclear subs — no fake tracks.",
  },
  "oil-pipelines": {
    ko: "파이프라인 — 막히면 유가·가스 가격 직결.",
    en: "Oil pipelines — a blockage feeds straight into oil prices.",
  },
  // 정유시설·대형 댐 — 커서 옆 정보(infraStaticCallout.ts)와 같은 문장을 쓴다
  "oil-refineries": INFRA_CALLOUT_WHY["oil-refinery"],
  dams: INFRA_CALLOUT_WHY.dam,
  "rail": {
    ko: "주요 철도망.",
    en: "Major railway network.",
  },
  "recon-satellites": {
    ko: "공개 궤도(TLE) 기반 정찰위성 위치. 지금 머리 위에 있는지는 이론값입니다.",
    en: "Reconnaissance satellite positions from public orbital elements — theoretical overflight.",
  },
  "reef-watch": {
    ko: "남중국해 암초·인공섬과 근처를 지나는 항공기. 해상 거점 변화를 봅니다.",
    en: "South China Sea reefs and artificial islands plus nearby aircraft.",
  },
  "refugee": {
    ko: "난민 캠프·대규모 인구 이동 지점(UNHCR).",
    en: "Refugee camps and displacement sites (UNHCR).",
  },
  "resources": {
    ko: "광물·자원 매장지(USGS). 자원을 둘러싼 경쟁을 봅니다.",
    en: "Mineral and resource deposits (USGS).",
  },
  "sanctions": {
    ko: "제재 대상 국가·기업 관련 지점(OFAC·UN·EU·UK).",
    en: "Sanctioned entities and related points (OFAC, UN, EU, UK).",
  },
  "ses-gauge": {
    ko: "우상단 제재 회피 강도 0~100 칩.",
    en: "Sanctions-evasion index chip (0–100) at top right.",
  },
  "shipping": {
    ko: "세계 주요 상선 항로. 막히면 물류가 어디로 우회하는지 보입니다.",
    en: "Global merchant shipping lanes — where freight diverts when blocked.",
  },
  "space": {
    ko: "로켓·위성 발사 기록. 우주 발사가 어디서 이뤄지는지 봅니다.",
    en: "Rocket and satellite launch records.",
  },
  "strategic-infra": {
    ko: "해협에 닿은 에너지 터미널·항만(비군사). 출처·확인일을 같이 보여 줍니다.",
    en: "Non-military energy terminals and ports touching chokepoints, with source and check date.",
  },
  "strategic-missile-bases": {
    ko: "러시아 전략로켓군 부대가 주둔한 곳.",
    en: "Russian strategic rocket force garrisons.",
  },
  "strategic-nuclear-sites": {
    ko: "농축·재처리·탄두·핵잠 모항·ICBM 등 군사 핵시설.",
    en: "Military nuclear sites: enrichment, reprocessing, warheads, SSBN bases, ICBMs.",
  },
  "strike-flash": {
    ko: "밤 쪽에서 확인된 공습이 뜨면 그 자리에 번지는 불빛.",
    en: "A glow where a confirmed strike lights up the night side.",
  },
  "subsea-pipelines": {
    ko: "바다 밑 송유·가스관(유럽 해역·GEM).",
    en: "Subsea oil and gas pipelines (European seas, GEM).",
  },
  "telegram-osint": {
    ko: "공개 텔레그램 채널의 전장 속보. 현장 소문과 확인되지 않은 소식을 섞어 보여 줍니다.",
    en: "Public Telegram battlefield posts — mixed, often unconfirmed.",
  },
  "tunnels": {
    ko: "유로터널·세이칸 같은 해저터널.",
    en: "Subsea tunnels such as the Channel Tunnel and Seikan.",
  },
  "tzeva-adom": {
    ko: "이스라엘 민방위의 로켓·공습 경보 지역. 공격이 지금 어디에 닿았는지 보여 줍니다.",
    en: "Israel Home Front Command rocket and air-raid alerts — where attacks land right now.",
  },
  "ucdp": {
    ko: "국제 분쟁 데이터(UCDP)의 무력 충돌 기록. 사상자 수와 사건 위치를 봅니다.",
    en: "UCDP armed-conflict records with casualty counts and locations.",
  },
  "ukmto-incidents": {
    ko: "민간 배가 공격·나포됐다는 영국 해군 경보. 지나는 항로의 위험을 알려 줍니다.",
    en: "UK Royal Navy alerts on attacked or seized merchant ships. Shows which lane is unsafe.",
  },
  "ukraine": {
    ko: "우크라이나 전선과 점령·통제면. 누가 어디를 쥐고 있는지 보여 줍니다.",
    en: "Ukraine front line and control areas — who holds which ground.",
  },
  "ukraine-strikes-russia": {
    ko: "우크라이나가 러시아 안쪽을 때렸다는 보도 지점. 보도·미확인을 구분해 둡니다.",
    en: "Reported Ukrainian strikes inside Russia. Report-level, not confirmed.",
  },
  "us-carriers": {
    ko: "미 해군 항공모함 위치. 전단이 어느 해역에 있는지 봅니다.",
    en: "US Navy aircraft carrier positions — which sea a strike group is in.",
  },
  "us-china-incidents": {
    ko: "서태평양·남중국해에서 미국과 중국 군이 마찰을 빚은 지점.",
    en: "US–China military friction points in the Western Pacific and South China Sea.",
  },
  "war-zones": {
    ko: "실제 교전·폭격이 이어지는 지역을 빗금으로 표시.",
    en: "Areas in active combat or bombardment, shown hatched.",
  },
  "weekly-ship-moves": {
    ko: "공개 관측으로 확인된 주간 함선 이동. 어느 함대가 어디로 가는지 봅니다.",
    en: "Weekly ship movements from public observation — which fleet goes where.",
  },
};

export function osintWhyFor(id: string, en: boolean): string | null {
  const entry = OSINT_LAYER_WHY[id];
  return entry ? (en ? entry.en : entry.ko) : null;
}
