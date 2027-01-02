/**
 * 「공격·요격 기록 지도」 표시 모델 — 이미 뽑아 둔 발사·표적 권역(`reportedStrikeMap`)을
 * 신뢰도(색·채움·모양)·기간 창(최근 48시간 / 누적)·밀집 권역 인셋·주요 표적 3줄로 바꾼다.
 *
 *  - 새 좌표·새 데이터를 만들지 않는다. 입력은 `buildReportedStrikeMap`이 만든 권역과
 *    그 권역에 묶인 실제 보도 머리글뿐이다(LLM 0건, 추가 조회 0건).
 *  - 나라·도시 이름을 코드에 박지 않는다. 판단은 글의 문법(요격·주장·경보·공격 주체 표현)과
 *    이미 계산된 확인 상태(verdict)·건수·출처 수만 본다 — 어느 지역 사건이든 같은 규칙이다.
 *  - 확인 상태 규칙(허위 생성 금지):
 *      확인(confirmed)                   → 진한 크림슨 속 찬 원 + 부드러운 발광
 *      2건 이상 · 독립 확인 전(복수 보도) → 호박색 속 찬 원
 *      1건만 보도                        → 속 빈 고리
 *      요격·방어 확인 / 경보·폭발만 / 공격 주장만 → 파랑 계열(속 참 / 옅은 채움 / 속 빈 고리)
 *      공격 주체를 규칙으로 확인 못 함    → ◇ 다이아몬드
 */

import type {
  ReportedStrikeMapModel,
  ReportedStrikeEvent,
  ReportedStrikeRegion,
  ReportedStrikeActivity,
} from "@/lib/reportedStrikeMap";
import { buildReportedStrikeMap } from "@/lib/reportedStrikeMap";
import { haversineKm } from "@/lib/vesselIncidentMatch";

export type StrikeWindowMode = "recent" | "cumulative";

/** 최근 창 — 새 사건이 들어오면 그 최신 사건을 기준으로 다시 48시간을 센다 */
export const STRIKE_RECENT_WINDOW_MS = 48 * 3_600_000;
/** 밀집 권역 인셋 — 이 거리 안에 권역이 2곳 이상 겹치면 한 묶음으로 본다 */
export const STRIKE_DENSE_AREA_RADIUS_KM = 150;
export const STRIKE_KEY_SITE_LIMIT = 3;
export const STRIKE_MAX_MARKER_RADIUS_PX = 26;

export type StrikeConfidenceTier =
  | "confirmed"
  | "multiple"
  | "single"
  | "defensive-confirmed"
  | "defensive-alert"
  | "defensive-claimed";

export type StrikeTierVisual = {
  tone: "offensive" | "defensive";
  fill: "solid" | "hollow" | "pale";
  /** 테두리·주 색 */
  color: string;
  /** 채움 색 (hollow는 투명) */
  fillColor: string;
  /** 속 찬 확인 등급에만 붙는 부드러운 바깥 발광 */
  glow: string | null;
};

export const STRIKE_TIER_VISUAL: Record<StrikeConfidenceTier, StrikeTierVisual> = {
  confirmed: {
    tone: "offensive",
    fill: "solid",
    color: "#ef4444",
    fillColor: "#ef4444",
    glow: "rgba(239, 68, 68, 0.55)",
  },
  multiple: {
    tone: "offensive",
    fill: "solid",
    color: "#f59e0b",
    fillColor: "#f59e0b",
    glow: "rgba(245, 158, 11, 0.42)",
  },
  single: {
    tone: "offensive",
    fill: "hollow",
    color: "#fb7185",
    fillColor: "transparent",
    glow: null,
  },
  "defensive-confirmed": {
    tone: "defensive",
    fill: "solid",
    color: "#38bdf8",
    fillColor: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.5)",
  },
  "defensive-alert": {
    tone: "defensive",
    fill: "pale",
    color: "#93c5fd",
    fillColor: "rgba(147, 197, 253, 0.42)",
    glow: null,
  },
  "defensive-claimed": {
    tone: "defensive",
    fill: "hollow",
    color: "#60a5fa",
    fillColor: "transparent",
    glow: null,
  },
};

