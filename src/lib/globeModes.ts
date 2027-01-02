import type { LayerPrefs } from "@/lib/layerPrefs";
import { OSINT_INFRA_KEYS, osintViewPatch } from "@/lib/osintVisualHierarchy";
import {
  DEFAULT_INFRA_SUB_TAB,
  INFRA_SUB_TAB_IDS,
  infraSubTabPatch,
  type InfraSubTabId,
} from "@/lib/infraSubTabs";
import {
  CONFLICT_THEATER_DEFAULT_ON,
  CONFLICT_THEATER_PREF_KEY,
} from "@/lib/conflictEvents/theaterMeta";

/**
 * 좌측 상단 「모드 선택 ▸」 드롭다운의 목적별 모드 4종(원클릭 프리셋).
 *
 * 지구본 아래 체크박스 줄(`ExternalLayerChips`)에는 성격이 다른 스위치가 한 줄에 섞여 있다.
 * 전선·선박·군용기(실시간 움직임), 진영색(대전략), 인텔·지형(바탕), 72시간 재생(재생)을
 * 목적별로 묶어 네 프리셋으로 한 번에 맞춘다.
 * 번호와 순서는 2027-01-01 필성 지시(「1-4-3-2 순서로 배치 어때」 → `1 시장 · 2 예측 · 3 전황 · 4 인프라`)로 바뀌었다.
 * 모드 3의 한국어 이름은 2027-01-01 확정으로 `분쟁` → `전황` (내부 id `tactical`·영문 `Conflict` 는 그대로).
 * 왼쪽 금융(`1 시장 · 2 예측`)과 오른쪽 지정학·물리(`3 전황 · 4 인프라`) 사이에 얇은 구분선을 둔다.
 *  1 시장(trader)     — 풀스크린 「트레이더 상황판」이 주인공. 무거운 레이어는 끄고 보드가 자료를 직접 보여 준다.
 *  2 예측(prediction) — 매트 옵시디언 지도에 관련 국가 강조 + 우측 다크 글라스 예측시장 패널(폴리마켓·칼시)
 *  3 전황(tactical)   — 지구본 주인공(전선 · 항모 · 군용기 · 훈련 · 탄착군)
 *  4 인프라(observe)  — 인텔 다크 지도에 인프라 · 항공모함 위치 · 훈련 구역 · 사건 콜아웃.
 *                       안쪽 서브 탭 3종(`케이블·에너지` 기본 | `해상·항로` | `함께 보기`)은 `infraSubTabs.ts`.
 *
 * 이 파일은 React·네트워크가 없는 순수 계산만 둔다 — 테스트가 그대로 부른다.
 *  - 프리셋: `GLOBE_MODES`(패치할 LayerPrefs 값) · `applyGlobeMode` · `detectGlobeMode`
 *  - 단축키: `globeModeHotkeyFromEvent` (입력창·수식키·반복 입력은 무시)
 *  - 신호 연동: `recommendModeForSignal`(핵심 선행 신호 → 모드·켜면 좋은 레이어)
 */

export type GlobeModeId = "observe" | "tactical" | "trader" | "prediction";
export type GlobeModeLang = "ko" | "en";
/** 왼쪽 금융(1·2) / 오른쪽 지정학·물리(3·4) — 스위처의 얇은 구분선이 이 경계를 그린다 */
export type GlobeModeGroupId = "finance" | "physical";

export type GlobeModeDef = {
  id: GlobeModeId;
  /** 키보드 1 / 2 / 3 / 4 */
  hotkey: "1" | "2" | "3" | "4";
  /** 스위처에서 묶는 자리 — 왼쪽 금융(finance) · 오른쪽 지정학·물리(physical) */
  group: GlobeModeGroupId;
  labelKo: string;
  labelEn: string;
  /** 이름 옆에 붙는 짧은 꼬리표 — 「기본 야경」처럼 성격을 한 낱말로 */
  tagKo: string;
  tagEn: string;
  /** 팝오버에 적는 한 줄 설명 */
  descKo: string;
  descEn: string;
  /** 모드를 바꿨을 때 뜨는 1줄 토스트 */
  toastKo: string;
  toastEn: string;
  /** 모드 전환 HUD 토스트의 1줄 보조 설명 — 이름 옆에 아주 짧게 */
  hudHintKo: string;
  hudHintEn: string;
  /**
   * 이 모드로 바꿀 때 맞추는 값. 여기 없는 키는 사용자가 켜 둔 그대로 둔다
   * (예: factionMode 「서방/반서방」↔「스윙·브릭스」 선택은 트레이더 모드에서도 유지).
   */
  patch: Partial<LayerPrefs>;
  /** 닫힌 버튼에 붙는 아주 작은 점 색 */
  dotClass: string;
  /** 이 모드를 고르면 함께 맞추는 바탕 지도. 없으면 바탕 지도는 그대로 둔다 */
  basemap?: "intel" | "terrain";
};

