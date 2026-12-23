/**
 * Pro 버튼 퍼널 — 이벤트 이름과 집계 한곳.
 *
 * 클라이언트(`proFunnelClient`), `/api/track`, 관리자 조회(`/api/admin/pro-funnel-stats`),
 * cron 워커(`/pro-funnel-stats`)가 모두 이 파일의 이벤트 목록과 집계 함수를 쓴다.
 * 여기서는 Node 전용 API를 쓰지 않는다 — Cloudflare Worker(Workers 런타임)에서도 그대로 번들된다.
 *
 * 개인식별 정보는 저장하지 않는다. "몇 명이 눌렀는지(고유 인원)"는 `/api/track`이 요청 IP+UA를
 * 단방향 SHA-256 해시(`visitorHash`)로 접어 `meta_json`에 함께 남긴 값으로만 센다.
 */

export const PRO_FUNNEL_EVENTS = [
  "pro_gate_click",
  "pro_free_preview_click",
  "pro_earlybird_modal_open",
  "pro_checkout_click",
  "pro_waitlist_submit",
] as const;

export type ProFunnelEvent = (typeof PRO_FUNNEL_EVENTS)[number];

export const PRO_FUNNEL_EVENT_SET: ReadonlySet<string> = new Set(PRO_FUNNEL_EVENTS);

export function isProFunnelEvent(event: string): event is ProFunnelEvent {
  return PRO_FUNNEL_EVENT_SET.has(event);
}

/** `meta_json` 안에 남기는 익명 방문자 해시 필드 이름 */
export const VISITOR_HASH_FIELD = "visitorHash";

/** feature별 클릭 분포를 세는 이벤트 — 잠금 줄의 두 갈래(유료·무료) */
export const PRO_FUNNEL_FEATURE_EVENTS: ReadonlySet<string> = new Set([
  "pro_gate_click",
  "pro_free_preview_click",
]);

export const PRO_FUNNEL_WINDOW_KEYS = ["24h", "7d", "all"] as const;
export type ProFunnelWindowKey = (typeof PRO_FUNNEL_WINDOW_KEYS)[number];

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** null = 창 제한 없음(전체) */
export const PRO_FUNNEL_WINDOW_MS: Record<ProFunnelWindowKey, number | null> = {
  "24h": DAY_MS,
  "7d": 7 * DAY_MS,
  all: null,
};

/** 클라이언트 meta에서 받는 값의 상한 — 임의 문자열 적재 방지 */
const PRO_META_MAX_KEYS = 6;
const PRO_META_MAX_VALUE_LENGTH = 120;
const PRO_META_KEY_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/;

export type ProFunnelMetaValue = string | number | boolean;

/**
 * Pro 이벤트 meta를 허용된 모양으로만 줄인다.
 * 클라이언트가 보낸 `visitorHash`는 버린다 — 해시는 서버가 요청 헤더로만 만든다.
 */
export function sanitizeProFunnelMeta(meta: unknown): Record<string, ProFunnelMetaValue> {
  const out: Record<string, ProFunnelMetaValue> = {};
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return out;
  let accepted = 0;
  for (const [key, value] of Object.entries(meta as Record<string, unknown>)) {
    if (key === VISITOR_HASH_FIELD) continue;
    if (!PRO_META_KEY_RE.test(key)) continue;
    if (typeof value === "string") {
      const trimmed = value.trim().slice(0, PRO_META_MAX_VALUE_LENGTH);
      if (!trimmed) continue;
      out[key] = trimmed;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = value;
    } else if (typeof value === "boolean") {
      out[key] = value;
    } else {
      continue;
    }
    accepted += 1;
    if (accepted >= PRO_META_MAX_KEYS) break;
  }
  return out;
}

/** `ui_events` 한 행 중 집계에 쓰는 부분 */
export type ProFunnelUiEventRow = {
  id?: number | null;
  event: string;
  metaJson: string | null;
  createdAt: string;
};

export type ProFunnelFeatureCount = {
  feature: string;
  totalEvents: number;
  uniqueVisitors: number;
};

export type ProFunnelFeatureClick = {
  feature: string;
  totalEvents: number;
  uniqueVisitors: number;
  proGateClicks: number;
  proFreePreviewClicks: number;
};

