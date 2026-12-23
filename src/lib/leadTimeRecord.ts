/**
 * 공개 선행 적중 기록(Track Record) — 선행신호가 후속 속보보다 실제로 얼마나 먼저였는지.
 *
 * 재료는 `retroactive_followup_watches`(0062)의 «발동한» 줄이다. 브라우저가 올린 선행신호
 * (`watch_json` = RetroFollowupEntry)를 5분 크론이 사이트의 속보와 맞춰 웹 푸시를 보낸 순간
 * (`fired_at`, `fired_news_json` = RetroNewsItem)이 한 벌이다.
 *
 * 지키는 것
 *  - 지어내지 않는다. 발동한 줄이 없으면 「실측 매칭 수집 중 (0건)」이다. 0을 숫자로 채우거나
 *    가짜 예시로 표를 채우지 않는다.
 *  - 같은 신호(`watch_id`)가 구독자 수만큼 여러 줄로 쌓인다. 공개 기록은 **신호 하나를 한 건**으로
 *    센다(중복 제거). 한 신호에 다른 후속 속보가 붙었다면 더 이른 속보(가장 보수적인 시차)를 쓴다.
 *  - 개인정보(구독자 client_key·푸시 endpoint·행 id)는 읽지도 내보내지도 않는다. 입력에서
 *    `watchId`·`watchJson`·`firedAt`·`firedNewsJson` 네 칸만 본다.
 *  - 시차(`leadMinutes`)는 «후속 속보의 발행 시각 − 선행신호가 알림으로 뜬 시각»이다. 서버가
 *    매칭을 돌린 시각(`detectedAt`)은 따로 두고 선행 시차에 섞지 않는다(크론 주기만큼 부풀려지므로).
 *  - 인과를 단정하지 않는다. 문장은 `buildRetroInsight`·`RETRO_COPY`와 같은 «연관 가능성» 어조다.
 *
 * React·네트워크·저장소에 기대지 않는 순수 함수만 둔다. D1 조회는 `leadTimeRecordStore`(Next)와
 * `workers/cron-ingest/src/leadTimeRecord.ts`(cron 워커)가 맡는다.
 */

import { safeHttpUrl } from "./safeHttpUrl";
import {
  buildRetroInsight,
  parseRetroFollowupEntry,
  retroRelationOf,
  type RetroEventGroup,
  type RetroFollowupEntry,
  type RetroRelation,
  type RetroSignalKind,
} from "./retroactiveFollowup";

/* ── 상수 ─────────────────────────────────────────────────────── */

/** 공개 응답에 싣는 개별 기록 기본 상한 */
export const LEAD_TIME_DEFAULT_LIMIT = 50;
/** 공개 응답에 싣는 개별 기록 최대 상한 */
export const LEAD_TIME_MAX_CASES = 100;
/** D1에서 한 번에 읽는 발동 줄 상한 — 구독자 중복을 걷어내기 전 원본 줄 수 */
export const LEAD_TIME_ROW_LIMIT = 2000;

/** 0건일 때 화면·API가 쓰는 정직한 문구 */
export const LEAD_TIME_COLLECTING = {
  ko: "실측 매칭 수집 중 (0건)",
  en: "Collecting real matched records (0)",
} as const;

/* ── 타입 ─────────────────────────────────────────────────────── */

/**
 * D1 `retroactive_followup_watches`에서 읽는 네 칸만. `client_key`·`push_endpoint`·`id`는
 * 여기에 없다 — 실수로 넘어와도 아래 함수들이 읽지 않는다.
 */
export type LeadTimeRawRow = {
  watchId: string;
  watchJson: string;
  firedAt: string | null;
  firedNewsJson: string | null;
};

