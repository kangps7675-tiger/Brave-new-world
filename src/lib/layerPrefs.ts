import {
  finalizeLayerPrefsWithAffinity,
  noteLayerAffinityAttendance,
} from "@/lib/layerAffinityPrefs";
import { cloudsFitDevice, readCloudDeviceEnv } from "@/lib/cloudAutoPolicy";
import { detectGpuRenderer } from "@/lib/webglSupport";
import { enforceLabTier } from "@/lib/layerLab";
import { FIRST_SCREEN_BREAKING_OFF, FIRST_SCREEN_BREAKING_ON, readFirstVisitDevice, withLowSpecFirstVisitOff } from "@/lib/firstScreenLayers";
import { DEFAULT_FACTION_MODE, parseFactionMode, type FactionMode } from "@/lib/factionModes";
import { stripLegacyConflictPrefs } from "@/lib/conflictEvents/flags";
import { applyOsintViewPatch, osintViewRole } from "@/lib/osintVisualHierarchy";
import { globeModePatch } from "@/lib/globeModes";
import { GLOBE_MODE_STORAGE_KEY } from "@/lib/globeModePref";
import { pathLanguagePreset } from "@/lib/htmlLang";
/*
 * 상업 게이트 — layerPrefGate 는 LayerPrefs 를 **타입으로만** 가져가므로
 * (import type) 런타임 순환 참조가 생기지 않는다.
 */
import {
  currentProductTier,
  enforceCommercialTier,
} from "@/lib/licensing/layerPrefGate";

export type LabelLanguage = "en" | "ko";

/** 축 관계망 — 구 기본 ON·친화도 unlock 잔존을 한 번 OFF로 내린다 */
const AXIS_NETWORK_DEFAULT_OFF_KEY = "straitdesk-axis-network-default-off-v1";
const TELEGRAM_DEFAULT_ON_KEY = "straitdesk-telegram-default-on-v1";
/** 확전 신호 배너 — 실험실에서 빠지며(2026-12-19) 저장본에 남은 OFF를 1회 ON으로 되돌린다 */
const ESCALATION_DEFAULT_ON_KEY = "straitdesk-escalation-default-on-v1";
/** 물류망·CRINK 인프라 — 구 기본 ON을 1회 OFF로 정착 (레이어 패널에서 수동 ON) */
const LOGISTICS_INFRA_DEFAULT_OFF_KEY = "straitdesk-logistics-infra-default-off-v1";
/**
 * 관측창 야경 — 2026-12-27 필성 지시(「관측창에서 야경 안 보이게 한다음에 인프라 거기에 넣자」)로
 * 저장본(구 기본 ON)을 1회 OFF로 정착한다. 그 뒤 사용자가 범례에서 켜면 그대로 둔다.
 */
const OBSERVE_NIGHT_OFF_KEY = "straitdesk-observe-night-off-v1";
/**
 * 관측창 11개 핵심 범례 기본 ON — 2026-12-27 최종 시안(「무조건 요런 형태로」·「지구본에 나오게 해」).
 * 재방문자 저장본(v39)에는 해저케이블·파이프라인·IXP·데이터센터·정유·LNG·댐 등이 false 로 남아 있어
 * 새 기본값이 들어오지 않는다. 데스크톱(압은 화면 아님)에 한해 딱 한 번 관측창 프리셋을 맞춘다.
 * 그 뒤 사용자가 범례에서 바꾼 값은 저장되어 그대로 존중된다.
 */
const OBSERVE_GLOBAL_DEFAULT_ON_KEY = "straitdesk-observe-global-default-on-v1";
/**
 * 전술창(2키) 새 기본 프리셋 1회 정착(2026-12-27) — 「진영이랑 전술 모두 기본적으로 진영이랑 전술
 * 켜지도록 설정」·「전술창에서는 러우전 실황 예멘-사우디 실황도 같이 보여야함」.
 * 저장된 마지막 모드가 전술창인 재방문자는 저장본에 옛 전술 상태(진영색 OFF·본토 타격 OFF·전장 칩)
 * 가 남아 있어 새 기본값이 들어오지 않는다. 데스크톱·일반 모드에서 딱 한 번 전술 프리셋을 맞춘다.
 * 그 뒤 범례·패널에서 수동으로 끄면 저장값을 그대로 존중한다. 모바일 좁은 화면은 건드리지 않는다.
 */
const TACTICAL_GLOBAL_DEFAULT_ON_KEY = "straitdesk-tactical-global-default-on-v1";
/**
 * 전략·군사시설 3D 기본 ON — 2026-12-27 필성 지시(「전략시설은 기본적으로 3d로 보여야」·「군사시설도 마찬가지」).
 * 관측창 데스크톱 프리셋(observe-intel)이 새 방문자에게 이 두 레이어를 켜지만,
 * 저장본이 남아 있는 데스크톱 재방문자(u39)에도 딱 한 번 맞춘다. 모바일 좁은 화면은 그대로 — 보호.
 * 그 뒤 사용자가 레이어 패널·범례에서 끄면 저장값을 그대로 존중한다.
 */
const FACILITY_3D_DEFAULT_ON_KEY = "straitdesk-facility-3d-default-on-v1";
/** 저장된 베이스맵 모드 읽기 — ultraLiteMode를 끌어오면 순환 참조가 되므로 키를 직접 본다 */
const PERF_PREFS_STORAGE_KEY = "straitdesk-perf-v23";
function readStoredBasemapMode(): "intel" | "terrain" {
  if (typeof window === "undefined") return "intel";
  try {
    const raw = localStorage.getItem(PERF_PREFS_STORAGE_KEY) ?? sessionStorage.getItem(PERF_PREFS_STORAGE_KEY);
    if (!raw) return "intel";
    const parsed = JSON.parse(raw) as { basemapMode?: unknown };
    return parsed.basemapMode === "terrain" ? "terrain" : "intel";
  } catch {
    return "intel";
  }
}

