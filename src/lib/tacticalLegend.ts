/**
 * 전술창(2키) 우측 토글 범례 — 「전쟁의 양상」.
 *
 * 2026-12-27 필성 지시:
 *  · 「전술창에서는 UKMTO나 드론 폭격이나 폭격 공격 전선진격 등 — 전쟁의 양상을 볼 수 있는」
 *  · 「좌우지간 자연스럽게 · 로이터 그래픽스/제인스 디펜스 스타일」
 *  · 「드론 피격 / 공습·포격 / 교전 / UKMTO 해상 경보 / 전쟁·교전 구역」
 *  · 「전술창에서는 러우전 실황 예멘-사우디 실황도 같이 보여야함」(2026-12-27)
 *    → 「우크라→러시아 본토 타격 (보도·미확인)」 항목과 「예멘–사우디 · 홍해」 그룹(전장 이벤트 ·
 *      후티 통제면(LiveUA) · 홍해 UKMTO 경보)을 더했다.
 *
 * 관측창의 11개 범례(`observeLegend.ts`)와 별개로, 전술창에서만 선다.
 * 각 항목은 실제 `LayerPrefs` 키에 연결되고(파생 항목 「교차확인」은 토글 없이 표시만),
 * 숫자는 지금 불러온 실제 피처 수(OsintLegendCounts)만 쓴다 — 지어낸 0 없음.
 *
 * 순수 계산만 둔다(React·DOM·네트워크 없음).
 */

import type { LayerPrefs } from "@/lib/layerPrefs";
import type { OsintSwatchShape } from "@/lib/osintVisualHierarchy";

export type TacticalLegendGroupId = "strike" | "front" | "thermal" | "yemen";

export type TacticalLegendItem = {
  id: string;
  ko: string;
  en: string;
  shape: OsintSwatchShape;
  color: string;
  /** 토글하는 LayerPrefs 키 — 전부 true 일 때 켜짐. 비면 토글 없는 파생 범례(교차확인) */
  keys: readonly (keyof LayerPrefs)[];
  /** 실시간 건수 키(OsintLegendCounts) */
  countKey?: string;
  /** 한 줄 설명(툴팁/보조 문구) */
  noteKo?: string;
  noteEn?: string;
};

export type TacticalLegendGroup = {
  id: TacticalLegendGroupId;
  ko: string;
  en: string;
  accent: string;
  items: readonly TacticalLegendItem[];
};

/** 전술창 3계열 색 — 딥 크림슨(타격·교전) / 진빨강(전선·구역) / 옅은 앰버(위성 열감지) */
export const TACTICAL_STRIKE_COLOR = "#a41623";
export const TACTICAL_FRONT_COLOR = "#c62828";
export const TACTICAL_THERMAL_COLOR = "#e0a458";
export const TACTICAL_CROSSCHECK_COLOR = "#ead9a8";

