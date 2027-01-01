/**
 * 「켜진 선·불빛 한눈에」 시각 범례(Visual Key).
 *
 * 3 전황(tactical) · 4 인프라(observe)에서 **지금 실제로 켜져 있는** 선·점·면만 골라
 * 지도에 그려지는 모양·색(스와치) + 짧은 한국어 이름 + 1줄 의미 + 지금 불러온 건수로 정리한다.
 *
 *  · 색·모양은 토글 범례(`observeLegend.ts` · `tacticalLegend.ts`)와 지도 레이어가 실제로 쓰는 값을
 *    그대로 가져온다 — 여기서 새 색·새 의미를 지어내지 않는다.
 *  · 발광선(4 인프라 이중 발광선, 2027-01-01)의 번짐 색은 `mapGlobeLayers.ts`의
 *    `INFRA_GLOW_COLOR_EXPR`(케이블·회랑 크림슨 `#e5484d` / 파이프라인 웜 화이트 `#f4e3c8`)와 같다.
 *  · 숫자는 `useOsintLegendCounts`가 실제로 불러온 피처 수만 쓴다(모르면 null → 표시하지 않음).
 *  · 순수 계산만 둔다(React·DOM·네트워크 없음) — 테스트·컴포넌트가 같은 표를 읽는다.
 */

import type { LayerPrefs } from "@/lib/layerPrefs";
import type { OsintSwatchShape } from "@/lib/osintVisualHierarchy";
import {
  OBSERVE_LEGEND_GROUPS,
  OBSERVE_NIGHT_TOGGLE,
  observeItemCount,
  observeItemOn,
  observeNightOn,
  type ObserveLegendItem,
} from "@/lib/observeLegend";
import {
  TACTICAL_LEGEND_GROUPS,
  tacticalItemCount,
  tacticalItemOn,
  type TacticalLegendItem,
} from "@/lib/tacticalLegend";

export type GlobeVisualKeyMode = "tactical" | "observe";
/** 선(Line) · 불빛·점(Point) · 면(Area) — 지도에 실제로 그려지는 모양 갈래 */
export type GlobeVisualKeyCategory = "line" | "point" | "area";
export type GlobeVisualKeyCounts = Partial<Record<string, number>> | undefined;

export type GlobeVisualKeyEntry = {
  id: string;
  ko: string;
  en: string;
  category: GlobeVisualKeyCategory;
  shape: OsintSwatchShape;
  color: string;
  /** 발광선 아래 번짐 색 — 없으면 undefined(단색 선·점) */
  glow?: string;
  meaningKo: string;
  meaningEn: string;
  /** 지금 불러온 실제 피처 수 — 모르면 null */
  count: number | null;
};

export type GlobeVisualKeyGroupId = GlobeVisualKeyCategory;

export type GlobeVisualKeyGroup = {
  id: GlobeVisualKeyGroupId;
  ko: string;
  en: string;
  entries: GlobeVisualKeyEntry[];
};

export type GlobeVisualKey = {
  mode: GlobeVisualKeyMode;
  groups: GlobeVisualKeyGroup[];
  /** 켜져 있는 항목 수 — 접힌 칩의 「켜진 표시 N개」 */
  activeCount: number;
  /** 갈래별 개수 */
  counts: Record<GlobeVisualKeyCategory, number>;
  /** 한 줄 요약 — 예: 「선 5 · 불빛 4 · 면 1」 */
  summaryKo: string;
  summaryEn: string;
};

/** 4 인프라 이중 발광선 색 — `mapGlobeLayers.ts` INFRA_GLOW_COLOR_EXPR 와 같은 값 */
export const VISUAL_KEY_CABLE_CORE = "#38d6ff";
export const VISUAL_KEY_CABLE_GLOW = "#e5484d";
export const VISUAL_KEY_PIPELINE_CORE = "#e3b34c";
export const VISUAL_KEY_PIPELINE_GLOW = "#f4e3c8";
/** 상업 해상 항로 — shippingLaneStyle.ts SHIPPING_LANE_BLUE */
export const VISUAL_KEY_SHIPPING_LANE = "#2fc4ff";
/** 진영 면 — alliedBlocCountryPolygons.ts BLOC_FILL · swingBlocCountryPolygons.ts SWING_BLOC_FILL */
export const VISUAL_KEY_FACTION_WEST = "#3b82f6";
export const VISUAL_KEY_FACTION_CRINK = "#dc2626";
export const VISUAL_KEY_SWING_BLOC = "#f59e0b";

