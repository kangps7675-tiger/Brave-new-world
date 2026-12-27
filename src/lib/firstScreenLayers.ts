import type { LayerPrefs } from "@/lib/layerPrefs";
import { COMPACT_QUERY } from "@/hooks/compactQuery";

type BooleanLayerKey = {
  [K in keyof LayerPrefs]: LayerPrefs[K] extends boolean ? K : never;
}[keyof LayerPrefs];

/**
 * 전쟁·안보 전역 첫 화면 — 영토·분쟁·진영 폴리곤만.
 * 배관·기지·항적·이벤트·CRINK OSM 인프라는 패널에서 수동 ON.
 */
export const FIRST_SCREEN_CONFLICT_ON: Partial<Record<BooleanLayerKey, boolean>> = {
  showUkraineControl: true,
  // 이란·우크라이나 위 빨간 빗금은 시선을 가려서 기본 OFF — 패널의 "전쟁·교전 구역"에서 켠다
  showWarZones: false,
  showAlliedBlocs: true,
  // 선박 사건 스택(우측)의 1차 출처 — UKMTO 상선 피습·나포 경보
  showUkmtoIncidents: true,
  // 각국 해상·육상 훈련 구역 — 폴리곤 + 작은 콜아웃
  showMilitaryExercises: true,
};

/**
 * 경제·물류 전역 첫 화면 — 진영 폴리곤 + 해상 물류 뼈대.
 * 주요 항로·초크포인트. 배관은 속보·사건 포커스 때 잠깐 ON.
 * 항구·공항 마커는 2026-12-13에 지구본에서 뗐다.
 */
export const FIRST_SCREEN_ECONOMY_ON: Partial<Record<BooleanLayerKey, boolean>> = {
  showShippingLanes: true,
  showLogisticsRisk: true,
};

/**
 * 항적(라이브) 첫 화면 — ADS-B(군·민) · AIS · GPSJam.
 * 전선·공언·시장 레이어는 다른 모드 홈. GPSJam은 ADS-B GNSS 이상 셀이라 여기가 본진.
 */
export const FIRST_SCREEN_LIVE_ON: Partial<Record<BooleanLayerKey, boolean>> = {
  showAis: true,
  showAirTraffic: true,
  showMilitaryActivity: true,
  showGpsInterference: true,
};

/**
 * 해운 위험 첫 화면 — 랜딩이 약속한 화면 (2026-10-21).
 *
 * 랜딩 「질문 넷」「화면 읽는 법」과 1:1:
 *   - 어느 배가 맞았나 → UKMTO 피습·나포 경보 + 주변 선박 AIS(상선·군함)
 *   - 그 바다는 얼마나 위험한가 → 항행경보(NAVAREA) + 공습 불꽃(항구·정유소 피격 표시 포함)
 *   - 그대로 지나가도 될까 → 미 항모·군용기(ADS-B 군용) + 해역 전장 속보 핀
 *   - 붉은 면(전쟁 중인 땅·통제 구역)과 불꽃은 showUkraineControl 스위치에 묶여 있어 켠다
 *   - 빛나는 선(CRINK 축 — 누가 공격 쪽에 힘을 대나)
 * 전장 속보 핀은 해운 길목과 닿은 전장만: 이란·레바논(동지중해)·우크라이나·흑해·대만·남중국해.
 */
export const FIRST_SCREEN_MARITIME_ON: Partial<Record<BooleanLayerKey, boolean>> = {
  showUkmtoIncidents: true,
  showNavareaWarnings: true,
  // 항행경보 안에서도 훈련·사격 통제구역은 앰버 면으로 따로 보이게 (해운 위험 첫 화면)
  showMilitaryWarningZones: true,
  // 각국 해상·육상 훈련 구역 — 해운 첫 화면에서도 해상 훈련 구역을 본다
  showMilitaryExercises: true,
  showAis: true,
  showAisMilitary: true,
  showAisCommercial: true,
  showUsCarriers: true,
  showMilitaryActivity: true,
  showUkraineControl: true,
  showUkraineStrikesOnRussia: true,
  showAxisNetwork: true,
  showFirmsFires: true,
  showConflictEvents: true,
  showConflictTheaterIran: true,
  showConflictTheaterLebanon: true,
  showConflictTheaterUkraine: true,
  showConflictTheaterBlackSea: true,
  showConflictTheaterTaiwan: true,
  showConflictTheaterSouthChinaSea: true,
};

/**
 * 해운 첫 화면에서 끄는 기본값 — 지정학 상황판용이라 바다 판단을 가린다.
 * (지우는 게 아니다. 레이어 서랍·「무엇을 볼까요 → 전선·분쟁」에서 그대로 켤 수 있다.)
 */