export type LeadTimeCase = {
  /** 선행신호 id (`watch_id`) — 개인 식별자가 아니라 사건 식별자 */
  id: string;
  kind: RetroSignalKind;
  eventGroup: RetroEventGroup;
  titleKo: string;
  titleEn: string;
  provider: string | null;
  /** 선행신호가 알림으로 뜬 시각 (epoch ms) */
  signalAt: number;
  /** 매칭된 후속 속보의 발행 시각 (epoch ms) */
  matchedNewsAt: number;
  /** 서버 크론이 매칭을 돌려 푸시를 보낸 시각 (epoch ms, 없으면 null) */
  detectedAt: number | null;
  /** matchedNewsAt − signalAt (ms) */
  leadMs: number;
  /** 반올림한 분 단위 선행 시차. 음수면 속보가 먼저였다 */
  leadMinutes: number;
  /** 1분 이상 앞섰는가 — 평균 선행 시간은 이 건들로만 낸다 */
  ahead: boolean;
  newsTitle: string;
  newsSource: string | null;
  newsUrl: string | null;
  signalUrl: string | null;
  relation: RetroRelation;
  insightKo: string;
  insightEn: string;
  moveDirection: RetroFollowupEntry["moveDirection"];
  moveDelta: number | null;
};

export type LeadTimeKindCounts = Record<RetroSignalKind, number>;

export type LeadTimeSummary = {
  /** 중복을 걷어낸 실측 매칭 건수(전체) */
  verifiedCount: number;
  /** 그중 1분 이상 선행한 건수 */
  aheadCount: number;
  /** 선행한 건들의 평균 선행 분(소수 한 자리). 없으면 null */
  averageLeadMinutes: number | null;
  medianLeadMinutes: number | null;
  maxLeadMinutes: number | null;
  byKind: LeadTimeKindCounts;
};

/** 5분 크론이 선행신호 대기열을 훑는 주기(분) — `workers/cron-ingest`의 FAST_ALERT_CRON과 같다 */
export const LEAD_TIME_SCAN_INTERVAL_MINUTES = 5;
/** 마지막 스캔 시각이 이보다 오래되면 「가동 중」이라고 적지 않는다 */
export const LEAD_TIME_LOOP_FRESH_MS = 3 * LEAD_TIME_SCAN_INTERVAL_MINUTES * 60_000;

export type LeadTimeWatchLoop = {
  /** 지금 후속 속보를 기다리는 고유 선행신호 수(구독자 중복 제거). 저장소를 못 읽었으면 null */
  activeWatches: number | null;
  /** 5분 크론이 대기열을 마지막으로 훑은 시각(ISO). 기록이 없으면 null */
  lastScanAt: string | null;
  scanIntervalMinutes: number;
};

export type LeadTimeBaselineState = "collecting" | "active" | "stale" | "unavailable";

export type LeadTimeBaselineStatus = {
  /** collecting = 아직 0행 · active = 최근 2일 안에 적재 · stale = 적재가 오래됨 · unavailable = 못 읽음 */
  state: LeadTimeBaselineState;
  rows: number | null;
  metrics: number | null;
  firstDay: string | null;
  latestDay: string | null;
  lastWrittenAt: string | null;
};

export type LeadTimeRecordPayload = {
  ok: boolean;
  fetchedAt: string;
  /** live = 발동 기록 있음 · collecting = 표는 있으나 0건 · unavailable = 저장소를 못 읽음 */
  status: "live" | "collecting" | "unavailable";
  /** 중복을 걷어낸 전체 건수 (cases 는 limit 로 잘린 목록) */
  total: number;
  cases: LeadTimeCase[];
  summary: LeadTimeSummary;
  /** 지금 돌고 있는 선행 감시 루프 — 발동 0건이어도 이 값으로 가동 여부를 보여 준다 */
  loop?: LeadTimeWatchLoop;
  /** 평시 대비 기준선(`signal_baseline_daily`) 수집 상태 */
  baseline?: LeadTimeBaselineStatus;
  note?: string;
  error?: string;
};

export function emptyLeadTimeWatchLoop(): LeadTimeWatchLoop {
  return { activeWatches: null, lastScanAt: null, scanIntervalMinutes: LEAD_TIME_SCAN_INTERVAL_MINUTES };
}

export function emptyLeadTimeBaseline(): LeadTimeBaselineStatus {
  return { state: "unavailable", rows: null, metrics: null, firstDay: null, latestDay: null, lastWrittenAt: null };
}

