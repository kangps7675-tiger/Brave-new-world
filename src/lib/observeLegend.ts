/**
 * 관측창 우측 토글 범례 — 2026-12-27 최종 시안(11개 핵심 범례 체크리스트).
 *
 * 관측 모드(인텔 다크)의 우측에는 뉴스 속보창이 아니라 이 토글 범례가 선다:
 *   SIGNALS (3) — NASA FIRMS Fires · Military Air Activity · GPS Jamming Clusters
 *   NETWORK (4) — Submarine Cables · Shipping Corridors · Data Centers · Internet Exchanges
 *   ENERGY  (4) — Pipelines · Power Grid · Oil & Gas Facilities · LNG Terminals
 * 합계 11개. 각 항목은 실제 `LayerPrefs` 불리언 키 하나 이상에 그대로 연결된다
 * (여러 키를 묶는 항목은 전부 켜졌을 때 켜짐으로 본다).
 *
 * Power Grid — 이 저장소에 전 세계 송전선 지오메트리는 없다(CRINK 송전선 파일 0건).
 * 대신 PR #1317 이 넣은 Global Energy Monitor 발전소 데이터(CC BY 4.0, 전 세계 발전시설)를
 * 연결한다. 가짜 선·합성 좌표는 없다.
 *
 * 순수 계산만 둔다(React·DOM·네트워크 없음). 지구본 화면·테스트가 같은 표를 읽는다.
 */

import type { LayerPrefs } from "@/lib/layerPrefs";
import type { OsintCountKey, OsintSwatchShape } from "@/lib/osintVisualHierarchy";

export type ObserveLegendGroupId = "signals" | "network" | "energy";

export type ObserveLegendItem = {
  id: string;
  ko: string;
  en: string;
  shape: OsintSwatchShape;
  color: string;
  /** 이 항목이 묶는 LayerPrefs 키 — 전부 true 일 때 켜짐 */
  keys: readonly (keyof LayerPrefs)[];
  /** 실시간 건수 키(합산) */
  countKeys?: readonly OsintCountKey[];
  /** 정적 포인트 kind — `kind:<kind>` 건수(합산) */
  staticKinds?: readonly string[];
};

export type ObserveLegendGroup = {
  id: ObserveLegendGroupId;
  ko: string;
  en: string;
  accent: string;
  items: readonly ObserveLegendItem[];
};

/** 3계열 색 — 시안의 주황 신호 / 청록 네트워크 / 금색 에너지 */
export const OBSERVE_SIGNAL_COLOR = "#ff6a2b";
export const OBSERVE_NETWORK_COLOR = "#38d6ff";
export const OBSERVE_ENERGY_COLOR = "#e3b34c";

/** Power Grid(NETWORK 아님·ENERGY) — GEM 전 세계 발전소 8종(CC BY 4.0) */
export const OBSERVE_POWER_GRID_KEYS: readonly (keyof LayerPrefs)[] = [
  "showGemCoalPlants",
  "showGemOilGasPlants",
  "showGemNuclear",
  "showGemSolar",
  "showGemWind",
  "showGemHydro",
  "showGemGeothermal",
  "showGemBioenergy",
];

export const OBSERVE_LEGEND_GROUPS: readonly ObserveLegendGroup[] = [
  {
    id: "signals",
    ko: "신호",
    en: "SIGNALS",
    accent: OBSERVE_SIGNAL_COLOR,
    items: [
      {
        id: "firms",
        ko: "NASA FIRMS 위성 화재",
        en: "NASA FIRMS Fires",
        shape: "glow",
        color: OBSERVE_SIGNAL_COLOR,
        keys: ["showFirmsFires"],
        countKeys: ["firms"],
      },
      {
        id: "military-air",
        ko: "군용기 항적",
        en: "Military Air Activity",
        shape: "glow",
        color: OBSERVE_SIGNAL_COLOR,
        keys: ["showMilitaryActivity"],
        countKeys: ["milAircraft"],
      },
      {
        id: "gps-jamming",
        ko: "GPS 교란 구역",
        en: "GPS Jamming Clusters",
        shape: "glow",
        color: OBSERVE_SIGNAL_COLOR,
        keys: ["showGpsInterference"],
        countKeys: ["gpsJam"],
      },
    ],
  },
  {
    id: "network",
    ko: "네트워크",
    en: "NETWORK",
    accent: OBSERVE_NETWORK_COLOR,
    items: [
      {
        id: "cables",
        ko: "해저케이블",
        en: "Submarine Cables",
        shape: "line",
        color: OBSERVE_NETWORK_COLOR,
        keys: ["showSubmarineCables"],
        countKeys: ["cables"],
      },
      {
        id: "shipping",
        ko: "해상 항로",
        en: "Shipping Corridors",
        shape: "line",
        color: OBSERVE_NETWORK_COLOR,
        keys: ["showShippingLanes"],
        countKeys: ["shipping"],
      },
      {
        id: "data-centers",
        ko: "데이터센터",
        en: "Data Centers",
        shape: "square",
        color: OBSERVE_NETWORK_COLOR,
        keys: ["showAiDataCenters"],
        staticKinds: ["ai-data-center"],
      },
      {
        id: "ixp",
        ko: "인터넷 교환소 (IXP)",
        en: "Internet Exchanges",
        shape: "diamond",
        color: OBSERVE_NETWORK_COLOR,
        keys: ["showInternetExchanges"],
        staticKinds: ["internet-exchange"],
      },
    ],
  },
  {
    id: "energy",
    ko: "에너지",
    en: "ENERGY",
    accent: OBSERVE_ENERGY_COLOR,
    items: [
      {
        id: "pipelines",
        ko: "파이프라인",
        en: "Pipelines",
        shape: "line",
        color: OBSERVE_ENERGY_COLOR,
        keys: ["showOilPipelines", "showGasPipelines", "showSubseaPipelines"],
        countKeys: ["oilPipelines", "gasPipelines", "subseaPipelines"],
      },
      {
        id: "power-grid",
        ko: "전력망 (발전소)",
        en: "Power Grid",
        shape: "line",
        color: OBSERVE_ENERGY_COLOR,
        keys: OBSERVE_POWER_GRID_KEYS,
        staticKinds: [
          "gem-coal-plant",
          "gem-oil-gas-plant",
          "gem-nuclear",
          "gem-solar",
          "gem-wind",
          "gem-hydro",
          "gem-geothermal",
          "gem-bioenergy",
        ],
      },
      {
        id: "oil-gas",
        ko: "정유·가스 시설",
        en: "Oil & Gas Facilities",
        shape: "dot",
        color: OBSERVE_ENERGY_COLOR,
        keys: ["showOilRefineries"],
        staticKinds: ["oil-refinery"],
      },
      {
        id: "lng-terminals",
        ko: "LNG 터미널",
        en: "LNG Terminals",
        shape: "triangle",
        color: OBSERVE_ENERGY_COLOR,
        keys: ["showLngTerminals"],
        staticKinds: ["lng-terminal"],
      },
    ],
  },
];

