/**
 * `4 인프라`(internal id `observe`) 모드 안쪽 서브 탭 3종 — `케이블·에너지`(기본) · `해상·항로` · `함께 보기`.
 *
 * 2027-01-01 필성 지시 — 레퍼런스 통합 시안의 두 화면(좌상단 파랑/실버 항로·점광 vs 우상단 구리/앰버
 * 해저케이블·파이프)을 본 사용자 원문:
 *   「첨부한 사진에서 1번이랑 2번은 항로랑 해저케이블이잖어 나눠져있는데. 저렇게 나눠진게 보기 멋짐」
 *   → 선택 카드 「케이블·에너지 기본 (좌상단 항로 탭 분리)」.
 * 상단 4모드 바(`1 시장 · 2 예측 | 3 전황 · 4 인프라`)는 그대로 4개다 — 이 파일은 그 안쪽만 나눈다.
 *
 * ── 탭별 레이어 ───────────────────────────────────────────────────────────
 *  · cables-energy (기본) — 해저케이블·데이터센터/IXP·파이프라인(원유·가스·해저)·LNG 터미널·정유시설·
 *    발전소(GEM 8종)·대형 댐·초크포인트 를 켜고, AIS 선박·항공기·군용기 같은 이동체 점광과 해상 항로는 내린다.
 *  · maritime — AIS 선박(군함·상선)·해상 항로·해협/항만(초크포인트)·항공기(민항·군용)를 켜고,
 *    해저케이블·파이프라인·육상 에너지 시설 핀(데이터센터·IXP·LNG·정유·발전소·댐)은 내린다.
 *  · both (함께 보기) — 분리 전 관측창 프리셋 그대로 둘 다 표시한다.
 *    (분리 전 관측창 프리셋이 이미 레이어 상한 30을 꽉 채우고 있어 초크포인트 한 겹은 들어가지 않는다.
 *     넣으면 우선순위가 낮은 LNG 터미널이 상한에서 밀려나므로 넣지 않는다.)
 *
 * 레이어 상한(일반 30 · Ultra 16)은 그대로다 — 탭마다 켜지는 개수는
 * cables-energy 28 · maritime 15 · both 30(분리 전과 같음). 어느 탭도 상한을 넘지 않는다.
 *
 * 지도에 켜진 것만 그려지므로 온맵 라벨(#1412)·호버·시각 범례(`buildGlobeVisualKey`)·11개 토글 범례는
 * 레이어 값에서 바로 나온다 — 탭을 바꾸면 건수와 항목이 그 탭에 맞게 자동으로 바뀐다.
 * 우크라 전선·NEPTUN(`showUkraineControl`·`showNeptun`)은 어느 탭도 건드리지 않는다
 * (`globeRegionAutoZoom` 가드 — 서브 탭 전환이 우크라 상공 자동 확대를 예약하지 않는다).
 *
 * React·네트워크·DOM 이 없는 순수 계산만 둔다 — 화면·테스트가 같은 표를 읽는다.
 */

import type { LayerPrefs } from "@/lib/layerPrefs";
import { OBSERVE_POWER_GRID_KEYS } from "@/lib/observeLegend";

export type InfraSubTabId = "cables-energy" | "maritime" | "both";

/** 화면에 서는 순서 — 왼쪽부터 `케이블·에너지` → `해상·항로` → `함께 보기` */
export const INFRA_SUB_TAB_IDS: readonly InfraSubTabId[] = ["cables-energy", "maritime", "both"];

/** 4 인프라에 들어오면 늘 이 탭으로 시작한다 — 케이블·에너지 기본 */
export const DEFAULT_INFRA_SUB_TAB: InfraSubTabId = "cables-energy";

export type InfraSubTabDef = {
  id: InfraSubTabId;
  ko: string;
  en: string;
  /** 버튼 title 에 붙는 한 줄 — 무엇이 켜지는지 */
  hintKo: string;
  hintEn: string;
  /** 탭 점·활성 테두리 색 — 케이블·에너지 구리/웜 앰버 · 해상·항로 실버/시안 블루 · 함께 보기 회색 */
  accent: string;
};