/** 팝오버에 보여 주는 순서 — 1 시장 → 2 예측 → 3 전황 → 4 인프라 (2027-01-01 필성 지시) */
export const GLOBE_MODE_IDS: readonly GlobeModeId[] = ["trader", "prediction", "tactical", "observe"];

/**
 * 스위처의 두 묶음 — 왼쪽 금융(`1 시장 · 2 예측`) | 오른쪽 지정학·물리(`3 전황 · 4 인프라`).
 * 두 묶음 사이에 얇은 구분선을 긋는다. 각 묶음의 id 순서가 곧 키보드 숫자 순서다.
 */
export const GLOBE_MODE_GROUPS: readonly {
  id: GlobeModeGroupId;
  ids: readonly GlobeModeId[];
}[] = [
  { id: "finance", ids: ["trader", "prediction"] },
  { id: "physical", ids: ["tactical", "observe"] },
];

/** 이 모드가 어느 묶음(금융 / 물리)에 서는가 */
export function globeModeGroup(id: GlobeModeId): GlobeModeGroupId {
  return GLOBE_MODES[id].group;
}

/**
 * 세 프리셋의 레이어 값.
 *
 * 서로 겹치지 않는다 — 어느 두 프리셋도 같은 키에 다른 값을 쓰므로
 * 한 상태가 두 모드에 동시에 맞는 일은 없다(아래 detectGlobeMode 주석).
 */