type ObserveCopy = {
  category: GlobeVisualKeyCategory;
  ko?: string;
  meaningKo: string;
  meaningEn: string;
  shape?: OsintSwatchShape;
  color?: string;
  glow?: string;
};

/**
 * 관측(4 인프라) 항목별 한 줄 의미·갈래.
 * 색·모양은 기본적으로 토글 범례(`observeLegend.ts`) 값을 그대로 쓰고, 실제 지도와 다른 곳만 덮어쓴다.
 */
const OBSERVE_VISUAL_COPY: Record<string, ObserveCopy> = {
  firms: {
    category: "point",
    meaningKo: "위성 열점 — 산불·공장 포함, 폭격 단정 아님",
    meaningEn: "Satellite heat — wildfires and factories included; not proof of a strike",
  },
  "military-air": {
    category: "point",
    meaningKo: "군용기 항적 — 지금 보이는 위치",
    meaningEn: "Military aircraft tracks — current positions",
  },
  "gps-jamming": {
    category: "point",
    meaningKo: "GPS 교란 — 항공기 신호 저하가 몰린 구역",
    meaningEn: "GPS interference — clusters of degraded aircraft signals",
  },
  cables: {
    category: "line",
    meaningKo: "해저케이블 — 대륙을 잇는 통신선, 크림슨 번짐",
    meaningEn: "Subsea cables — intercontinental links with a crimson glow",
    color: VISUAL_KEY_CABLE_CORE,
    glow: VISUAL_KEY_CABLE_GLOW,
  },
  shipping: {
    category: "line",
    meaningKo: "해상 항로 — 상선 통행이 몰리는 바닷길",
    meaningEn: "Shipping corridors — where commercial traffic concentrates",
    color: VISUAL_KEY_SHIPPING_LANE,
  },
  "data-centers": {
    category: "point",
    meaningKo: "AI 데이터센터 — 대형 연산 시설",
    meaningEn: "AI data centers — large-scale compute sites",
  },
  ixp: {
    category: "point",
    meaningKo: "인터넷 교환소 — 네트워크가 서로 맞물리는 거점",
    meaningEn: "Internet exchanges — where networks interconnect",
  },
  pipelines: {
    category: "line",
    meaningKo: "파이프라인 — 송유·가스·해저 배관, 웜 화이트 번짐",
    meaningEn: "Pipelines — oil, gas and subsea lines with a warm-white glow",
    color: VISUAL_KEY_PIPELINE_CORE,
    glow: VISUAL_KEY_PIPELINE_GLOW,
  },
  "power-grid": {
    category: "point",
    shape: "dot",
    meaningKo: "발전소 — 석탄·가스·원자력·태양광·풍력 등 발전 시설",
    meaningEn: "Power plants — coal, gas, nuclear, solar, wind and more",
  },
  "oil-gas": {
    category: "point",
    meaningKo: "정유·가스 시설 — 원유 정제·가스 처리 시설",
    meaningEn: "Oil and gas facilities — refineries and processing plants",
  },
  "lng-terminals": {
    category: "point",
    meaningKo: "LNG 터미널 — 액화천연가스 수출·수입 거점",
    meaningEn: "LNG terminals — liquefied natural gas export and import hubs",
  },
};

type TacticalCopy = {
  category: GlobeVisualKeyCategory;
  meaningKo: string;
  meaningEn: string;
  /** 토글 없는 파생 항목이 켜져 있는지 — 없으면 건수 > 0 일 때만 */
  on?: (prefs: Partial<LayerPrefs>) => boolean;
};