/** 기준선 집계 → 상태. 기준선 표를 못 읽으면 unavailable, 0행이면 collecting, 최근 2일 안 적재면 active */
export function classifyLeadTimeBaseline(
  raw: {
    rows: number | null;
    metrics: number | null;
    firstDay: string | null;
    latestDay: string | null;
    lastWrittenAt: string | null;
  },
  now: number = Date.now(),
  freshDays = 2,
): LeadTimeBaselineStatus {
  if (raw.rows == null || !Number.isFinite(raw.rows)) return emptyLeadTimeBaseline();
  if (raw.rows <= 0) {
    return { ...raw, rows: 0, metrics: raw.metrics ?? 0, state: "collecting" };
  }
  let state: LeadTimeBaselineState = "stale";
  if (raw.latestDay) {
    const today = new Date(now).toISOString().slice(0, 10);
    const age = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${raw.latestDay}T00:00:00Z`)) / 86_400_000);
    if (Number.isFinite(age) && age <= freshDays) state = "active";
  }
  return { ...raw, state };
}

export function leadTimeLoopState(
  loop: LeadTimeWatchLoop | null | undefined,
  now: number,
): "running" | "stale" | "unknown" {
  if (!loop || !loop.lastScanAt) return "unknown";
  const at = Date.parse(loop.lastScanAt);
  if (!Number.isFinite(at)) return "unknown";
  return now - at <= LEAD_TIME_LOOP_FRESH_MS ? "running" : "stale";
}

export function leadTimeLoopStateLabel(state: "running" | "stale" | "unknown", en: boolean): string {
  if (state === "running") {
    return en
      ? `24h tracking loop running (every ${LEAD_TIME_SCAN_INTERVAL_MINUTES} min)`
      : `24시간 추적 루프 가동 중 (${LEAD_TIME_SCAN_INTERVAL_MINUTES}분 주기)`;
  }
  if (state === "stale") {
    return en ? "Tracking loop scan is delayed" : "추적 루프 스캔이 늦어지고 있습니다";
  }
  return en ? "No scan time recorded yet" : "스캔 시각은 아직 기록되지 않았습니다";
}

export function leadTimeBaselineStateLabel(state: LeadTimeBaselineState, en: boolean): string {
  if (state === "active") return en ? "Collecting daily baseline" : "기준선 적재 중";
  if (state === "collecting") return en ? "Baseline collecting (0 rows)" : "기준선 수집 중 (0행)";
  if (state === "stale") return en ? "Baseline loading delayed" : "기준선 적재 지연";
  return en ? "Baseline unavailable" : "기준선 미확인";
}

/* ── 작은 도우미 ───────────────────────────────────────────────── */

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function finiteNum(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseTime(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function normalizeLeadTimeLimit(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return LEAD_TIME_DEFAULT_LIMIT;
  return Math.min(LEAD_TIME_MAX_CASES, Math.floor(n));
}

export function emptyLeadTimeKindCounts(): LeadTimeKindCounts {
  return { market: 0, energy: 0, firms: 0, physical: 0 };
}

export function emptyLeadTimeSummary(): LeadTimeSummary {
  return {
    verifiedCount: 0,
    aheadCount: 0,
    averageLeadMinutes: null,
    medianLeadMinutes: null,
    maxLeadMinutes: null,
    byKind: emptyLeadTimeKindCounts(),
  };
}

/** 저장소를 못 읽었을 때 — 「0건」과 섞지 않기 위해 ok:false·status:unavailable 로 답한다 */
export function unavailableLeadTimeRecord(now: number = Date.now()): LeadTimeRecordPayload {
  return {
    ok: false,
    fetchedAt: new Date(now).toISOString(),
    status: "unavailable",
    total: 0,
    cases: [],
    summary: emptyLeadTimeSummary(),
    loop: emptyLeadTimeWatchLoop(),
    baseline: emptyLeadTimeBaseline(),
    error: "unavailable",
  };
}

/* ── 발동 줄 파싱 ─────────────────────────────────────────────── */

type ParsedFiredNews = {
  id: string | null;
  title: string;
  source: string | null;
  at: number;
  url: string | null;
  publishedAt: string | null;
  text: string | null;
  lat: number | null;
  lng: number | null;
};

/**
 * `fired_news_json` 은 크론이 맞춘 RetroNewsItem 이다.
 * 혹시 `{ news: {...} }` 꼴로 저장돼 있어도 읽도록 한 겹은 벗겨 본다.
 * 제목과 시각(`at`)이 없으면 매칭 기록으로 쓰지 않는다.
 */
export function parseFiredNews(raw: string | null | undefined): ParsedFiredNews | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  const inner = isRecord(value.news) ? value.news : value;
  const title = textOrNull(inner.title);
  const at = parseTime(inner.at ?? inner.publishedAt);
  if (!title || at == null) return null;
  return {
    id: textOrNull(inner.id),
    title,
    source: textOrNull(inner.source) ?? textOrNull(inner.publisher),
    at,
    url: textOrNull(inner.url) ?? textOrNull(inner.link),
    publishedAt: textOrNull(inner.publishedAt),
    text: textOrNull(inner.text),
    lat: finiteNum(inner.lat),
    lng: finiteNum(inner.lng),
  };
}

/** 발동 줄 하나 → 공개 사건 기록. 개인정보 칸은 보지 않는다 */
function buildLeadTimeCase(row: LeadTimeRawRow): LeadTimeCase | null {
  if (!isRecord(row)) return null;
  const watchId = textOrNull(row.watchId);
  const watchJson = typeof row.watchJson === "string" ? row.watchJson : "";
  if (!watchId || !watchJson.trim()) return null;

  let entryRaw: unknown;
  try {
    entryRaw = JSON.parse(watchJson);
  } catch {
    return null;
  }
  const entry = parseRetroFollowupEntry(entryRaw);
  if (!entry) return null;
  if (!Number.isFinite(entry.signaledAt)) return null;

  const news = parseFiredNews(row.firedNewsJson);
  if (!news) return null;

  const signalAt = entry.signaledAt;
  const matchedNewsAt = news.at;
  const leadMs = matchedNewsAt - signalAt;
  // -0 을 남기지 않는다(같은 분 포착은 0)
  const leadMinutes = Math.round(leadMs / 60_000) || 0;
  const detectedAt = parseTime(row.firedAt);

  const newsForInsight = {
    title: news.title,
    at: news.at,
    text: news.text,
    lat: news.lat,
    lng: news.lng,
  };

  return {
    id: watchId,
    kind: entry.kind,
    eventGroup: entry.eventGroup,
    titleKo: entry.titleKo || entry.titleEn,
    titleEn: entry.titleEn || entry.titleKo,
    provider: textOrNull(entry.provider),
    signalAt,
    matchedNewsAt,
    detectedAt,
    leadMs,
    leadMinutes,
    ahead: leadMinutes >= 1,
    newsTitle: news.title,
    newsSource: news.source,
    newsUrl: safeHttpUrl(news.url),
    signalUrl: safeHttpUrl(entry.sourceUrl),
    relation: retroRelationOf(entry),
    insightKo: buildRetroInsight(entry, newsForInsight, false),
    insightEn: buildRetroInsight(entry, newsForInsight, true),
    moveDirection: entry.moveDirection ?? null,
    moveDelta: finiteNum(entry.moveDelta),
  };
}

/* ── 집계 ─────────────────────────────────────────────────────── */

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function summarizeLeadTimeCases(cases: readonly LeadTimeCase[]): LeadTimeSummary {
  const byKind = emptyLeadTimeKindCounts();
  const leads: number[] = [];
  for (const item of cases) {
    byKind[item.kind] += 1;
    if (item.ahead) leads.push(item.leadMinutes);
  }
  leads.sort((a, b) => a - b);
  const n = leads.length;
  const averageLeadMinutes =
    n > 0 ? roundOne(leads.reduce((sum, value) => sum + value, 0) / n) : null;
  const medianLeadMinutes =
    n === 0
      ? null
      : n % 2 === 1
        ? leads[(n - 1) / 2]!
        : roundOne((leads[n / 2 - 1]! + leads[n / 2]!) / 2);
  const maxLeadMinutes = n > 0 ? leads[n - 1]! : null;
  return {
    verifiedCount: cases.length,
    aheadCount: n,
    averageLeadMinutes,
    medianLeadMinutes,
    maxLeadMinutes,
    byKind,
  };
}

/* ── 공개 기록 만들기 ─────────────────────────────────────────── */

/**
 * 발동 줄들 → 공개 Track Record 응답.
 *
 * 같은 `watch_id` 는 한 건으로 센다. 후속 속보가 둘 이상으로 맞춰졌다면 발행 시각이 가장 이른
 * 것(가장 보수적인 선행 시차)을, 같으면 서버가 먼저 발동한 줄을 쓴다.
 * 정렬은 후속 속보 시각 최신순. 요약은 `limit` 으로 자르기 전 전체로 낸다.
 */
export function buildLeadTimeRecord(
  rows: readonly LeadTimeRawRow[],
  options: { limit?: number; now?: number } = {},
): LeadTimeRecordPayload {
  const now = options.now ?? Date.now();
  const limit = normalizeLeadTimeLimit(options.limit ?? LEAD_TIME_DEFAULT_LIMIT);
  const byWatch = new Map<string, LeadTimeCase>();

  for (const row of rows) {
    const item = buildLeadTimeCase(row);
    if (!item) continue;
    const prev = byWatch.get(item.id);
    if (!prev) {
      byWatch.set(item.id, item);
      continue;
    }
    const earlierNews = item.matchedNewsAt < prev.matchedNewsAt;
    const sameNewsEarlierFire =
      item.matchedNewsAt === prev.matchedNewsAt &&
      (item.detectedAt ?? Number.POSITIVE_INFINITY) <
        (prev.detectedAt ?? Number.POSITIVE_INFINITY);
    if (earlierNews || sameNewsEarlierFire) byWatch.set(item.id, item);
  }

  const all = [...byWatch.values()].sort(
    (a, b) =>
      b.matchedNewsAt - a.matchedNewsAt ||
      b.signalAt - a.signalAt ||
      a.id.localeCompare(b.id),
  );
  const total = all.length;

  return {
    ok: true,
    fetchedAt: new Date(now).toISOString(),
    status: total > 0 ? "live" : "collecting",
    total,
    cases: all.slice(0, limit),
    summary: summarizeLeadTimeCases(all),
    loop: emptyLeadTimeWatchLoop(),
    baseline: emptyLeadTimeBaseline(),
  };
}

/* ── 화면 표기 도우미 ──────────────────────────────────────────── */

/** 시차 표기 — 「+12분 선행」 · 「같은 분 포착」 · 「속보가 3분 먼저」 */
export function formatLeadTimeLabel(leadMinutes: number, en: boolean): string {
  if (!Number.isFinite(leadMinutes)) return "";
  if (leadMinutes >= 1) return en ? `+${leadMinutes}m ahead` : `+${leadMinutes}분 선행`;
  if (leadMinutes === 0) return en ? "same minute" : "같은 분 포착";
  const m = Math.abs(leadMinutes);
  return en ? `news ${m}m earlier` : `속보가 ${m}분 먼저`;
}

/** 평균 선행 시간 표기 — 값이 없으면 「—」. 있는 값을 0으로 채우지 않는다 */
export function formatAverageLeadTime(minutes: number | null, en: boolean): string {
  if (minutes == null || !Number.isFinite(minutes)) return "—";
  const body = Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
  return en ? `+${body}m` : `+${body}분`;
}

/**
 * 공개 기록이 정말 0건인지 확인하는 문구 — 화면·API 테스트가 같은 말을 쓴다.
 * 0건이면 「실측 매칭 수집 중 (0건)」, 아니면 빈 문자열.
 */
export function leadTimeCollectingText(payload: LeadTimeRecordPayload | null, en: boolean): string {
  if (!payload || payload.ok !== true) return "";
  if (payload.status !== "collecting" && payload.total > 0) return "";
  return LEAD_TIME_COLLECTING[en ? "en" : "ko"];
}