export const GLOBE_MODES: Record<GlobeModeId, GlobeModeDef> = {
  observe: {
    id: "observe",
    hotkey: "4",
    group: "physical",
    labelKo: "인프라",
    labelEn: "Infra",
    tagKo: "OSINT 지도",
    tagEn: "OSINT map",
    descKo: "인텔 다크 지도 + 안쪽 서브 탭 3종(케이블·에너지 기본 | 해상·항로 | 함께 보기) · 우측 토글 범례 · 신호(FIRMS·GPS 교란 등) + 네트워크 4(케이블·항로·데이터센터·IXP) + 에너지 4(파이프라인·전력망·정유·LNG) + 댐·항모·훈련구역·사건 콜아웃",
    descEn: "Intel dark map with 3 inner sub-tabs (Cables & energy default | Maritime & lanes | Both) · right-side toggle legend · signals (FIRMS, GPS jamming and more) + network 4 (cables, lanes, data centers, IXP) + energy 4 (pipelines, power grid, refineries, LNG) + dams, carriers, drills and event callouts",
    toastKo: "인프라 · 신호·네트워크·에너지 11개 범례 (인텔 지도)",
    toastEn: "Infra view · signals, network and energy legend (intel map)",
    hudHintKo: "해저케이블·항로·에너지 OSINT",
    hudHintEn: "Cables, lanes & energy OSINT",
    /** 관측창은 인텔 다크 지도가 기본 — 지형에서 관측으로 오면 바탕 지도를 되돌린다 */
    basemap: "intel",
    patch: {
      // 2026-12-27 필성 지시(「관측창엔 인프라랑 항모위치 훈련구역 사건 콜아웃 제외 안보이는걸로」).
      // 관측창 기본값은 osintViewPatch("observe-intel") 한 곳이 정한다 —
      // 인프라·항모·훈련구역·사건 콜아웃만 켜고 나머지 레이어는 전부 내린다(범례에서 개별 토글 가능).
      ...(osintViewPatch("observe-intel") as Partial<LayerPrefs>),
      // 2027-01-01 필성 지시 — 매트 옵시디언 지도 위 ISS 야경 불빛을 밝기 30~40%로 눌러 기본 ON.
      // 범례의 「야경」 토글이 showNightSide를 그대로 끄고 켠다(기본 ON은 프리셋이 정한다).
      showNightSide: true,
      // 2027-01-01 필성 지시 — 4 인프라 안쪽 서브 탭 「케이블·에너지」가 기본이다.
      // 해저케이블·파이프라인·LNG·정유·데이터센터·IXP·발전소·초크포인트를 켜고,
      // AIS 선박·항공기·군용기 같은 이동체 점광과 해상 항로는 내려 깔끔하게 보여 준다.
      // (분리 전 「둘 다」는 `infraSubTabPatch("both")` — 해상·항로 탭은 `infraSubTabPatch("maritime")`)
      ...(infraSubTabPatch(DEFAULT_INFRA_SUB_TAB) as Partial<LayerPrefs>),
    },
    dotClass: "bg-cv-termText3",
  },
  tactical: {
    id: "tactical",
    hotkey: "3",
    group: "physical",
    labelKo: "전황",
    labelEn: "Conflict",
    tagKo: "실시간",
    tagEn: "Live",
    descKo: "진영색(서방/반서방) · 우크라 전선·본토 타격·공중위협 · 예멘–사우디·홍해 전장 이벤트 · 전쟁 구역 · 드론 피격·공습·UKMTO · 미사일 낙하·위성 열감지 + 선박·군용기·훈련·항모·핵잠·전군 편제 (인프라 선·점은 내리고 우측은 속보창)",
    descEn: "Faction shading (West / counter-West) · Ukraine front, strikes on Russia, air threats · Yemen–Saudi / Red Sea battle events · war zones · drone strikes, airstrikes, UKMTO · missile impact zones, satellite heat — plus ships, military aircraft, drills, carriers, subs and order of battle (infrastructure off; right side is the news panel)",
    toastKo: "전황 · 진영색·우크라 전선·본토 타격·예멘–사우디·UKMTO·위성열감지 켜짐",
    toastEn: "Conflict view · faction colors, Ukraine front, strikes on Russia, Yemen–Saudi, UKMTO, satellite heat on",
    hudHintKo: "교전·사건 교차검증",
    hudHintEn: "Combat events, cross-checked",
    patch: {
      showAis: true,
      // 2026-12-27 필성 지시 「전술 글고 주요 함정들 보이기로」 — AIS 세부 필터를 명시적으로 켠다.
      // 이 둘은 기본값 true지만 상한(30) 유지 우선순위 목록에 없어서 전술 프리셋을 누르면
      // 가장 먼저 밀려 꺼졌고, 한쪽만 켜지는 순간 군함·상선이 통째로 걸러졌다.
      // 이제 프리셋에 넣고 LAYER_CAP_KEEP_PRIORITY에도 올려, 전술창에서 군함 AIS가 확실히 보인다.
      showAisMilitary: true,
      showAisCommercial: true,
      showMilitaryActivity: true,
      showUkraineControl: true,
      showMilitaryExercises: true,
      showMilitaryWarningZones: true,
      showLaunchHazards: true,
      showAirTraffic: false,
      showClouds: false,
      // 2027-01-01 — 매트 옵시디언 지도 위 은은한 ISS 야경 불빛 기본 ON(토글은 그대로)
      showNightSide: true,
      // 2026-12-27 필성 지시 「진영이랑 전술 모두 기본적으로 진영이랑 전술 켜지도록 설정」.
      // 진영색 마스터(상한 면제) + 진영 블록(NATO·AUKUS·QUAD·CRINK 국가 음영)을 2키에서 켠다.
      // factionMode(서방/반서방 ↔ 스윙·브릭스)는 사용자가 고른 값을 그대로 둔다.
      showFactionColors: true,
      showAlliedBlocs: true,
      // 2026-12-27 — 관측창에서 켜 둔 인프라 선·점(해저케이블·항로·배관·전력망·정유·LNG 등)은 전술창에서 내린다
      ...(Object.fromEntries(OSINT_INFRA_KEYS.map((key) => [key as string, false])) as Partial<LayerPrefs>),
      // 전술은 「누가 어디에 어떤 전력을 두고 있나」다. 출처·확인일이 있는 군사 OSINT를 더한다.
      showUsCarriers: true,
      showNuclearSubWatch: true,
      showMajorMilitaryOob: true,
      // 2026-12-27 필성 지시 「전술창에서는 UKMTO나 드론 폭격이나 폭격 공격 전선진격 등 — 전쟁의 양상을 볼 수 있는」.
      // 실데이터가 있는 것만 켠다(가짜 좌표·더미 없음):
      //  · 통합 전장 이벤트(공습·미사일·드론·교전·폭발) · 유럽 드론 피격
      //  · UKMTO 해상 경보 · 위성 열감지(FIRMS) · 우크라 공중위협(NEPTUN) · 이스라엘 공습경보
      // 2027-01-02 필성 지시 「빗금은 기본 꺼지도록」 — 전쟁·교전 구역 빨간 빗금은 기본 OFF.
      // 레이어 패널·전술 범례 토글에서 수동으로 켤 수 있다.
      showWarZones: false,
      // 추정 분쟁 지역(데모 휴리스틱)은 실데이터가 아니라 끈다. 레이어 패널에서 직접 켤 수는 있다.
      showConflictZones: false,
      showEuropeDroneIncidents: true,
      showConflictEvents: true,
      showFirmsFires: true,
      showUkmtoIncidents: true,
      showNeptun: true,
      showTzevaAdom: true,
      // 2026-12-27 필성 지시 「전술창에서는 러우전 실황 예멘-사우디 실황도 같이 보여야함」.
      //  · 우크라 → 러시아(점령지 포함) 본토 타격 — GDELT 최신 속보 + 공개 보도 앵커, 모두 「보도·미확인」
      //  · 전장 칩(기본 ON 13곳)을 전술창에서 빠짐없이 켜고, 예멘–사우디·홍해를 새 전장으로 분리
      showUkraineStrikesOnRussia: true,
      ...(Object.fromEntries(
        CONFLICT_THEATER_DEFAULT_ON.map((theater) => [CONFLICT_THEATER_PREF_KEY[theater], true]),
      ) as Partial<LayerPrefs>),
    },
    dotClass: "bg-cv-amber",
  },
  trader: {
    id: "trader",
    hotkey: "1",
    group: "finance",
    labelKo: "시장",
    labelEn: "Markets",
    tagKo: "상황판",
    tagEn: "Situation board",
    descKo: "풀스크린 시장 보드 — 4분할 차트월·글로벌 지수·S&P 500 히트맵·속보·FLASH·공식 LIVE 방송(기본 OFF)·심층 보드",
    descEn: "Full-screen markets board — 4-panel chart wall, global indices, S&P 500 heatmap, flash news, official live TV (off by default) and the deep board",
    toastKo: "시장 · 차트월·히트맵·속보 월 열림",
    toastEn: "Markets view · chart wall, heatmap and flash desk",
    hudHintKo: "시장 가격·히트맵",
    hudHintEn: "Market prices & heatmap",
    /**
     * 보드가 화면을 덮는 동안 지구본 뒤에서 무거운 WebGL 레이어를 새로 켜지 않는다.
     * 오히려 켜져 있을 수 있는 실시간 움직임·진영색·물류망 레이어를 내려 둔다 —
     * 관측·전술 프리셋도 같은 키를 쓰므로 다른 모드로 돌아가면 프리셋이 다시 맞춘다.
     * 등급 센서(관측 전용 키)는 건드리지 않는다 — 전술로 돌아왔을 때 그대로 남는다.
     */
    patch: {
      showAis: false,
      showAirTraffic: false,
      showMilitaryActivity: false,
      showFactionColors: false,
      showUkraineControl: false,
      showClouds: false,
      showMilitaryExercises: false,
      showMilitaryWarningZones: false,
      showLaunchHazards: false,
      showLogisticsRisk: false,
      showShippingLanes: false,
      showStrategicInfra: false,
      showLngTerminals: false,
      showSanctionsEntities: false,
      showArmsEmbargo: false,
      showLogisticsStress: false,
      // 보드가 지구본을 덮는 동안 야경(17MB 야간 불빛)을 켜 두지 않는다
      showNightSide: false,
    },
    dotClass: "bg-cv-focus",
  },
  prediction: {
    id: "prediction",
    hotkey: "2",
    group: "finance",
    labelKo: "예측",
    labelEn: "Prediction",
    tagKo: "확률 지도",
    tagEn: "Probability map",
    descKo:
      "매트 흑백 지도 + 관련 국가 강조 · 우측 다크 글라스 예측시장 패널(폴리마켓·칼시 확률·24h 변동·스파크라인) — 지도 위 분쟁·인프라 마커 없음",
    descEn:
      "Matte monochrome map with the countries in play highlighted · dark-glass prediction-market panel on the right (Polymarket · Kalshi probability, 24h move, sparkline) — no conflict or infrastructure markers on the map",
    toastKo: "예측 · 확률 지도와 예측시장 패널 열림",
    toastEn: "Prediction view · probability map and market panel",
    hudHintKo: "폴리마켓 확률·국가별 리스크",
    hudHintEn: "Polymarket odds · country risk",
    /** 예측 모드도 인텔(매트 옵시디언) 바탕 — 지형에서 오면 되돌린다 */
    basemap: "intel",
    patch: {
      // 지도 위에 분쟁·군사·물류·에너지 레이어를 한 겹도 올리지 않는다 — 예측 모드의 주인공은
      // 국가 강조와 우측 패널이다. 시장 보드가 켜 두지 못하게 trader와 같은 수동 키를 내린다.
      showAis: false,
      showAirTraffic: false,
      showMilitaryActivity: false,
      showFactionColors: false,
      showUkraineControl: false,
      showClouds: false,
      showMilitaryExercises: false,
      showMilitaryWarningZones: false,
      showLaunchHazards: false,
      showLogisticsRisk: false,
      showShippingLanes: false,
      showStrategicInfra: false,
      showLngTerminals: false,
      showSanctionsEntities: false,
      showArmsEmbargo: false,
      showLogisticsStress: false,
      // 인프라 범례 11종(신호·네트워크·에너지)도 내린다 — trader 프리셋은 이 키들을 건드리지 않는다
      ...(Object.fromEntries(OSINT_INFRA_KEYS.map((key) => [key as string, false])) as Partial<LayerPrefs>),
      // 분쟁·군사 레이어
      showAlliedBlocs: false,
      showConflictEvents: false,
      showFirmsFires: false,
      showGpsInterference: false,
      showUkmtoIncidents: false,
      showNeptun: false,
      showTzevaAdom: false,
      showEuropeDroneIncidents: false,
      showWarZones: false,
      showNuclearSubWatch: false,
      showUsCarriers: false,
      showMajorMilitaryOob: false,
      showReportedStrikeMap: false,
      // 야경은 은은하게 기본 ON — 매트 옵시디언 지도 위에 도시 불빛만 남는다
      showNightSide: true,
    },
    dotClass: "bg-cv-down",
  },
};

