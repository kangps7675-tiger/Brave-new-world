/**
 * 「주시 신호」와 「이번 주 국제 일정」.
 *
 * 둘 다 이미 받아 둔 자료만 모은다. 새 출처를 만들지 않고, 날짜가 없는 것은 날짜를 짓지 않는다.
 *
 * 주시 신호 (앞으로 48시간)
 *  - 공식 일정: 국가 중대 일정 목록에서 48시간 안에 시작하는 것
 *  - 훈련: 지금 진행 중이거나 48시간 안에 시작하는 군사훈련
 *  - 항행경보: 지금 유효한 군사성 항행경보 중 최근 72시간 안에 나온 것
 *  - 함대 이동: 최근 72시간 안의 함대·항모 이동 보도
 *
 * 이번 주 국제 일정 (앞으로 7일)
 *  - 국가 중대 일정과 훈련 일정만 싣는다. 정상회담·국제기구 표결 일정은 아직 받아 오지 않는다.
 *  - 같은 전장의 최근 사건이 있으면 그 사건 파일로 이어 준다.
 *
 * 순수 함수만 둔다.
 */

import type { MajorSchedule } from "@/data/majorSchedules";
import { schedulePhase } from "@/lib/majorSchedule";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import { NAVAL_OCEAN_LABELS, type NavalActivityItem } from "@/lib/maritime/navalActivity";
import { countryCentroid } from "@/lib/countryCentroids";
import { newsTheaterFromCoords } from "@/lib/news/theaterMap";
import type { NewsTheater } from "@/lib/news/types";
import type { Bilingual } from "@/lib/intel/escalationAssessment";

const H = 3_600_000;

/** 주시 신호가 보는 앞날 — 48시간 */
export const WATCH_HORIZON_MS = 48 * H;
/** 항행경보·함대 이동은 이만큼 최근에 나온 것만 — 72시간 */
export const WATCH_RECENT_MS = 72 * H;
/** 이번 주 일정이 보는 앞날 — 7일 */
export const AGENDA_HORIZON_MS = 7 * 24 * H;
/** 일정과 이어 줄 사건은 이만큼 최근 것만 — 72시간 */
export const AGENDA_CASE_LOOKBACK_MS = 72 * H;

export type WatchKind = "schedule" | "exercise" | "nav-warning" | "fleet";

export const WATCH_KIND_LABEL: Record<WatchKind, Bilingual> = {
  schedule: { ko: "공식 일정", en: "Official date" },
  exercise: { ko: "훈련", en: "Exercise" },
  "nav-warning": { ko: "항행경보", en: "Navigation warning" },
  fleet: { ko: "함대 이동", en: "Fleet movement" },
};

export type WatchSignal = {
  id: string;
  kind: WatchKind;
  theater: NewsTheater | null;
  title: Bilingual;
  /** 언제 — 화면에 그대로 쓰는 말 */
  when: Bilingual;
  /** 정렬용 시각(epoch ms) */
  sortAt: number;
  sourceName: Bilingual;
  sourceUrl: string | null;
  /** 지도에서 날아갈 자리. 자료에 좌표가 없고 나라도 못 정하면 null */
  lat: number | null;
  lng: number | null;
  /** 화면에 적는 위치 이름. 없으면 null(날짜·위치를 짓지 않는다) */
  place: Bilingual | null;
  /** 나라 중심점으로 잡은 자리인지 — 정확한 현장이 아니라 나라 단위라는 뜻 */
  coarse: boolean;
};

export type AgendaRow = {
  id: string;
  kind: "schedule" | "exercise";
  theater: NewsTheater | null;
  title: Bilingual;
  when: Bilingual;
  startAt: number;
  sourceName: Bilingual;
  sourceUrl: string | null;
  /** 같은 전장의 최근 사건 — 사건 파일로 이어 준다 */
  caseId: string | null;
  caseTitle: string | null;
};

export type AgendaCase = { id: string; theater: NewsTheater; at: number; title: string };

/* ── 날짜 읽기 ────────────────────────────────────────────────── */

/** "YYYY-MM-DD"를 서울 자정으로 읽는다. 일정 목록이 서울 달력 기준이다 */
export function seoulDayStart(day: string | null | undefined): number | null {
  if (!day) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - 9 * H;
  return Number.isFinite(t) ? t : null;
}

function parseInstant(value: string | null | undefined): number | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return seoulDayStart(value);
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function dayText(t: number, en: boolean): string {
  const d = new Date(t + 9 * H);
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  if (en) {
    const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
    return `${day} ${mon}`;
  }
  return `${m}월 ${day}일`;
}

function rangeText(start: number, end: number | null): Bilingual {
  if (end === null || dayText(end, false) === dayText(start, false)) {
    return { ko: dayText(start, false), en: dayText(start, true) };
  }
  return { ko: `${dayText(start, false)}~${dayText(end, false)}`, en: `${dayText(start, true)}–${dayText(end, true)}` };
}

