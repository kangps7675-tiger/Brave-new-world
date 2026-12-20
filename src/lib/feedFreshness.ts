/**
 * 폴링 피드의 기준 시각 정직화 — "지금 받았으니 지금 값"이라는 착각을 막는다.
 *
 * 응답의 `receivedAt`은 실제로 원천을 받아 둔 스냅샷 시각이어야 하고(요청 시각이 아니라),
 * `asOf`는 데이터가 실제로 가리키는 관측/위치 시각이어야 한다. 신선 창을 넘기면 `stale: true`.
 *
 * 서버 라우트(D1 AIS·ADS-B, 열점 스냅샷)와 화면의 hover·레이어 패널이 같은 규칙을 쓴다.
 */

export type FeedFreshness = {
  /** 실제 스냅샷(수집) 시각. 알 수 없으면 null */
  receivedAt: string | null;
  /** 실제 관측·위치 시각. 관측 시각이 없으면 스냅샷 시각으로 대신한다 */
  asOf: string | null;
  /** 신선 창을 넘겼는가. 시각을 해석할 수 없을 때도 true(모른다 = 신선하지 않다) */
  stale: boolean;
};

export function parseIsoMs(value: string | null | undefined): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** 해석 가능한 시각 가운데 가장 늦은 값(원문 그대로) */
export function newestIso(values: readonly (string | null | undefined)[]): string | null {
  let bestMs = -Infinity;
  let best: string | null = null;
  for (const value of values) {
    const ms = parseIsoMs(value);
    if (ms == null) continue;
    if (ms > bestMs) {
      bestMs = ms;
      best = value as string;
    }
  }
  return best;
}

export function computeFeedFreshness(input: {
  /** 응답·행의 수집 시각들 (ingestedAt, fetchedAt) */
  snapshotTimes: readonly (string | null | undefined)[];
  /** 위치·관측 시각들 (AIS timestamp, 항공기 timestamp, occurredAt) */
  observationTimes?: readonly (string | null | undefined)[];
  /** 이 안이면 신선으로 본다 */
  freshWindowMs: number;
  nowMs?: number;
}): FeedFreshness {
  const nowMs = input.nowMs ?? Date.now();
  const snapshot = newestIso(input.snapshotTimes);
  const observation = input.observationTimes ? newestIso(input.observationTimes) : null;
  const snapshotMs = parseIsoMs(snapshot);
  const observationMs = parseIsoMs(observation);
  const receivedAt = snapshot ?? observation;
  const asOf = observation ?? snapshot;
  const referenceMs = observationMs ?? snapshotMs;
  const stale =
    referenceMs == null ||
    nowMs - referenceMs > input.freshWindowMs ||
    (snapshotMs != null && nowMs - snapshotMs > input.freshWindowMs);
  return { receivedAt, asOf, stale };
}

function minutesAgo(ageMs: number): number {
  return Math.max(0, Math.floor(ageMs / 60_000));
}

/** `12-20 05:52 UTC` (연도가 다르면 `2026-12-20 05:52 UTC`) */
export function formatUtcShort(iso: string | null | undefined, nowMs = Date.now()): string | null {
  const ms = parseIsoMs(iso);
  if (ms == null) return null;
  const date = new Date(ms);
  const now = new Date(nowMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  const md = `${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  const hm = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  const year = date.getUTCFullYear() === now.getUTCFullYear() ? "" : `${date.getUTCFullYear()}-`;
  return `${year}${md} ${hm} UTC`;
}

/** 사람이 읽는 경과 시간 — `27분 전`, `15.7시간 전`, `2일 전` */
export function formatAgeKo(ageMs: number): string {
  if (ageMs < 0) return "0분 전";
  const minutes = minutesAgo(ageMs);
  if (minutes < 60) return `${minutes}분 전`;
  const hours = ageMs / 3_600_000;
  if (hours < 48) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

export function formatAgeEn(ageMs: number): string {
  if (ageMs < 0) return "0m ago";
  const minutes = minutesAgo(ageMs);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = ageMs / 3_600_000;
  if (hours < 48) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * 위치·관측 시각 한 줄 — 신선 창을 넘겼으면 `지연` 표시를 붙인다.
 * 시각이 없으면 null(지어내지 않는다).
 */
export function describeObservationTime(
  iso: string | null | undefined,
  lang: "ko" | "en",
  options: { nowMs?: number; freshWindowMs?: number; label?: string } = {},
): string | null {
  const nowMs = options.nowMs ?? Date.now();
  const ms = parseIsoMs(iso);
  if (ms == null) return null;
  const freshWindowMs = options.freshWindowMs ?? 25 * 60_000;
  const ageMs = nowMs - ms;
  const short = formatUtcShort(iso, nowMs);
  const age = lang === "en" ? formatAgeEn(ageMs) : formatAgeKo(ageMs);
  const late = ageMs > freshWindowMs;
  if (lang === "en") {
    const head = options.label ? `${options.label} ` : "";
    return `${head}${short} · ${age}${late ? " · delayed (stale)" : ""}`;
  }
  const head = options.label ? `${options.label} ` : "";
  return `${head}${short} · ${age}${late ? " · 지연(스테일)" : ""}`;
}

/**
 * 피드 메타 한 줄 — 데모면 데모라고, 아니면 실제 기준 시각과 지연 여부.
 * 레이어 패널·hover 카드가 같은 문구를 쓴다.
 */
export function describeFeedMeta(
  meta: { asOf?: string | null; receivedAt?: string | null; stale?: boolean; demo?: boolean } | null | undefined,
  lang: "ko" | "en",
  options: { nowMs?: number; freshWindowMs?: number; label?: string } = {},
): string | null {
  if (!meta) return null;
  if (meta.demo) return lang === "en" ? "demo seed (not live)" : "데모 시드(실시간 아님)";
  const iso = meta.asOf ?? meta.receivedAt ?? null;
  const text = describeObservationTime(iso, lang, options);
  if (!text) return meta.stale ? (lang === "en" ? "time unknown · stale" : "시각 미확인 · 스테일") : null;
  if (meta.stale && !/지연|delayed|stale/i.test(text)) {
    return lang === "en" ? `${text} · stale` : `${text} · 스테일`;
  }
  return text;
}
