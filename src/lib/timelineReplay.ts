/**
 * 「사건의 전야」 72시간 타임스크러버 — 순수 타임라인 필터.
 *
 * 재생 창은 `[now - 72h, now]`이고, 커서(`cursorMs`) 이하에서 관측된 사건만 활성으로 센다.
 * 커서 기준 최근 6시간 안에 들어온 활성 사건에는 `isFresh`(「방금 발생」)를 붙인다.
 *
 * 지키는 선
 *  - **가짜 시간 데이터 0건**: 실제 관측 타임스탬프(`timestampMs`)가 없는 입력은 버리고
 *    버린 수만 `droppedNoTimestamp`에 센다. 비어 있는 시간대는 0으로 두고 채우지 않는다
 *    (화면에는 「관측 N건 · 빈 구간 K/24」로 정직하게 적는다).
 *  - 날짜만 확인된 자료(`precision: "day"`)는 시각을 지어내지 않고 그 표시를 그대로 들고 다닌다.
 *  - React·네트워크 없음(호출자가 `nowMs`를 준다). 서버 없이 단위 테스트한다.
 *  - 새 유료 API·LLM 호출 0건. 입력은 지구본이 이미 들고 있는 배열(속보·여행경보·UKMTO·수렴 경보)뿐이다.
 */

/** 재생 창 길이 — 72시간 */
export const TIMELINE_REPLAY_WINDOW_MS = 72 * 3_600_000;
/** 커서 기준 「방금 발생」 강조 창 — 6시간 */
export const TIMELINE_REPLAY_FRESH_MS = 6 * 3_600_000;
/** 스파크바 구간 수 — 72시간을 3시간씩 24칸으로 본다 */
export const TIMELINE_REPLAY_DENSITY_BUCKETS = 24;
/**
 * 재생 속도 1x에서 실제 1초가 밀고 나가는 타임라인 길이.
 * 72시간 창을 72초에 재생한다(타임라인 1시간 = 실제 1초). 4x는 18초, 12x는 6초.
 */
export const REPLAY_MS_PER_SECOND_AT_1X = 3_600_000;
/** 고를 수 있는 재생 속도 */
export const REPLAY_SPEEDS = [1, 4, 12] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

export type ReplayEventKind = "breaking" | "convergence" | "travel" | "ukmto";

/** 타임스탬프 정밀도 — `day`는 날짜만 확인돼 시각을 지어내지 않은 사건 */
export type ReplayEventPrecision = "exact" | "day";

export type ReplayTimelineEvent = {
  id: string;
  kind: ReplayEventKind;
  /** 실제 관측 타임스탬프(epoch ms) */
  timestampMs: number;
  title: string;
  source?: string | null;
  lat?: number | null;
  lng?: number | null;
  precision?: ReplayEventPrecision;
};

export type TimelineReplayOptions = {
  /** 재생 창의 끝 — 보통 지금. 생략하면 함수를 부른 시각 */
  nowMs?: number;
  /** 재생 창 길이 — 기본 72시간 */
  windowMs?: number;
  /** 「방금 발생」 강조 창 — 기본 6시간 */
  freshWindowMs?: number;
  /** 스파크바 구간 수 — 기본 24 */
  buckets?: number;
  /** 이 종류만 남긴다 — 생략하면 전부 */
  kinds?: readonly ReplayEventKind[];
};

export type ReplayEventState = {
  event: ReplayTimelineEvent;
  /** 커서 이하에서 관측됐는가 */
  active: boolean;
  /** 활성이고 커서 기준 강조 창(6시간) 안에 있는가 */
  isFresh: boolean;
  /** 커서까지 흐른 시간(ms). 커서 뒤 사건은 음수 */
  ageMs: number;
  /** 창 안 0..buckets-1 구간 */
  bucket: number;
};

export type TimelineReplayResult = {
  windowStartMs: number;
  windowEndMs: number;
  cursorMs: number;
  /** 창 안 전체 사건(시간 오름차순) — 스파크바 밀도 계산용 */
  all: readonly ReplayEventState[];
  /** 커서 이하 활성 사건만(시간 오름차순) */
  active: readonly ReplayEventState[];
  activeCount: number;
  totalInWindow: number;
  freshCount: number;
  /** 구간별 발생 수 — 관측된 것만. 빈 구간은 0 */
  density: readonly number[];
  maxDensity: number;
  /** 관측이 하나도 없는 구간 수 */
  emptyBuckets: number;
  /** 타임스탬프가 없어 버린 입력 수 */
  droppedNoTimestamp: number;
  /** 창 밖(72시간보다 오래됐거나 미래)이라 뺀 입력 수 */
  droppedOutsideWindow: number;
};