export type ProFunnelEventStats = {
  totalEvents: number;
  uniqueVisitors: number;
  features: ProFunnelFeatureCount[];
};

export type ProFunnelWindowStats = {
  window: ProFunnelWindowKey;
  totalEvents: number;
  uniqueVisitors: number;
  events: Record<ProFunnelEvent, ProFunnelEventStats>;
  featureClicks: ProFunnelFeatureClick[];
};

export type ProFunnelStats = {
  generatedAt: string;
  windows: Record<ProFunnelWindowKey, ProFunnelWindowStats>;
};

const UNKNOWN_FEATURE = "(unknown)";

/**
 * SQLite `datetime('now')` 형식("YYYY-MM-DD HH:MM:SS", UTC)과 ISO 문자열을 ms로.
 * 시간대 표기가 없는 값은 UTC로 읽는다 — 로컬 시간으로 읽으면 창 경계가 흔들린다.
 */
export function parseUiEventTime(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;
  const naive = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/.exec(s);
  const iso = naive ? `${naive[1]}T${naive[2]}Z` : s;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

type ParsedMeta = {
  visitorKey: string;
  feature: string | null;
};

function parseMeta(metaJson: string | null | undefined, fallbackKey: string): ParsedMeta {
  let visitorKey = fallbackKey;
  let feature: string | null = null;
  if (metaJson) {
    try {
      const parsed = JSON.parse(metaJson) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const hash = obj[VISITOR_HASH_FIELD];
        if (typeof hash === "string" && /^[0-9a-f]{8,128}$/i.test(hash)) {
          visitorKey = `v:${hash.toLowerCase()}`;
        }
        const f = obj.feature;
        if (typeof f === "string" && f.trim()) {
          feature = f.trim().slice(0, PRO_META_MAX_VALUE_LENGTH);
        }
      }
    } catch {
      // 잘못된 JSON — 방문자 키는 행 단위 폴백을 쓴다
    }
  }
  return { visitorKey, feature };
}

type WindowAccumulator = {
  totalEvents: number;
  visitors: Set<string>;
  eventTotal: Record<ProFunnelEvent, number>;
  eventVisitors: Record<ProFunnelEvent, Set<string>>;
  eventFeatureTotals: Record<string, Map<string, number>>;
  eventFeatureVisitors: Record<string, Map<string, Set<string>>>;
  featureTotals: Map<string, { total: number; gate: number; free: number }>;
  featureVisitors: Map<string, Set<string>>;
};

function emptyEventRecord<T>(make: () => T): Record<ProFunnelEvent, T> {
  const out = {} as Record<ProFunnelEvent, T>;
  for (const event of PRO_FUNNEL_EVENTS) out[event] = make();
  return out;
}

function makeAccumulator(): WindowAccumulator {
  const featureMaps = () => {
    const out: Record<string, Map<string, number>> = {};
    for (const ev of PRO_FUNNEL_FEATURE_EVENTS) out[ev] = new Map();
    return out;
  };
  const featureSets = () => {
    const out: Record<string, Map<string, Set<string>>> = {};
    for (const ev of PRO_FUNNEL_FEATURE_EVENTS) out[ev] = new Map();
    return out;
  };
  return {
    totalEvents: 0,
    visitors: new Set(),
    eventTotal: emptyEventRecord(() => 0),
    eventVisitors: emptyEventRecord(() => new Set<string>()),
    eventFeatureTotals: featureMaps(),
    eventFeatureVisitors: featureSets(),
    featureTotals: new Map(),
    featureVisitors: new Map(),
  };
}

function addToSetMap(map: Map<string, Set<string>>, key: string, value: string): void {
  let set = map.get(key);
  if (!set) {
    set = new Set();
    map.set(key, set);
  }
  set.add(value);
}