/** 키 → 모드. GLOBE_MODES의 hotkey에서 만들어 두 곳이 어긋나지 않게 한다 */
const HOTKEY_TO_MODE: Record<string, GlobeModeId> = Object.fromEntries(
  GLOBE_MODE_IDS.map((id) => [GLOBE_MODES[id].hotkey, id]),
) as Record<string, GlobeModeId>;

/** 키보드 숫자 안내 문구(예: `1 · 2 · 3 · 4`) — 모드 정의의 hotkey에서 만든다 */
export const GLOBE_MODE_HOTKEY_HINT: string = GLOBE_MODE_IDS.map((id) => GLOBE_MODES[id].hotkey).join(" · ");

export function globeModeLabel(id: GlobeModeId, lang: GlobeModeLang): string {
  const def = GLOBE_MODES[id];
  return lang === "en" ? def.labelEn : def.labelKo;
}

export function globeModeTag(id: GlobeModeId, lang: GlobeModeLang): string {
  const def = GLOBE_MODES[id];
  return lang === "en" ? def.tagEn : def.tagKo;
}

export function globeModeDesc(id: GlobeModeId, lang: GlobeModeLang): string {
  const def = GLOBE_MODES[id];
  return lang === "en" ? def.descEn : def.descKo;
}

export function globeModeToast(id: GlobeModeId, lang: GlobeModeLang): string {
  const def = GLOBE_MODES[id];
  return lang === "en" ? def.toastEn : def.toastKo;
}

