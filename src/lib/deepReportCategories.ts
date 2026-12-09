/**
 * 심층 보고서의 분야 7개 — 요일 하나에 분야 하나가 정해져 있다(한국시간 기준).
 * 구독자는 받고 싶은 분야만 고른다. 하나만 고르면 일주일에 한 통, 7개를 다 고르면 매일 한 통이다.
 * 분야는 "무엇에 대한 글이냐"만 나눈다. 현황 정리인지 전망인지는 분야가 아니라 보고서마다 붙는 꼬리표다.
 */
export const DEEP_REPORT_CATEGORIES = [
  { id: "diplomacy", weekday: 1, ko: "외교·동맹", en: "Diplomacy & alliances" },
  { id: "sanctions", weekday: 2, ko: "제재·경제안보", en: "Sanctions & economic security" },
  { id: "military", weekday: 3, ko: "군사력·무기", en: "Military power & weapons" },
  { id: "battlefield", weekday: 4, ko: "전장·분쟁 상황", en: "Battlefield & conflicts" },
  { id: "nuclear", weekday: 5, ko: "핵·군비통제", en: "Nuclear & arms control" },
  { id: "domains", weekday: 6, ko: "해양·사이버·우주", en: "Maritime, cyber & space" },
  { id: "politics", weekday: 0, ko: "국내정치·지도부", en: "Domestic politics & leadership" },
] as const;

export type DeepReportCategoryId = (typeof DEEP_REPORT_CATEGORIES)[number]["id"];

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];
const WEEKDAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function weekdayLabel(weekday: number, lang: "ko" | "en"): string {
  return (lang === "ko" ? WEEKDAY_KO : WEEKDAY_EN)[weekday] ?? "";
}

const IDS = new Set<string>(DEEP_REPORT_CATEGORIES.map((c) => c.id));

/** 받은 값에서 알려진 분야만 남기고, 중복을 없애고, 정해진 순서로 돌려준다. */
export function normalizeDeepCategories(raw: unknown): DeepReportCategoryId[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
  const picked = new Set(list.map((v) => String(v).trim()).filter((v) => IDS.has(v)));
  return DEEP_REPORT_CATEGORIES.filter((c) => picked.has(c.id)).map((c) => c.id);
}

/** D1에는 쉼표로 이어 붙여 저장한다. */
export function serializeDeepCategories(raw: unknown): string {
  return normalizeDeepCategories(raw).join(",");
}

/** 한국시간 기준 그 날짜의 요일(0=일)에 나갈 분야. */
export function categoryForWeekday(weekday: number): DeepReportCategoryId {
  return (DEEP_REPORT_CATEGORIES.find((c) => c.weekday === weekday) ?? DEEP_REPORT_CATEGORIES[0]).id;
}

/** 오늘(한국시간) 이 분야를 고른 구독자에게 나가야 하는가. */
export function isCategoryDueOn(selected: unknown, weekday: number): boolean {
  return normalizeDeepCategories(selected).includes(categoryForWeekday(weekday));
}