export type LayerPrefs = {
  /** 전쟁구역 — 빨간 사각+빗금 (combat) */
  showWarZones: boolean;
  /** 외교적 긴장구역 — 주황 사각+빗금 (high) */
  showDiplomaticTension: boolean;
  /** 도시 이름 강조 (구 showRoadCityGlow). 도로 레이어는 제거됨 */
  showCityLabels: boolean;
  /**
   * 실시간 구름 — NOAA/NESDIS GMGSI 위성 적외를 지구본 위에 은은하게 얹는다(기본 OFF).
   * 지구본 위 「구름」 칩과 레이어 패널 체크박스가 같은 값을 본다.
   */
  showClouds: boolean;
  /** 지구본 둘레에 뜨는 해와 달(장식). 케이스 파일과 무관하다 */
  showCelestial: boolean;
  showRailGlow: boolean;
  showAis: boolean;
  /** AIS 중 군함만 — 관측(Cesium) 모드 전용 세부 필터. showAis가 꺼져 있으면 무의미. */
  showAisMilitary: boolean;
  /** AIS 중 상선·민간만 — 관측(Cesium) 모드 전용 세부 필터. */
  showAisCommercial: boolean;
  /** 위장·다크플리트 선박 (AIS_Tracker OSINT 시드) */
  showDisguisedVessels: boolean;
  showShippingLanes: boolean;
  /** 미 국무부 LSIB(Large Scale International Boundaries) 공식 경계선 */
  showLsibBoundary: boolean;
  showSubmarineCables: boolean;
  /** 해저터널 인프라 (D1 클라우드 로그 · 토글 시 온디맨드) */
  showSubmarineTunnels: boolean;
  showOilPipelines: boolean;
  showGasPipelines: boolean;
  showLngTerminals: boolean;
  /** 정유공장 (Climate TRACE v6, CC BY 4.0) — 관측창 범례 「정유시설」 */
  showOilRefineries: boolean;
  /** 대형 댐 (Global Dam Watch v1.0, CC BY 4.0) — 관측창 범례 「대형 댐」 */
  showDams: boolean;
  /** EMODnet Human Activities — 유럽 해역 해저 송유·가스관 */
  showSubseaPipelines: boolean;
  /** GEM 자원 트래커 — 지구본 체크박스 */
  showGemCoalPlants: boolean;
  showGemCoalMines: boolean;
  showGemCoalTerminals: boolean;
  showGemNuclear: boolean;
  showGemSolar: boolean;
  showGemWind: boolean;
  showGemHydro: boolean;
  showGemGeothermal: boolean;
  showGemBioenergy: boolean;
  showGemOilGasPlants: boolean;
  showGemOilGasExtraction: boolean;
  showGemIronOre: boolean;
  showGemCement: boolean;
  showGemSteel: boolean;
  showGemChemicals: boolean;
  /** 해상 초크포인트 · 핵심 물류 거점(터널·교량) */
  showLogisticsRisk: boolean;
  /**
   * 물류 스트레스 색상 — 초크포인트 링/카드를 UKMTO·PortWatch 등급색으로.
   * showLogisticsRisk와 함께 쓸 때 elevated=빨강.
   */
  showLogisticsStress: boolean;
  /** NY Fed GSCPI 게이지 칩 (지경학 UI) — 지도 레이어 아님 */
  showGscpiGauge: boolean;
  /** Critical Node Atlas — 지정학/지경학 공통 크리티컬 노드 */
  showCriticalNodes: boolean;
  showMilitaryBases: boolean;
  /** 진영 블록(NATO·AUKUS·QUAD·CRINK) 국가 음영 오버레이 — Natural Earth 110m. 기본 켜짐(대전략 요약 뷰). */
  showAlliedBlocs: boolean;
  /** showAlliedBlocs 안의 CSTO(반서방 연계) 표시 여부 — 아르메니아 등 소속 논쟁 있어 기본 꺼짐, 별도 토글. */
  showCstoBloc: boolean;
  /**
   * 진영색 마스터 스위치(2026-12-18). 끄면 진영 블록·CRINK 허브/위성국 음영과
   * 전선 통제면(점령·빗금)을 한꺼번에 숨긴다. 개별 설정(showAlliedBlocs 등)은 건드리지 않아
   * 다시 켜면 그대로 돌아온다. 기본 켜짐.
   */
  showFactionColors: boolean;
  /**
   * 진영 모드 — ① `west` 서방 / 반서방(대항 구도: NATO·동맹 vs CRINK) 과
   * ② `swing` 스윙 및 브릭스(실리·줄타기 한 묶음: 인도·사우디·UAE·튀르키예·브라질·인도네시아·남아공·이집트).
   * 두 모드는 서로 배타적이며 `showFactionColors` 마스터가 꺼지면 둘 다 국토 면을 숨긴다.
   */
  factionMode: FactionMode;
  /** 한국군 전선 기지 (OSM) — 기본 OFF, 미군과 별도 체크 */
  showRokMilitaryBases: boolean;
  /** 자위대 전선 기지 (OSM) — 주일미군은 showMilitaryBases */
  showJapanMilitaryBases: boolean;
  /** 대만군 전선 기지 (OSM·시드) */
  showTaiwanMilitaryBases: boolean;
  /** 필리핀군 1선 기지 — 미군 EDCA 거점은 showMilitaryBases */
  showPhilippinesMilitaryBases: boolean;
  /** 호주군(ADF) 전선 기지 (OSM·시드) — 미군 Darwin 등은 showMilitaryBases */
  showAustraliaMilitaryBases: boolean;
  /** 동유럽 NATO 전선 1선 (폴란드·발트·핀란드·루마니아·슬로바키아) */
  showEasternNatoMilitaryBases: boolean;
  /** PLARF 확인 사일로 점 (중국 미사일 사일로군) */
  showMissileSilos: boolean;
  /** 러시아 RVSN 전략미사일 사단 주둔지 */
  showStrategicMissileBases: boolean;
  /** 인도·파키스탄 미사일 시험장 (NTI/CNS) */
  showMissileTestSites: boolean;
  /**
   * PLARF 조사 후보 격자 — 확인된 사일로가 아님.
   * 연구가 새 후보지를 찾으려 훑은 서부 중국 광역 범위.
   */
  showMissileSiloFields: boolean;
  showResources: boolean;
  showNuclearSites: boolean;
  /**
   * 군사 목적 전략 핵시설 — 핵무기 조립·해체·저장, 농축·재처리, SSBN 모항,
   * ICBM 사일로, 핵실험장을 검은 원·검은 별 마커와 검은 3D 매스로 보여 준다.
   * 민수 원자력(`showNuclearSites`)과 별개 토글.
   */
  showStrategicNuclearSites: boolean;
  /**
   * 미·중·러 3대 핵잠 — 공식 기항·해협 부상 통과가 공개 확인된 때만 72시간 노출.
   * 평소엔 0개(가짜 위치 없음), 48~72시간 페이드아웃 후 자동 숨김.
   */
  showNuclearSubWatch: boolean;
  /**
   * CRINK 공개 핵심 기지 경량 3D — 공개 좌표가 확인된 중·러·이·북 기지 14곳.
   * 줌 8 이상에서만 fill-extrusion 블록, 그 아래·라이트 모드에서는 평면 점.
   * 클릭하면 「7일 OSINT 보고서」 모달을 연다.
   */
  showCrinkBases: boolean;
  /** 비군사 전략 인프라(해협에 닿은 에너지 터미널·항만) 라임 별 — 기본 ON */
  showStrategicInfra: boolean;
  /**
   * 주요국 10개국 전군 편제 (지휘부·전구·함대·서비스 본부 공개 목록) — 다이아몬드 마커.
   * 배경 참조 레이어라 기본 OFF. 레이어 패널 「군사동향」에서 켠다.
   */
  showMajorMilitaryOob: boolean;
  /**
   * 핵탄두 보유량 — OWID 국가별 아이콘 + 탄두 수 (핵보유국 좌표).
   * 배경 참조 레이어다. 사건이 아니라 "누가 얼마나 갖고 있나"라서 첫 화면에서는 끄고,
   * 레이어 서랍 「군사 · 안보」에서 켠다. (#502)
   */
  showNuclearStockpiles: boolean;
  showInternetExchanges: boolean;
  showRefugeeCamps: boolean;
  showUcdpEvents: boolean;
  showMilitaryActivity: boolean;
  /**
   * 군용기를 정찰·공중급유·수송·전투만 볼지. ADS-B에는 헬기·경량기가 절반 넘어서
   * 기본은 핵심 작전 기체만 보여 주고, 패널에서 끄면 전체로 돌아간다.
   */
  showMilitaryAirCoreOnly: boolean;
  /** 민간 항공기 운항 (지경학) — 군용 제외 ADS-B */
  showAirTraffic: boolean;
  /** 미 해군 항공모함 위치 추적 */
  showUsCarriers: boolean;
  showSpaceLaunches: boolean;
  /**
   * 정찰·감시 위성 — CelesTrak TLE + 클라이언트 SGP4.
   * 가시권 원은 이론상 지평선이며 촬영 영역이 아님.
   */
  showReconSatellites: boolean;
  /**
   * GPSJam GNSS 재밍 추정 히트맵 (H3).
   * ON 시 솔로 모드 — 다른 레이어 전부 OFF.
   */
  showGpsInterference: boolean;
  showIntelHotspots: boolean;
  showAiDataCenters: boolean;
  showEconomicCenters: boolean;
  showSanctionsEntities: boolean;
  showArmsEmbargo: boolean;
  showConflictZones: boolean;
  showCyberIncidents: boolean;
  showElectionEvents: boolean;
  showFirmsFires: boolean;
  /** VIINA 우크라이나 전선 (렌더링 전용) */
  showUkraineControl: boolean;
  /** GDELT 지정학 이벤트 — 티어별 핀·히트맵 */
  showGdeltWar: boolean;
  showGdeltDiplomatic: boolean;
  showGdeltAlliance: boolean;
  showGdeltProtests: boolean;
  /** 태평양·대서양·북극해 지정학 경쟁·외교 GDELT */
  showGdeltOceanCompetition: boolean;
  showTelegramOsint: boolean;
  /** 이스라엘 Tzeva Adom (Pikud HaOref) 실시간 경보 */
  showTzevaAdom: boolean;
  /**
   * NewFeeds 이란·지역 공격 이벤트 (지도 마커)
   * @see https://github.com/ktoetotam/NewFeeds
   */
  showNewfeedsIranAttacks: boolean;
  /**
   * UKMTO(Royal Navy) 상선 피습·나포·의심활동 경보 — 검은 동그라미 빗금 박스(강도별 흑↔백).
   * 비공식(리버스 엔지니어링) 엔드포인트 — README「비공식 엔드포인트 사용 원칙」참고.
   */
  showUkmtoIncidents: boolean;
  /**
   * 확전 신호 — 임계선을 넘은 사건 보도를 위로 올린다 (escalationSignals).
   *
   * 새 크롤러가 아니라 **이미 들어온 뉴스에 판정만 붙이는 파생 지표**다.
   * 확전 여부·확률·의도를 판단하지 않으며, 판정 근거를 전부 공개한다.
   *
   * 기본 ON — 신호가 없으면 아무것도 안 뜬다(조용한 게 기본값)이므로
   * 켜져 있어도 평소엔 화면을 방해하지 않는다.
   */
  showEscalationSignals: boolean;
  /**
   * NAVAREA in-force 항행경보 (JHOD XI 등) — 보라색 폴리곤/선.
   * 일본 근해 훈련·미사일 낙하지·케이블 작업 등. UKMTO와 함께 기본 ON.
   */
  showNavareaWarnings: boolean;
  /**
   * 군사훈련·실사격 통제구역 — 같은 NAVAREA 스냅샷에서 군사성 경보만 골라
   * 앰버 교차 빗금 면으로 다시 그린다. 등대·부표·빙산 경보는 섞이지 않는다.
   *
   * 원문 "IN AREA(S) BOUND BY" 좌표를 먼저 읽고, 없으면 `#N.M` 꼭짓점을 다시 잇는다.
   * 기본 ON — 첫 화면에서 실사격·훈련 구역이 어디인지 바로 보이게.
   */
  showMilitaryWarningZones: boolean;
  /**
   * 미사일·발사체 낙하/탄착 위험구역 — NAVAREA · NOTAM 중 발사체·탄도미사일·재진입·낙하물
   * 문구가 있는 경보만 모아 빨간 점선 경계 + 앰버 빗금으로 그린다.
   * 해당 경보가 없을 땐 아무것도 그리지 않는다(빈 상태를 레이어 패널에 표시).
   * 기본 ON — 신호가 없으면 조용하므로 화면을 방해하지 않는다.
   */
  showLaunchHazards: boolean;
  /**
   * 군사 훈련 구역 — 공시·OSINT 다층 (항적만으로 북중러이란 “정확” 불가).
   * 해상(청록)·육상(주황)·합동(보라) 다각형 + 작은 콜아웃 카드.
   * 2026-12-19부터 기본 ON — 첫 화면부터 각국 해상·육상 훈련 구역이 보인다.
   */
  showMilitaryExercises: boolean;
  /** 중국↔대만 대치 (대만해협·남중국해·서태평양 · 네온 리플) */
  showChinaTaiwanIncidents: boolean;
  /** 중국↔일본 대치 (동중국해·센카쿠 · 네온 리플) */
  showChinaJapanIncidents: boolean;
  /** 중국↔필리핀 해상충돌 (남중국해 · 네온 리플) */
  showChinaPhilippinesIncidents: boolean;
  /** 미국↔중국 군사마찰 (서태평양·남중국해 · 네온 리플) */
  showUsChinaIncidents: boolean;
  /** USNI·JSO 공개 관측 기반 주간 함선 이동 (승인+mapEligible만 지도) */
  showWeeklyShipMoves: boolean;
  /**
   * ReefWatch — 남중국해 암초·인공섬 feature 모니터링 + OpenSky 근접 항적
   * @see https://github.com/NinhGhoster/ReefWatch
   */
  showReefWatch: boolean;
  /** 북한 미사일·무기실험 (주황 네온 · 발사·실험 발생지) */
  showNorthKoreaMissileTests: boolean;
  /** 우크라이나 → 러시아 타격 (보도·미확인 · 자주 피격지 네온) */
  showUkraineStrikesOnRussia: boolean;
  /**
   * 통합 전장 이벤트 — RSS+GDELT+NewFeeds 클러스터.
   * REPLACE_LEGACY 기본 ON — 기존 네온 4계통은 이 레이어로 대체.
   */
  showConflictEvents: boolean;
  showConflictTheaterUkraine: boolean;
  showConflictTheaterIran: boolean;
  /** 예멘–사우디·홍해 전장 (후티·바브엘만데브·사우디 피격) — 2026-12-27 추가 */
  showConflictTheaterYemen: boolean;
  showConflictTheaterLebanon: boolean;
  showConflictTheaterSyria: boolean;
  showConflictTheaterTaiwan: boolean;
  showConflictTheaterKorea: boolean;
  showConflictTheaterSouthChinaSea: boolean;
  showConflictTheaterKuril: boolean;
  showConflictTheaterBaltic: boolean;
  showConflictTheaterBlackSea: boolean;
  showConflictTheaterJapan: boolean;
  showConflictTheaterCaucasus: boolean;
  showConflictTheaterCentralAsia: boolean;
  /** 유럽 드론·영공 침범 (주황 네온 · 나토 회원국 공항·기지·국경 상공) */
  showEuropeDroneIncidents: boolean;
  /** NEPTUN — 우크라이나 드론·미사일·탄도미사일 실시간 궤적 (neptun.in.ua) */
  showNeptun: boolean;
  /** 사라진 드론·미사일의 지나간 이동 경로 */
  showNeptunPreviousTrails: boolean;
  /** 동아시아 ADIZ (KADIZ/JADIZ/TAIDIZ/북한/CADIZ) */
  showEastAsiaAdiz: boolean;
  /**
   * 중국 도련선(적) · 미군 인도·태평양 방어선(청) · 대만 화약고 펄스
   * @see src/data/islandChains.ts
   */
  showIslandChains: boolean;
  /** IRN–CHN–RUS–PRK 축·스포크 외교·군수·하이브리드 관계망 */
  showAxisNetwork: boolean;
  /** World Bank BRI 무역·운송 연결성 (중국→참여국) */
  showBriTradeConnectivity: boolean;
  /**
   * 전략 물류·군수 회랑 (INSTC·미들 코리도·TSR 등).
   * LOD scalerank = corridor-ranks.json 정량 합성 점수.
   */
  showStrategicCorridors: boolean;
  /** 동맹 물류 회랑(military-logistics만) — showStrategicCorridors와 별개, 기본 OFF. */
  showAlliedLogisticsCorridors: boolean;
  /** 제재 회피 회랑(sanctions-evasion만) — SES 지도 근거 레이어 */
  showSanctionsEvasionCorridors: boolean;
  /** 우상단 SES(제재 회피 강도) 칩 — GTS와 짝 */
  showSesChip: boolean;
  /** 미국 DFC 활성 프로젝트 기반 개발금융 공급망 */
  showUsDfcSupplyChain: boolean;
  /** Global Trade Alert 무역조치 (implementer→affected 호, Red/Amber/Green) */
  showGtaInterventions: boolean;
  /** CRINK OSM 인프라 — 카테고리별 (public/data/crink/) */
  showCrinkInfraPower: boolean;
  showCrinkInfraBorder: boolean;
  showCrinkInfraDams: boolean;
  showCrinkInfraAeroway: boolean;
  showCrinkInfraHarbour: boolean;
  showCrinkInfraCheckpoint: boolean;
  showCrinkInfraRail: boolean;
  showCrinkInfraRoad: boolean;
  /** 가스·석유 트렁크 파이프라인 (man_made=pipeline, substance 필터). 데이터 파이프라인 확장 전까지 기본 OFF. */
  showCrinkInfraPipeline: boolean;
  /** 고압 송전선·배전선 (power=line/minor_line) 전체 지오메트리. 실추출 전까지 기본 OFF. */
  showCrinkInfraPowerLine: boolean;
  /**
   * 밤의 지구 — 실시간 낮/밤 경계 음영과 NASA VIIRS 야경 도시 불빛(기본 ON).
   * 지구본 위 「밤」 칩과 레이어 패널 「지도 · 지명」이 같은 값을 본다.
   */
  showNightSide: boolean;
  /** 밤 쪽에서 확인된 공습이 뜨면 그 자리에 번지는 은은한 불빛(기본 ON) */
  showStrikeFlash: boolean;
  /**
   * 발사·표적 지도 — 이미 받아 둔 실제 타격·공격 보도에서 표적 권역을 규칙으로 묶어 보여 준다.
   * 원점이 글에 분명히 적힌 사건만 점선 대권 호를 긋고, 아니면 «발사 원점 미확인»으로 둔다.
   * 배경 참조 레이어라 기본 OFF — 레이어 패널 「군사동향」에서 켠다.
   */
  showReportedStrikeMap: boolean;
  labelLanguage: LabelLanguage;
};

