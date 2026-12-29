import { eventRecencyMs, type ScoredEvent } from "@/data/eventTiers";
import type { EventTier } from "@/data/geoTypes";
import { getGlobeLod, type GlobeLodTier } from "@/lib/globeLod";
import { getZoomOutScale } from "@/lib/zoomScale";
import { isCenterInView, VIEWPORT_RADIUS_BY_TIER } from "@/lib/viewportCull";
import { gdeltImportanceRankWeight } from "@/lib/gdeltImportance";
import {
  isInOceanGeopoliticsTheater,
  isOceanGeopoliticsTag,
} from "@/lib/oceanGeopoliticsTheaters";

type ViewState = { lat: number; lng: number; altitude: number };

type MapTagTier = Extract<EventTier, "war" | "diplomatic" | "protest">;
type PinTier = Extract<EventTier, "alliance" | "protest">;

/** WebGL·라벨 부담을 줄이기 위한 줌 단계별 상한 — 화려한 전역 밀도를 위해 상향 */
const MAX_TAGS_BY_TIER: Record<GlobeLodTier, Record<MapTagTier, number>> = {
  global: { war: 14, diplomatic: 14, protest: 10 },
  continent: { war: 28, diplomatic: 28, protest: 22 },
  regional: { war: 40, diplomatic: 40, protest: 36 },
  near: { war: 50, diplomatic: 50, protest: 44 },
  village: { war: 64, diplomatic: 64, protest: 56 },
};

const MAX_PINS_BY_TIER: Record<GlobeLodTier, Record<PinTier, number>> = {
  global: { alliance: 10, protest: 0 },
  continent: { alliance: 28, protest: 0 },
  regional: { alliance: 48, protest: 0 },
  near: { alliance: 64, protest: 0 },
  village: { alliance: 80, protest: 0 },
};

/**
 * 일반 모드에서 한 번에 그릴 GDELT 위치 태그·핀의 총 상한.
 * 티어별 상한을 그대로 더하면 village에서 태그가 200개를 넘어 HTML 마커(/BN) 부담이 커진다.
 * Ultra-Lite(태그 50·핀 50 상한)보다는 넉넉하게 둬 두 모드의 체감 차이를 줄인다.
 */
export const GDELT_TAG_DISPLAY_CAP = 100;
export const GDELT_PIN_DISPLAY_CAP = 64;

const TAG_LABELS: Partial<Record<EventTier, { ko: string; en: string }>> = {
  war: { ko: "전투·충돌", en: "Combat / clash" },
  diplomatic: { ko: "외교 긴장", en: "Diplomatic tension" },
  alliance: { ko: "동맹·축 관계", en: "Alliance / axis ties" },
  protest: { ko: "시위", en: "Protest" },
};

/** 지도 위 GDELT 위치 태그 분류 문구 (긴장도 숫자 없음) */
export function gdeltLocationTagLabel(tier: EventTier, lang: "ko" | "en" = "ko"): string {
  const entry = TAG_LABELS[tier];
  if (!entry) return tier;
  return lang === "en" ? entry.en : entry.ko;
}

/** 태그 크기 — 긴장도 점수 대신 티어별 고정 */
export function gdeltLocationTagSize(tier: EventTier, altitude = 1): number {
  const base =
    tier === "war" ? 0.92 : tier === "diplomatic" ? 0.86 : tier === "protest" ? 0.84 : 0.82;
  return base * getZoomOutScale(altitude);
}

/** ISS/전역: 거친 헥사곤 근사 격자 · 근접: 세밀 격자 (작을수록 더 빽빽) */
function cellStepForLod(lod: GlobeLodTier) {
  if (lod === "global") return 1.8;
  if (lod === "continent") return 0.9;
  if (lod === "regional") return 0.5;
  return 0.32;
}

function cellKey(lat: number, lng: number, lod: GlobeLodTier) {
  const step = cellStepForLod(lod);
  return `${Math.round(lat / step)}:${Math.round(lng / step)}`;
}

function tagRank(event: ScoredEvent) {
  return (
    gdeltImportanceRankWeight(event.importanceGrade) +
    event.tensionScore * 1_000_000 +
    eventRecencyMs(event)
  );
}