export const INFRA_SUB_TABS: readonly InfraSubTabDef[] = [
  {
    id: "cables-energy",
    ko: "케이블·에너지",
    en: "Cables & energy",
    hintKo: "해저케이블 · 파이프라인 · LNG · 정유 · 데이터센터 · IXP · 발전소 · 초크포인트",
    hintEn: "Subsea cables, pipelines, LNG, refineries, data centers, IXP, power plants & chokepoints",
    accent: "#e3b34c",
  },
  {
    id: "maritime",
    ko: "해상·항로",
    en: "Maritime & lanes",
    hintKo: "AIS 선박 · 해상 항로 · 해협/항만 · 항공기",
    hintEn: "AIS vessels, shipping lanes, straits & ports, aircraft",
    accent: "#8fd3ff",
  },
  {
    id: "both",
    ko: "함께 보기",
    en: "Both",
    hintKo: "케이블·에너지 + 해상·항로를 함께 표시",
    hintEn: "Cables & energy plus maritime layers together",
    accent: "#94a3b8",
  },
];

/** 탭 이름 한 줄 — 예: `케이블·에너지` */
export function infraSubTabLabel(id: InfraSubTabId, lang: "ko" | "en"): string {
  const def = INFRA_SUB_TABS.find((tab) => tab.id === id) ?? INFRA_SUB_TABS[0]!;
  return lang === "en" ? def.en : def.ko;
}

/** 네트워크·에너지 인프라 — 해저케이블·데이터센터/IXP·파이프라인(원유·가스·해저)·LNG·정유·댐·발전소(GEM 8종) */
export const INFRA_CABLES_ENERGY_KEYS: readonly (keyof LayerPrefs)[] = [
  "showSubmarineCables",
  "showInternetExchanges",
  "showAiDataCenters",
  "showOilPipelines",
  "showGasPipelines",
  "showSubseaPipelines",
  "showLngTerminals",
  "showOilRefineries",
  "showDams",
  ...OBSERVE_POWER_GRID_KEYS,
];

/** 이동체 점광 — AIS 선박(군함·상선)·민항기·군용기. `케이블·에너지`에서는 내린다 */
export const INFRA_MOVING_KEYS: readonly (keyof LayerPrefs)[] = [
  "showAis",
  "showAisMilitary",
  "showAisCommercial",
  "showAirTraffic",
  "showMilitaryActivity",
];

/**
 * 해상·항로 탭에서 켜는 레이어 — AIS 세부 필터(군함·상선)를 `showAis` 보다 먼저 켠다.
 * 켜는 도중에 `showAis`만 켜지고 두 필터가 모두 꺼진 순간이 생기면 받은 선박이 통째로 걸러지기 때문이다
 * (`ensureAisSubfilter` 와 같은 이유).
 */
export const INFRA_MARITIME_ON_KEYS: readonly (keyof LayerPrefs)[] = [
  "showAisMilitary",
  "showAisCommercial",
  "showAis",
  "showShippingLanes",
  "showAirTraffic",
  "showMilitaryActivity",
  "showLogisticsRisk",
];

function booleanPatch(
  onKeys: readonly (keyof LayerPrefs)[],
  offKeys: readonly (keyof LayerPrefs)[],
): Readonly<Partial<LayerPrefs>> {
  const patch: Record<string, boolean> = {};
  for (const key of onKeys) patch[key as string] = true;
  for (const key of offKeys) patch[key as string] = false;
  return Object.freeze(patch) as Readonly<Partial<LayerPrefs>>;
}

/**
 * 케이블·에너지(기본) — 네트워크·에너지 인프라 + 초크포인트를 켜고,
 * AIS 선박·항공기(민항·군용)·해상 항로는 내린다.
 */
const CABLES_ENERGY_PATCH = booleanPatch(
  [...INFRA_CABLES_ENERGY_KEYS, "showLogisticsRisk"],
  ["showAisMilitary", "showAisCommercial", "showAis", "showShippingLanes", "showAirTraffic", "showMilitaryActivity"],
);

/**
 * 해상·항로 — AIS 선박·해상 항로·해협/항만(초크포인트)·항공기를 켜고,
 * 해저케이블·파이프라인·육상 에너지 시설 핀은 내린다.
 */