function exerciseTheater(ex: MilitaryExercise): NewsTheater | null {
  if (ex.theater) return ex.theater;
  if (ex.lat !== null && ex.lng !== null && Number.isFinite(ex.lat) && Number.isFinite(ex.lng)) {
    return newsTheaterFromCoords(ex.lat, ex.lng);
  }
  return null;
}

function firstSource(ex: MilitaryExercise): { name: string; url: string | null } {
  const s = ex.sources.find((row) => row.official) ?? ex.sources[0];
  return { name: s?.name ?? "", url: s?.url ?? null };
}

/** 훈련 기간. 시작일이 없으면 null(날짜를 짓지 않는다). 끝나는 날은 그날 끝까지 본다 */
function exerciseWindow(ex: MilitaryExercise): { start: number; end: number | null } | null {
  const start = parseInstant(ex.startsAt);
  if (start === null) return null;
  const endDay = parseInstant(ex.endsAt);
  const end = endDay === null ? null : /^\d{4}-\d{2}-\d{2}$/.test(ex.endsAt ?? "") ? endDay + 24 * H - 1 : endDay;
  return { start, end };
}

function scheduleWindow(row: MajorSchedule): { start: number; end: number | null } | null {
  // 날짜가 정해지지 않았거나 하반기·기간 단위 일정은 「이번 주」로 셀 수 없다
  if (row.precision !== "day" && row.precision !== "range") return null;
  const start = seoulDayStart(row.start);
  if (start === null) return null;
  const end = row.end ? seoulDayStart(row.end) : null;
  return { start, end: end === null ? null : end + 24 * H - 1 };
}

const SCHEDULE_COUNTRY_ISO2: Readonly<Record<string, string>> = {
  Australia: "AU",
  China: "CN",
  India: "IN",
  Iran: "IR",
  Japan: "JP",
  Russia: "RU",
  "South Korea": "KR",
  Taiwan: "TW",
  Turkey: "TR",
  Ukraine: "UA",
  "United States": "US",
};

function finitePoint(lat: number | null | undefined, lng: number | null | undefined): { lat: number; lng: number } | null {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/* ── 주시 신호 ────────────────────────────────────────────────── */

type SignalLocation = Pick<WatchSignal, "lat" | "lng" | "place" | "coarse">;

function scheduleLocation(row: MajorSchedule): SignalLocation {
  const iso = SCHEDULE_COUNTRY_ISO2[row.countryEn];
  const c = iso ? countryCentroid(iso) : null;
  const place = { ko: row.countryKo, en: row.countryEn };
  return c ? { lat: c.lat, lng: c.lng, place, coarse: true } : { lat: null, lng: null, place, coarse: false };
}

function exerciseLocation(ex: MilitaryExercise): SignalLocation {
  const p = finitePoint(ex.lat, ex.lng);
  const label = ex.locationLabel?.trim() || null;
  return {
    lat: p?.lat ?? null,
    lng: p?.lng ?? null,
    place: label ? { ko: label, en: label } : null,
    coarse: false,
  };
}

/** 위도·경도를 "북위 12.3° 동경 45.6°"처럼 읽기 쉽게 적는다 */
function coordText(lat: number, lng: number): Bilingual {
  const a = Math.abs(lat).toFixed(1);
  const b = Math.abs(lng).toFixed(1);
  return {
    ko: `${lat >= 0 ? "북위" : "남위"} ${a}° ${lng >= 0 ? "동경" : "서경"} ${b}°`,
    en: `${a}°${lat >= 0 ? "N" : "S"} ${b}°${lng >= 0 ? "E" : "W"}`,
  };
}

/**
 * 항행경보·함대 이동의 위치 이름. 원문 관할 구역(NAVAREA 번호)만 적으면 읽을 수 없으므로
 * 좌표로 가른 대양 이름과 좌표를 함께 적는다. 좌표가 없으면 관할 구역 글만 남기고 위치를 짓지 않는다.
 */
function navalLocation(item: NavalActivityItem): SignalLocation {
  const p = finitePoint(item.lat, item.lng);
  const ko = item.jurisdictionKo?.trim() || null;
  const en = item.jurisdictionEn?.trim() || null;
  const parts: Bilingual[] = [];
  if (ko || en) parts.push({ ko: ko ?? en ?? "", en: en ?? ko ?? "" });
  if (p) {
    if (item.ocean !== "unknown") parts.push(NAVAL_OCEAN_LABELS[item.ocean]);
    parts.push(coordText(p.lat, p.lng));
  }
  return {
    lat: p?.lat ?? null,
    lng: p?.lng ?? null,
    place: parts.length
      ? { ko: parts.map((x) => x.ko).join(" · "), en: parts.map((x) => x.en).join(" · ") }
      : null,
    coarse: false,
  };
}

export function buildWatchSignals(input: {
  now: number;
  schedules?: readonly MajorSchedule[];
  exercises?: readonly MilitaryExercise[];
  naval?: readonly NavalActivityItem[];
}): WatchSignal[] {
  const { now } = input;
  const until = now + WATCH_HORIZON_MS;
  const out: WatchSignal[] = [];

  for (const row of input.schedules ?? []) {
    if (schedulePhase(row, now) !== "upcoming") continue;
    const w = scheduleWindow(row);
    if (!w || w.start > until || (w.end ?? w.start + 24 * H) < now) continue;
    out.push({
      id: `schedule:${row.id}`,
      kind: "schedule",
      theater: null,
      title: { ko: row.titleKo, en: row.titleEn },
      when: { ko: row.whenKo, en: row.whenEn },
      sortAt: w.start,
      sourceName: { ko: row.sourceNameKo, en: row.sourceNameEn },
      sourceUrl: row.sourceUrl,
      ...scheduleLocation(row),
    });
  }

  for (const ex of input.exercises ?? []) {
    const w = exerciseWindow(ex);
    if (!w) continue;
    const ongoing = w.start <= now && (w.end === null ? now - w.start <= 24 * H : w.end >= now);
    const soon = w.start > now && w.start <= until;
    if (!ongoing && !soon) continue;
    const src = firstSource(ex);
    const range = rangeText(w.start, w.end);
    out.push({
      id: `exercise:${ex.id}`,
      kind: "exercise",
      theater: exerciseTheater(ex),
      title: { ko: ex.title, en: ex.title },
      when: ongoing ? { ko: `진행 중 · ${range.ko}`, en: `Under way · ${range.en}` } : range,
      sortAt: w.start,
      sourceName: { ko: src.name, en: src.name },
      sourceUrl: src.url,
      ...exerciseLocation(ex),
    });
  }

  for (const item of input.naval ?? []) {
    const at = parseInstant(item.observedAt);
    if (at === null || at > now || now - at > WATCH_RECENT_MS) continue;
    const isWarning = item.sourceType === "nga-warning";
    const isFleet = item.kind === "fleet-movement" || item.kind === "carrier-deployment";
    if (!isWarning && !isFleet) continue;
    const theater =
      item.lat !== null && item.lng !== null && Number.isFinite(item.lat) && Number.isFinite(item.lng)
        ? newsTheaterFromCoords(item.lat, item.lng)
        : null;
    out.push({
      id: `naval:${item.id}`,
      kind: isWarning ? "nav-warning" : "fleet",
      theater,
      title: { ko: item.titleKo, en: item.titleEn },
      when: isWarning
        ? { ko: `지금 유효 · ${dayText(at, false)} 발표`, en: `In force · issued ${dayText(at, true)}` }
        : { ko: `${dayText(at, false)} 보도`, en: `Reported ${dayText(at, true)}` },
      sortAt: at,
      sourceName: { ko: item.sourceNameKo, en: item.sourceNameEn },
      sourceUrl: item.sourceUrl,
      ...navalLocation(item),
    });
  }

  const kindOrder: Record<WatchKind, number> = { schedule: 0, exercise: 1, "nav-warning": 2, fleet: 3 };
  return out.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.sortAt - b.sortAt || (a.id < b.id ? -1 : 1));
}

