/**
 * 사건 7일 전 리플레이 — D-7 … D-day 여덟 칸에 공개 타임스탬프가 확인된 신호만 놓는다.
 *
 * 원칙
 *  - 시각을 읽을 수 없는 항목은 어느 칸에도 넣지 않는다. 시각을 보간하거나 지어내지 않는다.
 *  - 확인된 공개 기록이 없는 날은 억지로 채우지 않고 「기록 없음 (미수신 포함)」으로 비워 둔다.
 *  - 공개 타임스탬프 기준 시간순 나열일 뿐이다. 인과관계를 단정하지 않는다.
 *    결과를 미리 알아냈다고 말하는 과장 문구는 쓰지 않는다(`REPLAY_FORBIDDEN_PHRASES`).
 *  - 공식 문서처럼 날짜만 확인된 항목은 `precision: "day"`로 두고 그 날 00:00 UTC에 세운다.
 *    분 단위 시각을 지어내지 않고 화면은 「날짜만」이라고 적는다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React 의존 없음).
 */

import type { OfficialDocMeta } from "@/data/officialDocs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import { issuerNames } from "@/lib/dossier/build";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { eventTextMark, marksSameEvent } from "@/lib/news/eventScenarios";
import { bridgeKoToEn } from "@/lib/news/koEnBridge";
import { haversineKm } from "@/lib/vesselIncidentMatch";

/** D-7 … D-day — 여덟 칸(앞선 7일 + 당일) */
export const REPLAY_DAYS = 8;
export const REPLAY_DAY_MS = 86_400_000;

/** UKMTO 해상 경보를 이 사건과 같은 해역으로 볼 최대 거리 */
export const REPLAY_UKMTO_RADIUS_KM = 500;
/** 에너지 시설 이상(지진·열점)을 이 사건과 같은 권역으로 볼 최대 거리 */
export const REPLAY_ENERGY_RADIUS_KM = 300;

export type ReplaySourceKind =
  | "event"
  | "news"
  | "official"
  | "ukmto"
  | "outage"
  | "energy"
  | "polymarket";

export type ReplayPrecision = "minute" | "day";

export type ReplayInputItem = {
  id: string;
  kind: ReplaySourceKind;
  /** 출처 표기 — 매체명·기관명·센서 이름 */
  source: string;
  /** epoch ms 또는 ISO 8601 날짜·시각 문자열. 없거나 해석할 수 없으면 버린다 */
  at: number | string | null | undefined;
  /** "day" = 날짜만 확인(YYYY-MM-DD). 주지 않으면 날짜만 꼴에서 알아서 가린다 */
  precision?: ReplayPrecision;
  title: string;
  url?: string | null;
  detail?: string | null;
};

export type ReplayItem = {
  id: string;
  kind: ReplaySourceKind;
  source: string;
  at: number;
  precision: ReplayPrecision;
  title: string;
  url: string | null;
  detail: string | null;
};

export type ReplayBucket = {
  /** 0 = D-7 … 7 = D-day */
  index: number;
  /** -7 … 0 */
  offset: number;
  /** "D-7" … "D-day" */
  label: string;
  /** 그 날의 UTC 날짜 YYYY-MM-DD */
  date: string;
  items: ReplayItem[];
  /** 이 날 확인된 공개 기록이 하나도 없는가 */
  empty: boolean;
};

export type EventReplay = {
  anchorAt: number;
  /** 기준일(D-day)의 UTC 날짜 YYYY-MM-DD */
  anchorDay: string;
  /** D-7 → D-day 여덟 칸 */
  buckets: ReplayBucket[];
  total: number;
  /** 시각을 읽을 수 없어 제외한 항목 수 */
  droppedNoTimestamp: number;
  /** 여덟 칸 창 밖이라 제외한 항목 수 */
  droppedOutOfWindow: number;
  /** 같은 주소·id 로 이미 들어간 항목과 겹쳐 접은 수 */
  droppedDuplicate: number;
};

export const REPLAY_EMPTY_LABEL = {
  ko: "기록 없음 (미수신 포함)",
  en: "No record (includes not received)",
} as const;