function finite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return max;
  return Math.min(max, Math.max(min, value));
}

/** 커서를 재생 창 안으로 가둔다 */
export function clampReplayCursor(cursorMs: number, windowStartMs: number, windowEndMs: number): number {
  return clamp(cursorMs, windowStartMs, windowEndMs);
}

/** 커서가 창 끝(LIVE)에 닿았는가 */
export function isReplayAtLive(cursorMs: number, windowEndMs: number): boolean {
  return Number.isFinite(cursorMs) && cursorMs >= windowEndMs - 1;
}

/**
 * 커서 이하에서 관측된 사건만 골라 활성 표시한다.
 * 창 밖·타임스탬프 없는 입력은 버리고 버린 수를 따로 센다(가짜로 채우지 않는다).
 */
export function filterEventsAtReplayCursor(
  events: readonly ReplayTimelineEvent[] | null | undefined,
  cursorMs: number,
  options: TimelineReplayOptions = {},
): TimelineReplayResult {
  const windowMs =
    typeof options.windowMs === "number" && options.windowMs > 0
      ? options.windowMs
      : TIMELINE_REPLAY_WINDOW_MS;
  const freshWindowMs =
    typeof options.freshWindowMs === "number" && options.freshWindowMs >= 0
      ? options.freshWindowMs
      : TIMELINE_REPLAY_FRESH_MS;
  const buckets =
    typeof options.buckets === "number" && options.buckets >= 1
      ? Math.floor(options.buckets)
      : TIMELINE_REPLAY_DENSITY_BUCKETS;
  const nowMs = finite(options.nowMs);
  const windowEndMs = nowMs ?? Date.now();
  const windowStartMs = windowEndMs - windowMs;
  const cursor = clampReplayCursor(
    Number.isFinite(cursorMs) ? cursorMs : windowEndMs,
    windowStartMs,
    windowEndMs,
  );
  const kindFilter = options.kinds && options.kinds.length > 0 ? new Set(options.kinds) : null;

  const bucketMs = windowMs / buckets;
  const density = new Array<number>(buckets).fill(0);
  const all: ReplayEventState[] = [];
  let droppedNoTimestamp = 0;
  let droppedOutsideWindow = 0;

  for (const event of events ?? []) {
    if (!event) continue;
    if (kindFilter && !kindFilter.has(event.kind)) continue;
    const ts = finite(event.timestampMs);
    if (ts === null) {
      droppedNoTimestamp += 1;
      continue;
    }
    if (ts < windowStartMs || ts > windowEndMs) {
      droppedOutsideWindow += 1;
      continue;
    }
    const bucket = clamp(Math.floor((ts - windowStartMs) / bucketMs), 0, buckets - 1);
    density[bucket] += 1;
    const active = ts <= cursor;
    const ageMs = cursor - ts;
    all.push({
      event,
      active,
      isFresh: active && ageMs <= freshWindowMs,
      ageMs,
      bucket,
    });
  }

  all.sort(
    (a, b) => a.event.timestampMs - b.event.timestampMs || a.event.id.localeCompare(b.event.id),
  );
  const active = all.filter((row) => row.active);
  const maxDensity = density.reduce((max, n) => (n > max ? n : max), 0);
  const emptyBuckets = density.filter((n) => n === 0).length;

  return {
    windowStartMs,
    windowEndMs,
    cursorMs: cursor,
    all,
    active,
    activeCount: active.length,
    totalInWindow: all.length,
    freshCount: active.filter((row) => row.isFresh).length,
    density,
    maxDensity,
    emptyBuckets,
    droppedNoTimestamp,
    droppedOutsideWindow,
  };
}

/**
 * 재생 중 커서를 실제 경과 시간만큼 밀어 놓는다.
 * `elapsedWallMs`는 실제 경과(ms), 속도 1x는 타임라인 1시간/초.
 */