export const OBSERVE_LEGEND_ITEMS: readonly ObserveLegendItem[] = OBSERVE_LEGEND_GROUPS.flatMap(
  (group) => group.items,
);

function prefValue(prefs: Partial<LayerPrefs>, key: keyof LayerPrefs): unknown {
  return (prefs as Record<string, unknown>)[key as string];
}

/** 항목이 켜져 있나 — 묶인 키가 전부 true 일 때만 켜짐 */
export function observeItemOn(prefs: Partial<LayerPrefs>, item: ObserveLegendItem): boolean {
  return item.keys.length > 0 && item.keys.every((key) => prefValue(prefs, key) === true);
}

/** 항목 토글 — 지금 상태의 반대로 묶인 키를 전부 맞춘다 */
export function observeItemToggleUpdates(
  prefs: Partial<LayerPrefs>,
  item: ObserveLegendItem,
): Array<[keyof LayerPrefs, boolean]> {
  const next = !observeItemOn(prefs, item);
  return item.keys.map((key) => [key, next] as [keyof LayerPrefs, boolean]);
}

/** 그룹별 켜짐/전체 */
export function observeGroupCount(
  prefs: Partial<LayerPrefs>,
  group: ObserveLegendGroup,
): { on: number; total: number } {
  let on = 0;
  for (const item of group.items) if (observeItemOn(prefs, item)) on += 1;
  return { on, total: group.items.length };
}

/** 전체 켜짐/전체 — 접힌 알약의 `범례 N/M` */
export function observeOverallCount(prefs: Partial<LayerPrefs>): { on: number; total: number } {
  let on = 0;
  for (const item of OBSERVE_LEGEND_ITEMS) if (observeItemOn(prefs, item)) on += 1;
  return { on, total: OBSERVE_LEGEND_ITEMS.length };
}

/** 항목의 지금 불러온 실제 피처 수 — 실시간 카운트 키 + 정적 kind 합산. 없으면 null */
export function observeItemCount(
  item: ObserveLegendItem,
  counts: Partial<Record<string, number>> | undefined,
): number | null {
  if (!counts) return null;
  let seen = false;
  let sum = 0;
  for (const key of item.countKeys ?? []) {
    const value = counts[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      sum += value;
      seen = true;
    }
  }
  for (const kind of item.staticKinds ?? []) {
    const value = counts[`kind:${kind}`];
    if (typeof value === "number" && Number.isFinite(value)) {
      sum += value;
      seen = true;
    }
  }
  return seen ? sum : null;
}

/** 관측창 프리셋이 켜는 11개 항목 키가 모두 그대로 들어 있나 — 테스트·문서용 */
export function observeLegendKeys(): Array<keyof LayerPrefs> {
  return OBSERVE_LEGEND_ITEMS.flatMap((item) => [...item.keys]);
}

/**
 * 관측창 범례의 「야경」 토글 — 배경 조명 하나.
 * 11개 핵심 항목과 따로 세고(「범례 N/11」에 들어가지 않는다), 기본값은 OFF다.
 * 야경 불빛 위에 인프라 선·점이 묻히지 않게 기본 OFF를 지키고, 원할 때만 한 번에 켜고 끈다
 * (2026-12-27 필성 님 지시: 「11개 레이어 관측 우측에 거기 야경 토글도 추가」).
 */
export const OBSERVE_NIGHT_TOGGLE = {
  id: "night-side",
  ko: "야경",
  en: "Night lights",
  key: "showNightSide",
  shape: "fill",
  color: "#8ea7c9",
} as const satisfies {
  id: string;
  ko: string;
  en: string;
  key: keyof LayerPrefs;
  shape: OsintSwatchShape;
  color: string;
};

/** 야경 토글이 켜져 있나 — `prefs.showNightSide` (기본 OFF) */
export function observeNightOn(prefs: Partial<LayerPrefs>): boolean {
  return prefValue(prefs, OBSERVE_NIGHT_TOGGLE.key) === true;
}