/** 화면에 반드시 붙는 안내 — 나열의 성격을 밝힌다 */
export const REPLAY_DISCLAIMER = {
  ko: "공개 타임스탬프 기준 시간순 나열 · 인과관계 단정 아님",
  en: "Chronological list of public timestamps · not a causal claim",
} as const;

/** 결과를 미리 맞혔다는 식의 과장 문구 — 화면 문구에 쓰지 않는다(테스트로 막는다) */
export const REPLAY_FORBIDDEN_PHRASES: readonly string[] = [
  "예언",
  "적중",
  "맞혔다",
  "맞힌",
  "예측했다",
  "예견",
];

export const REPLAY_KIND_LABEL: Record<ReplaySourceKind, { ko: string; en: string }> = {
  event: { ko: "사건", en: "Event" },
  news: { ko: "보도", en: "Report" },
  official: { ko: "공식 문서", en: "Official document" },
  ukmto: { ko: "UKMTO 경보", en: "UKMTO alert" },
  outage: { ko: "인터넷 장애", en: "Internet outage" },
  energy: { ko: "에너지 이상", en: "Energy anomaly" },
  polymarket: { ko: "예측 시장", en: "Prediction market" },
};

const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_HEAD_RE = /^\d{4}-\d{2}-\d{2}[T ]/;

/**
 * 타임스탬프 읽기 — 숫자(epoch ms)이거나 ISO 8601 날짜·시각 문자열만 받는다.
 * 빈 문자열·해석할 수 없는 문구·NaN은 null. 이런 항목은 칸에 넣지 않고 `droppedNoTimestamp`로 센다.
 */
export function parseReplayTimestamp(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  }
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;

  const day = ISO_DAY_RE.exec(raw);
  if (day) {
    const year = Number(day[1]);
    const month = Number(day[2]);
    const date = Number(day[3]);
    if (month < 1 || month > 12 || date < 1 || date > 31) return null;
    const at = Date.UTC(year, month - 1, date);
    const check = new Date(at);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== date) {
      return null;
    }
    return at;
  }

  if (ISO_DATETIME_HEAD_RE.test(raw)) {
    const normalized = raw.replace(" ", "T");
    // 시간대 표기가 없으면 UTC로 읽는다 — 브라우저 로컬 시간으로 읽으면 화면마다 날이 달라진다
    const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
    const ms = Date.parse(hasZone ? normalized : `${normalized}Z`);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }

  return null;
}

function precisionOf(item: Pick<ReplayInputItem, "precision" | "at">): ReplayPrecision {
  if (item.precision === "day" || item.precision === "minute") return item.precision;
  return typeof item.at === "string" && ISO_DAY_RE.test(item.at.trim()) ? "day" : "minute";
}

/** "D-7" … "D-day" */
export function replayDayLabel(offset: number): string {
  if (offset >= 0) return "D-day";
  return `D${offset}`;
}

function utcDateOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function normalizeUrlKey(url: string): string {
  return url.trim().replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
}

/**
 * 여덟 칸(D-7 → D-day) 리플레이를 만든다.
 *
 * - 기준 시각이 숫자가 아니면(null) 만들지 않는다 — 화면은 빈 리플레이를 지어내지 않고 통째로 접는다.
 * - 칸은 UTC 날짜 하루 단위다. D-7 00:00 UTC 부터 D-day 24:00 UTC 직전까지.
 * - 시각을 읽을 수 없는 항목은 어느 칸에도 넣지 않는다(`droppedNoTimestamp`).
 * - 창 밖 항목은 넣지 않는다(`droppedOutOfWindow`).
 * - 같은 주소(또는 주소가 없으면 같은 id)는 한 번만 싣는다(`droppedDuplicate`).
 * - 각 칸의 항목은 시각 오름차순. 같은 시각이면 분 정밀도를 날짜만 항목보다 앞에 둔다.
 */