/* 삭제됨 (P2-5): mobileHomeView / MobileHomeView.
   타입·기본값("globe")·파서·INSTANT_KEYS까지 갖췄지만 **읽는 곳이 없었다.**
   폰 분기는 `usePhoneUi()`만 보고, 정책이 "폰 = 지구본 절대 미마운트"로
   굳으면서 스위치만 남았다.
   "혹시 나중에"로 죽은 스위치를 안고 가는 게 이 코드베이스가 부채를 쌓은 방식이라
   지운다. 모바일 전략(P2-3)에서 지구본 옵션을 되살리기로 하면 그때 다시 넣으면 된다
   (boolean pref 하나 = 5줄). */

/**
 * 레이어 prefs 저장 키.
 *
 * ⚠️ **이 버전을 더 올리지 말 것** (P1-8).
 *
 * v1 → v38까지 릴리스마다 버전을 올려 왔는데, 버전이 바뀌면 기존 키를 못 찾아
 * `DEFAULT_LAYER_PREFS`로 떨어진다 = **재방문자의 레이어 설정이 통째로 초기화된다.**
 * 30개를 공들여 조합해 둔 사용자가 다음 방문에 그걸 잃는다.
 *
 * 새 레이어를 추가할 때는:
 *   ① 버전을 올리지 말고
 *   ② `DEFAULT_LAYER_PREFS`에 기본값을 추가하고
 *   ③ `mergeSavedPrefs`가 저장본에 없는 키를 기본값으로 채우게 둔다 (이미 그렇게 동작)
 *
 * 저장 구조 자체를 바꿔야 할 때만 버전을 올리고, 반드시 `PREF_MIGRATIONS`에
 * 변환 함수를 등록할 것. 그래야 사용자 설정이 살아서 넘어온다.
 */