const TACTICAL_VISUAL_COPY: Record<string, TacticalCopy> = {
  "war-events": {
    category: "point",
    meaningKo: "전장 이벤트 — 공습·포격·드론 피격·교전",
    meaningEn: "Battle events — airstrikes, shelling, drone strikes, clashes",
  },
  "europe-drone": {
    category: "point",
    meaningKo: "유럽 드론 피격·영공 침범",
    meaningEn: "Europe drone strikes and airspace incursions",
  },
  "russia-strikes": {
    category: "point",
    meaningKo: "우크라→러 본토 타격 — 보도·미확인",
    meaningEn: "Ukraine strikes on Russia — reported, unverified",
  },
  ukmto: {
    category: "point",
    meaningKo: "UKMTO 해상 경보 — 상선 피습·나포",
    meaningEn: "UKMTO maritime alerts — merchant vessel attacks and boardings",
  },
  "launch-hazards": {
    category: "area",
    meaningKo: "미사일·발사체 낙하 위험구역",
    meaningEn: "Missile and launch impact hazard zones",
  },
  "tzeva-adom": {
    category: "point",
    meaningKo: "이스라엘 공습 경보 — 활성 경보",
    meaningEn: "Israel air-raid alerts — active only",
  },
  neptun: {
    category: "line",
    meaningKo: "우크라 공중위협 — 드론·미사일 궤적",
    meaningEn: "Ukraine air threats — drone and missile tracks",
  },
  "ukraine-control": {
    category: "line",
    meaningKo: "우크라이나 전선 — 통제·점령 경계",
    meaningEn: "Ukraine front line — control and occupied boundaries",
  },
  "war-zones": {
    category: "area",
    meaningKo: "전쟁·교전 구역 — 활성 전투·폭격 등급",
    meaningEn: "War and combat zones — active combat or bombardment grade",
  },
  "conflict-zones": {
    category: "area",
    meaningKo: "추정 교전 구역 — 뉴스 밀도 참고용",
    meaningEn: "Estimated clash zones — news-density reference only",
  },
  "military-exercises": {
    category: "area",
    meaningKo: "군사훈련 구역",
    meaningEn: "Military exercise zones",
  },
  "military-warning-zones": {
    category: "area",
    meaningKo: "실사격·통제구역",
    meaningEn: "Live-fire and warning zones",
  },
  "yemen-events": {
    category: "point",
    meaningKo: "예멘–사우디·홍해 전장 이벤트",
    meaningEn: "Yemen–Saudi / Red Sea battle events",
  },
  "yemen-control": {
    category: "line",
    meaningKo: "후티 통제면(LiveUA)",
    meaningEn: "Houthi control areas (LiveUA)",
    on: (prefs) => prefs.showUkraineControl === true,
  },
  "yemen-ukmto": {
    category: "point",
    meaningKo: "홍해·아덴만 UKMTO 해상 경보",
    meaningEn: "Red Sea / Gulf of Aden UKMTO alerts",
    on: (prefs) => prefs.showUkmtoIncidents === true,
  },
  firms: {
    category: "point",
    meaningKo: "위성 열감지 — 산불·공장 포함, 폭격 단정 아님",
    meaningEn: "Satellite thermal — wildfires and factories included; not proof of a strike",
  },
  crosscheck: {
    category: "point",
    meaningKo: "교차확인 — 열점과 보도가 25km·24h 안에 겹친 곳",
    meaningEn: "Cross-check — heat and report overlap within 25 km · 24 h",
  },
};

const CATEGORY_ORDER: readonly GlobeVisualKeyCategory[] = ["line", "point", "area"];
const CATEGORY_LABEL: Record<GlobeVisualKeyCategory, { ko: string; en: string }> = {
  line: { ko: "선", en: "Lines" },
  point: { ko: "불빛·점", en: "Points & glows" },
  area: { ko: "면", en: "Areas" },
};

function observeEntry(item: ObserveLegendItem, prefs: Partial<LayerPrefs>, counts: GlobeVisualKeyCounts): GlobeVisualKeyEntry | null {
  if (!observeItemOn(prefs, item)) return null;
  const copy = OBSERVE_VISUAL_COPY[item.id];
  if (!copy) return null;
  return {
    id: item.id,
    ko: copy.ko ?? item.ko,
    en: item.en,
    category: copy.category,
    shape: copy.shape ?? item.shape,
    color: copy.color ?? item.color,
    glow: copy.glow,
    meaningKo: copy.meaningKo,
    meaningEn: copy.meaningEn,
    count: observeItemCount(item, counts),
  };
}

function tacticalEntry(item: TacticalLegendItem, prefs: Partial<LayerPrefs>, counts: GlobeVisualKeyCounts): GlobeVisualKeyEntry | null {
  const copy = TACTICAL_VISUAL_COPY[item.id];
  if (!copy) return null;
  const state = tacticalItemOn(prefs, item);
  const count = tacticalItemCount(item, counts);
  const on = state === null ? (copy.on ? copy.on(prefs) : count != null && count > 0) : state;
  if (!on) return null;
  return {
    id: item.id,
    ko: item.ko,
    en: item.en,
    category: copy.category,
    shape: item.shape,
    color: item.color,
    meaningKo: copy.meaningKo,
    meaningEn: copy.meaningEn,
    count,
  };
}