/** 모드 전환 HUD 토스트 한 줄 — `MODE 03 · 전황` + 짧은 보조 설명 + 모드 점 색 */
export type GlobeModeHudCopy = {
  /** `MODE 01` … `MODE 04` */
  code: string;
  label: string;
  hint: string;
  /** 그 모드의 단일 포인트 색 (언더라인 바) */
  dotClass: string;
};

export function globeModeHud(id: GlobeModeId, lang: GlobeModeLang): GlobeModeHudCopy {
  const def = GLOBE_MODES[id];
  return {
    code: `MODE ${def.hotkey.padStart(2, "0")}`,
    label: lang === "en" ? def.labelEn : def.labelKo,
    hint: lang === "en" ? def.hudHintEn : def.hudHintKo,
    dotClass: def.dotClass,
  };
}

/** 이 모드가 맞추는 레이어 값(복사본이 아니라 고정 상수 — 읽기 전용으로 쓴다) */
export function globeModePatch(id: GlobeModeId): Readonly<Partial<LayerPrefs>> {
  return GLOBE_MODES[id].patch;
}

/** 이 모드를 고르면 함께 맞추는 바탕 지도 — 없으면 null(그대로 둔다) */
export function globeModeBasemap(id: GlobeModeId): "intel" | "terrain" | null {
  return GLOBE_MODES[id].basemap ?? null;
}