export function buildEventReplay(args: {
  anchorAt: number;
  items: readonly ReplayInputItem[];
}): EventReplay | null {
  const anchorAt =
    typeof args.anchorAt === "number" && Number.isFinite(args.anchorAt) && args.anchorAt > 0 ? args.anchorAt : null;
  if (anchorAt == null) return null;

  const anchorDayStart = Math.floor(anchorAt / REPLAY_DAY_MS) * REPLAY_DAY_MS;
  const windowStart = anchorDayStart - (REPLAY_DAYS - 1) * REPLAY_DAY_MS;
  const windowEnd = anchorDayStart + REPLAY_DAY_MS;

  const buckets: ReplayBucket[] = [];
  for (let index = 0; index < REPLAY_DAYS; index += 1) {
    const offset = index - (REPLAY_DAYS - 1);
    buckets.push({
      index,
      offset,
      label: replayDayLabel(offset),
      date: utcDateOf(windowStart + index * REPLAY_DAY_MS),
      items: [],
      empty: true,
    });
  }

  const seen = new Set<string>();
  let droppedNoTimestamp = 0;
  let droppedOutOfWindow = 0;
  let droppedDuplicate = 0;

  for (const raw of args.items) {
    const at = parseReplayTimestamp(raw.at);
    if (at == null) {
      droppedNoTimestamp += 1;
      continue;
    }
    if (at < windowStart || at >= windowEnd) {
      droppedOutOfWindow += 1;
      continue;
    }
    const url = raw.url?.trim() ? raw.url.trim() : null;
    const id = raw.id?.trim() || `${raw.kind}:${raw.source}:${raw.title}:${at}`;
    const dedupeKey = url ? `u:${normalizeUrlKey(url)}` : `i:${id}`;
    if (seen.has(dedupeKey)) {
      droppedDuplicate += 1;
      continue;
    }
    seen.add(dedupeKey);

    const index = Math.floor((at - windowStart) / REPLAY_DAY_MS);
    buckets[index]!.items.push({
      id,
      kind: raw.kind,
      source: raw.source?.trim() || raw.kind,
      at,
      precision: precisionOf(raw),
      title: raw.title?.trim() || raw.source?.trim() || raw.kind,
      url,
      detail: raw.detail?.trim() ? raw.detail.trim() : null,
    });
  }

  for (const bucket of buckets) {
    bucket.items.sort((a, b) => {
      if (a.at !== b.at) return a.at - b.at;
      if (a.precision !== b.precision) return a.precision === "minute" ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
    bucket.empty = bucket.items.length === 0;
  }

  const total = buckets.reduce((sum, bucket) => sum + bucket.items.length, 0);
  return {
    anchorAt,
    anchorDay: utcDateOf(anchorDayStart),
    buckets,
    total,
    droppedNoTimestamp,
    droppedOutOfWindow,
    droppedDuplicate,
  };
}

export function replayEmptyLabel(en: boolean): string {
  return en ? REPLAY_EMPTY_LABEL.en : REPLAY_EMPTY_LABEL.ko;
}

export function replayDisclaimer(en: boolean): string {
  return en ? REPLAY_DISCLAIMER.en : REPLAY_DISCLAIMER.ko;
}

export function replayKindLabel(kind: ReplaySourceKind, en: boolean): string {
  const row = REPLAY_KIND_LABEL[kind] ?? REPLAY_KIND_LABEL.news;
  return en ? row.en : row.ko;
}

/** 항목의 시각 표기 — 분 정밀도는 "12-18 09:30 UTC", 날짜만 확인된 항목은 "12-18 · 날짜만" */
export function replayItemClock(item: Pick<ReplayItem, "at" | "precision">, en: boolean): string {
  const iso = new Date(item.at).toISOString();
  if (item.precision === "day") {
    return en ? `${iso.slice(5, 10)} · date only` : `${iso.slice(5, 10)} · 날짜만`;
  }
  return `${iso.slice(5, 16).replace("T", " ")} UTC`;
}

/** 제외한 항목을 정직하게 밝히는 한 줄. 제외가 없으면 null */
export function replayDroppedNote(args: {
  droppedNoTimestamp: number;
  droppedOutOfWindow: number;
  en: boolean;
}): string | null {
  const parts: string[] = [];
  if (args.droppedNoTimestamp > 0) {
    parts.push(args.en ? `${args.droppedNoTimestamp} without a readable timestamp` : `시각 미확인 ${args.droppedNoTimestamp}건`);
  }
  if (args.droppedOutOfWindow > 0) {
    parts.push(args.en ? `${args.droppedOutOfWindow} outside D-7 to D-day` : `7일 창 밖 ${args.droppedOutOfWindow}건`);
  }
  if (parts.length === 0) return null;
  return args.en ? `Excluded: ${parts.join(" · ")}` : `제외: ${parts.join(" · ")}`;
}

export function hasForbiddenReplayPhrase(text: string): boolean {
  return REPLAY_FORBIDDEN_PHRASES.some((phrase) => text.includes(phrase));
}

/* ── 입력 묶음 →리플레이 항목 ─────────────────────────────────────────── */

/**
 * 사건 글과 같은 사건을 다룬 보도를 7일 창에서 고른다.
 * 사건 파일의 보도 매칭(`articlesForFlash`)과 같은 규칙(`marksSameEvent`)을 쓰되,
 * 그쪽은 사건 앞뒤 72시간만 보므로 리플레이에서는 리플레이 라이브러리가 기간을 직접 가른다.
 * 발행 시각을 읽을 수 없는 보도는 `buildEventReplay`가 세어 제외한다.
 */
export function replayNewsCandidates(args: {
  text: string;
  pool: readonly NewsStreamItem[];
  excludeUrls?: ReadonlySet<string>;
  limit?: number;
}): ReplayInputItem[] {
  const text = args.text?.trim() ?? "";
  if (!text || args.pool.length === 0) return [];
  const query = eventTextMark(bridgeKoToEn(text));
  const limit = args.limit ?? 60;
  const seen = new Set<string>();
  const out: ReplayInputItem[] = [];
  for (const row of args.pool) {
    if (out.length >= limit) break;
    const title = row.title?.trim();
    const link = row.link?.trim();
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;
    if (args.excludeUrls?.has(link)) continue;
    if (seen.has(link)) continue;
    const mark = eventTextMark(bridgeKoToEn(title));
    if (!marksSameEvent(query, mark)) continue;
    seen.add(link);
    out.push({
      id: `news:${row.id}`,
      kind: "news",
      source: (row.publisher || row.source || "News").trim(),
      at: row.pubDate,
      title,
      url: link,
    });
  }
  return out;
}

/** 사건 파일에 붙은 매칭 보도(발행 시각 확인된 것) */
export function replayArticleCandidates(articles: readonly RelatedArticle[]): ReplayInputItem[] {
  return articles.map((article) => ({
    id: `article:${article.url || article.title}`,
    kind: "news" as const,
    source: article.source,
    at: article.at,
    title: article.title,
    url: article.url || null,
  }));
}

/** 사건과 맞은 공식 문서(발행 날짜만 확인 — 하루 정밀도) */
export function replayOfficialDocCandidates(docs: readonly OfficialDocMeta[], en: boolean): ReplayInputItem[] {
  return docs.map((doc) => ({
    id: `official:${doc.id}`,
    kind: "official" as const,
    source: issuerNames(doc, en),
    at: doc.publishedAt,
    precision: "day" as const,
    title: doc.title,
    url: doc.sourceUrl,
  }));
}

/** 자동 수집 공식 문서 중 사건과 맞은 것(`polledDocsForFlash`) — 발행 날짜만 확인된 항목은 시각 미확인으로 빠진다 */
export function replayPolledDocCandidates(matches: readonly PolledDocMatch[], en: boolean): ReplayInputItem[] {
  return matches.map(({ doc }) => {
    const text = localizedDoc(doc, en);
    return {
      id: `polled:${doc.id}`,
      kind: "official" as const,
      source: en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId),
      at: doc.publishedAt,
      precision: "day" as const,
      title: text.title,
      url: doc.url,
    };
  });
}

export type ReplayUkmtoLike = {
  id: string;
  incidentTypeName: string | null;
  lat: number;
  lng: number;
  region?: string | null;
  place?: string | null;
  vesselName?: string | null;
  utcDateOfIncident?: string | null;
  utcDateCreated?: string | null;
};

/**
 * UKMTO 해상 경보 중 이 사건 좌표 가까이(기본 500km)에서 난 것만.
 * 시각은 사건 발생 시각(utcDateOfIncident)을 먼저 쓰고, 없으면 발표 시각(utcDateCreated)을 쓴다.
 * 둘 다 읽을 수 없으면 at: null로 넘겨 `buildEventReplay`가 시각 미확인으로 세게 한다.
 */
export function replayUkmtoCandidates(args: {
  incidents: readonly ReplayUkmtoLike[];
  anchorLat?: number | null;
  anchorLng?: number | null;
  radiusKm?: number;
  en: boolean;
}): ReplayInputItem[] {
  const anchorLat = args.anchorLat ?? null;
  const anchorLng = args.anchorLng ?? null;
  // 사건 좌표가 없으면 가까운 해역인지 확인할 수 없다 — 추측해서 붙이지 않는다
  if (!Number.isFinite(anchorLat) || !Number.isFinite(anchorLng)) return [];
  const radius = args.radiusKm ?? REPLAY_UKMTO_RADIUS_KM;
  const out: ReplayInputItem[] = [];
  for (const inc of args.incidents) {
    if (!Number.isFinite(inc.lat) || !Number.isFinite(inc.lng)) continue;
    const km = haversineKm(anchorLat as number, anchorLng as number, inc.lat, inc.lng);
    if (!Number.isFinite(km) || km > radius) continue;
    const incidentAt = parseReplayTimestamp(inc.utcDateOfIncident);
    const created = parseReplayTimestamp(inc.utcDateCreated);
    const at = incidentAt ?? created ?? null;
    const where = [inc.place, inc.region].map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
    const head = inc.incidentTypeName?.trim() || (args.en ? "UKMTO alert" : "UKMTO 경보");
    const vessel = typeof inc.vesselName === "string" ? inc.vesselName.trim() : "";
    out.push({
      id: `ukmto:${inc.id}`,
      kind: "ukmto",
      source: "UKMTO",
      at,
      precision: "minute",
      title: [head, where[0] ?? "", vessel].filter(Boolean).join(" · "),
      detail: created != null && incidentAt == null ? (args.en ? "posted time" : "발표 시각") : null,
      url: null,
    });
  }
  return out;
}

export type ReplayOutageLike = {
  id: string;
  countryCode: string;
  countryName: string;
  severity?: string | null;
  startTime: string;
  condition?: string | null;
  url?: string | null;
};

/**
 * IODA 인터넷 장애 신호 — 이 사건이 속한 나라(ISO2)에서 잡힌 것만.
 * 나라를 모르면 거르지 않는다(아무 나라나 붙이지 않는다). 시각은 처음 신호가 잡힌 시각(startTime).
 */
export function replayOutageCandidates(args: {
  alerts: readonly ReplayOutageLike[];
  iso2?: string | null;
  en: boolean;
}): ReplayInputItem[] {
  const iso2 = args.iso2?.trim().toUpperCase();
  if (!iso2) return [];
  const out: ReplayInputItem[] = [];
  for (const alert of args.alerts) {
    if ((alert.countryCode ?? "").trim().toUpperCase() !== iso2) continue;
    const severity =
      alert.severity === "critical"
        ? args.en
          ? "critical"
          : "심각"
        : args.en
          ? "warning"
          : "경고";
    const detail = [severity, alert.condition?.trim()].filter(Boolean).join(" · ");
    out.push({
      id: `outage:${alert.id}`,
      kind: "outage",
      source: "IODA",
      at: alert.startTime,
      precision: "minute",
      title: args.en ? `Internet outage signal — ${alert.countryName}` : `인터넷 장애 신호 — ${alert.countryName}`,
      detail: detail || null,
      url: alert.url ?? null,
    });
  }
  return out;
}

export type ReplayEnergyLike = {
  id: string;
  kind: "seismic" | "thermal";
  facilityName: string;
  facilityNameKo: string;
  lat: number;
  lng: number;
  eventLat: number;
  eventLng: number;
  magnitudeOrFrp: number;
  distanceKm: number;
  occurredAt: string;
  sourceUrl?: string | null;
};

/**
 * 에너지 시설 이상(USGS 지진·NASA FIRMS 열점) 중 사건 좌표 가까이(기본 300km)에서 잡힌 것만.
 * 라우트가 들고 있는 자료가 짧으면 짧은 대로 두고, 없는 날은 비워 둔다.
 */
export function replayEnergyCandidates(args: {
  anomalies: readonly ReplayEnergyLike[];
  anchorLat?: number | null;
  anchorLng?: number | null;
  radiusKm?: number;
  en: boolean;
}): ReplayInputItem[] {
  const anchorLat = args.anchorLat ?? null;
  const anchorLng = args.anchorLng ?? null;
  if (!Number.isFinite(anchorLat) || !Number.isFinite(anchorLng)) return [];
  const radius = args.radiusKm ?? REPLAY_ENERGY_RADIUS_KM;
  const out: ReplayInputItem[] = [];
  for (const a of args.anomalies) {
    const lat = Number.isFinite(a.eventLat) ? a.eventLat : a.lat;
    const lng = Number.isFinite(a.eventLng) ? a.eventLng : a.lng;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const km = haversineKm(anchorLat as number, anchorLng as number, lat, lng);
    if (!Number.isFinite(km) || km > radius) continue;
    const name = args.en ? a.facilityName : a.facilityNameKo;
    const kindLabel =
      a.kind === "seismic"
        ? args.en
          ? "earthquake anomaly"
          : "지진 이상"
        : args.en
          ? "thermal anomaly"
          : "열점 이상";
    const detail =
      a.kind === "seismic"
        ? `M${a.magnitudeOrFrp.toFixed(1)} · ${Math.round(a.distanceKm)}km`
        : `FRP ${Math.round(a.magnitudeOrFrp)}MW · ${Math.round(a.distanceKm)}km`;
    out.push({
      id: `energy:${a.id}`,
      kind: "energy",
      source: "USGS · NASA FIRMS",
      at: a.occurredAt,
      precision: "minute",
      title: `${name} · ${kindLabel}`,
      detail,
      url: a.sourceUrl ?? null,
    });
  }
  return out;
}

export type ReplayInflectionLike = {
  /** 유닉스 초 */
  t: number;
  from: number;
  to: number;
  delta: number;
  direction: "up" | "down";
};

/**
 * 이 사건과 맞는 예측 마켓의 확률 급변(시계열에서 찾은 변곡점) — 시각은 유닉스 초를 ms로 옮긴다.
 * 급변은 「오른다/내린다」는 예측이 아니라 그때 확률이 움직였다는 공개 사실이다.
 */
export function replayPolymarketCandidates(args: {
  marketQuestion: string;
  marketUrl?: string | null;
  inflections: readonly ReplayInflectionLike[];
  en: boolean;
}): ReplayInputItem[] {
  const question = args.marketQuestion?.trim() ?? "";
  if (!question) return [];
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return args.inflections.map((inf, i) => {
    const move = `${pct(inf.from)} → ${pct(inf.to)}`;
    const direction = inf.direction === "up" ? (args.en ? "up" : "상승") : args.en ? "down" : "하락";
    return {
      id: `polymarket:${inf.t}:${i}`,
      kind: "polymarket" as const,
      source: "Polymarket",
      at: typeof inf.t === "number" ? inf.t * 1000 : Number.NaN,
      precision: "minute" as const,
      title: args.en ? `Odds move · ${move} · ${question}` : `확률 급변 · ${move} · ${question}`,
      detail: `${direction} ${Math.round(Math.abs(inf.delta) * 100)}%p`,
      url: args.marketUrl ?? null,
    };
  });
}