/* ── 이번 주 국제 일정 ────────────────────────────────────────── */

export function buildWeekAgenda(input: {
  now: number;
  schedules?: readonly MajorSchedule[];
  exercises?: readonly MilitaryExercise[];
  cases?: readonly AgendaCase[];
}): AgendaRow[] {
  const { now } = input;
  const until = now + AGENDA_HORIZON_MS;
  const recentCases = (input.cases ?? [])
    .filter((c) => Number.isFinite(c.at) && c.at <= now && now - c.at <= AGENDA_CASE_LOOKBACK_MS)
    .sort((a, b) => b.at - a.at);
  const caseFor = (theater: NewsTheater | null) =>
    theater ? recentCases.find((c) => c.theater === theater) ?? null : null;

  const rows: AgendaRow[] = [];
  for (const row of input.schedules ?? []) {
    if (schedulePhase(row, now) !== "upcoming") continue;
    const w = scheduleWindow(row);
    if (!w || w.start > until || (w.end ?? w.start + 24 * H) < now) continue;
    rows.push({
      id: `schedule:${row.id}`,
      kind: "schedule",
      theater: null,
      title: { ko: row.titleKo, en: row.titleEn },
      when: { ko: row.whenKo, en: row.whenEn },
      startAt: w.start,
      sourceName: { ko: row.sourceNameKo, en: row.sourceNameEn },
      sourceUrl: row.sourceUrl,
      caseId: null,
      caseTitle: null,
    });
  }
  for (const ex of input.exercises ?? []) {
    const w = exerciseWindow(ex);
    if (!w || w.start > until) continue;
    const lastMoment = w.end ?? w.start + 24 * H;
    if (lastMoment < now) continue;
    const theater = exerciseTheater(ex);
    const linked = caseFor(theater);
    const src = firstSource(ex);
    rows.push({
      id: `exercise:${ex.id}`,
      kind: "exercise",
      theater,
      title: { ko: ex.title, en: ex.title },
      when: rangeText(w.start, w.end),
      startAt: w.start,
      sourceName: { ko: src.name, en: src.name },
      sourceUrl: src.url,
      caseId: linked?.id ?? null,
      caseTitle: linked?.title ?? null,
    });
  }
  return rows.sort((a, b) => a.startAt - b.startAt || (a.id < b.id ? -1 : 1));
}