/** 지금 레이어 상태에 이 모드를 그대로 씌운 값 — 없는 키는 건드리지 않는다 */
export function applyGlobeMode<T extends Partial<LayerPrefs>>(prefs: T, id: GlobeModeId): T {
  return { ...prefs, ...GLOBE_MODES[id].patch };
}

/** 4 인프라(observe) 안쪽 서브 탭 하나의 전체 프리셋 — 관측창 기본 패치에 그 탭 패치를 덮어쓴 값 */
export function observeSubTabPatch(id: InfraSubTabId): Readonly<Partial<LayerPrefs>> {
  return { ...GLOBE_MODES.observe.patch, ...infraSubTabPatch(id) };
}

function matchesPatch(prefs: Partial<LayerPrefs>, patch: Readonly<Partial<LayerPrefs>>): boolean {
  return Object.keys(patch).every(
    (key) => (prefs as Record<string, unknown>)[key] === (patch as Record<string, unknown>)[key],
  );
}

/**
 * 지금 값이 이 프리셋과 똑같은가 — 프리셋이 정한 키를 모두 같게 가졌을 때만 참.
 * 4 인프라(observe)는 안쪽 서브 탭 3종(`케이블·에너지`·`해상·항로`·`함께 보기`) 가운데 하나에 맞으면 참이다.
 */
export function matchesGlobeMode(prefs: Partial<LayerPrefs>, id: GlobeModeId): boolean {
  if (id === "observe") {
    return INFRA_SUB_TAB_IDS.some((tab) => matchesPatch(prefs, observeSubTabPatch(tab)));
  }
  return matchesPatch(prefs, GLOBE_MODES[id].patch);
}

/**
 * 지금 레이어 상태가 어느 프리셋과 똑같은지.
 * 어디에도 맞지 않으면(사용자가 칩을 직접 만졌으면) null — 버튼 점은 흐리게 둔다.
 *
 * 프리셋들은 서로 다른 키에 다른 값을 쓰므로(예: showFactionColors — 전황 true, 인프라 false)
 * 두 모드에 동시에 맞는 상태는 없다. 그래서 검사 순서는 결과를 바꾸지 않는다.
 */
export function detectGlobeMode(prefs: Partial<LayerPrefs>): GlobeModeId | null {
  for (const id of GLOBE_MODE_IDS) {
    if (matchesGlobeMode(prefs, id)) return id;
  }
  return null;
}

/* ── 키보드 1 / 2 / 3 ─────────────────────────────────────────── */

export type GlobeModeKeyEvent = {
  key?: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
};

function isEditableNode(node: EventTarget | Element | null | undefined): boolean {
  if (!node || typeof (node as Element).closest !== "function") return false;
  const el = node as Element;
  if ((el as HTMLElement).isContentEditable === true) return true;
  return Boolean(
    el.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]',
    ),
  );
}

/** 입력창·텍스트 영역·contentEditable 안이면 단축키를 쓰지 않는다 */
export function shouldIgnoreGlobeModeHotkey(
  target: EventTarget | null,
  activeElement: Element | null = typeof document !== "undefined" ? document.activeElement : null,
): boolean {
  return isEditableNode(target) || isEditableNode(activeElement);
}

/** keydown 이벤트 하나가 모드 단축키(1/2/3)인지 보고, 해당 모드를 돌려준다. 아니면 null */
export function globeModeForHotkey(event: GlobeModeKeyEvent): GlobeModeId | null {
  if (event.defaultPrevented || event.isComposing || event.repeat) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = typeof event.key === "string" ? event.key : "";
  if (HOTKEY_TO_MODE[key]) return HOTKEY_TO_MODE[key];
  // 다른 자판(한글 조합 등)에서 key가 다르게 와도 물리 키로 한 번 더 본다
  const code = typeof event.code === "string" ? event.code : "";
  const digit = /^(?:Digit|Numpad)([1234])$/.exec(code);
  if (digit) return HOTKEY_TO_MODE[digit[1]!] ?? null;
  return null;
}