function factionEntries(prefs: Partial<LayerPrefs>): GlobeVisualKeyEntry[] {
  if (prefs.showFactionColors !== true) return [];
  const mode = prefs.factionMode === "swing" ? "swing" : "west";
  if (mode === "swing") {
    return [
      {
        id: "faction-swing",
        ko: "스윙·브릭스 음영",
        en: "Swing & BRICS shading",
        category: "area",
        shape: "fill",
        color: VISUAL_KEY_SWING_BLOC,
        meaningKo: "어느 진영에도 안 묶이고 실리를 챙기는 국가 면",
        meaningEn: "Countries hedging between blocs",
        count: null,
      },
    ];
  }
  const entries: GlobeVisualKeyEntry[] = [];
  if (prefs.showAlliedBlocs === true) {
    entries.push({
      id: "faction-west",
      ko: "서방 동맹 음영",
      en: "Western alliance shading",
      category: "area",
      shape: "fill",
      color: VISUAL_KEY_FACTION_WEST,
      meaningKo: "NATO·AUKUS·QUAD·미 양자조약 국가 면(파랑·틸·보라)",
      meaningEn: "NATO, AUKUS, QUAD and US treaty countries (blue, teal, purple)",
      count: null,
    });
  }
  return entries;
}

function groupEntries(mode: GlobeVisualKeyMode, entries: GlobeVisualKeyEntry[]): GlobeVisualKeyGroup[] {
  const groups: GlobeVisualKeyGroup[] = [];
  for (const id of CATEGORY_ORDER) {
    const inGroup = entries.filter((entry) => entry.category === id);
    if (inGroup.length === 0) continue;
    groups.push({ id, ko: CATEGORY_LABEL[id].ko, en: CATEGORY_LABEL[id].en, entries: inGroup });
  }
  void mode;
  return groups;
}

/**
 * 지금 켜져 있는 선·불빛·면만 골라 갈래별로 묶는다.
 * 꺼진 항목은 아예 넣지 않는다 — 「켜진 것만 한눈에」가 이 표의 목적이다.
 */
export function buildGlobeVisualKey(
  mode: GlobeVisualKeyMode,
  prefs: Partial<LayerPrefs>,
  counts?: GlobeVisualKeyCounts,
): GlobeVisualKey {
  const entries: GlobeVisualKeyEntry[] = [];
  if (mode === "observe") {
    for (const group of OBSERVE_LEGEND_GROUPS) {
      for (const item of group.items) {
        const entry = observeEntry(item, prefs, counts);
        if (entry) entries.push(entry);
      }
    }
    if (observeNightOn(prefs)) {
      entries.push({
        id: OBSERVE_NIGHT_TOGGLE.id,
        ko: "야경",
        en: OBSERVE_NIGHT_TOGGLE.en,
        category: "point",
        shape: "fill",
        color: OBSERVE_NIGHT_TOGGLE.color,
        meaningKo: "도시 불빛 — ISS 야간 위성 사진",
        meaningEn: "City lights from the ISS night imagery",
        count: null,
      });
    }
  } else {
    for (const group of TACTICAL_LEGEND_GROUPS) {
      for (const item of group.items) {
        const entry = tacticalEntry(item, prefs, counts);
        if (entry) entries.push(entry);
      }
    }
    entries.push(...factionEntries(prefs));
  }

  const grouped = groupEntries(mode, entries);
  const countsByCategory: Record<GlobeVisualKeyCategory, number> = { line: 0, point: 0, area: 0 };
  for (const entry of entries) countsByCategory[entry.category] += 1;
  const partsKo = CATEGORY_ORDER.filter((id) => countsByCategory[id] > 0).map(
    (id) => `${CATEGORY_LABEL[id].ko} ${countsByCategory[id]}`,
  );
  const partsEn = CATEGORY_ORDER.filter((id) => countsByCategory[id] > 0).map(
    (id) => `${CATEGORY_LABEL[id].en} ${countsByCategory[id]}`,
  );

  return {
    mode,
    groups: grouped,
    activeCount: entries.length,
    counts: countsByCategory,
    summaryKo: partsKo.join(" · "),
    summaryEn: partsEn.join(" · "),
  };
}

/** 접힌 칩에 쓰는 사람 말 라벨 — 「켜진 표시 12개」 */
export function visualKeyChipLabel(key: GlobeVisualKey, en: boolean): string {
  if (en) return `Shown ${key.activeCount}`;
  return `켜진 표시 ${key.activeCount}개`;
}