export const LAYER_PREFS_KEY = "straitdesk-layers-v39";

/**
 * 구조 변경 마이그레이션 등록부.
 *
 * key: 출발 저장 키 → value: 그 저장본을 현재 구조로 바꾸는 함수.
 * 값 이름만 바뀌는 정도는 여기서 처리하고, 필드 추가는 마이그레이션이 필요 없다
 * (mergeSavedPrefs가 기본값으로 채운다).
 */
export const PREF_MIGRATIONS: Record<string, (raw: SavedLayerPrefs) => SavedLayerPrefs> = {
  // 예시) "straitdesk-layers-v38": (raw) => ({ ...raw, showFoo: raw.showLegacyFoo }),
};

/** 토글 가능 레이어는 기본 OFF. 첫 화면은 전선 + CRINK OSM·기지·항로 ON */
export const DEFAULT_LAYER_PREFS: LayerPrefs = {
  showWarZones: false,
  showDiplomaticTension: false,
  /** 도시 이름 — 기본 ON(2026-12-17). 낮 쪽 지도에서 도시가 읽혀야 한다. 저장된 값이 있으면 그대로 따른다 */
  showCityLabels: true,
  /** 배경 분위기 레이어 — 기본 OFF. 지구본 위 「구름」 칩·레이어 패널에서 켠다 */
  showClouds: false,
  /** 해와 달 — 기본 ON. 레이어 패널 「배경」에서 끈다 */
  showCelestial: true,
  showRailGlow: false,
  showAis: true,
  showAisMilitary: true,
  showAisCommercial: true,
  showDisguisedVessels: false,
  /** 해상 항로·물류망 — 기본 OFF, 레이어 패널·지경학 첫 화면에서 켠다 */
  showShippingLanes: false,
  showLsibBoundary: false,
  showSubmarineCables: false,
  showSubmarineTunnels: false,
  /** 배관은 속보·사건 포커스 때 잠깐 ON (상시 난사 금지) */
  showOilPipelines: false,
  showGasPipelines: false,
  showLngTerminals: false,
  /** 정유공장·대형 댐 — 기본 OFF(관측창 프리셋에서만 켠다). 모바일 가벼운 핵심에는 넣지 않는다 */
  showOilRefineries: false,
  showDams: false,
  /** EMODnet(유럽) + GEM offshore — 사건 연동·패널에서 ON */
  showSubseaPipelines: false,
  showGemCoalPlants: false,
  showGemCoalMines: false,
  showGemCoalTerminals: false,
  showGemNuclear: false,
  showGemSolar: false,
  showGemWind: false,
  showGemHydro: false,
  showGemGeothermal: false,
  showGemBioenergy: false,
  showGemOilGasPlants: false,
  showGemOilGasExtraction: false,
  showGemIronOre: false,
  showGemCement: false,
  showGemSteel: false,
  showGemChemicals: false,
  showLogisticsRisk: false,
  showLogisticsStress: true,
  showGscpiGauge: true,
  showCriticalNodes: false,
  showMilitaryBases: true,
  showAlliedBlocs: true,
  showCstoBloc: false,
  showFactionColors: true,
  factionMode: DEFAULT_FACTION_MODE,
  showRokMilitaryBases: true,
  showJapanMilitaryBases: true,
  showTaiwanMilitaryBases: true,
  showPhilippinesMilitaryBases: true,
  showAustraliaMilitaryBases: true,
  showEasternNatoMilitaryBases: true,
  showMissileSilos: true,
  showStrategicMissileBases: true,
  showMissileTestSites: false,
  showMissileSiloFields: false,
  showResources: false,
  showNuclearSites: false,
  /** 전략 핵시설 — 기본 ON. 레이어 패널 군사·안보에서 끄고 켠다 */
  showStrategicNuclearSites: true,
  /** 3대 핵잠 공개 확인 72h — 평소엔 0개라 첫 화면에 해가 없다 */
  showNuclearSubWatch: true,
  /** CRINK 공개 핵심 기지 경량 3D — 2026-12-27 기본 ON(관측창 데스크톱 프리셋·저장본 1회 정착, 모바일 첫 화면은 OFF 유지) */
  showCrinkBases: true,
  showStrategicInfra: true,
  /** 주요국 전군 편제 — 배경 참조 레이어, 기본 OFF */
  showMajorMilitaryOob: false,
  /** 핵탄두 보유량 — 배경 참조 레이어, 기본 OFF (#502) */
  showNuclearStockpiles: false,
  showInternetExchanges: false,
  showRefugeeCamps: false,
  showUcdpEvents: false,
  showMilitaryActivity: true,
  showMilitaryAirCoreOnly: true,
  /** 관측·항적 모드에서 민항도 기본 ON — Cesium 빌보드로 표시 */
  showAirTraffic: true,
  showUsCarriers: true,
  showSpaceLaunches: false,
  showReconSatellites: false,
  showGpsInterference: false,
  showIntelHotspots: false,
  showAiDataCenters: false,
  showEconomicCenters: false,
  showSanctionsEntities: false,
  showArmsEmbargo: false,
  showConflictZones: false,
  showCyberIncidents: false,
  showElectionEvents: false,
  showFirmsFires: true,
  showUkraineControl: true,
  showGdeltWar: true,
  showGdeltDiplomatic: false,
  showGdeltAlliance: false,
  showGdeltProtests: false,
  showGdeltOceanCompetition: false,
  showTelegramOsint: true,
  showTzevaAdom: true,
  showNewfeedsIranAttacks: false,
  showUkmtoIncidents: false,
  // 신호가 없으면 조용하므로 기본 ON 이어도 화면을 방해하지 않는다
  showEscalationSignals: true,
  showNavareaWarnings: false,
  showMilitaryWarningZones: true,
  /** 낙하 위험구역 — 실제 경보가 있을 때만 뜨는 레이어라 기본 ON에서도 평시엔 조용하다 */
  showLaunchHazards: true,
  showMilitaryExercises: true,
  showChinaTaiwanIncidents: false,
  showChinaJapanIncidents: false,
  showChinaPhilippinesIncidents: false,
  showUsChinaIncidents: false,
  showWeeklyShipMoves: false,
  showReefWatch: true,
  showNorthKoreaMissileTests: false,
  showUkraineStrikesOnRussia: false,
  showConflictEvents: true,
  showConflictTheaterUkraine: true,
  showConflictTheaterIran: true,
  showConflictTheaterYemen: true,
  showConflictTheaterLebanon: true,
  showConflictTheaterSyria: true,
  showConflictTheaterTaiwan: true,
  showConflictTheaterKorea: true,
  showConflictTheaterSouthChinaSea: true,
  showConflictTheaterKuril: true,
  showConflictTheaterBaltic: true,
  showConflictTheaterBlackSea: true,
  showConflictTheaterJapan: true,
  showConflictTheaterCaucasus: true,
  showConflictTheaterCentralAsia: false,
  showEuropeDroneIncidents: false,
  showNeptun: true,
  showNeptunPreviousTrails: false,
  showEastAsiaAdiz: false,
  showIslandChains: true,
  showAxisNetwork: true,
  showBriTradeConnectivity: false,
  /** 전략·동맹 물류 회랑 — 기본 OFF, 레이어 패널에서 켠다 */
  showStrategicCorridors: false,
  /** 북-이란/예멘/쿠바 등 군수협력 해상로는 수동으로 켠다 */
  showAlliedLogisticsCorridors: false,
  showSanctionsEvasionCorridors: true,
  showSesChip: true,
  showUsDfcSupplyChain: false,
  showGtaInterventions: false,
  /** CRINK OSM 인프라(철도·도로·항만 등) — 기본 OFF, 근접 확대 후 패널에서 켠다 */
  showCrinkInfraPower: false,
  showCrinkInfraBorder: false,
  showCrinkInfraDams: false,
  showCrinkInfraAeroway: false,
  showCrinkInfraHarbour: false,
  showCrinkInfraCheckpoint: false,
  showCrinkInfraRail: false,
  showCrinkInfraRoad: false,
  showCrinkInfraPipeline: false,
  showCrinkInfraPowerLine: false,
  /** 밤 경계·야경 — 관측창(관측 모드)에서는 기본 OFF (2026-12-27). 범례에서 개별로 켤 수 있다 */
  showNightSide: false,
  /** 밤 쪽 폭발 섬광 — 확인된 공습만, 레이어 패널 「지도 · 지명」에서 끈다 */
  showStrikeFlash: true,
  /** 발사·표적 지도 — 실제 보도 기반 요약 레이어, 기본 OFF */
  showReportedStrikeMap: false,
  labelLanguage: "ko",
};