/** 이벤트를 보고 모드를 바꿔야 할지 판정한다 — 입력 중이면 null */
export function globeModeHotkeyFromEvent(
  event: GlobeModeKeyEvent,
  target: EventTarget | null,
  activeElement: Element | null = typeof document !== "undefined" ? document.activeElement : null,
): GlobeModeId | null {
  const mode = globeModeForHotkey(event);
  if (!mode) return null;
  if (shouldIgnoreGlobeModeHotkey(target, activeElement)) return null;
  return mode;
}

/* ── 팝오버 열림/닫힘 ─────────────────────────────────────────── */

/** Esc 키인가 — 팝오버를 닫는다 */
export function isModeDropdownEscapeKey(event: { key?: string }): boolean {
  return event.key === "Escape";
}

type ContainsLike = { contains?: (other: Node) => boolean } | null | undefined;

/**
 * 클릭한 곳이 드롭다운 바깥인가 — 바깥이면 닫는다.
 * 루트가 아직 없으면(마운트 전) 닫지 않는다.
 */
export function isOutsideModeDropdown(target: unknown, root: ContainsLike): boolean {
  if (!root) return false;
  if (target == null) return false;
  if (target === root) return false;
  const contains = root.contains;
  if (typeof contains !== "function") return false;
  try {
    return !contains.call(root, target as Node);
  } catch {
    return false;
  }
}

/* ── 핵심 선행 신호 → 모드·레이어 권장 ──────────────────────── */

export type GlobeSignalReason =
  | "gps-jam"
  | "chokepoint"
  | "energy"
  | "frontline"
  | "exercise"
  | "strike"
  | "vessels"
  | "milair"
  | "prediction"
  | "macro";

export type GlobeSignalInput = {
  /** 신호 종류 — LeadLagSignalKind(chokepoint·energy·power·dispatch·frontline·macro·treasury) 또는 실시간 시그널 kind(physical·prediction·trigger) */
  kind?: string | null;
  /** 신호 제목·설명을 합친 글 — 낱말로 필요한 레이어를 찾는다 */
  text?: string | null;
};

export type GlobeSignalRecommendation = {
  /** 이 신호를 볼 때 어울리는 모드 */
  mode: GlobeModeId;
  /** 꺼져 있으면 함께 켜면 좋은 레이어. 비어 있으면 켤 레이어가 없다는 뜻(모드 안내만) */
  enable: Array<keyof LayerPrefs>;
  reason: GlobeSignalReason;
  ko: string;
  en: string;
};

type SignalRule = {
  reason: GlobeSignalReason;
  /** 입력 종류가 이 값이면 낱말과 상관없이 이 규칙 (없으면 낱말로만) */
  kinds?: string[];
  pattern: RegExp;
  mode: GlobeModeId;
  enable: Array<keyof LayerPrefs>;
  ko: string;
  en: string;
};

/**
 * 규칙 순서가 곧 우선순위다 — 더 구체적인 신호(GPS 재밍)가 일반 신호(선박)보다 먼저다.
 * 낱말은 한국어·영어를 함께 본다. 새 신호를 붙일 때는 여기에 한 줄만 더한다.
 */
