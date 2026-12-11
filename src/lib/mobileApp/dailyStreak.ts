/**
 * 「오늘 브리핑 확인」 표시와 연속 확인일.
 *
 * 계정이 없으니 기록도 이 폰에만 남는다. 오늘 한 가지만 해도(핵심 카드 한 장, 내 나라
 * 교재 한 건, 예측 한 번) 오늘 몫은 채운 것으로 본다. 출근길 30초를 내준 사람에게
 * "오늘 끝"을 보여 주는 것이 목적이고, 세 장을 다 읽어야 확인 표시가 남게 하면 대부분의
 * 날에 표시가 비어 있게 된다.
 *
 * 스트릭은 날짜가 이어질 때만 는다. 하루를 건너뛰면 다음에 확인해도 1일부터다.
 * 기기 시계를 뒤로 돌려도 저장된 기록을 덮어쓰지 않는다 — 시간을 되돌려 연속일을
 * 늘리는 길을 만들지 않는다.
 *
 * 계산은 전부 순수 함수다. 저장소를 읽고 쓰는 부분만 따로 두어, 날짜·스트릭 규칙은
 * localStorage 없이 테스트한다.
 */

import { TODAY_READ_KEY } from "@/lib/mobileApp/todayLearning";

export const DAILY_STREAK_KEY = "cv.mobile.daily.streak.v1";

/**
 * 내 나라 탭이 오늘 읽은 교재를 적는 자리.
 * `components/mobile/mobileCountryLearning.ts`의 `LEARNING_STORAGE_KEY`와 같은 값이다.
 * 그 파일은 한국 연결 지도 데이터를 통째로 들고 있어, 여기서 상수 하나 때문에
 * 불러오면 사건 탭 번들에 지도 데이터가 따라온다. 값이 바뀌면 테스트가 잡는다.
 */
export const COUNTRY_LEARNING_KEY = "cv.mobile.country.learning.v1";

const DAY_MS = 86_400_000;

type Readable = Pick<Storage, "getItem">;
type Writable = Pick<Storage, "setItem">;
type Store = Readable & Writable;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 기기 시간대 기준 오늘 날짜(YYYY-MM-DD). 자정이 지나면 새 하루로 센다. */
export function localDay(at: number | Date = Date.now()): string {
  const d = at instanceof Date ? at : new Date(at);
  if (!Number.isFinite(d.getTime())) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** YYYY-MM-DD를 1970-01-01부터 센 일 수로. 형식이 틀리면 null. */
function dayNumber(day: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const at = Date.UTC(y, mo - 1, d);
  const back = new Date(at);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    return null;
  }
  return Math.round(at / DAY_MS);
}

/** 날짜를 며칠 옮긴 값. 형식이 틀리면 빈 문자열. */
export function shiftDay(day: string, delta: number): string {
  const n = dayNumber(day);
  if (n === null) return "";
  const d = new Date((n + delta) * DAY_MS);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** to - from (일). 어느 한쪽 형식이 틀리면 null. */
export function dayGap(from: string, to: string): number | null {
  const a = dayNumber(from);
  const b = dayNumber(to);
  if (a === null || b === null) return null;
  return b - a;
}

export type StreakRecord = {
  /** 마지막으로 확인 표시를 남긴 날 */
  day: string;
  /** 그날까지 이어진 일수 */
  streak: number;
};

/** 저장된 값을 읽는다. 깨졌거나 말이 안 되면 null(기록 없음)로 본다. */
export function parseStreak(raw: string | null | undefined): StreakRecord | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const { day, streak } = parsed as { day?: unknown; streak?: unknown };
    if (typeof day !== "string" || !Number.isFinite(streak)) return null;
    if (dayNumber(day) === null) return null;
    const n = Math.max(0, Math.floor(Number(streak)));
    if (n < 1) return null;
    return { day, streak: n };
  } catch {
    return null;
  }
}

/**
 * 오늘 확인을 반영한 새 기록.
 * - 오늘 목표를 못 채웠으면 기록 그대로
 * - 처음 찍으면 1일
 * - 어제 찍었으면 +1
 * - 하루 이상 건너뛰었으면 1일부터
 * - 기기 시계가 뒤로 가 오늘보다 뒤 날짜가 저장돼 있으면 건드리지 않는다
 */
export function applyDay(
  record: StreakRecord | null,
  day: string,
  goalMet: boolean,
): StreakRecord | null {
  if (!goalMet) return record;
  if (dayNumber(day) === null) return record;
  if (!record) return { day, streak: 1 };

  const gap = dayGap(record.day, day);
  if (gap === null) return { day, streak: 1 };
  if (gap === 0) return record;
  if (gap < 0) return record;
  return { day, streak: gap === 1 ? record.streak + 1 : 1 };
}

/** 오늘 보여 줄 연속일. 어제 찍은 기록은 아직 살아 있는 것으로 센다. */
export function currentStreak(record: StreakRecord | null, day: string): number {
  if (!record) return 0;
  const gap = dayGap(record.day, day);
  if (gap === 0 || gap === 1) return record.streak;
  return 0;
}

