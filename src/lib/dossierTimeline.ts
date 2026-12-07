/**
 * 양피지 사건 파일 — 사건이 어떻게 퍼졌나(전파 타임라인).
 *
 * 최초 발신 → 외신·교차 → 공식 발표. 한 사건에 붙은 **실제 시각만** 시간순으로 놓는다.
 *
 * 원칙
 *  - 있는 시각만 쓴다. 시각이 하나뿐이거나(`entries.length < 2`) 시간차가 1분 미만이면
 *    타임라인을 만들지 않고 `null`을 돌려 카드째 숨긴다. 추측·보간한 시각은 만들지 않는다.
 *  - 정부 문서(`officialDocs`)는 `publishedAt`이 `YYYY-MM-DD`뿐이라 **날짜 정밀도**로만 쓴다.
 *    분 단위 시각을 지어내지 않고, 경과도 "같은 날 / +1일"까지만 말한다.
 *    같은 날짜면 그 날의 정밀 시각 단계들 **뒤**에 놓는다(문서가 먼저 왔다고 지어내지 않는다).
 *  - 사건보다 **앞선 날짜**의 문서는 이 사건의 전파 단계가 아니므로 뺀다.
 *  - `firstSeenAt`(우리가 처음 받은 시각)은 사건의 전파가 아니라 우리 수집 시각이라 쓰지 않는다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React·Next 의존 없음).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import { stackSourceName } from "@/lib/incidentStack/build";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import { issuerNames } from "@/lib/dossier/build";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** 카드에 놓는 최대 단계 — 넘으면 처음·마지막과 이른 단계만 남기고 `omitted`로 센다. */
export const TIMELINE_MAX_STEPS = 6;
/** 이보다 짧은 시간차는 "전파"라고 부르지 않는다(같은 분에 몰린 보도). */
export const TIMELINE_MIN_SPAN_MS = MINUTE_MS;

export type TimelineKind = "origin" | "cross" | "party" | "official";
export type TimelinePrecision = "minute" | "day";

export type TimelineStep = {
  id: string;
  kind: TimelineKind;
  /** 표시·정렬에 쓰는 시각(epoch ms). day 정밀도면 그 날 00:00 UTC */
  at: number;
  precision: TimelinePrecision;
  /** 출처 이름 — 매체명 또는 문서 발행 기관 */
  source: string;
  /** 한 줄 설명(보도 제목·문서 제목). 없으면 null */
  label: string | null;
  url: string | null;
  /** 첫 단계 대비 경과(ms). 첫 단계는 0, 날짜만 확인된 단계는 null */
  deltaMs: number | null;
  /** 날짜만 확인된 단계가 첫 단계보다 며칠 뒤인지. 정밀 단계면 null */
  dayOffset: number | null;
};

export type DossierTimeline = {
  steps: TimelineStep[];
  /** 첫 단계 시각(epoch ms) — 항상 분 정밀도 */
  firstAt: number;
  /** 정밀 시각 단계들 사이의 경과(ms). 첫 단계부터 마지막 정밀 단계까지 */
  spanMs: number;
  /** 날짜만 확인된 단계가 첫 단계보다 며칠 뒤인지(없으면 0) */
  daySpanDays: number;
  /** 상한에 걸려 접은 단계 수 */
  omitted: number;
};

type Entry = {
  kind: TimelineKind;
  at: number;
  precision: TimelinePrecision;
  source: string;
  label: string | null;
  url: string | null;
};

function utcDayStart(at: number): number {
  return Math.floor(at / DAY_MS) * DAY_MS;
}

/** `YYYY-MM-DD` → 그 날 00:00 UTC. 시각이 붙은 값도 날짜만 취한다. */
function parseDocDay(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) return null;
  const at = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(at) ? at : null;
}

/** 날짜만 아는 단계는 그 날의 끝으로 정렬한다 — 같은 날 정밀 단계를 앞세우기 위해서다. */
function sortKey(entry: Entry): number {
  return entry.precision === "day" ? utcDayStart(entry.at) + DAY_MS - 1 : entry.at;
}

function dedupeKey(entry: Entry): string {
  return entry.precision === "day"
    ? `${entry.source}|d${utcDayStart(entry.at)}`
    : `${entry.source}|m${Math.floor(entry.at / MINUTE_MS)}`;
}