export type StrikeClusterStyle = {
  id: string;
  label: string;
  lat: number;
  lng: number;
  tier: StrikeConfidenceTier;
  tone: "offensive" | "defensive";
  actorKnown: boolean;
  shape: "circle" | "diamond";
  fill: "solid" | "hollow" | "pale";
  color: string;
  fillColor: string;
  glow: string | null;
  radiusPx: number;
  reports: number;
  sources: number;
  activeDays: number;
  firstAt: number | null;
  latestAt: number | null;
  originKnown: boolean;
  verdictLabel: { ko: string; en: string };
};

export type DenseInsetPoint = {
  id: string;
  label: string;
  /** 인셋 상자 안 0~100 좌표 */
  x: number;
  y: number;
  radiusPx: number;
  tier: StrikeConfidenceTier;
  fill: "solid" | "hollow" | "pale";
  shape: "circle" | "diamond";
  color: string;
  fillColor: string;
  glow: string | null;
  reports: number;
};

export type DenseAreaInset = {
  seedId: string;
  label: string;
  memberIds: string[];
  memberCount: number;
  reportCount: number;
  center: { lat: number; lng: number };
  points: DenseInsetPoint[];
};

export type KeySiteStatus = "confirmed" | "single" | "conflict";

export type KeySiteRow = {
  id: string;
  label: string;
  lat: number;
  lng: number;
  status: KeySiteStatus;
  statusLabel: { ko: string; en: string };
  reports: number;
  sources: number;
  latestAt: number | null;
  tier: StrikeConfidenceTier;
};

export type StrikeDayScaleStop = { days: number; radiusPx: number };

export type StrikeMapPresentation = {
  window: StrikeWindowMode;
  anchorAt: number | null;
  rangeFrom: number | null;
  rangeTo: number | null;
  totalReports: number;
  clusters: StrikeClusterStyle[];
  denseInset: DenseAreaInset | null;
  keySites: KeySiteRow[];
  dayLegend: StrikeDayScaleStop[];
  maxActiveDays: number;
  /** 최근 창에서 48시간 밖이라 빠진 사건 수 (누적 창에서는 0) */
  recentDropped: number;
};

const VERDICT_LABEL: Record<StrikeConfidenceTier, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  multiple: { ko: "복수 보도 · 미확인", en: "Multiple reports · unconfirmed" },
  single: { ko: "보도 1건", en: "Single report" },
  "defensive-confirmed": { ko: "요격·방어 확인", en: "Interception confirmed" },
  "defensive-alert": { ko: "경보·폭발만", en: "Alert / explosion only" },
  "defensive-claimed": { ko: "공격 주장만", en: "Claimed only" },
};

const KEY_SITE_STATUS_LABEL: Record<KeySiteStatus, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  single: { ko: "보도 1건", en: "Single report" },
  conflict: { ko: "충돌·미확인", en: "Conflicting · unconfirmed" },
};

const INTERCEPTION_RE = /\b(?:intercept(?:ed|s|ion)?|shot down|downed|air defen[cs]e)\b|요격|격추|방공/i;
const ALERT_ONLY_RE =
  /\b(?:sirens?|air ?raid (?:alert|warning)|(?:alert|warning)s? (?:issued|sounded|activated)|explosion(?:s)? (?:heard|reported)|blasts? (?:heard|reported))\b|사이렌|공습\s*경보|경보(?:가|는)?\s*(?:발령|울)|폭발음/i;
const IMPACT_RE =
  /\b(?:struck|strikes?|hit|hits|impact(?:ed|s)?|destroyed|damaged|killed|wounded)\b|타격|피격|명중|파괴|파손|사상/i;
const CLAIM_RE = /\b(?:claims?|claimed|claiming|asserted|purported|says? it (?:struck|hit|attacked))\b|주장/i;