function pickTierEvents(
  events: ScoredEvent[],
  tier: EventTier,
  view: ViewState,
  maxCount: number,
): ScoredEvent[] {
  if (maxCount <= 0) return [];

  const { tier: lod } = getGlobeLod(view.altitude);
  const radiusDeg = VIEWPORT_RADIUS_BY_TIER[lod];

  const pool = events
    .filter((event) => event.eventTier === tier)
    .filter((event) =>
      radiusDeg > 0
        ? isCenterInView({ lat: event.lat, lng: event.lng }, view, radiusDeg)
        : true,
    )
    .sort((a, b) => tagRank(b) - tagRank(a))
    .slice(0, maxCount * 4);

  const byCell = new Map<string, ScoredEvent>();
  for (const event of pool) {
    const key = cellKey(event.lat, event.lng, lod);
    const prev = byCell.get(key);
    if (!prev || tagRank(event) > tagRank(prev)) {
      byCell.set(key, event);
    }
  }

  return Array.from(byCell.values())
    .sort((a, b) => tagRank(b) - tagRank(a))
    .slice(0, maxCount);
}

/**
 * 대양 경쟁 이벤트를 외교 티어로 옮긴 사본. 부를 때마다 새 객체를 만들면
 * useStableArray가 같은 선택을 다른 목록으로 보고 하류 마커를 매번 다시 만든다 —
 * 원본 이벤트 객체당 한 번만 만들어 재사용한다(내용은 그대로다).
 */
const oceanDiplomaticCopies = new WeakMap<ScoredEvent, ScoredEvent>();
function asOceanDiplomaticEvent(event: ScoredEvent): ScoredEvent {
  const cached = oceanDiplomaticCopies.get(event);
  if (cached) return cached;
  const copy: ScoredEvent = { ...event, eventTier: "diplomatic" as const };
  oceanDiplomaticCopies.set(event, copy);
  return copy;
}

/**
 * GDELT 전투·외교·시위 이벤트를 지도 위치 태그(라벨)로 표시할 후보만 고릅니다.
 * - 뷰포트 밖 제외
 * - 격자 중복 제거 (한 칸에 최우선 이벤트 1개)
 * - LOD·티어별 개수 상한
 * - 대양(태평양·대서양·북극) 경쟁·외교는 showOceanCompetition 으로 별도 포함
 */
export function pickGdeltTensionTags(
  events: ScoredEvent[],
  options: {
    showWar: boolean;
    showDiplomatic: boolean;
    showProtest?: boolean;
    showOceanCompetition?: boolean;
    view: ViewState;
  },
): ScoredEvent[] {
  const { tier } = getGlobeLod(options.view.altitude);
  const limits = MAX_TAGS_BY_TIER[tier];
  const picked: ScoredEvent[] = [];

  if (options.showWar) {
    picked.push(...pickTierEvents(events, "war", options.view, limits.war));
  }
  if (options.showDiplomatic) {
    picked.push(...pickTierEvents(events, "diplomatic", options.view, limits.diplomatic));
  }
  if (options.showProtest) {
    picked.push(...pickTierEvents(events, "protest", options.view, limits.protest));
  }
  if (options.showOceanCompetition) {
    const oceanPool = events
      .filter(
        (e) =>
          isInOceanGeopoliticsTheater(e.lat, e.lng) ||
          isOceanGeopoliticsTag(e.title) ||
          isOceanGeopoliticsTag(e.id),
      )
      .map(asOceanDiplomaticEvent);
    const oceanCap = Math.max(10, Math.ceil(limits.diplomatic * 0.85));
    picked.push(...pickTierEvents(oceanPool, "diplomatic", options.view, oceanCap));
  }

  // id 기준 중복 제거
  const byId = new Map<string, ScoredEvent>();
  for (const ev of picked) {
    const prev = byId.get(ev.id);
    if (!prev || tagRank(ev) > tagRank(prev)) byId.set(ev.id, ev);
  }
  return Array.from(byId.values()).sort((a, b) => tagRank(b) - tagRank(a));
}

/** 동맹 GDELT 이벤트 — 뷰포트·격자 기준 핀 */
export function pickGdeltTierPins(
  events: ScoredEvent[],
  options: {
    showAlliance: boolean;
    showProtest: boolean;
    view: ViewState;
  },
): ScoredEvent[] {
  const { tier } = getGlobeLod(options.view.altitude);
  const limits = MAX_PINS_BY_TIER[tier];
  const picked: ScoredEvent[] = [];

  if (options.showAlliance) {
    picked.push(...pickTierEvents(events, "alliance", options.view, limits.alliance));
  }
  if (options.showProtest) {
    picked.push(...pickTierEvents(events, "protest", options.view, limits.protest));
  }

  return picked.sort((a, b) => tagRank(b) - tagRank(a));
}