const MARITIME_PATCH = booleanPatch([...INFRA_MARITIME_ON_KEYS], [...INFRA_CABLES_ENERGY_KEYS]);

/**
 * 함께 보기 — 분리 전 관측창 프리셋 그대로(케이블·에너지 + 해상·항로 둘 다).
 * 상선 AIS·민항기·초크포인트는 분리 전 관측창처럼 꺼 둔다(상한 30이 이미 꽉 차 있다).
 */
const BOTH_PATCH = booleanPatch(
  [...INFRA_CABLES_ENERGY_KEYS, "showAis", "showAisMilitary", "showShippingLanes", "showMilitaryActivity"],
  ["showAisCommercial", "showAirTraffic", "showLogisticsRisk"],
);

const SUB_TAB_PATCHES: Record<InfraSubTabId, Readonly<Partial<LayerPrefs>>> = {
  "cables-energy": CABLES_ENERGY_PATCH,
  maritime: MARITIME_PATCH,
  both: BOTH_PATCH,
};

/**
 * 서브 탭 하나가 강제하는 레이어 값(읽기 전용). 이 탭이 정하는 키만 담는다 —
 * 탭이 건드리지 않는 레이어(신호·군사·야경 등)는 사용자가 켜 둔 값을 그대로 둔다.
 */
export function infraSubTabPatch(id: InfraSubTabId): Readonly<Partial<LayerPrefs>> {
  return SUB_TAB_PATCHES[id];
}

/** 지금 레이어 값에 서브 탭 프리셋을 그대로 씌운 값 */
export function applyInfraSubTab<T extends Partial<LayerPrefs>>(prefs: T, id: InfraSubTabId): T {
  return { ...prefs, ...infraSubTabPatch(id) };
}

/** 지금 레이어 값이 이 서브 탭과 똑같은가 — 탭이 정한 키를 모두 같게 가졌을 때만 참 */
export function matchesInfraSubTab(prefs: Partial<LayerPrefs>, id: InfraSubTabId): boolean {
  const patch = infraSubTabPatch(id) as Record<string, boolean>;
  const current = prefs as Record<string, unknown>;
  return Object.keys(patch).every((key) => current[key] === patch[key]);
}

/** 지금 레이어 값이 어느 서브 탭에 맞는지 — 어디에도 안 맞으면(사용자가 직접 토글) null */
export function detectInfraSubTab(prefs: Partial<LayerPrefs>): InfraSubTabId | null {
  for (const id of INFRA_SUB_TAB_IDS) {
    if (matchesInfraSubTab(prefs, id)) return id;
  }
  return null;
}

/**
 * 서브 탭을 누를 때 대시보드가 `togglePref`로 하나씩 적용할 변경 목록.
 *
 *  · 지금 값과 같은 키는 건너뛴다 — 사용자가 직접 켜 둔 그대로인 레이어는 건드리지 않는다.
 *  · **끄기(false)를 먼저, 켜기(true)를 나중에** 돌려준다. 레이어 상한 30이 차 있는 상태에서도
 *    자리를 비운 뒤 새 레이어를 켜서, 상한 자동 강등(낮은 우선순위 레이어가 밀려나는 것)이 일어나지 않는다.
 *  · 우크라 전선·NEPTUN(`showUkraineControl`·`showNeptun`)은 어느 탭 패치에도 없다 —
 *    이 목록으로는 `regionAutoZoomPending` 이 절대 서지 않는다.
 */
export function infraSubTabToggleUpdates(
  prefs: Partial<LayerPrefs>,
  id: InfraSubTabId,
): Array<[keyof LayerPrefs, boolean]> {
  const patch = infraSubTabPatch(id) as Record<string, boolean>;
  const current = prefs as Record<string, unknown>;
  const offs: Array<[keyof LayerPrefs, boolean]> = [];
  const ons: Array<[keyof LayerPrefs, boolean]> = [];
  for (const [key, value] of Object.entries(patch)) {
    if (current[key] === value) continue;
    if (value === true) ons.push([key as keyof LayerPrefs, true]);
    else offs.push([key as keyof LayerPrefs, false]);
  }
  return [...offs, ...ons];
}
