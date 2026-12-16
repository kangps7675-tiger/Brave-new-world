/**
 * 공개 발표 캘린더 — FOMC(Fed) · ECB · BOJ 금리 결정, 미국 CPI·고용(NFP)·PCE, OPEC+ 각료회의.
 * 매크로 지표(기존 macroTable)가 "무슨 일이 있었나"라면, 이건 "다음에 뭐가 터지나".
 *
 * 공식 원문에서 확인한 날짜만 싣는다(확인일 2026-12-16, UTC 날짜 기준).
 * - FOMC 결정일(회의 둘째 날): https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm
 *   페이지 마지막 갱신 2026-12-09. 원문에 "각 회의 날짜는 앞선 회의에서 확정되기 전까지 잠정"이라고 적혀 있다.
 * - US CPI: https://www.bls.gov/schedule/news_release/cpi.htm — 2027년 11월 지표(2027-12-10)까지 공표.
 * - US Employment Situation(NFP): https://www.bls.gov/schedule/news_release/empsit.htm — 같은 기간.
 * - US PCE: https://apps.bea.gov/API/signup/release_dates.json 의 Personal Income and Outlays
 *   (https://www.bea.gov/news/schedule).
 * - ECB 결정·기자회견일(통화정책회의 둘째 날):
 *   https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html
 * - BOJ 결정일(금융정책결정회의 둘째 날):
 *   https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm
 *   (2027년 일정 PDF: https://www.boj.or.jp/en/mopo/mpmsche_minu/m_ref/mref260731a.pdf)
 * - OPEC+: 42차 OPEC·비OPEC 각료회의(2026-11-29)가 43차 회의를 2027-06-06으로 못 박았다.
 *   시장 상황이 허락하면 그전에 열 수 있다고 같은 발표에 적혀 있다.
 *   https://www.opec.org/pr-detail/628-29-november-2026.html
 *
 * 유지보수: 공식 기관이 다음 해 일정을 내놓으면 그 해 배열을 덧붙이고 ANNOUNCEMENT_CALENDAR에 잇는다.
 */

export type AnnouncementKind = "fomc" | "cpi" | "nfp" | "pce" | "ecb" | "boj" | "opec";

export type AnnouncementEvent = {
  id: string;
  kind: AnnouncementKind;
  label: { ko: string; en: string };
  /** 결과 발표일 (FOMC·ECB·BOJ는 이틀 회의 중 둘째 날, UTC 기준 날짜 문자열) */
  date: string;
};

const KIND_LABEL: Record<AnnouncementKind, { ko: string; en: string }> = {
  fomc: { ko: "FOMC", en: "FOMC" },
  cpi: { ko: "미 CPI", en: "US CPI" },
  nfp: { ko: "미 고용(NFP)", en: "US Jobs (NFP)" },
  pce: { ko: "미 PCE", en: "US PCE" },
  ecb: { ko: "ECB 금리", en: "ECB rate" },
  boj: { ko: "BOJ 금리", en: "BOJ rate" },
  opec: { ko: "OPEC+ 각료회의", en: "OPEC+ Ministerial" },
};

function event(kind: AnnouncementKind, date: string): AnnouncementEvent {
  return { id: `${kind}-${date.slice(0, 7)}`, kind, label: KIND_LABEL[kind], date };
}

/** 2026년 확정 일정 — FOMC·OPEC+ 기존분 + 2026-12-16 뒤에 남은 ECB·BOJ·PCE */
export const ANNOUNCEMENT_CALENDAR_2026: AnnouncementEvent[] = [
  { id: "fomc-2026-01", kind: "fomc", label: KIND_LABEL.fomc, date: "2026-01-28" },
  { id: "fomc-2026-03", kind: "fomc", label: KIND_LABEL.fomc, date: "2026-03-18" },
  { id: "fomc-2026-04", kind: "fomc", label: KIND_LABEL.fomc, date: "2026-04-29" },
  { id: "fomc-2026-06", kind: "fomc", label: KIND_LABEL.fomc, date: "2026-06-17" },
  { id: "fomc-2026-07", kind: "fomc", label: KIND_LABEL.fomc, date: "2026-07-29" },
  { id: "fomc-2026-09", kind: "fomc", label: KIND_LABEL.fomc, date: "2026-09-16" },
  { id: "fomc-2026-10", kind: "fomc", label: KIND_LABEL.fomc, date: "2026-10-28" },
  { id: "fomc-2026-12", kind: "fomc", label: KIND_LABEL.fomc, date: "2026-12-09" },
  { id: "opec-2026-01", kind: "opec", label: KIND_LABEL.opec, date: "2026-01-04" },
  { id: "opec-2026-02", kind: "opec", label: KIND_LABEL.opec, date: "2026-02-01" },
  { id: "opec-2026-06", kind: "opec", label: KIND_LABEL.opec, date: "2026-06-07" },
  { id: "opec-2026-08", kind: "opec", label: KIND_LABEL.opec, date: "2026-08-02" },
  // ECB 통화정책회의 12/16~17 → 결정·기자회견 17일
  event("ecb", "2026-12-17"),
  // BOJ 금융정책결정회의 12/17~18 → 결정 18일
  event("boj", "2026-12-18"),
  // BEA Personal Income and Outlays(11월분) 12/23 08:30 ET
  event("pce", "2026-12-23"),
];