export const FIRST_SCREEN_MARITIME_OFF: BooleanLayerKey[] = [
  "showMilitaryBases",
  "showAlliedBlocs",
  "showAirTraffic",
  "showGdeltWar",
  "showTelegramOsint",
  "showTzevaAdom",
  "showNeptun",
  "showConflictTheaterSyria",
  "showConflictTheaterKorea",
  "showConflictTheaterKuril",
  "showConflictTheaterBaltic",
  "showConflictTheaterJapan",
  "showConflictTheaterCaucasus",
];

/**
 * 속보 중심 첫 화면 — 신규 방문자가 처음 보는 지구본 (2026-11-11 → 2026-12-07 다이어트).
 *
 * **지구본 기본 레이어 다이어트 (#502)**
 *
 * 첫 화면은 "지금 벌어지는 일"만 남긴다. 사건이 찍힌 자리(전장 속보 핀·타격 불꽃·해상 피습)와
 * 그 사건을 읽는 데 필요한 최소 맥락(붉은 면 = 누가 어디를 쥐고 있나)만 켠다.
 *
 * 배경·참조 레이어(전 세계 군사기지, 전략미사일·사일로, 항모 전단, 진영 음영, 제재 회랑,
 * 축 관계망, 도련선, 남중국해 암초)는 **지우는 게 아니라 기본 OFF**로 내린다.
 * 전부 레이어 서랍에서 그대로 켤 수 있고, 저장된 사용자 선택은 건드리지 않는다.
 *
 * 왜: 첫 방문 지구본이 백과지도처럼 보이면 정작 속보 핀이 배경에 묻힌다.
 * 30초 안에 "어디서 터졌나"를 읽게 하는 것이 이 화면의 일이다.
 */
export const FIRST_SCREEN_BREAKING_ON: Partial<Record<BooleanLayerKey, boolean>> = {
  // 해상 사건 1차 출처 — 첫 연재 주제
  showUkmtoIncidents: true,
  showNavareaWarnings: true,
  // 항행경보 중 훈련·사격 구역만 — 앰버 빗금 면으로 바로 보이게 (등대·부표는 제외)
  showMilitaryWarningZones: true,
  // 각국 해상·육상 군사훈련 구역 — 청록/주황 다각형 + 작은 콜아웃
  showMilitaryExercises: true,
  // 사건이 찍힌 자리 — 깜빡이는 점 · 불꽃
  showConflictEvents: true,
  showFirmsFires: true,
  // 우→러 타격 보도(발사·요격이 아니라 실제 피격)
  showUkraineStrikesOnRussia: true,
  // 붉은 면 — 사건을 읽는 최소 맥락
  showUkraineControl: true,
  // 진영 면 — 어느 나라가 어느 편인지 한눈에 읽히게 (축 허브·동맹 블록)
  showAlliedBlocs: true,
  showAxisNetwork: true,
  // 구름 — 적외 위성으로 지금 찍은 구름. 첫 방문자도 별도 조작 없이 본다
  showClouds: true,
  // 전장 필터 — 속보 핀이 어느 전장인지
  showConflictTheaterIran: true,
  showConflictTheaterLebanon: true,
  showConflictTheaterSyria: true,
  showConflictTheaterUkraine: true,
  showConflictTheaterBlackSea: true,
  showConflictTheaterTaiwan: true,
  showConflictTheaterKorea: true,
};

/**
 * 속보 첫 화면이 보여 주는 네 전장 (2026-12-26, 필성 지시 「우크라 중동 대만 한반도」).
 * 우크라이나(흑해 포함)·중동(이란·레바논·시리아)·대만·한반도의 속보 핀만 켠다.
 * 나머지 전장 핀(남중국해·쿠릴·발트·일본·캅카스·중앙아시아)은 기본 OFF — 지우지 않고 서랍에서 켠다.
 */
export const FIRST_SCREEN_FOUR_THEATERS = [
  "showConflictTheaterUkraine",
  "showConflictTheaterBlackSea",
  "showConflictTheaterIran",
  "showConflictTheaterLebanon",
  "showConflictTheaterSyria",
  "showConflictTheaterTaiwan",
  "showConflictTheaterKorea",
] as const satisfies readonly BooleanLayerKey[];

/**
 * 속보 첫 화면에서 끄는 기본값 — 속보를 가리는 배경·참조 레이어.
 *
 * 지우는 게 아니다. 레이어 서랍(군사·안보 / 운송·통신 / 분쟁·영토)에서 그대로 켤 수 있다.
 * (2026-12-07 #502: 전 세계 기지·전략자세·항모 전단·진영 음영을 여기로 내렸다.)
 */