/** 현재 저장 키의 버전 번호 — LAYER_PREFS_KEY에서 파싱 */
export const LAYER_PREFS_VERSION = Number(
  /-v(\d+)$/.exec(LAYER_PREFS_KEY)?.[1] ?? "0",
);

/**
 * 구버전 저장 키 — **자동 생성** (P1-8).
 *
 * 예전에는 이 목록을 손으로 관리했다. 릴리스마다 새 버전을 앞에 끼워 넣어야
 * 했는데, 실제로 확인해 보니 **v21 · v12 · v5 · v2 · v1이 빠져 있었다.**
 * 그 버전에서 마지막으로 방문한 사용자는 레이어 설정을 통째로 잃는다.
 *
 * 사람이 관리하는 목록은 언젠가 빠진다. 현재 버전에서 1까지 역순으로
 * 생성하면 구멍이 생길 수 없고, 버전을 올려도 목록을 손댈 필요가 없다.
 * (없는 키는 getItem이 null을 돌려줄 뿐이라 비용도 무시할 수준)
 */
const LEGACY_LAYER_KEYS: readonly string[] = Array.from(
  { length: Math.max(0, LAYER_PREFS_VERSION - 1) },
  (_, i) => `straitdesk-layers-v${LAYER_PREFS_VERSION - 1 - i}`,
);

function parseLabelLanguage(value: unknown): LabelLanguage {
  if (value === "en" || value === "ko") return value;
  return DEFAULT_LAYER_PREFS.labelLanguage;
}

type SavedLayerPrefs = Partial<LayerPrefs> & {
  showRoadCityGlow?: boolean;
  showCoastlines?: boolean;
  showCountryBorders?: boolean;
  /** v20 이전 통합 분쟁 레이어 */
  showDisputes?: boolean;
};

/** 전쟁·외교 분쟁 레이어 중 하나라도 ON */
export function anyDisputeOverlay(prefs: Pick<LayerPrefs, "showWarZones" | "showDiplomaticTension">) {
  return prefs.showWarZones || prefs.showDiplomaticTension;
}