/** 2027년 확정 일정 — 각 공식 기관이 공표한 날짜만 */
export const ANNOUNCEMENT_CALENDAR_2027: AnnouncementEvent[] = [
  // FOMC 2027 — 1/26~27, 3/16~17*, 4/27~28, 6/8~9*, 7/27~28, 9/14~15*, 10/26~27, 11/16~17* (* = SEP)
  event("fomc", "2027-01-27"),
  event("fomc", "2027-03-17"),
  event("fomc", "2027-04-28"),
  event("fomc", "2027-06-09"),
  event("fomc", "2027-07-28"),
  event("fomc", "2027-09-15"),
  event("fomc", "2027-10-27"),
  event("fomc", "2027-11-17"),
  // BLS Consumer Price Index 2027
  event("cpi", "2027-01-13"),
  event("cpi", "2027-02-11"),
  event("cpi", "2027-03-10"),
  event("cpi", "2027-04-13"),
  event("cpi", "2027-05-12"),
  event("cpi", "2027-06-10"),
  event("cpi", "2027-07-14"),
  event("cpi", "2027-08-11"),
  event("cpi", "2027-09-14"),
  event("cpi", "2027-10-14"),
  event("cpi", "2027-11-10"),
  event("cpi", "2027-12-10"),
  // BLS Employment Situation(NFP) 2027
  event("nfp", "2027-01-08"),
  event("nfp", "2027-02-05"),
  event("nfp", "2027-03-05"),
  event("nfp", "2027-04-02"),
  event("nfp", "2027-05-07"),
  event("nfp", "2027-06-04"),
  event("nfp", "2027-07-02"),
  event("nfp", "2027-08-06"),
  event("nfp", "2027-09-03"),
  event("nfp", "2027-10-08"),
  event("nfp", "2027-11-05"),
  event("nfp", "2027-12-03"),
  // BEA Personal Income and Outlays(PCE) 2027
  event("pce", "2027-01-28"),
  event("pce", "2027-02-25"),
  event("pce", "2027-03-31"),
  event("pce", "2027-04-29"),
  event("pce", "2027-05-27"),
  event("pce", "2027-06-25"),
  event("pce", "2027-07-29"),
  event("pce", "2027-08-25"),
  event("pce", "2027-09-30"),
  event("pce", "2027-10-28"),
  event("pce", "2027-11-24"),
  event("pce", "2027-12-22"),
  // ECB 통화정책회의 결정일 2027
  event("ecb", "2027-02-04"),
  event("ecb", "2027-03-18"),
  event("ecb", "2027-04-29"),
  event("ecb", "2027-06-10"),
  event("ecb", "2027-07-22"),
  event("ecb", "2027-09-09"),
  event("ecb", "2027-10-28"),
  event("ecb", "2027-12-16"),
  // BOJ 금융정책결정회의 결정일 2027
  event("boj", "2027-01-22"),
  event("boj", "2027-03-18"),
  event("boj", "2027-04-28"),
  event("boj", "2027-06-11"),
  event("boj", "2027-07-22"),
  event("boj", "2027-09-22"),
  event("boj", "2027-10-29"),
  event("boj", "2027-12-17"),
  // 43차 OPEC·비OPEC 각료회의 (2026-11-29 발표에서 확정)
  event("opec", "2027-06-06"),
];

/** 확인된 모든 발표 일정 (2026~2027) */
export const ANNOUNCEMENT_CALENDAR: AnnouncementEvent[] = [
  ...ANNOUNCEMENT_CALENDAR_2026,
  ...ANNOUNCEMENT_CALENDAR_2027,
];

export type UpcomingAnnouncement = AnnouncementEvent & { daysUntil: number };

const DAY_MS = 86_400_000;

/** 날짜 문자열(YYYY-MM-DD) → UTC 자정 밀리초 */
export function announcementDayMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

/** 오늘(UTC) 기준 앞으로 남은 발표를 가까운 순으로 최대 limit개 */
export function upcomingAnnouncements(
  fromDate: Date = new Date(),
  limit = 3,
): UpcomingAnnouncement[] {
  const from = Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate());
  return ANNOUNCEMENT_CALENDAR.map((ev) => {
    const eventMs = announcementDayMs(ev.date);
    const daysUntil = Math.round((eventMs - from) / DAY_MS);
    return { ...ev, daysUntil };
  })
    .filter((ev) => ev.daysUntil >= 0)
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, limit);
}