/** 공격 주체로 읽지 않는 흔한 영어 낱말 — 나라 이름은 여기 넣지 않는다 */
const EN_ACTOR_STOPWORDS = new Set([
  "THE", "A", "AN", "AND", "BUT", "IT", "ITS", "THEY", "THEIR", "HE", "SHE", "WE", "THIS", "THAT", "THESE",
  "THOSE", "NEW", "MORE", "ONE", "TWO", "THREE", "FOUR", "SEVERAL", "MULTIPLE", "AT", "IN", "ON", "AFTER",
  "BEFORE", "DURING", "OVER", "UNDER", "NEAR", "ALSO", "JUST", "NOW", "THEN", "WHEN", "WHERE", "WHY", "HOW",
  "OFFICIAL", "OFFICIALS", "REPORT", "REPORTS", "REPORTED", "MEDIA", "LOCAL", "POLICE", "ARMY", "FORCES",
  "MILITARY", "TROOPS", "DRONE", "DRONES", "MISSILE", "MISSILES", "ROCKET", "ROCKETS", "AIRSTRIKE",
  "AIRSTRIKES", "ATTACK", "ATTACKS", "STRIKE", "STRIKES", "EXPLOSION", "EXPLOSIONS", "BLAST", "BLASTS",
  "WARNING", "ALERT", "ALERTS", "AIR", "DEFENCE", "DEFENSE", "SIREN", "SIRENS", "SHELLING", "BOMBING",
  "BOMB", "BOMBS", "PROJECTILE", "PROJECTILES", "UAV", "UAVS", "DEATH", "DEATHS", "KILLED", "INJURED",
  "LIVE", "UPDATE", "BREAKING", "URGENT", "VIDEO", "PHOTO", "FOOTAGE", "UNCONFIRMED", "CLAIM", "CLAIMS",
  "CLAIMED", "INTERCEPTION", "INTERCEPTED", "EMERGENCY", "RESIDENTS", "WITNESSES", "SOURCES", "STATE",
  "GOVERNMENT", "AUTHORITIES", "MINISTRY", "SPOKESPERSON", "PRESIDENT", "MINISTER", "TODAY", "OVERNIGHT",
  "EARLY", "LATE", "SEVERAL", "MANY", "SOME", "ALL", "NO", "NOT", "YES", "AS", "BY", "FOR", "FROM", "WITH",
  "WERE", "WAS", "HAS", "HAVE", "HAD", "WILL", "WOULD", "CAN", "COULD", "MAY", "MIGHT", "BE", "BEEN", "IS",
  "ARE", "AMID", "INTO", "ONTO", "OUT", "UP", "DOWN", "SAYS", "SAID",
]);

/** 「X가 쐈다/때렸다」 — 대문자로 시작하는 고유명사가 공격 동사 앞에 온다 */
const EN_ACTOR_VERB_RE =
  /\b([A-Z][A-Za-z-]{2,})(?:\s+[A-Za-z][A-Za-z-]*){0,2}\s+(?:has\s+|have\s+|had\s+)?(?:launched|launches|fired|fires|struck|strikes|attacked|attacks|hit|hits|bombed|bombs|shelled|shells|targeted|targets|raided|raids|intercepted|downed|conducted|carried\s+out|unleashed|pounded|slammed)\b/g;

/** 「attacked by X」 — 수동태의 행위자 */
const EN_ACTOR_BY_RE =
  /\b(?:launched|fired|struck|attacked|hit|bombed|shelled|targeted|downed|intercepted)\s+by\s+([A-Z][A-Za-z-]{2,})\b/g;

/** 「Russian forces …, Iranian missiles …」 — 무기·부대 명사 앞의 수식 고유명사 */
const EN_ACTOR_FORCE_RE =
  /\b([A-Z][A-Za-z-]{2,})\s+(?:missiles?|drones?|rockets?|air\s?strikes?|warplanes?|bombers?|aircraft|artillery|forces|troops|navy|military)\b/g;

const KO_ACTOR_STOPWORDS = new Set([
  "드론", "미사일", "로켓", "포탄", "공습", "폭격", "공격", "당국", "경보", "이날", "현지", "소식통", "군", "군은",
  "오전", "오후", "새벽", "밤사이", "현지시간", "관계자", "당국은", "매체", "주민", "목격자",
]);