export const TACTICAL_LEGEND_GROUPS: readonly TacticalLegendGroup[] = [
  {
    id: "strike",
    ko: "타격 · 교전",
    en: "STRIKES",
    accent: TACTICAL_STRIKE_COLOR,
    items: [
      {
        id: "war-events",
        ko: "전장 이벤트 — 공습·포격 · 드론 피격 · 교전",
        en: "Battle events — airstrike/shelling · drone strike · clash",
        shape: "diamond",
        color: TACTICAL_STRIKE_COLOR,
        keys: ["showConflictEvents"],
        countKey: "conflictEvents",
        noteKo: "실제 사건 유형이 분류된 보도·신호만(공습·미사일·드론·교전·폭발·월선)",
        noteEn: "Only reports classified by actual event type (airstrike, missile, drone, clash, explosion, incursion)",
      },
      {
        id: "europe-drone",
        ko: "유럽 드론 피격 · 영공 침범",
        en: "Europe drone strikes / airspace incursions",
        shape: "diamond",
        color: "#8f1421",
        keys: ["showEuropeDroneIncidents"],
        countKey: "europeDrone",
        noteKo: "GDELT 속보 매칭 + 큐레이션 앵커(출처 불명 사건은 미확인 표기)",
        noteEn: "GDELT headline matches + curated anchors (unattributed cases marked unconfirmed)",
      },
      {
        id: "russia-strikes",
        ko: "우크라→러시아 본토 타격 (보도·미확인)",
        en: "Ukraine strikes on Russia (reported · unverified)",
        shape: "diamond",
        color: "#7f1d1d",
        keys: ["showUkraineStrikesOnRussia"],
        countKey: "russiaStrikes",
        noteKo:
          "최신 GDELT 속보(24h)에 러시아 표적 지명이 있을 때만 점등 · 없으면 자주 피격지 앵커만(「앵커만 (라이브 없음)」) · 궤적·탄착 미확정",
        noteEn:
          "Lights only on fresh GDELT reports (24 h) naming a Russian target; otherwise anchor-only hotspots (marked 'anchor only, no live') · trajectory and impact unconfirmed",
      },
      {
        id: "ukmto",
        ko: "UKMTO 해상 경보",
        en: "UKMTO maritime alerts",
        shape: "triangle",
        color: "#3cc9c0",
        keys: ["showUkmtoIncidents"],
        countKey: "ukmto",
        noteKo: "상선 피습·나포·의심활동 경보 (UKMTO / Royal Navy)",
        noteEn: "Merchant vessel attack / boarding / suspicious activity (UKMTO / Royal Navy)",
      },
      {
        id: "launch-hazards",
        ko: "미사일 · 발사체 낙하 위험구역",
        en: "Missile / launch impact hazard zones",
        shape: "hatch",
        color: "#c0392b",
        keys: ["showLaunchHazards"],
        countKey: "launchHazards",
        noteKo: "NAVAREA·NOTAM에 발사체·탄도미사일 문구가 있는 경보만",
        noteEn: "Only NAVAREA / NOTAM warnings that cite missile or launch-vehicle wording",
      },
      {
        id: "tzeva-adom",
        ko: "이스라엘 공습 경보",
        en: "Israel air-raid alerts",
        shape: "dot",
        color: "#e0483a",
        keys: ["showTzevaAdom"],
        countKey: "tzevaAdom",
        noteKo: "Pikud HaOref 실시간 경보 (활성 경보만)",
        noteEn: "Pikud HaOref live alerts (active only)",
      },
      {
        id: "neptun",
        ko: "우크라이나 공중위협 (드론·미사일)",
        en: "Ukraine air threats (drones, missiles)",
        shape: "arc",
        color: "#38bdf8",
        keys: ["showNeptun"],
        countKey: "neptun",
        noteKo: "NEPTUN 실시간 궤적·공습경보",
        noteEn: "NEPTUN live tracks and air-raid alerts",
      },
    ],
  },
  {
    id: "front",
    ko: "전선 · 구역",
    en: "FRONTLINES",
    accent: TACTICAL_FRONT_COLOR,
    items: [
      {
        id: "ukraine-control",
        ko: "우크라이나 전선 (통제·점령)",
        en: "Ukraine front line (control · occupied)",
        shape: "line",
        color: "#e53935",
        keys: ["showUkraineControl"],
        noteKo: "VIINA 거주지 단위 통제 데이터 — 얇은 경계선",
        noteEn: "VIINA settlement-level control data — thin boundary lines",
      },
      {
        id: "war-zones",
        ko: "전쟁·교전 구역",
        en: "War / combat zones",
        shape: "hatch",
        color: "#d32f2f",
        keys: ["showWarZones"],
        countKey: "warZones",
        noteKo: "Natural Earth 분쟁 중 활성 전투·폭격 등급 구역 (전 세계)",
        noteEn: "Natural Earth disputes graded active combat / bombardment (worldwide)",
      },
      {
        id: "conflict-zones",
        ko: "교전 구역 (전투 뉴스 밀집)",
        en: "Clash zones (combat-news density)",
        shape: "hatch",
        color: "#ef6c00",
        keys: ["showConflictZones"],
        countKey: "conflictZones",
        noteKo: "분쟁 구역 + GDELT 전투 뉴스 밀도 휴리스틱",
        noteEn: "Disputes + GDELT war-news density heuristic",
      },
      {
        id: "military-exercises",
        ko: "군사훈련 구역",
        en: "Military exercise zones",
        shape: "hatch",
        color: "#2dd4bf",
        keys: ["showMilitaryExercises"],
        countKey: "militaryExercises",
      },
      {
        id: "military-warning-zones",
        ko: "실사격 · 통제구역",
        en: "Live-fire / warning zones",
        shape: "hatch",
        color: "#f59e0b",
        keys: ["showMilitaryWarningZones"],
        countKey: "militaryWarningZones",
      },
    ],
  },
  {
    id: "yemen",
    ko: "예멘–사우디 · 홍해",
    en: "YEMEN–SAUDI · RED SEA",
    accent: TACTICAL_STRIKE_COLOR,
    items: [
      {
        id: "yemen-events",
        ko: "예멘–사우디 · 홍해 전장 이벤트",
        en: "Yemen–Saudi / Red Sea battle events",
        shape: "diamond",
        color: TACTICAL_STRIKE_COLOR,
        keys: ["showConflictEvents", "showConflictTheaterYemen"],
        countKey: "yemenEvents",
        noteKo:
          "예멘·사우디·홍해·바브엘만데브 지명이 붙은 통합 전장 보도 클러스터 (GDELT·RSS·NewFeeds — 교차확인 수는 클러스터마다)",
        noteEn:
          "Clustered battle reports geolocated to Yemen, Saudi Arabia, the Red Sea or Bab el-Mandeb (GDELT · RSS · NewFeeds)",
      },
      {
        id: "yemen-control",
        ko: "후티 통제면 (LiveUA)",
        en: "Houthi control areas (LiveUA)",
        shape: "line",
        color: TACTICAL_FRONT_COLOR,
        keys: [],
        noteKo:
          "LiveUA 통제면 — 「우크라이나 전선 (통제·점령)」 스위치와 함께 켜지고, 그 면이 없으면 그리지 않는다(가짜 면 없음)",
        noteEn:
          "LiveUA control polygons — on with the Ukraine front switch; nothing is drawn when the region holds no polygons (no invented areas)",
      },
      {
        id: "yemen-ukmto",
        ko: "홍해 · 아덴만 해상 경보 (UKMTO)",
        en: "Red Sea / Gulf of Aden maritime alerts (UKMTO)",
        shape: "triangle",
        color: "#3cc9c0",
        keys: [],
        countKey: "yemenUkmto",
        noteKo: "홍해·아덴만·바브엘만데브 상자(10–30°N, 32–52°E)안의 UKMTO 상선 피습·나포 경보만 따로 센 수",
        noteEn: "UKMTO merchant-vessel alerts falling inside the Red Sea / Gulf of Aden box (10–30°N, 32–52°E)",
      },
    ],
  },
  {
    id: "thermal",
    ko: "위성 열감지",
    en: "SATELLITE HEAT",
    accent: TACTICAL_THERMAL_COLOR,
    items: [
      {
        id: "firms",
        ko: "위성 열감지 (산불·공장 포함, 폭격 단정 불가)",
        en: "Satellite thermal (wildfires/factories included; not proof of a strike)",
        shape: "glow",
        color: TACTICAL_THERMAL_COLOR,
        keys: ["showFirmsFires"],
        countKey: "firms",
        noteKo: "NASA FIRMS VIIRS 열점 — 옅은 앰버 안개 점",
        noteEn: "NASA FIRMS VIIRS heat detections — pale amber haze dots",
      },
      {
        id: "crosscheck",
        ko: "교차확인 (위성 열감지 + 보도 일치)",
        en: "Cross-check (satellite heat + report match)",
        shape: "ring",
        color: TACTICAL_CROSSCHECK_COLOR,
        keys: [],
        countKey: "firmsCrossCheck",
        noteKo: "실제로 25km · 24시간 안에 겹치는 지점에만 얇은 금색 링 하나",
        noteEn: "A single thin gold ring only where heat and a report actually overlap within 25 km · 24 h",
      },
    ],
  },
];