function mergeSavedPrefs(parsed: SavedLayerPrefs): LayerPrefs {
  const { showRoadCityGlow, showDisputes, ...rest } = parsed;
  delete rest.showCoastlines;
  delete rest.showCountryBorders;

  const warExplicit = typeof rest.showWarZones === "boolean";
  const diploExplicit = typeof rest.showDiplomaticTension === "boolean";
  const legacyDisputes = typeof showDisputes === "boolean" ? showDisputes : false;

  return {
    ...DEFAULT_LAYER_PREFS,
    ...rest,
    showWarZones: warExplicit ? Boolean(rest.showWarZones) : legacyDisputes,
    showDiplomaticTension: diploExplicit ? Boolean(rest.showDiplomaticTension) : legacyDisputes,
    showCityLabels:
      typeof rest.showCityLabels === "boolean"
        ? rest.showCityLabels
        : typeof showRoadCityGlow === "boolean"
          ? showRoadCityGlow
          : DEFAULT_LAYER_PREFS.showCityLabels,
    labelLanguage: parseLabelLanguage(rest.labelLanguage),
    factionMode: parseFactionMode(rest.factionMode),
    /** UI 체크박스 제거 — 지나간 드론·미사일 궤적 강제 OFF */
    showNeptunPreviousTrails: false,
    /** 자홍 슬롯 → NAVAREA 보라 전용. 동맹 갈등 GDELT 핀 레이어 제거 */
    showGdeltAlliance: false,
  };
}

function migrateV19ToV20(parsed: SavedLayerPrefs): LayerPrefs {
  const merged = mergeSavedPrefs(parsed);
  if (merged.showUkraineControl) {
    return {
      ...merged,
      showNeptun: true,
      showNeptunPreviousTrails: false,
    };
  }
  return merged;
}

/** 로컬 dev: 새로고침마다 DEFAULT_LAYER_PREFS — 프로덕션만 localStorage 유지 */
function shouldPersistLayerPrefs(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * 영어 **지배적** 커뮤니티만 — 리퍼러를 EN 신호로 쓸 수 있는 곳.
 *
 * 판단 기준: "이 사이트에서 온 사람은 영어 사용자일 가능성이 압도적인가?"
 * reddit·HN은 예. threads·x는 **아니다** — 국제 SNS라 한국인 비중이 크고,
 * 실제로 국내 계정으로 홍보 중이다. 이런 곳은 리퍼러를 판정에 쓰지 않고
 * 브라우저 언어·타임존으로 넘긴다(아래 2·3단계가 한국인을 정확히 잡는다).
 *
 * 즉 리퍼러는 "확실할 때만 쓰는 지름길"이고, 애매하면 안 쓰는 게 맞다.
 */
const EN_REFERRER_PATTERN = /reddit\.com|news\.ycombinator\.com/i;

/**
 * 저장된 prefs가 없는 신규 방문자용 기본 언어 추정.
 *
 * 판정 순서 — **명시적 신호 > 추정 신호**:
 *  1. `navigator.languages` 어디에든 ko가 있으면 → ko
 *     (유저가 직접 설정한 값. 리퍼러 따위가 덮어쓰면 안 된다)
 *  2. 영어 지배적 커뮤니티 리퍼러(reddit·HN) → en
 *     — threads·x 등 국제 SNS는 중립. 리퍼러로 판정하지 않고 3으로 넘긴다
 *  3. 타임존이 Asia/Seoul이면 → ko
 *  4. 그 외 → en
 *  실패 시 DEFAULT_LAYER_PREFS.labelLanguage("ko")로 안전하게 폴백.
 *
 * ⚠️ 2번이 핵심 — `languages[0]`만 보면 안 된다.
 * 영문 macOS/Windows를 쓰는 한국인은 `["en-US", "ko-KR"]`이 흔하다.
 * primary만 보면 이들이 전부 en으로 던져지는데, 진입 게이트를 걷어낸 뒤에는
 * **직접 고를 기회조차 없다.** (게이트가 있을 땐 KO를 고를 수 있었다.)
 * i18n이 미완인 동안 이 오판의 비용은 "반쯤 한국어인 EN 화면"이므로,
 * **의심스러우면 ko 쪽으로 기운다.**
 *
 * 2026-07 결정: 진입 화면에서 한/영을 **묻지 않는다**. 이 함수가 정답을 고르고,
 * 유저는 nav의 KO/EN 토글로 언제든 뒤집는다. (첫 90초에 숙제를 주지 않는다.)
 * 게이트 제거 작업에서 재사용해야 하므로 export.
 */
export function detectDefaultLabelLanguage(): LabelLanguage {
  try {
    const navLangs =
      typeof navigator.languages !== "undefined" && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];

    // 1. primary가 아니라 전체 목록에서 ko를 찾는다 (영문 OS 한국인 구제).
    //    유저가 직접 설정한 값이므로 리퍼러보다 우선한다.
    const prefersKorean = navLangs.some((tag) =>
      (tag || "").toLowerCase().startsWith("ko"),
    );
    if (prefersKorean) return "ko";

    // 2. 영어 지배적 커뮤니티에서 왔고, 브라우저에 ko도 없다 → en
    const referrer = document.referrer || "";
    if (EN_REFERRER_PATTERN.test(referrer)) return "en";

    // 3. 타임존 보조 신호 — 언어 목록에 ko가 없어도 한국에서 접속했다면 ko
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (tz === "Asia/Seoul") return "ko";
    } catch {
      /* Intl 미지원 — 무시 */
    }

    return "en";
  } catch {
    return DEFAULT_LAYER_PREFS.labelLanguage;
  }
}

/**
 * 저장된 prefs가 없는 첫 방문의 기본 표시 언어.
 *
 * `/en`·`/ko` 경로로 들어왔으면 그 경로 언어가 기본값이다 — 주소창이 언어를
 * 말하고 있는데 브라우저 타임존 때문에 반대로 열리지 않게 한다.
 * 경로 프리셋이 없는 글로벌 루트(`/`) 등에서는 기존 감지(`detectDefaultLabelLanguage`)를 그대로 쓴다.
 * 저장된 사용자 설정이 있는 방문에는 이 함수가 쓰이지 않는다 → 기존 설정을 덮어쓰지 않는다.
 */
export function detectFirstVisitLabelLanguage(): LabelLanguage {
  try {
    const pathname =
      typeof window !== "undefined" ? (window.location?.pathname ?? null) : null;
    const preset = pathLanguagePreset(pathname);
    if (preset) return preset;
  } catch {
    /* 위치를 못 읽으면 기존 감지로 넘어간다 */
  }
  return detectDefaultLabelLanguage();
}

/** 축 관계망 — 예전 1회 OFF 정착 키만 소모. 지정학 FORCE_ON이 CRINK 축을 켠다. */
function settleAxisNetworkDefaultOff(prefs: LayerPrefs): LayerPrefs {
  if (!shouldPersistLayerPrefs()) return prefs;
  try {
    if (!localStorage.getItem(AXIS_NETWORK_DEFAULT_OFF_KEY)) {
      localStorage.setItem(AXIS_NETWORK_DEFAULT_OFF_KEY, "1");
    }
  } catch {
    /* ignore */
  }
  return prefs;
}

/** 텔레그램 OSINT 미니패널 — 기존 저장본도 1회 ON으로 맞춤 (닫기는 X로) */
function settleTelegramDefaultOn(prefs: LayerPrefs): LayerPrefs {
  if (!shouldPersistLayerPrefs()) return prefs;
  try {
    if (!localStorage.getItem(TELEGRAM_DEFAULT_ON_KEY)) {
      localStorage.setItem(TELEGRAM_DEFAULT_ON_KEY, "1");
      return { ...prefs, showTelegramOsint: true };
    }
  } catch {
    /* ignore */
  }
  return prefs;
}

