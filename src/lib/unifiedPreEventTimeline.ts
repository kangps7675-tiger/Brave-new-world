/**
 * 「D-Day 역순 통합 징후 타임라인」 — 서로 다른 감지 축이 실제로 남긴 관측 이벤트를
 * 하나의 기준 시각(D-0h, 예: 수렴 경보 발생 시각 또는 지금) 앞 72시간 창에 시간 순으로 맞춰 놓는
 * 순수 함수 모음.
 *
 * 지키는 것
 *  - 관측된 이벤트만 놓는다. 이벤트가 없는 축·시간대는 빈칸으로 남기고 지어내지 않는다.
 *  - 기준 시각(anchorTimeMs) 뒤에 난 이벤트는 D-Day 이후라 넣지 않는다.
 *  - 창(기본 72시간) 밖 이벤트도 넣지 않고 버린 건수만 센다(0으로 뭉개지 않는다).
 *  - 라벨은 기준 시각까지 꽉 찬 시간을 내림한 값이다. 52.4시간 전 이벤트는 `D-52h`,
 *    0.5시간 전 이벤트는 `D-0h`다. 없는 시간을 부풀리지 않는다.
 *  - 확인 상태는 입력이 준 값 그대로다. 주지 않으면 「미확인」으로 둔다.
 *  - 같은 창에 여러 축이 함께 잡혔다는 사실이 인과나 예측을 뜻하지 않는다는 점을 note 에 적는다.
 *
 * LLM 호출 0건, 유료 API 호출 0건, React·네트워크·저장소 없음.
 * 화면은 `src/components/globe/UnifiedPreEventTimelineCard.tsx`다.
 */

import { toEpochMs } from "@/lib/convergenceScoring";
import type { LabelLanguage } from "@/lib/layerPrefs";

/* ── 기본값 ─────────────────────────────────────────────────── */

/** 기준 시각 앞으로 볼 창(시간) — 72시간 */
export const UNIFIED_TIMELINE_DEFAULT_WINDOW_HOURS = 72;
/** 버킷 크기(시간) — 1시간마다 D-52h·D-14h·D-0h 처럼 한 줄씩 */
export const UNIFIED_TIMELINE_DEFAULT_BUCKET_HOURS = 1;
/** 남겨 둘 원문 링크 최대 길이 */
export const UNIFIED_TIMELINE_MAX_URL_LENGTH = 2048;

/* ── 축 정의 ───────────────────────────────────────────────── */

export type PreEventAxisId =
  | "travel_advisory"
  | "tanker_surge"
  | "racetrack"
  | "airspace_emptying"
  | "bgp_anomaly"
  | "ais_going_dark"
  | "market_fear"
  | "state_media_shift"
  | "official_tone"
  | "convergence_flash"
  | "breaking_news";

export type PreEventAxisDef = {
  id: PreEventAxisId;
  labelKo: string;
  labelEn: string;
};

/** 통합 타임라인이 받는 감지 축 목록. 모르는 축 문자열이 와도 버리지 않고 그대로 라벨로 쓴다. */
export const PRE_EVENT_AXES: readonly PreEventAxisDef[] = [
  { id: "travel_advisory", labelKo: "여행경보 급상향", labelEn: "Travel advisory escalation" },
  { id: "tanker_surge", labelKo: "공중급유기·VIP 집결", labelEn: "Tanker / VIP surge" },
  { id: "racetrack", labelKo: "원형 체공", labelEn: "Racetrack orbit" },
  { id: "airspace_emptying", labelKo: "공역 텅 빔", labelEn: "Airspace emptying" },
  { id: "bgp_anomaly", labelKo: "BGP 라우팅 이상", labelEn: "BGP routing anomaly" },
  { id: "ais_going_dark", labelKo: "AIS 신호 끊김", labelEn: "AIS going dark" },
  { id: "market_fear", labelKo: "시장 공포 지표 급등", labelEn: "Market fear spike" },
  { id: "state_media_shift", labelKo: "국영통신사 동시 논조 변화", labelEn: "State media synchronized tone shift" },
  { id: "official_tone", labelKo: "공식 성명 어조 급변", labelEn: "Official statement tone shift" },
  { id: "convergence_flash", labelKo: "수렴 경보", labelEn: "Convergence flash" },
  { id: "breaking_news", labelKo: "속보", labelEn: "Breaking news" },
];