export function advanceReplayCursor(
  fromMs: number,
  elapsedWallMs: number,
  speed: number,
  windowEndMs: number,
  windowStartMs: number = windowEndMs - TIMELINE_REPLAY_WINDOW_MS,
): number {
  if (!Number.isFinite(windowEndMs)) return fromMs;
  const start = Math.min(windowStartMs, windowEndMs);
  if (!Number.isFinite(fromMs)) return start;
  const clampedFrom = Math.min(windowEndMs, Math.max(start, fromMs));
  if (!Number.isFinite(elapsedWallMs) || elapsedWallMs <= 0) return clampedFrom;
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  const next = clampedFrom + (elapsedWallMs / 1000) * rate * REPLAY_MS_PER_SECOND_AT_1X;
  return Math.min(windowEndMs, Math.max(start, next));
}

/** n번째 구간의 끝 시각 — 스파크바를 눌러 그 구간으로 커서를 옮길 때 쓴다 */
export function replayBucketEndMs(
  index: number,
  windowStartMs: number,
  windowEndMs: number,
  buckets: number = TIMELINE_REPLAY_DENSITY_BUCKETS,
): number {
  const count = buckets >= 1 ? Math.floor(buckets) : TIMELINE_REPLAY_DENSITY_BUCKETS;
  const i = clamp(Math.floor(index), 0, count - 1);
  const bucketMs = (windowEndMs - windowStartMs) / count;
  return Math.min(windowEndMs, windowStartMs + (i + 1) * bucketMs);
}

/* ── 실제 데이터 배열 → 타임라인 사건 ───────────────────────────── */

function cleanTitle(value: string | null | undefined): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function parseIsoMs(value: string | null | undefined, nowMs: number): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  // 2000년 이전·먼 미래 값은 깨진 타임스탬프로 본다
  if (ms < Date.UTC(2000, 0, 1) || ms > nowMs + 3_600_000) return null;
  return ms;
}