const KO_ACTOR_RE =
  /([가-힣]{2,10})(?:군이|측이|이|가)\s*(?:[가-힣]{0,12}\s)?(?:미사일|드론|로켓|포탄|공습|폭격)?\s*(?:을|를)?\s*(?:발사|공격|폭격|타격|요격|격추)/g;

function regionTexts(region: Pick<ReportedStrikeRegion, "headlines">): string {
  return region.headlines.map((h) => `${h.title ?? ""} ${h.body ?? ""}`).join("\n");
}

/** 글의 문법만으로 «공격 주체가 분명한가»를 본다 — 나라 이름 목록 없음 */
export function hasDeterministicActor(text: string): boolean {
  if (!text) return false;
  for (const re of [EN_ACTOR_VERB_RE, EN_ACTOR_BY_RE, EN_ACTOR_FORCE_RE]) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const word = (m[1] ?? "").trim();
      if (word.length < 3) continue;
      if (EN_ACTOR_STOPWORDS.has(word.toUpperCase())) continue;
      return true;
    }
  }
  KO_ACTOR_RE.lastIndex = 0;
  let km: RegExpExecArray | null;
  while ((km = KO_ACTOR_RE.exec(text))) {
    const word = (km[1] ?? "").trim();
    if (word.length < 2) continue;
    if (KO_ACTOR_STOPWORDS.has(word)) continue;
    return true;
  }
  return false;
}

/** 이 권역의 공격 주체가 규칙으로 분명한가 — 발사 원점이 밝혀졌거나 글에 행위자가 적혔을 때 */
export function isStrikeActorKnown(
  region: Pick<ReportedStrikeRegion, "originKnown" | "headlines">,
): boolean {
  if (region.originKnown) return true;
  return hasDeterministicActor(regionTexts(region));
}

/** 최근 48시간 창은 «가장 최신 사건»을 기준점으로 센다 — 시계가 오래된 데이터에서도 결정론적 */
export function resolveStrikeWindowAnchor(
  events: readonly ReportedStrikeEvent[],
  explicitAnchor?: number,
): number | null {
  if (typeof explicitAnchor === "number" && Number.isFinite(explicitAnchor)) return explicitAnchor;
  let max: number | null = null;
  for (const ev of events) {
    const raw = ev?.publishedAt;
    let ms: number | null = null;
    if (typeof raw === "number" && Number.isFinite(raw)) ms = raw;
    else if (typeof raw === "string" && raw.trim()) {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) ms = parsed;
    }
    if (ms != null && (max == null || ms > max)) max = ms;
  }
  return max;
}