const PRE_EVENT_AXIS_BY_ID: ReadonlyMap<string, PreEventAxisDef> = new Map(
  PRE_EVENT_AXES.map((axis) => [axis.id, axis]),
);

export type PreEventAxisLabel = { ko: string; en: string };

/** 축 라벨. 정의 테이블에 없으면 축 문자열을 그대로 돌려준다 — 없는 이름을 만들지 않는다. */
export function preEventAxisLabel(axis: string): PreEventAxisLabel {
  const found = PRE_EVENT_AXIS_BY_ID.get(axis);
  return found ? { ko: found.labelKo, en: found.labelEn } : { ko: axis, en: axis };
}

/* ── 확인 상태 ─────────────────────────────────────────────── */

export type PreEventConfirmation = "confirmed" | "reported" | "unconfirmed";

export const PRE_EVENT_CONFIRMATION_LABELS: Record<PreEventConfirmation, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  reported: { ko: "보도", en: "Reported" },
  unconfirmed: { ko: "미확인", en: "Unconfirmed" },
};

export function preEventConfirmationLabel(confirmation: PreEventConfirmation, lang: LabelLanguage): string {
  const labels = PRE_EVENT_CONFIRMATION_LABELS[confirmation] ?? PRE_EVENT_CONFIRMATION_LABELS.unconfirmed;
  return lang === "en" ? labels.en : labels.ko;
}

function normalizeConfirmation(value: unknown): PreEventConfirmation | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (v === "confirmed" || v === "verified" || v === "official") return "confirmed";
  if (v === "reported" || v === "media" || v === "cross-checked" || v === "crosschecked") return "reported";
  if (v === "unconfirmed" || v === "unverified" || v === "claimed" || v === "single-source") {
    return "unconfirmed";
  }
  return null;
}

/** 입력의 확인 상태를 정한다. 명시 confirmation 이 먼저, 다음 verified, 다음 sourceTier 1 순. 없으면 미확인. */
export function resolvePreEventConfirmation(
  event: Pick<UnifiedPreEventInput, "confirmation" | "verified" | "sourceTier">,
): PreEventConfirmation {
  const explicit = normalizeConfirmation(event.confirmation);
  if (explicit) return explicit;
  if (event.verified === true) return "confirmed";
  const tier = event.sourceTier;
  if (tier === 1) return "confirmed";
  if (typeof tier === "string") {
    const t = tier.trim().toLowerCase();
    if (t === "1" || t === "tier1" || t === "tier-1" || t === "t1") return "confirmed";
  }
  return "unconfirmed";
}

/** https 주소만 남긴다. 다른 스킴은 null — 링크로 그리지 않는다. */
export function normalizePreEventUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > UNIFIED_TIMELINE_MAX_URL_LENGTH) return null;
  if (!/^https:\/\/[^\s]+$/i.test(trimmed)) return null;
  return trimmed;
}

/* ── 입력 ──────────────────────────────────────────────────── */

export type UnifiedPreEventInput = {
  id?: string | null;
  /** 어느 감지 축이 잡았나 — PRE_EVENT_AXES의 id. 모르는 문자열도 그대로 라벨이 된다 */
  axis: string;
  /** 관측 시각 — epoch ms(1e11 미만 숫자는 초) 또는 ISO 8601 */
  at: number | string;
  /** 관측 사실 한 줄. 비어 있으면 버린다 */
  title: string;
  /** 출처 이름 */
  source?: string | null;
  /** 원문 링크 — https 주소만 남기고 나머지는 null */
  url?: string | null;
  /** 확인 상태 — 없으면 「미확인」 */
  confirmation?: PreEventConfirmation | string | null;
  /** true · sourceTier 1 이면 confirmed 로 본다(명시 confirmation 이 우선) */
  verified?: boolean | null;
  sourceTier?: number | string | null;
};

export type UnifiedPreEventTimelineOptions = {
  /** 기준 시각 앞으로 볼 창(시간) — 기본 72 */
  windowHours?: number;
  /** 버킷 크기(시간) — 기본 1 */
  bucketHours?: number;
};

/* ── 출력 ──────────────────────────────────────────────────── */