/**
 * 확전 신호 배너 — 2026-10~12월에는 실험실 목록이 이 키를 늘 OFF로 덮어써 저장본에도 false가 남았다.
 * 일반 화면에 다시 올리면서 저장본을 1회 ON으로 맞춘다. 그 뒤 사용자가 끄면 그대로 둔다.
 */
function settleEscalationDefaultOn(prefs: LayerPrefs): LayerPrefs {
  if (!shouldPersistLayerPrefs()) return prefs;
  try {
    if (!localStorage.getItem(ESCALATION_DEFAULT_ON_KEY)) {
      localStorage.setItem(ESCALATION_DEFAULT_ON_KEY, "1");
      return { ...prefs, showEscalationSignals: true };
    }
  } catch {
    /* ignore */
  }
  return prefs;
}

/** 물류망·CRINK 인프라 — 구 기본 ON 저장본을 1회 OFF (이후 사용자 토글 유지) */
function settleLogisticsInfraDefaultOff(prefs: LayerPrefs): LayerPrefs {
  if (!shouldPersistLayerPrefs()) return prefs;
  try {
    if (!localStorage.getItem(LOGISTICS_INFRA_DEFAULT_OFF_KEY)) {
      localStorage.setItem(LOGISTICS_INFRA_DEFAULT_OFF_KEY, "1");
      return {
        ...prefs,
        /** 해상 항로는 지경학 FORCE_ON — 저장본은 건드리지 않음. 지정학은 CONFLICT_FORCE_OFF */
        showAlliedLogisticsCorridors: false,
        showCriticalNodes: false,
        showCrinkInfraPower: false,
        showCrinkInfraBorder: false,
        showCrinkInfraDams: false,
        showCrinkInfraAeroway: false,
        showCrinkInfraHarbour: false,
        showCrinkInfraCheckpoint: false,
        showCrinkInfraRail: false,
        showCrinkInfraRoad: false,
        showCrinkInfraPipeline: false,
        showCrinkInfraPowerLine: false,
      };
    }
  } catch {
    /* ignore */
  }
  return prefs;
}

/**
 * 전략·군사시설 3D — 데스크톱 저장본에 1회 ON 정착 (모바일 좁은 화면 제외).
 * 저장본 v39에 showCrinkBases·showStrategicNuclearSites=false 가 남아 있어도
 * 관측창 데스크톱 기본 화면에서 두 3D 레이어가 바로 보이게 한다.
 */
function settleFacility3dDefaultOn(prefs: LayerPrefs): LayerPrefs {
  if (!shouldPersistLayerPrefs()) return prefs;
  try {
    if (localStorage.getItem(FACILITY_3D_DEFAULT_ON_KEY)) return prefs;
    localStorage.setItem(FACILITY_3D_DEFAULT_ON_KEY, "1");
    const device = readFirstVisitDevice();
    // 모바일·좁은 화면은 가벼운 핵심만 유지 — 이 두 3D 레이어를 켜지 않는다
    if (device.compact) return prefs;
    return { ...prefs, showCrinkBases: true, showStrategicNuclearSites: true };
  } catch {
    /* ignore */
  }
  return prefs;
}

function settleLayerPrefDefaults(prefs: LayerPrefs): LayerPrefs {
  return stripLegacyConflictPrefs(
    settleObservationNightOff(
      settleTacticalGlobalDefaultOn(
        settleObserveGlobalDefaultOn(
          settleFacility3dDefaultOn(
            settleLogisticsInfraDefaultOff(
              settleEscalationDefaultOn(settleTelegramDefaultOn(settleAxisNetworkDefaultOff(prefs))),
            ),
          ),
        ),
      ),
    ),
  );
}