export const FIRST_SCREEN_BREAKING_OFF: BooleanLayerKey[] = [
  // 항적(무거움 · 사건과 무관한 움직임)
  "showAis",
  "showAisMilitary",
  "showAisCommercial",
  "showAirTraffic",
  "showMilitaryActivity",
  "showUsCarriers",
  // 기지·전략자세 — 지도 백과 레이어
  "showMilitaryBases",
  "showRokMilitaryBases",
  "showJapanMilitaryBases",
  "showTaiwanMilitaryBases",
  "showPhilippinesMilitaryBases",
  "showAustraliaMilitaryBases",
  "showEasternNatoMilitaryBases",
  "showMissileSilos",
  "showStrategicMissileBases",
  "showMissileTestSites",
  "showMissileSiloFields",
  // 2026-12-27 — 전략 핵시설 3D·CRINK 기지 3D: 여기 남겨 모바일·지형 첫 진입은 OFF로 두고,
  // 데스크톱 관측창 프리셋(osintVisualHierarchy observePreset)만 다시 올린다.
  "showStrategicNuclearSites",
  "showNuclearSubWatch",
  "showCrinkBases",
  "showNuclearStockpiles",
  // 회랑·열도선·지경학 캠프 — 참조 오버레이 (축 허브·동맹 블록 면은 2026-12-17에 첫 화면으로 되돌렸다.
  // 지경학 캠프는 2026-12-18에 지웠다)
  "showIslandChains",
  "showSanctionsEvasionCorridors",
  "showSesChip",
  "showGscpiGauge",
  // 잡음 (속보와 무관한 피드·무거운 조회)
  "showGdeltWar",
  "showTelegramOsint",
  "showTzevaAdom",
  "showNeptun",
  "showReefWatch",
  // 네 전장(FIRST_SCREEN_FOUR_THEATERS) 밖의 전장 핀
  "showConflictTheaterSouthChinaSea",
  "showConflictTheaterKuril",
  "showConflictTheaterBaltic",
  "showConflictTheaterJapan",
  "showConflictTheaterCaucasus",
  "showConflictTheaterCentralAsia",
];

/**
 * 저사양·모바일(좁은 터치 화면) 첫 진입에서만 내리는 보조 레이어.
 *
 * 초경량 모드가 첫 화면에서도 아직 그대로 켜 두는 것 가운데, GPU·메모리를 많이 쓰면서
 * “지금 어디서 터졌나”를 읽는 데에는 거들지 않는 장식·참조 레이어만 골랐다.
 * (해·달 장식, 밤 쪽 폭발 섬광, 도시 이름, 항행경보 빗금, 군사훈련 구역 다각형·콘아웃, CRINK 축)
 *
 * 지우는 게 아니다 — 레이어 서랍에서 그대로 켤 수 있고, 한 번이라도 저장된
 * `layerPrefs`에는 적용하지 않는다(사용자 선택 우선).
 */
export const LOW_SPEC_FIRST_VISIT_OFF: BooleanLayerKey[] = [
  "showClouds",
  "showCelestial",
  "showStrikeFlash",
  "showCityLabels",
  "showMilitaryWarningZones",
  "showMilitaryExercises",
  "showAxisNetwork",
];

export type FirstVisitDevice = {
  /** 성능 신호가 저사양 쪽 — `estimateWeakDeviceHint()`와 같은 기준 */
  weak: boolean;
  /** 최밀 UI(모바일·좁은 터치 화면) — `COMPACT_QUERY`와 같은 기준 */
  compact: boolean;
};

/** 첫 방문 기기 신호 — 서버 렌더·테스트(node)에서는 둘 다 false */
export function readFirstVisitDevice(): FirstVisitDevice {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { weak: false, compact: false };
  }
  let weak = false;
  const cores = navigator.hardwareConcurrency;
  if (typeof cores === "number" && Number.isFinite(cores) && cores > 0 && cores <= 4) weak = true;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (typeof mem === "number" && Number.isFinite(mem) && mem > 0 && mem <= 4) weak = true;

  let compact = false;
  try {
    // 레이아웃 인라인 스크립트가 남긴 판정을 먼저 읽는다(하이드레이션 전 계산된 값)
    const flag = document.documentElement.getAttribute("data-compact");
    compact = flag === "1" || (flag !== "0" && window.matchMedia(COMPACT_QUERY).matches);
  } catch {
    compact = false;
  }
  return { weak, compact };
}

/** 저사양·모바일이면 첫 진입 보조 레이어를 내린다 — 아니면 받은 객체를 그대로 돌려준다 */
export function withLowSpecFirstVisitOff<P extends object>(
  prefs: P,
  device: FirstVisitDevice,
): P {
  if (!device.weak && !device.compact) return prefs;
  const next: Record<string, unknown> = { ...(prefs as Record<string, unknown>) };
  for (const key of LOW_SPEC_FIRST_VISIT_OFF) next[key] = false;
  return next as unknown as P;
}