export type UnifiedPreEventTimelineEntry = {
  id: string | null;
  axis: string;
  axisLabelKo: string;
  axisLabelEn: string;
  at: number;
  atIso: string;
  /** 기준 시각까지 남은 시간(시간 단위, 소수 둘째 자리까지) */
  hoursBefore: number;
  /** 버킷 라벨 — `D-52h` */
  relativeLabel: string;
  /** 버킷의 기준 시각 쪽 경계(시간). bucketHours=1이면 52는 52~53시간 전 구간 */
  bucketHoursBefore: number;
  title: string;
  source: string | null;
  url: string | null;
  confirmation: PreEventConfirmation;
  /** 이 축에서 기준 시각에 가장 가까운 이벤트인가 */
  isAxisLatest: boolean;
};

export type UnifiedPreEventTimelineBucket = {
  /** 버킷의 기준 시각 쪽 경계(시간) */
  bucketHoursBefore: number;
  relativeLabel: string;
  /** 버킷의 이른 끝(anchor − (bucketHoursBefore + bucketHours)h) */
  fromMs: number;
  /** 버킷의 늦은 끝(anchor − bucketHoursBefore h, 배타) */
  toMs: number;
  /** 시간 오름차순(이른 것 먼저) */
  entries: UnifiedPreEventTimelineEntry[];
  /** 이 버킷에 나타난 축 (등장 순) */
  axes: string[];
};

export type UnifiedPreEventAxisSummary = {
  axis: string;
  axisLabelKo: string;
  axisLabelEn: string;
  eventCount: number;
  firstAt: number;
  lastAt: number;
  /** 이 축의 대표 관측(가장 최근) 1건 */
  representative: {
    title: string;
    at: number;
    atIso: string;
    relativeLabel: string;
    source: string | null;
    url: string | null;
    confirmation: PreEventConfirmation;
  };
};

export type UnifiedPreEventTimeline = {
  anchorTimeMs: number;
  anchorIso: string;
  windowHours: number;
  bucketHours: number;
  /** 창 안에 등장한 서로 다른 축 개수 */
  distinctAxesCount: number;
  totalEvents: number;
  /** 시간 오름차순 (D-72h → D-0h) */
  entries: UnifiedPreEventTimelineEntry[];
  /** 시간 오름차순(이른 버킷 먼저) — 관측이 있는 버킷만 */
  buckets: UnifiedPreEventTimelineBucket[];
  /** 축별 대표 사실 — 기준 시각에 가까운 축 먼저 */
  axes: UnifiedPreEventAxisSummary[];
  /** 기본 11축 가운데 이 창에 관측 이벤트가 없는 축. 억지로 채우지 않는다 */
  axesWithoutEvents: PreEventAxisId[];
  ignored: {
    invalidEvent: number;
    invalidTimestamp: number;
    afterAnchor: number;
    beforeWindow: number;
  };
  summary: { ko: string; en: string };
  note: { ko: string; en: string };
};

export const UNIFIED_TIMELINE_NOTE = {
  ko: "실제 관측 이벤트만 시간 순으로 놓는다. 이벤트가 없는 축은 비워 둔다. 같은 창에 여러 축이 함께 잡혔다는 사실은 인과나 예측을 뜻하지 않는다.",
  en: "Only observed events are placed in time order. Axes with no observed event are left blank. Several axes appearing in the same window does not establish causation or prediction.",
} as const;

/* ── 라벨 도우미 ───────────────────────────────────────────── */

/** 기준 시각까지 꽉 찬 시간(내림)을 버킷 경계로 내린다. 52.4h 전 → 52 (bucketHours=1) */
export function timelineBucketHoursBefore(hoursBefore: number, bucketHours: number): number {
  const size = Number.isFinite(bucketHours) && bucketHours > 0 ? bucketHours : 1;
  const raw = Math.floor(hoursBefore / size) * size;
  // 0.5 같은 소수 버킷에서 부동소수 찌꺼기를 남기지 않는다.
  return Math.round(raw * 1000) / 1000;
}

/** `D-52h` 라벨. 음수는 0으로 본다(기준 시각 뒤 이벤트는 이미 걸러진다) */
export function formatRelativeDLabel(bucketHoursBefore: number): string {
  const safe = Number.isFinite(bucketHoursBefore) && bucketHoursBefore > 0 ? bucketHoursBefore : 0;
  return `D-${safe}h`;
}