export type DaySignals = {
  /** 오늘 읽은 핵심 카드 수 */
  readToday: number;
  /** 오늘 읽은 내 나라 교재 수 */
  lessonsDone: number;
  /** 오늘 예측에 참여했나 */
  predicted: boolean;
};

export type DaySummary = DaySignals & {
  /** 오늘 한 확인 동작 수(카드 + 해설 + 예측) */
  actions: number;
  /** 오늘 몫을 채웠나 — 하나라도 하면 찍힌다 */
  goalMet: boolean;
};

function count(value: unknown): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(Number(value))) : 0;
}

export function summarizeDay(signals: Partial<DaySignals> = {}): DaySummary {
  const readToday = count(signals.readToday);
  const lessonsDone = count(signals.lessonsDone);
  const predicted = signals.predicted === true;
  const actions = readToday + lessonsDone + (predicted ? 1 : 0);
  return { readToday, lessonsDone, predicted, actions, goalMet: actions > 0 };
}

/**
 * `{ day, ids|done: [...] }` 꼴로 저장된 그날 목록의 개수.
 * 날짜가 다르거나 깨진 값이면 0 — 어제 읽은 것이 오늘 확인을 대신 채우면 거짓말이 된다.
 */
export function countDayList(
  raw: string | null | undefined,
  day: string,
  field: "ids" | "done",
): number {
  if (!raw) return 0;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return 0;
    const obj = parsed as Record<string, unknown>;
    if (obj.day !== day) return 0;
    const list = obj[field];
    if (!Array.isArray(list)) return 0;
    const seen = new Set<string>();
    for (const id of list) {
      if (typeof id === "string" && id) seen.add(id);
    }
    return seen.size;
  } catch {
    return 0;
  }
}

/** 이 폰에 남은 오늘의 확인 흔적을 한 번에 읽는다. */
export function readDaySignals(
  storage: Readable | null,
  day: string,
  predicted = false,
): DaySummary {
  let readRaw: string | null = null;
  let lessonRaw: string | null = null;
  try {
    readRaw = storage?.getItem(TODAY_READ_KEY) ?? null;
    lessonRaw = storage?.getItem(COUNTRY_LEARNING_KEY) ?? null;
  } catch {
    /* 저장소를 못 읽어도 화면은 그린다 */
  }
  return summarizeDay({
    readToday: countDayList(readRaw, day, "ids"),
    lessonsDone: countDayList(lessonRaw, day, "done"),
    predicted,
  });
}

export function readStreak(storage: Readable | null): StreakRecord | null {
  try {
    return parseStreak(storage?.getItem(DAILY_STREAK_KEY) ?? null);
  } catch {
    return null;
  }
}

export function writeStreak(storage: Writable | null, record: StreakRecord): void {
  try {
    storage?.setItem(DAILY_STREAK_KEY, JSON.stringify(record));
  } catch {
    /* 저장 공간이 막혀 있어도 이번 화면은 그대로 쓴다 */
  }
}

/** 오늘 신호를 읽어 스트릭에 반영한다. 오늘 몫을 채웠을 때만 저장한다. */
export function recordDay(
  storage: Store | null,
  day: string,
  summary: DaySummary,
): StreakRecord | null {
  const prev = readStreak(storage);
  const next = applyDay(prev, day, summary.goalMet);
  if (!next) return null;
  const changed = !prev || prev.day !== next.day || prev.streak !== next.streak;
  if (changed) writeStreak(storage, next);
  return next;
}

/** 확인 자리에 쓰는 말 */
export function stampLabel(goalMet: boolean, en: boolean): string {
  if (goalMet) return en ? "Briefing checked" : "오늘 브리핑 확인";
  return en ? "Not checked yet" : "오늘 확인 전";
}

/** 연속일 옆에 붙는 한 줄 */
export function streakHint(streak: number, goalMet: boolean, en: boolean): string {
  if (goalMet) return en ? "One more card tomorrow keeps it." : "내일 한 장 더 읽으면 이어집니다.";
  if (streak > 0) {
    return en ? `One today makes it ${streak + 1}.` : `오늘 한 건 채우면 ${streak + 1}일이 됩니다.`;
  }
  return en ? "One card today starts it again." : "오늘 한 장 읽으면 다시 시작합니다.";
}

/** 오늘 무엇을 했는지 — 0인 항목은 말하지 않는다 */
export function dayDetailLine(summary: DaySummary, en: boolean): string {
  const parts: string[] = [];
  if (summary.readToday > 0) {
    parts.push(
      en
        ? `${summary.readToday} card${summary.readToday === 1 ? "" : "s"} read`
        : `오늘 핵심 ${summary.readToday}장`,
    );
  }
  if (summary.lessonsDone > 0) {
    parts.push(en ? `${summary.lessonsDone} briefing lessons` : `내 나라 ${summary.lessonsDone}건`);
  }
  if (summary.predicted) parts.push(en ? "call made" : "예측 참여");
  if (parts.length === 0) {
    return en ? "One card is enough to check off today." : "한 장만 읽어도 오늘 확인으로 칩니다.";
  }
  return parts.join(" · ");
}