/** 날짜만 있는 ISO 문자열인가(시각을 지어내지 않기 위한 판별) */
function isDateOnlyString(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

export type ReplayArrivalLike = {
  id: string;
  title: string;
  /** 원문 발행 시각(ISO) */
  publishedAt?: string | null;
  /** 데스크 수신 시각(epoch ms) */
  at?: number | null;
  lat?: number | null;
  lng?: number | null;
  source?: string | null;
};

/** 지구본 속보 목록(ArrivalItem) → 타임라인 사건. 발행 시각이 없으면 수신 시각(`at`), 둘 다 없으면 버린다 */
export function eventsFromArrivals(
  arrivals: readonly ReplayArrivalLike[] | null | undefined,
  nowMs: number = Date.now(),
): ReplayTimelineEvent[] {
  const out: ReplayTimelineEvent[] = [];
  const seen = new Set<string>();
  for (const item of arrivals ?? []) {
    if (!item || typeof item.id !== "string") continue;
    const title = cleanTitle(item.title);
    if (!title) continue;
    const fromPublished = parseIsoMs(item.publishedAt, nowMs);
    const at = finite(item.at);
    const timestampMs =
      fromPublished ??
      (at !== null && at >= Date.UTC(2000, 0, 1) && at <= nowMs + 3_600_000 ? at : null);
    if (timestampMs === null) continue;
    const id = `breaking:${item.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      kind: "breaking",
      timestampMs,
      title,
      source: item.source?.trim() || null,
      lat: finite(item.lat),
      lng: finite(item.lng),
      precision: "exact",
    });
  }
  return out;
}

export type ReplayTravelAdvisoryLike = {
  id: string;
  agencyKo: string;
  agencyEn: string;
  country: string;
  title: string;
  publishedAtMs: number | null;
  publishedPrecision?: "datetime" | "date" | null;
};

/** 여행경보 목록(TravelAdvisoryItem) → 타임라인 사건. 발행 시각이 있는 항목만 */
export function eventsFromTravelAdvisories(
  items: readonly ReplayTravelAdvisoryLike[] | null | undefined,
  en: boolean,
): ReplayTimelineEvent[] {
  const out: ReplayTimelineEvent[] = [];
  for (const item of items ?? []) {
    if (!item || typeof item.id !== "string") continue;
    const ts = finite(item.publishedAtMs);
    if (ts === null) continue;
    const agency =
      (en ? item.agencyEn : item.agencyKo)?.trim() || (en ? "Travel advisory" : "여행경보");
    const country = item.country?.trim() || "";
    const title = cleanTitle(item.title) || [agency, country].filter(Boolean).join(" · ");
    if (!title) continue;
    out.push({
      id: `travel:${item.id}`,
      kind: "travel",
      timestampMs: ts,
      title: country ? `${country} · ${title}` : title,
      source: agency,
      lat: null,
      lng: null,
      precision: item.publishedPrecision === "date" ? "day" : "exact",
    });
  }
  return out;
}

export type ReplayUkmtoLike = {
  id: string;
  incidentTypeName: string;
  lat: number;
  lng: number;
  region?: string | null;
  place?: string | null;
  /** 사건 시각 */
  utcDateOfIncident: string | null;
  /** UKMTO 게시 시각 */
  utcDateCreated?: string | null;
};

/** UKMTO 해상 경보 → 타임라인 사건. 사건 시각이 없으면 게시 시각, 둘 다 없으면 버린다 */
export function eventsFromUkmto(
  incidents: readonly ReplayUkmtoLike[] | null | undefined,
  nowMs: number = Date.now(),
): ReplayTimelineEvent[] {
  const out: ReplayTimelineEvent[] = [];
  for (const u of incidents ?? []) {
    if (!u || typeof u.id !== "string") continue;
    const incidentMs = parseIsoMs(u.utcDateOfIncident, nowMs);
    const createdMs = parseIsoMs(u.utcDateCreated, nowMs);
    const timestampMs = incidentMs ?? createdMs;
    if (timestampMs === null) continue;
    const typeName = cleanTitle(u.incidentTypeName) || "UKMTO incident";
    const place = cleanTitle(u.place || u.region || "");
    const isDayOnly =
      incidentMs !== null
        ? isDateOnlyString(u.utcDateOfIncident)
        : isDateOnlyString(u.utcDateCreated);
    out.push({
      id: `ukmto:${u.id}`,
      kind: "ukmto",
      timestampMs,
      title: place ? `${typeName} · ${place}` : typeName,
      source: "UKMTO",
      lat: finite(u.lat),
      lng: finite(u.lng),
      precision: isDayOnly ? "day" : "exact",
    });
  }
  return out;
}

export type ReplayConvergenceAlertLike = {
  id: string;
  at: number;
  lat: number | null;
  lng: number | null;
  title?: string | null;
  theaterConvergence?: {
    flashpointNameKo: string;
    flashpointNameEn: string;
    axisCount: number;
    titleKo: string;
    titleEn: string;
  } | null;
};

/** 3축 이상 수렴 경보 → 타임라인 사건. 수렴 정보가 없는 경보는 넣지 않는다 */
export function eventsFromConvergenceAlerts(
  alerts: readonly ReplayConvergenceAlertLike[] | null | undefined,
  en: boolean,
): ReplayTimelineEvent[] {
  const out: ReplayTimelineEvent[] = [];
  for (const alert of alerts ?? []) {
    if (!alert || typeof alert.id !== "string") continue;
    const tc = alert.theaterConvergence;
    if (!tc || !(tc.axisCount >= 3)) continue;
    const ts = finite(alert.at);
    if (ts === null) continue;
    const title = cleanTitle(en ? tc.titleEn : tc.titleKo) || cleanTitle(alert.title);
    if (!title) continue;
    out.push({
      id: `convergence:${alert.id}`,
      kind: "convergence",
      timestampMs: ts,
      title,
      source: en ? "Convergence radar" : "수렴 레이더",
      lat: finite(alert.lat),
      lng: finite(alert.lng),
      precision: "exact",
    });
  }
  return out;
}

/** 여러 출처의 사건을 합친다 — id 중복은 먼저 것, 시간 오름차순 */
export function mergeReplayEvents(
  ...groups: readonly (readonly ReplayTimelineEvent[])[]
): ReplayTimelineEvent[] {
  const byId = new Map<string, ReplayTimelineEvent>();
  for (const group of groups) {
    for (const event of group ?? []) {
      if (!event || typeof event.id !== "string") continue;
      if (!Number.isFinite(event.timestampMs)) continue;
      if (!byId.has(event.id)) byId.set(event.id, event);
    }
  }
  return [...byId.values()].sort(
    (a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id),
  );
}