/** 원 게시물·최초 보도 시각. UKMTO는 발표 시각(utcDateCreated)이 사건 발생과 다르다. */
function originAtOf(item: StackItem): number | null {
  const published = item.times?.publishedAt;
  if (published != null && Number.isFinite(published)) return published;
  return Number.isFinite(item.at) ? item.at : null;
}

/**
 * 사건 전파 타임라인.
 * 그릴 만한 단계가 없으면 null — 화면은 이 값이 null이면 카드를 그리지 않는다.
 */
export function buildDossierTimeline(args: {
  item: StackItem;
  articles?: readonly RelatedArticle[];
  docs?: readonly OfficialDocMeta[];
  en?: boolean;
}): DossierTimeline | null {
  const { item, articles = [], docs = [], en = false } = args;

  const entries: Entry[] = [];
  const originAt = originAtOf(item);
  if (originAt != null) {
    entries.push({
      kind: "origin",
      at: originAt,
      precision: "minute",
      source: stackSourceName(item),
      label: item.title || null,
      url: item.url ?? item.liveua?.sourceUrl ?? null,
    });
  }

  const ownUrls = new Set(
    [item.url, item.liveua?.sourceUrl].filter((u): u is string => typeof u === "string" && u.length > 0),
  );

  for (const article of articles) {
    if (!Number.isFinite(article.at)) continue;
    if (article.url && (ownUrls.has(article.url) || article.url === item.url)) continue;
    entries.push({
      kind: article.tier === 3 ? "party" : "cross",
      at: article.at,
      precision: "minute",
      source: article.source,
      label: article.title?.trim() || null,
      url: article.url || null,
    });
  }

  const firstDay =
    entries.length > 0 ? utcDayStart(Math.min(...entries.map((entry) => entry.at))) : null;
  for (const doc of docs) {
    const day = parseDocDay(doc.publishedAt);
    if (day == null) continue;
    // 사건보다 앞선 날짜의 문서는 이 사건의 전파 단계가 아니다(키워드만 겹친 문서).
    if (firstDay != null && day < firstDay) continue;
    entries.push({
      kind: "official",
      at: day,
      precision: "day",
      source: issuerNames(doc, en),
      label: doc.title?.trim() || null,
      url: doc.sourceUrl || null,
    });
  }

  const seen = new Set<string>();
  const unique = entries
    .sort((a, b) => sortKey(a) - sortKey(b) || a.at - b.at)
    .filter((entry) => {
      const key = dedupeKey(entry);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  if (unique.length < 2) return null;
  if (unique[0].precision !== "minute") return null;

  const firstAt = unique[0].at;
  const minuteAts = unique.filter((e) => e.precision === "minute").map((e) => e.at);
  const spanMs = Math.max(...minuteAts) - firstAt;
  const daySpanDays = unique.reduce((max, entry) => {
    if (entry.precision !== "day") return max;
    const days = Math.round((utcDayStart(entry.at) - utcDayStart(firstAt)) / DAY_MS);
    return days > max ? days : max;
  }, 0);

  // 같은 분에 몰려 있으면 전파라고 부르지 않는다.
  if (spanMs < TIMELINE_MIN_SPAN_MS && daySpanDays < 1) return null;

  let kept = unique;
  if (unique.length > TIMELINE_MAX_STEPS) {
    const head = unique[0];
    const tail = unique[unique.length - 1];
    const middle = unique.slice(1, -1).slice(0, TIMELINE_MAX_STEPS - 2);
    kept = [head, ...middle, tail];
  }

  const steps: TimelineStep[] = kept.map((entry, i) => ({
    id: `${entry.kind}:${entry.at}:${entry.source}:${i}`,
    kind: entry.kind,
    at: entry.at,
    precision: entry.precision,
    source: entry.source,
    label: entry.label,
    url: entry.url,
    deltaMs: entry.precision === "minute" ? entry.at - firstAt : null,
    dayOffset:
      entry.precision === "day"
        ? Math.round((utcDayStart(entry.at) - utcDayStart(firstAt)) / DAY_MS)
        : null,
  }));

  return { steps, firstAt, spanMs, daySpanDays, omitted: unique.length - kept.length };
}

const KIND_LABEL: Record<TimelineKind, { ko: string; en: string }> = {
  origin: { ko: "원 게시물", en: "Original post" },
  cross: { ko: "외신·교차", en: "Wire · cross-check" },
  party: { ko: "당사자 매체", en: "Party outlet" },
  official: { ko: "공식 발표", en: "Official release" },
};

/** 첫 단계만 "최초 발신"이라고 부른다. 그 뒤는 단계의 성격을 그대로 적는다. */
export function timelineStepLabel(index: number, kind: TimelineKind, en: boolean): string {
  if (index === 0) return en ? "First dispatch" : "최초 발신";
  return en ? KIND_LABEL[kind].en : KIND_LABEL[kind].ko;
}

/** 첫 단계 대비 경과 — "+12분" / "+2시간 10분" / "+12m" / "+2h 10m" */
export function formatTimelineOffset(ms: number, en: boolean): string {
  const m = Math.round(ms / MINUTE_MS);
  if (m < 1) return en ? "+<1m" : "+1분 미만";
  if (m < 60) return `+${m}${en ? "m" : "분"}`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h < 48) {
    if (en) return rem ? `+${h}h ${rem}m` : `+${h}h`;
    return rem ? `+${h}시간 ${rem}분` : `+${h}시간`;
  }
  const d = Math.floor(h / 24);
  const restH = h % 24;
  if (en) return restH ? `+${d}d ${restH}h` : `+${d}d`;
  return restH ? `+${d}일 ${restH}시간` : `+${d}일`;
}

/** 단계 옆에 붙는 경과 표기. 날짜만 확인된 단계는 일 단위로만 말한다. */
export function timelineStepOffset(step: TimelineStep, en: boolean): string | null {
  if (step.precision === "day") {
    if (step.dayOffset == null) return null;
    if (step.dayOffset === 0) return en ? "same day" : "같은 날";
    return en ? `+${step.dayOffset}d` : `+${step.dayOffset}일`;
  }
  if (step.deltaMs == null || step.deltaMs === 0) return null;
  return formatTimelineOffset(step.deltaMs, en);
}

/** 단계의 시각 표기 — 분 정밀도는 "12-06 12:34", 날짜만이면 "2026-12-07" */
export function timelineStepClock(step: TimelineStep): string {
  if (step.precision === "day") {
    return new Date(utcDayStart(step.at)).toISOString().slice(0, 10);
  }
  return `${new Date(step.at).toISOString().slice(5, 16).replace("T", " ")}`;
}

/** 날짜만 확인된 단계에 붙는 각주 — 분 단위 시각이 없다는 사실을 숨기지 않는다. */
export function timelineDayOnlyNote(step: TimelineStep, en: boolean): string | null {
  return step.precision === "day" ? (en ? "date only" : "날짜만") : null;
}

/** "2시간 10분" — 카드 머리글의 한 줄 요약 */
export function timelineSpanLabel(ms: number, en: boolean): string {
  const m = Math.round(ms / MINUTE_MS);
  if (m < 60) return en ? `${m} min` : `${m}분`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h < 48) {
    if (en) return rem ? `${h}h ${rem}m` : `${h}h`;
    return rem ? `${h}시간 ${rem}분` : `${h}시간`;
  }
  const d = Math.floor(h / 24);
  const restH = h % 24;
  if (en) return restH ? `${d}d ${restH}h` : `${d}d`;
  return restH ? `${d}일 ${restH}시간` : `${d}일`;
}

/** 머리글 요약 — "4단계 · 최초 발신에서 2시간 10분" (+ 날짜만 확인된 문서가 있으면 덧붙임) */
export function timelineSummaryLine(timeline: DossierTimeline, en: boolean): string {
  const count = en ? `${timeline.steps.length} steps` : `${timeline.steps.length}단계`;
  const span = timelineSpanLabel(timeline.spanMs, en);
  const base = en
    ? `${count} · ${span} from first dispatch`
    : `${count} · 최초 발신에서 ${span}`;
  if (timeline.daySpanDays < 1) return base;
  return en
    ? `${base} · official release +${timeline.daySpanDays}d`
    : `${base} · 공식 문서 +${timeline.daySpanDays}일`;
}

export const TIMELINE_ATTRIBUTION = {
  ko: "시각은 각 출처가 공개한 것만 씁니다. 없는 단계는 그리지 않습니다.",
  en: "Times are only those the sources published. A step we have no time for is not drawn.",
} as const;