function eventAt(ev: ReportedStrikeEvent): number | null {
  const raw = ev?.publishedAt;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * 기간 창으로 사건을 거른다.
 *  - recent: 기준 시각(기본 = 데이터의 가장 최신 사건)에서 48시간 안의 사건만
 *  - cumulative: 불러온 데이터 전체 (새 과거 데이터를 만들어 붙이지 않는다)
 * 시각이 없는 사건은 어느 창에서도 버리지 않는다(근거 없이 지우지 않는다).
 */
export function filterReportedStrikeEventsByWindow(
  events: readonly ReportedStrikeEvent[],
  window: StrikeWindowMode,
  anchorAt?: number,
): { events: ReportedStrikeEvent[]; anchorAt: number | null; dropped: number } {
  const list = (events ?? []).filter(Boolean);
  const anchor = resolveStrikeWindowAnchor(list, anchorAt);
  if (window !== "recent" || anchor == null) {
    return { events: [...list], anchorAt: anchor, dropped: 0 };
  }
  const cutoff = anchor - STRIKE_RECENT_WINDOW_MS;
  const kept: ReportedStrikeEvent[] = [];
  let dropped = 0;
  for (const ev of list) {
    const at = eventAt(ev);
    if (at == null || at >= cutoff) kept.push(ev);
    else dropped += 1;
  }
  return { events: kept, anchorAt: anchor, dropped };
}

/** 창을 적용해 발사·표적 지도 모델을 만든다 — 누적이면 불러온 전체, 최근이면 48시간 안 */
export function buildReportedStrikeWindowModel(
  events: readonly ReportedStrikeEvent[],
  window: StrikeWindowMode,
  anchorAt?: number,
): {
  model: ReportedStrikeMapModel;
  window: StrikeWindowMode;
  anchorAt: number | null;
  rangeFrom: number | null;
  rangeTo: number | null;
  dropped: number;
} {
  const filtered = filterReportedStrikeEventsByWindow(events, window, anchorAt);
  const model = buildReportedStrikeMap(filtered.events);
  let rangeFrom: number | null = null;
  let rangeTo: number | null = null;
  for (const region of model.regions) {
    if (region.firstAt != null && (rangeFrom == null || region.firstAt < rangeFrom)) rangeFrom = region.firstAt;
    if (region.latestAt != null && (rangeTo == null || region.latestAt > rangeTo)) rangeTo = region.latestAt;
  }
  return { model, window, anchorAt: filtered.anchorAt, rangeFrom, rangeTo, dropped: filtered.dropped };
}

function classifyTier(
  region: Pick<ReportedStrikeRegion, "headlines" | "verdict" | "count">,
): StrikeConfidenceTier {
  const texts = regionTexts(region);
  const activities = new Set<ReportedStrikeActivity>(region.headlines.map((h) => h.activity));
  const kinds = region.headlines.map((h) => (h.kind ?? "").toLowerCase());
  const hasInterception = activities.has("interception") || INTERCEPTION_RE.test(texts);
  const confirmed = region.verdict === "confirmed";
  const multiple = region.count >= 2;

  const hasStrikeKind = kinds.some((k) => k && k !== "blast");
  const blastKindOnly = !hasStrikeKind && kinds.some((k) => k === "blast");
  const alertOnly =
    !hasInterception &&
    (blastKindOnly || (ALERT_ONLY_RE.test(texts) && !IMPACT_RE.test(texts)));
  const claimed = !hasInterception && CLAIM_RE.test(texts) && !confirmed;
  const defensive = hasInterception || alertOnly || claimed;

  if (defensive) {
    if (claimed && !alertOnly) return "defensive-claimed";
    if (alertOnly) return "defensive-alert";
    if (confirmed || (hasInterception && multiple)) return "defensive-confirmed";
    return "defensive-alert";
  }
  if (confirmed) return "confirmed";
  if (multiple) return "multiple";
  return "single";
}

/** 누적 모드 원 반지름 — 활동 날짜 수에 단조 증가하고, 건수가 많을수록 조금 더 커진다 */
export function cumulativeStrikeRadiusPx(activeDays: number, reports: number = activeDays): number {
  const days = Math.max(1, Math.floor(activeDays || 1));
  const count = Math.max(days, Math.floor(reports || days));
  const r = 5 + 4.2 * Math.log2(1 + days) + 1.3 * Math.log2(1 + count);
  return Math.round(Math.min(STRIKE_MAX_MARKER_RADIUS_PX, r) * 10) / 10;
}

/** 최근 48시간 창 원 반지름 — 확인 등급이 조금 더 크고 건수에 따라 완만하게 커진다 */
export function recentStrikeRadiusPx(tier: StrikeConfidenceTier, reports: number): number {
  const count = Math.max(1, reports || 1);
  const base = 4.5 + 1.9 * Math.log2(1 + count);
  const extra = tier === "confirmed" || tier === "defensive-confirmed" ? 2 : tier === "multiple" ? 1 : 0;
  return Math.round(Math.min(14, base + extra) * 10) / 10;
}

/** 누적 원 크기 눈금 — 데이터에 실제로 있는 최대 활동 날짜 수에서 뽑는다(없는 기간을 지어내지 않는다) */
export function buildDayScaleLegend(maxActiveDays: number): StrikeDayScaleStop[] {
  const max = Math.max(1, Math.floor(maxActiveDays || 1));
  if (max <= 1) return [{ days: 1, radiusPx: cumulativeStrikeRadiusPx(1) }];
  if (max === 2) {
    return [
      { days: 1, radiusPx: cumulativeStrikeRadiusPx(1) },
      { days: 2, radiusPx: cumulativeStrikeRadiusPx(2) },
    ];
  }
  const mid = Math.max(2, Math.round(max / 2));
  const stops = Array.from(new Set([1, mid, max])).sort((a, b) => a - b);
  return stops.map((days) => ({ days, radiusPx: cumulativeStrikeRadiusPx(days) }));
}

/** 주요 표적 상태 — 확인 / 보도 1건 / 충돌·미확인 */
export function keySiteStatusOf(
  region: Pick<ReportedStrikeRegion, "verdict" | "count">,
): KeySiteStatus {
  if (region.verdict === "confirmed") return "confirmed";
  if (region.count === 1) return "single";
  return "conflict";
}

function keySitePriority(status: KeySiteStatus): number {
  if (status === "confirmed") return 3;
  if (status === "conflict") return 2;
  return 1;
}

/**
 * 밀집 권역 인셋 — 지금 눈에 보이는 권역 중 «가장 많이 겹치는 한 묶음»을 고른다.
 * 이름을 박지 않고 거리(haversine)만으로 고르므로 어느 지역이든 같은 코드가 찾는다.
 */
export function buildDenseAreaInset(
  clusters: readonly StrikeClusterStyle[],
  radiusKm: number = STRIKE_DENSE_AREA_RADIUS_KM,
): DenseAreaInset | null {
  if (!clusters || clusters.length < 2) return null;
  let best: { seed: StrikeClusterStyle; members: StrikeClusterStyle[]; reports: number; latest: number } | null =
    null;
  for (const seed of clusters) {
    const members = clusters.filter(
      (c) => haversineKm(seed.lat, seed.lng, c.lat, c.lng) <= radiusKm,
    );
    if (members.length < 2) continue;
    const reports = members.reduce((sum, c) => sum + c.reports, 0);
    const latest = members.reduce((max, c) => Math.max(max, c.latestAt ?? 0), 0);
    if (
      !best ||
      members.length > best.members.length ||
      (members.length === best.members.length &&
        (reports > best.reports || (reports === best.reports && latest > best.latest)))
    ) {
      best = { seed, members, reports, latest };
    }
  }
  if (!best) return null;
  const seedId = best.seed.id;
  const members = [...best.members].sort(
    (a, b) =>
      (a.id === seedId ? -1 : b.id === seedId ? 1 : 0) ||
      b.reports - a.reports ||
      (b.latestAt ?? 0) - (a.latestAt ?? 0),
  );
  const centerLat = members.reduce((s, c) => s + c.lat, 0) / members.length;
  const centerLng = members.reduce((s, c) => s + c.lng, 0) / members.length;
  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  const dx = (c: StrikeClusterStyle) => (c.lng - centerLng) * cosLat;
  const dy = (c: StrikeClusterStyle) => c.lat - centerLat;
  const maxAbs = Math.max(
    0.02,
    ...members.map((c) => Math.max(Math.abs(dx(c)), Math.abs(dy(c)))),
  );
  const scale = 38 / maxAbs;
  const points: DenseInsetPoint[] = members.map((c) => ({
    id: c.id,
    label: c.label,
    x: Math.round((50 + dx(c) * scale) * 10) / 10,
    y: Math.round((50 - dy(c) * scale) * 10) / 10,
    radiusPx: Math.round(Math.max(2.5, Math.min(7, c.radiusPx * 0.5)) * 10) / 10,
    tier: c.tier,
    fill: c.fill,
    shape: c.shape,
    color: c.color,
    fillColor: c.fillColor,
    glow: c.glow,
    reports: c.reports,
  }));
  return {
    seedId,
    label: best.seed.label,
    memberIds: members.map((m) => m.id),
    memberCount: members.length,
    reportCount: best.reports,
    center: { lat: centerLat, lng: centerLng },
    points,
  };
}

/** 권역 모델 → 신뢰도 코딩·인셋·주요 표적 3줄·눈금 */
export function buildStrikeMapPresentation(
  model: ReportedStrikeMapModel | null | undefined,
  opts?: { window?: StrikeWindowMode; recentDropped?: number },
): StrikeMapPresentation {
  const windowMode: StrikeWindowMode = opts?.window ?? "recent";
  const regions = model?.regions ?? [];
  let rangeFrom: number | null = null;
  let rangeTo: number | null = null;
  for (const region of regions) {
    if (region.firstAt != null && (rangeFrom == null || region.firstAt < rangeFrom)) rangeFrom = region.firstAt;
    if (region.latestAt != null && (rangeTo == null || region.latestAt > rangeTo)) rangeTo = region.latestAt;
  }

  const clusters: StrikeClusterStyle[] = regions.map((region) => {
    const tier = classifyTier(region);
    const visual = STRIKE_TIER_VISUAL[tier];
    const actorKnown = isStrikeActorKnown(region);
    const sources = Array.isArray(region.sources) ? region.sources.length : 0;
    const activeDays = Math.max(1, region.activeDays ?? 1);
    const radiusPx =
      windowMode === "cumulative"
        ? cumulativeStrikeRadiusPx(activeDays, region.count)
        : recentStrikeRadiusPx(tier, region.count);
    return {
      id: region.id,
      label: region.label,
      lat: region.lat,
      lng: region.lng,
      tier,
      tone: visual.tone,
      actorKnown,
      shape: actorKnown ? "circle" : "diamond",
      fill: visual.fill,
      color: visual.color,
      fillColor: visual.fillColor,
      glow: visual.glow,
      radiusPx,
      reports: region.count,
      sources,
      activeDays,
      firstAt: region.firstAt ?? null,
      latestAt: region.latestAt ?? null,
      originKnown: region.originKnown,
      verdictLabel: VERDICT_LABEL[tier],
    };
  });

  const maxActiveDays = clusters.reduce((max, c) => Math.max(max, c.activeDays), 0);
  const denseInset = buildDenseAreaInset(clusters);

  const keySites: KeySiteRow[] = regions
    .map((region, index) => {
      const cluster = clusters[index]!;
      const status = keySiteStatusOf(region);
      const row: KeySiteRow = {
        id: region.id,
        label: region.label,
        lat: region.lat,
        lng: region.lng,
        status,
        statusLabel: KEY_SITE_STATUS_LABEL[status],
        reports: region.count,
        sources: cluster.sources,
        latestAt: region.latestAt ?? null,
        tier: cluster.tier,
      };
      const score = keySitePriority(status) * 1000 + region.count * 10;
      return { row, score };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.row.latestAt ?? 0) - (a.row.latestAt ?? 0) ||
        a.row.label.localeCompare(b.row.label),
    )
    .slice(0, STRIKE_KEY_SITE_LIMIT)
    .map((entry) => entry.row);

  return {
    window: windowMode,
    anchorAt: rangeTo,
    rangeFrom,
    rangeTo,
    totalReports: clusters.reduce((sum, c) => sum + c.reports, 0),
    clusters,
    denseInset,
    keySites,
    dayLegend: buildDayScaleLegend(maxActiveDays),
    maxActiveDays,
    recentDropped: opts?.recentDropped ?? 0,
  };
}

/** 표시용 짧은 날짜 — UTC 기준 `YYYY.MM.DD` (시각대 과장 없이 원문 시각 그대로) */
export function strikeDateLabel(at: number | null | undefined, window: StrikeWindowMode): string {
  if (at == null || !Number.isFinite(at)) return window === "recent" ? "최근 48시간" : "불러온 기간";
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())}`;
}

/** 기간 머리글 — 시작~끝이 같으면 날짜 하나 + 창 이름만 적는다 */
export function strikeRangeLabel(
  pres: Pick<StrikeMapPresentation, "rangeFrom" | "rangeTo" | "window">,
  en: boolean,
): string {
  const { rangeFrom, rangeTo, window } = pres;
  const from = strikeDateLabel(rangeFrom, window);
  const to = strikeDateLabel(rangeTo, window);
  if (rangeFrom != null && rangeTo != null) {
    if (from === to) return en ? `${from} (UTC)` : `${from} (UTC)`;
    return `${from} – ${to}`;
  }
  return en ? (window === "recent" ? "Last 48 hours" : "Loaded period") : window === "recent" ? "최근 48시간" : "불러온 기간";
}