function positiveOr(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function axisOrder(axis: string): number {
  const idx = PRE_EVENT_AXES.findIndex((def) => def.id === axis);
  return idx < 0 ? PRE_EVENT_AXES.length : idx;
}

function buildTimelineSummary(
  entries: readonly UnifiedPreEventTimelineEntry[],
  distinctAxesCount: number,
  windowHours: number,
): { ko: string; en: string } {
  const total = entries.length;
  if (total === 0) {
    return {
      ko: `기준 시각(D-0h)까지 ${windowHours}시간 창에 관측된 이벤트가 없다. 관측이 없다는 것이 징후가 없었다는 뜻은 아니다.`,
      en: `No observed event falls in the ${windowHours}-hour window ending at the anchor (D-0h). No observation does not mean no signal existed.`,
    };
  }
  const first = entries[0]!;
  const last = entries[total - 1]!;
  const firstLabel = preEventAxisLabel(first.axis);
  const lastLabel = preEventAxisLabel(last.axis);
  return {
    ko: `기준 시각(D-0h)까지 ${windowHours}시간 창에 독립 축 ${distinctAxesCount}개 · 관측 이벤트 ${total}건이 잡혔다. 가장 이른 징후는 ${first.relativeLabel}(${firstLabel.ko}), 가장 최근은 ${last.relativeLabel}(${lastLabel.ko})다.`,
    en: `${distinctAxesCount} independent axes and ${total} observed events in the ${windowHours}-hour window ending at the anchor (D-0h). Earliest signal ${first.relativeLabel} (${firstLabel.en}), latest ${last.relativeLabel} (${lastLabel.en}).`,
  };
}

/* ── 조립 ──────────────────────────────────────────────────── */

type NormalizedEvent = {
  id: string | null;
  axis: string;
  at: number;
  title: string;
  source: string | null;
  url: string | null;
  confirmation: PreEventConfirmation;
};

/**
 * 기준 시각(anchorTimeMs) 앞 windowHours 창에 실제 관측 이벤트를 시간 순(D-72h → D-0h)으로 맞춘다.
 * 기준 시각이 숫자가 아니거나 날짜 범위를 벗어나면 null.
 */
export function buildUnifiedPreEventTimeline(
  events: readonly UnifiedPreEventInput[] | null | undefined,
  anchorTimeMs: number,
  options: UnifiedPreEventTimelineOptions = {},
): UnifiedPreEventTimeline | null {
  // Date 범위(±8.64e15 ms)를 벗어난 기준 시각은 해석할 수 없다.
  if (
    typeof anchorTimeMs !== "number" ||
    !Number.isFinite(anchorTimeMs) ||
    Math.abs(anchorTimeMs) > 8_640_000_000_000_000
  ) {
    return null;
  }
  const windowHours = positiveOr(options.windowHours, UNIFIED_TIMELINE_DEFAULT_WINDOW_HOURS);
  const bucketHours = positiveOr(options.bucketHours, UNIFIED_TIMELINE_DEFAULT_BUCKET_HOURS);
  const windowMs = windowHours * 3_600_000;
  const windowStartMs = anchorTimeMs - windowMs;

  const ignored = { invalidEvent: 0, invalidTimestamp: 0, afterAnchor: 0, beforeWindow: 0 };
  const normalized: NormalizedEvent[] = [];

  for (const raw of events ?? []) {
    if (!raw || typeof raw !== "object") {
      ignored.invalidEvent += 1;
      continue;
    }
    const axis = typeof raw.axis === "string" ? raw.axis.trim() : "";
    const title = typeof raw.title === "string" ? raw.title.replace(/\s+/g, " ").trim() : "";
    if (axis === "" || title === "") {
      ignored.invalidEvent += 1;
      continue;
    }
    const at = toEpochMs(raw.at);
    if (at == null) {
      ignored.invalidTimestamp += 1;
      continue;
    }
    if (at > anchorTimeMs) {
      ignored.afterAnchor += 1;
      continue;
    }
    if (at < windowStartMs) {
      ignored.beforeWindow += 1;
      continue;
    }
    const source =
      typeof raw.source === "string" && raw.source.trim() !== ""
        ? raw.source.replace(/\s+/g, " ").trim()
        : null;
    normalized.push({
      id: typeof raw.id === "string" && raw.id.trim() !== "" ? raw.id.trim() : null,
      axis,
      at,
      title,
      source,
      url: normalizePreEventUrl(raw.url),
      confirmation: resolvePreEventConfirmation(raw),
    });
  }

  // 시간 오름차순(이른 것 먼저). 같은 시각이면 축 정의 순서, id, 제목 순으로 고정한다.
  normalized.sort(
    (a, b) =>
      a.at - b.at ||
      axisOrder(a.axis) - axisOrder(b.axis) ||
      (a.id ?? "").localeCompare(b.id ?? "") ||
      a.title.localeCompare(b.title),
  );

  // 축별 가장 늦은 관측 시각 — isAxisLatest 표시에 쓴다.
  const latestAtByAxis = new Map<string, number>();
  for (const event of normalized) latestAtByAxis.set(event.axis, event.at);

  const entries: UnifiedPreEventTimelineEntry[] = normalized.map((event) => {
    const hoursBeforeRaw = (anchorTimeMs - event.at) / 3_600_000;
    const bucketHoursBefore = timelineBucketHoursBefore(hoursBeforeRaw, bucketHours);
    const label = preEventAxisLabel(event.axis);
    return {
      id: event.id,
      axis: event.axis,
      axisLabelKo: label.ko,
      axisLabelEn: label.en,
      at: event.at,
      atIso: new Date(event.at).toISOString(),
      hoursBefore: Math.round(hoursBeforeRaw * 100) / 100,
      relativeLabel: formatRelativeDLabel(bucketHoursBefore),
      bucketHoursBefore,
      title: event.title,
      source: event.source,
      url: event.url,
      confirmation: event.confirmation,
      isAxisLatest: latestAtByAxis.get(event.axis) === event.at,
    };
  });

  const bucketMap = new Map<number, UnifiedPreEventTimelineBucket>();
  for (const entry of entries) {
    const key = entry.bucketHoursBefore;
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = {
        bucketHoursBefore: key,
        relativeLabel: formatRelativeDLabel(key),
        fromMs: anchorTimeMs - (key + bucketHours) * 3_600_000,
        toMs: anchorTimeMs - key * 3_600_000,
        entries: [],
        axes: [],
      };
      bucketMap.set(key, bucket);
    }
    bucket.entries.push(entry);
    if (!bucket.axes.includes(entry.axis)) bucket.axes.push(entry.axis);
  }
  // 이른 버킷(큰 시간) → 늦은 버킷(D-0h) 순
  const buckets = [...bucketMap.values()].sort((a, b) => b.bucketHoursBefore - a.bucketHoursBefore);

  type AxisAccum = { count: number; firstAt: number; lastAt: number; lastEntry: UnifiedPreEventTimelineEntry };
  const axisAccum = new Map<string, AxisAccum>();
  for (const entry of entries) {
    const cur = axisAccum.get(entry.axis);
    if (!cur) {
      axisAccum.set(entry.axis, { count: 1, firstAt: entry.at, lastAt: entry.at, lastEntry: entry });
    } else {
      cur.count += 1;
      cur.lastAt = entry.at;
      cur.lastEntry = entry;
    }
  }
  const axes: UnifiedPreEventAxisSummary[] = [...axisAccum.entries()]
    .map(([axis, acc]) => {
      const label = preEventAxisLabel(axis);
      const rep = acc.lastEntry;
      return {
        axis,
        axisLabelKo: label.ko,
        axisLabelEn: label.en,
        eventCount: acc.count,
        firstAt: acc.firstAt,
        lastAt: acc.lastAt,
        representative: {
          title: rep.title,
          at: rep.at,
          atIso: rep.atIso,
          relativeLabel: rep.relativeLabel,
          source: rep.source,
          url: rep.url,
          confirmation: rep.confirmation,
        },
      };
    })
    .sort(
      (a, b) =>
        b.lastAt - a.lastAt ||
        axisOrder(a.axis) - axisOrder(b.axis) ||
        a.axis.localeCompare(b.axis),
    );

  const observedAxes = new Set(entries.map((entry) => entry.axis));
  const axesWithoutEvents = PRE_EVENT_AXES.filter((axis) => !observedAxes.has(axis.id)).map(
    (axis) => axis.id,
  );

  return {
    anchorTimeMs,
    anchorIso: new Date(anchorTimeMs).toISOString(),
    windowHours,
    bucketHours,
    distinctAxesCount: observedAxes.size,
    totalEvents: entries.length,
    entries,
    buckets,
    axes,
    axesWithoutEvents,
    ignored,
    summary: buildTimelineSummary(entries, observedAxes.size, windowHours),
    note: { ...UNIFIED_TIMELINE_NOTE },
  };
}