const SIGNAL_RULES: SignalRule[] = [
  {
    reason: "gps-jam",
    pattern: /\bgps\b|재밍|전파\s?교란|전자전|\bjamm?ing\b|\bgnss\b|\bspoof\w*/i,
    mode: "observe",
    enable: ["showGpsInterference"],
    ko: "GPS 재밍 레이어 켜짐",
    en: "GPS jamming layer on",
  },
  {
    reason: "chokepoint",
    kinds: ["chokepoint"],
    pattern: /호르무즈|바브엘만데브|대만\s?해협|수에즈|말라카|해협|통항|항로|운항|우회|선사|\bchokepoint\b|\bhormuz\b|\bbab\s?el\b|\bmandeb\b|\btaiwan\s?strait\b|\bsuez\b|\bmalacca\b|\btransit\b|\bshipping\b|\brerout\w*/i,
    mode: "observe",
    enable: ["showLogisticsRisk", "showShippingLanes"],
    ko: "해협·항로 레이어 켜짐",
    en: "Straits & shipping lanes on",
  },
  {
    reason: "energy",
    kinds: ["energy", "power"],
    pattern: /에너지|\blng\b|원유|가스|유가|정유|발전|전력|\benergy\b|\bcrude\b|\boil\b|\bgas\b|\brefin\w*|\bpower\s?grid\b/i,
    mode: "observe",
    enable: ["showStrategicInfra", "showLngTerminals"],
    ko: "에너지 시설 레이어 켜짐",
    en: "Energy facilities layer on",
  },
  {
    reason: "frontline",
    kinds: ["frontline"],
    pattern: /전선|우크라|교전|공격|\bfront\s?line\b|\bukrain\w*|\boffensive\b|\bshelling\b/i,
    mode: "tactical",
    enable: ["showUkraineControl"],
    ko: "전선 레이어 켜짐",
    en: "Front line layer on",
  },
  {
    reason: "exercise",
    pattern: /훈련|사격|\bexercise\b|\bdrill\b|\bmaneuver\b/i,
    mode: "tactical",
    enable: ["showMilitaryExercises"],
    ko: "군사훈련 구역 켜짐",
    en: "Military exercise zones on",
  },
  {
    reason: "strike",
    pattern: /탄착|미사일|발사체|낙하|\bimpact\s?zone\b|\blaunch\s?(hazard|zone)\b|\bmissile\b/i,
    mode: "tactical",
    enable: ["showLaunchHazards"],
    ko: "탄착 위험구역 켜짐",
    en: "Launch impact zones on",
  },
  {
    reason: "vessels",
    pattern: /선박|항적|유조선|\bais\b|\bvessel\w*|\bship\w*|\btanker\w*|\bcarrier\s?group\b/i,
    mode: "tactical",
    enable: ["showAis"],
    ko: "선박 레이어 켜짐",
    en: "Ship layer on",
  },
  {
    reason: "milair",
    pattern: /군용기|항공기|정찰기|\bmilitary\s?air\w*|\baircraft\b|\bfighter\b|\bbomber\b/i,
    mode: "tactical",
    enable: ["showMilitaryActivity"],
    ko: "군용기 레이어 켜짐",
    en: "Military aircraft layer on",
  },
  {
    reason: "prediction",
    kinds: ["prediction"],
    pattern: /예측시장|폴리마켓|칼시|확률|\bpolymarket\b|\bkalshi\b|\bprediction\b/i,
    mode: "prediction",
    enable: [],
    ko: "예측시장 신호 · 예측 화면이 어울립니다",
    en: "Prediction-market signal · Prediction view fits",
  },
  {
    reason: "macro",
    kinds: ["macro", "treasury"],
    pattern: /거시|국채|금리|달러|유동성|매크로|\btreasury\b|\byield\w*|\bdollar\b|\bmacro\b/i,
    mode: "trader",
    enable: [],
    ko: "거시 신호 · 시장 화면이 어울립니다",
    en: "Macro signal · Markets view fits",
  },
];

/**
 * 핵심 선행 신호(또는 급보 신호) 하나를 보고, 이 신호를 볼 때 켜 두면 좋은
 * 레이어와 어울리는 모드를 고른다. 맞는 규칙이 없으면 null.
 */
export function recommendModeForSignal(
  input: GlobeSignalInput | null | undefined,
): GlobeSignalRecommendation | null {
  if (!input) return null;
  const kind = typeof input.kind === "string" ? input.kind.toLowerCase() : "";
  // 공식 원문(dispatch)은 실시간 움직임 신호가 아니라 제목 낱말로 레이어를 켜지 않는다
  if (kind === "dispatch") return null;
  const text = typeof input.text === "string" ? input.text : "";
  const haystack = kind ? `${kind} ${text}` : text;
  for (const rule of SIGNAL_RULES) {
    if (rule.kinds && kind && rule.kinds.includes(kind)) {
      return {
        mode: rule.mode,
        enable: [...rule.enable],
        reason: rule.reason,
        ko: rule.ko,
        en: rule.en,
      };
    }
    if (rule.pattern.test(haystack)) {
      return {
        mode: rule.mode,
        enable: [...rule.enable],
        reason: rule.reason,
        ko: rule.ko,
        en: rule.en,
      };
    }
  }
  return null;
}

/** 권장 레이어 가운데 지금 꺼져 있는 것만 고른다 */
export function missingSignalLayers(
  prefs: Partial<LayerPrefs>,
  rec: GlobeSignalRecommendation,
): Array<keyof LayerPrefs> {
  const record = prefs as unknown as Record<string, unknown>;
  return rec.enable.filter((key) => record[key] !== true);
}