function addToCountMap(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function buildWindowStats(
  window: ProFunnelWindowKey,
  acc: WindowAccumulator,
): ProFunnelWindowStats {
  const events = {} as Record<ProFunnelEvent, ProFunnelEventStats>;
  for (const event of PRO_FUNNEL_EVENTS) {
    let features: ProFunnelFeatureCount[] = [];
    if (PRO_FUNNEL_FEATURE_EVENTS.has(event)) {
      const totals = acc.eventFeatureTotals[event];
      const visitors = acc.eventFeatureVisitors[event];
      features = [...totals.keys()]
        .map((feature) => ({
          feature,
          totalEvents: totals.get(feature) ?? 0,
          uniqueVisitors: visitors.get(feature)?.size ?? 0,
        }))
        .sort(
          (a, b) =>
            b.totalEvents - a.totalEvents ||
            b.uniqueVisitors - a.uniqueVisitors ||
            a.feature.localeCompare(b.feature),
        );
    }
    events[event] = {
      totalEvents: acc.eventTotal[event],
      uniqueVisitors: acc.eventVisitors[event].size,
      features,
    };
  }

  const featureClicks: ProFunnelFeatureClick[] = [...acc.featureTotals.entries()]
    .map(([feature, counts]) => ({
      feature,
      totalEvents: counts.total,
      uniqueVisitors: acc.featureVisitors.get(feature)?.size ?? 0,
      proGateClicks: counts.gate,
      proFreePreviewClicks: counts.free,
    }))
    .sort(
      (a, b) =>
        b.totalEvents - a.totalEvents ||
        b.uniqueVisitors - a.uniqueVisitors ||
        a.feature.localeCompare(b.feature),
    );

  return {
    window,
    totalEvents: acc.totalEvents,
    uniqueVisitors: acc.visitors.size,
    events,
    featureClicks,
  };
}

/**
 * `ui_events`의 Pro 퍼널 행을 24h / 7d / 전체 창으로 접는다.
 *
 * - `totalEvents`: 행 수
 * - `uniqueVisitors`: `meta_json.visitorHash`가 서로 다른 값의 수.
 *   해시가 없는 옛 행(또는 해시 없는 요청)은 합칠 키가 없으므로 행마다 다른 방문자(`row:<id>`)로 센다.
 * - `featureClicks`: `pro_gate_click`·`pro_free_preview_click`의 `meta.feature`별 클릭 분포.
 */
export function aggregateProFunnelStats(
  rows: readonly ProFunnelUiEventRow[],
  now: Date | number = Date.now(),
): ProFunnelStats {
  const nowMs = typeof now === "number" ? now : now.getTime();
  const accs: Record<ProFunnelWindowKey, WindowAccumulator> = {
    "24h": makeAccumulator(),
    "7d": makeAccumulator(),
    all: makeAccumulator(),
  };

  rows.forEach((row, index) => {
    if (!isProFunnelEvent(row.event)) return;
    const event = row.event;
    const fallbackKey =
      typeof row.id === "number" && Number.isFinite(row.id)
        ? `row:${row.id}`
        : `row:${index}:${row.createdAt}`;
    const { visitorKey, feature } = parseMeta(row.metaJson, fallbackKey);
    const ts = parseUiEventTime(row.createdAt);

    for (const window of PRO_FUNNEL_WINDOW_KEYS) {
      const span = PRO_FUNNEL_WINDOW_MS[window];
      if (span !== null) {
        if (ts === null || ts < nowMs - span) continue;
      }
      const acc = accs[window];
      acc.totalEvents += 1;
      acc.visitors.add(visitorKey);
      acc.eventTotal[event] += 1;
      acc.eventVisitors[event].add(visitorKey);

      if (PRO_FUNNEL_FEATURE_EVENTS.has(event)) {
        const f = feature ?? UNKNOWN_FEATURE;
        addToCountMap(acc.eventFeatureTotals[event], f);
        addToSetMap(acc.eventFeatureVisitors[event], f, visitorKey);

        let counts = acc.featureTotals.get(f);
        if (!counts) {
          counts = { total: 0, gate: 0, free: 0 };
          acc.featureTotals.set(f, counts);
        }
        counts.total += 1;
        if (event === "pro_gate_click") counts.gate += 1;
        else counts.free += 1;
        addToSetMap(acc.featureVisitors, f, visitorKey);
      }
    }
  });

  return {
    generatedAt: new Date(nowMs).toISOString(),
    windows: {
      "24h": buildWindowStats("24h", accs["24h"]),
      "7d": buildWindowStats("7d", accs["7d"]),
      all: buildWindowStats("all", accs.all),
    },
  };
}