/** 전술창 새 기본 프리셋 — 저장된 마지막 모드가 전술창인 데스크톱 재방문자에게 1회 적용 */
function settleTacticalGlobalDefaultOn(prefs: LayerPrefs): LayerPrefs {
  if (!shouldPersistLayerPrefs()) return prefs;
  try {
    if (localStorage.getItem(TACTICAL_GLOBAL_DEFAULT_ON_KEY)) return prefs;
    localStorage.setItem(TACTICAL_GLOBAL_DEFAULT_ON_KEY, "1");
    let storedMode: string | null = null;
    try {
      storedMode = localStorage.getItem(GLOBE_MODE_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    if (storedMode !== "tactical") return prefs;
    const device = readFirstVisitDevice();
    // 모바일·좁은 화면 보호 — 전술 프리셋을 강제로 켜지 않는다
    if (device.compact) return prefs;
    return { ...prefs, ...globeModePatch("tactical") };
  } catch {
    return prefs;
  }
}

/** 관측창 11개 핵심 범례 — 저장본에 1회 적용(데스크톱만, 모바일 경량 유지는 그대로) */
function settleObserveGlobalDefaultOn(prefs: LayerPrefs): LayerPrefs {
  if (!shouldPersistLayerPrefs()) return prefs;
  try {
    if (localStorage.getItem(OBSERVE_GLOBAL_DEFAULT_ON_KEY)) return prefs;
    localStorage.setItem(OBSERVE_GLOBAL_DEFAULT_ON_KEY, "1");
    const device = readFirstVisitDevice();
    // 모바일·좁은 화면은 가벼운 핵심만 유지 — 관측창(데스크톱) 기본값만 맞춘다
    if (device.compact) return prefs;
    const role = osintViewRole({ compact: false, terrain: readStoredBasemapMode() === "terrain" });
    return applyOsintViewPatch(prefs, role);
  } catch {
    return prefs;
  }
}

/** 관측창 야경 — 저장본의 구 기본 ON(true)을 1회 OFF로 내린다 */
function settleObservationNightOff(prefs: LayerPrefs): LayerPrefs {
  if (!shouldPersistLayerPrefs()) return prefs;
  try {
    if (!localStorage.getItem(OBSERVE_NIGHT_OFF_KEY)) {
      localStorage.setItem(OBSERVE_NIGHT_OFF_KEY, "1");
      return { ...prefs, showNightSide: false };
    }
  } catch {
    /* ignore */
  }
  return prefs;
}


/**
 * 신규 방문(저장된 레이어 설정 없음) 첫 화면 — 랜딩이 약속한 「해운 위험」 (2026-10-21).
 *
 * 지구본 레이어 상태(useLayerPrefsController)는 마운트 때 이 파일의 loadLayerPrefs() 만 읽는다.
 * 그래서 첫 방문 화면은 보기 패키지가 아니라 여기서 정해진다 — 예전엔 DEFAULT_LAYER_PREFS 그대로라
 * UKMTO·항행경보가 꺼지고 우크라 공중위협·한국/쿠릴 전장·미군기지가 켜진 지정학 화면이 떴다.
 * DEFAULT_LAYER_PREFS 자체는 재방문자 저장값 병합 기준이라 바꾸지 않는다.
 */
export function firstVisitLayerPrefs(base: LayerPrefs): LayerPrefs {
  const next: LayerPrefs = { ...base };
  for (const key of FIRST_SCREEN_BREAKING_OFF) {
    (next as Record<string, unknown>)[key] = false;
  }
  for (const [key, on] of Object.entries(FIRST_SCREEN_BREAKING_ON)) {
    if (on === true) (next as Record<string, unknown>)[key] = true;
  }
  // 구름은 사양이 되는 기기에서만 자동으로 켠다 — 내장 그래픽에서는 그래픽 메모리를 넘긴다
  if (next.showClouds) {
    const env = readCloudDeviceEnv();
    next.showClouds = env != null && cloudsFitDevice({ ...env, renderer: detectGpuRenderer() });
  }
  // 저사양·모바일 첫 진입만 — 장식·고밀도 보조 레이어를 내리고 시작한다.
  // 저장된 prefs가 있으면 이 함수를 타지 않으므로 사용자가 켠 값은 건드리지 않는다.
  const device = readFirstVisitDevice();
  // OSINT 관측창·지형 보기 기본값 (2026-12-27).
  //  · 관측창(데스크톱) — 야경 OFF, 신호 3+네트워크 4+에너지 4 등 27개(11개 핵심 범례 + 전략·군사시설 3D 2)
  //  · 모바일(좁은 화면) — 가벼운 핵심 신호만 ON, 무거운 인프라 선 OFF
  //  · 지형 — 전쟁 속보 중심, 인프라 선·점 OFF
  const withView = applyOsintViewPatch(next, osintViewRole({
    compact: device.compact,
    weak: device.weak,
    terrain: readStoredBasemapMode() === "terrain",
  }));
  // 저사양·모바일 첫 진입 — 장식·고밀도 보조 레이어(구름·해와 달·도시명·훈련/통제 빗금·축)를 마지막에 내린다.
  // (관측창 프리셋이 다시 올린 것보다 저사양 감축이 우선 — 저장된 prefs가 있으면 이 함수를 타지 않는다)
  return withLowSpecFirstVisitOff(withView, device);
}

/**
 * 저장된 prefs 를 읽어 온다 (상업 게이트 **적용 전**).
 *
 * ⚠️ 이 함수를 직접 쓰지 말 것 — `loadLayerPrefs()` 를 쓸 것.
 *    게이트를 우회하게 된다.
 */
function loadLayerPrefsRaw(): LayerPrefs {
  if (typeof window === "undefined") return DEFAULT_LAYER_PREFS;
  /**
   * dev는 레이어 prefs를 저장하지 않지만, **언어 감지는 dev에서도 돌아야 한다.**
   * (기존에는 여기서 바로 return해서 dev가 항상 ko로 고정 → EN 경로를 개발 중
   *  한 번도 못 보는 상태였다. i18n 누락이 오래 안 잡힌 원인 중 하나.)
   */
  if (!shouldPersistLayerPrefs()) {
    // dev 는 저장하지 않으므로 매번 신규 방문 — 프로덕션 첫 방문과 같은 화면을 본다
    return firstVisitLayerPrefs({ ...DEFAULT_LAYER_PREFS, labelLanguage: detectFirstVisitLabelLanguage() });
  }
  try {
    const v21Raw = localStorage.getItem(LAYER_PREFS_KEY);
    if (v21Raw) {
      return settleLayerPrefDefaults(
        finalizeLayerPrefsWithAffinity(
          mergeSavedPrefs(JSON.parse(v21Raw) as SavedLayerPrefs),
        ),
      );
    }

    const v19Raw = localStorage.getItem("straitdesk-layers-v19");
    if (v19Raw) {
      const migrated = migrateV19ToV20(JSON.parse(v19Raw) as SavedLayerPrefs);
      saveLayerPrefs(migrated);
      return settleLayerPrefDefaults(finalizeLayerPrefsWithAffinity(migrated));
    }

    for (const legacyKey of LEGACY_LAYER_KEYS) {
      const legacyRaw = localStorage.getItem(legacyKey);
      if (!legacyRaw) continue;
      const migrated = mergeSavedPrefs(JSON.parse(legacyRaw) as SavedLayerPrefs);
      saveLayerPrefs(migrated);
      return settleLayerPrefDefaults(finalizeLayerPrefsWithAffinity(migrated));
    }

    // 첫 방문(저장된 prefs 없음) — 경로 언어(/en·/ko)가 있으면 그걸 쓰고,
    // 없으면 리퍼러/브라우저 언어로 기본 표시 언어를 추정한다.
    // 해운 위험 첫 화면을 마지막에 덮는다 (settle 단계의 텔레그램 1회 ON 등보다 우선)
    return firstVisitLayerPrefs(
      settleLayerPrefDefaults(
        finalizeLayerPrefsWithAffinity({
          ...DEFAULT_LAYER_PREFS,
          labelLanguage: detectFirstVisitLabelLanguage(),
        }),
      ),
    );
  } catch {
    return DEFAULT_LAYER_PREFS;
  }
}

/**
 * 표시용 LayerPrefs — **상업 게이트가 적용된 최종본.**
 *
 * 유료 티어에서는 상업 이용이 불가·미확인인 레이어가 강제로 꺼진다.
 * 사용자가 켜뒀더라도 마찬가지다 — UX 문제가 아니라 계약 문제라
 * 사용자 선택보다 우선한다. 무료 티어에서는 아무것도 바뀌지 않는다.
 *
 * 게이트를 prefs 길목에 두는 이유: 레이어 표시 여부는 결국 이 불리언
 * 하나로 수렴하므로, 여기서 한 번 거르면 아래 렌더 경로 전체가 안전해진다.
 * 렌더 컴포넌트마다 심으면 새 컴포넌트가 생길 때 반드시 빠뜨린다.
 *
 * @see src/lib/licensing/layerPrefGate.ts
 * @see docs/copyright-audit-2026-08-01.md — O-1(b)
 */
export function loadLayerPrefs(): LayerPrefs {
  return gateLayerPrefs(loadLayerPrefsRaw());
}

/** 상업·실험실 게이트 + 레거시 정리 — 저장값이 아닌 곳(패키지 병합 등)에서 만든 prefs 도 반드시 통과시킨다 */
export function gateLayerPrefs(prefs: LayerPrefs): LayerPrefs {
  return ensureAisSubfilter(
    stripLegacyConflictPrefs(enforceLabTier(enforceCommercialTier(prefs, currentProductTier()))),
  );
}

/**
 * 선박(AIS)을 켰는데 군함·상선 세부 토글이 둘 다 꺼진 저장값 — 받은 선박이 전부 걸러져 아무것도 안 보인다.
 * 이런 조합은 의도된 상태가 아니므로(끄려면 AIS 자체를 끈다) 둘 다 켠다.
 */
export function ensureAisSubfilter(prefs: LayerPrefs): LayerPrefs {
  if (prefs.showAis && !prefs.showAisMilitary && !prefs.showAisCommercial) {
    return { ...prefs, showAisMilitary: true, showAisCommercial: true };
  }
  return prefs;
}

/**
 * 이 브라우저에 레이어 설정이 저장돼 있나 — 신규 방문 판별용.
 * dev 는 레이어를 저장하지 않으므로(shouldPersistLayerPrefs) 늘 신규 방문처럼 동작한다.
 */
export function hasSavedLayerPrefs(): boolean {
  if (typeof window === "undefined" || !shouldPersistLayerPrefs()) return false;
  try {
    if (localStorage.getItem(LAYER_PREFS_KEY)) return true;
    if (localStorage.getItem("straitdesk-layers-v19")) return true;
    return LEGACY_LAYER_KEYS.some((k) => localStorage.getItem(k) != null);
  } catch {
    return false;
  }
}

export function saveLayerPrefs(prefs: LayerPrefs) {
  if (typeof window === "undefined") return;
  if (!shouldPersistLayerPrefs()) return;
  localStorage.setItem(LAYER_PREFS_KEY, JSON.stringify(prefs));
  noteLayerAffinityAttendance(prefs);
}