export const TACTICAL_LEGEND_ITEMS: readonly TacticalLegendItem[] = TACTICAL_LEGEND_GROUPS.flatMap(
  (group) => group.items,
);

/** 토글이 있는 항목만 — 접힌 칩의 `N/M` */
export const TACTICAL_TOGGLE_ITEMS: readonly TacticalLegendItem[] = TACTICAL_LEGEND_ITEMS.filter(
  (item) => item.keys.length > 0,
);

function prefValue(prefs: Partial<LayerPrefs>, key: keyof LayerPrefs): unknown {
  return (prefs as Record<string, unknown>)[key as string];
}

/** 항목이 켜져 있나 — 묶인 키가 전부 true 일 때만 켜짐. 파생 항목(keys 없음)은 항상 null */
export function tacticalItemOn(prefs: Partial<LayerPrefs>, item: TacticalLegendItem): boolean | null {
  if (item.keys.length === 0) return null;
  return item.keys.every((key) => prefValue(prefs, key) === true);
}

/** 항목 토글 — 지금 상태의 반대로 묶인 키를 전부 맞춘다 */
export function tacticalItemToggleUpdates(
  prefs: Partial<LayerPrefs>,
  item: TacticalLegendItem,
): Array<[keyof LayerPrefs, boolean]> {
  if (item.keys.length === 0) return [];
  const next = !(tacticalItemOn(prefs, item) === true);
  return item.keys.map((key) => [key, next] as [keyof LayerPrefs, boolean]);
}

/** 그룹별 켜짐/전체 — 토글 항목만 센다 */
export function tacticalGroupCount(
  prefs: Partial<LayerPrefs>,
  group: TacticalLegendGroup,
): { on: number; total: number } {
  const toggleable = group.items.filter((item) => item.keys.length > 0);
  let on = 0;
  for (const item of toggleable) if (tacticalItemOn(prefs, item) === true) on += 1;
  return { on, total: toggleable.length };
}

export function tacticalOverallCount(prefs: Partial<LayerPrefs>): { on: number; total: number } {
  let on = 0;
  for (const item of TACTICAL_TOGGLE_ITEMS) if (tacticalItemOn(prefs, item) === true) on += 1;
  return { on, total: TACTICAL_TOGGLE_ITEMS.length };
}

/** 항목의 지금 불러온 실제 피처 수 — 없으면 null */
export function tacticalItemCount(
  item: TacticalLegendItem,
  counts: Partial<Record<string, number>> | undefined,
): number | null {
  if (!item.countKey || !counts) return null;
  const value = counts[item.countKey];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 전술 범례가 쓰는 LayerPrefs 키 전부 — 회귀 테스트·문서용 */
export function tacticalLegendKeys(): Array<keyof LayerPrefs> {
  return TACTICAL_LEGEND_ITEMS.flatMap((item) => [...item.keys]);
}
