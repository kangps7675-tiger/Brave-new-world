/**
 * 월간 통계 — UCDP GED(실제 확인된 교전 사건) 계산.
 *
 * GDELT 쪽(실시간)은 '보도 빈도'이고, 이쪽은 사건 단위로 확인·집계된 실제 교전 기록이다.
 * 사망자는 사건별 `best`(가장 신뢰할 수 있는 추정치)만 더한다. `high`는 상한이라
 * 더하면 사망자가 부풀므로 쓰지 않는다.
 *
 * 네트워크는 라우트가 맡고, 여기서는 응답 파싱과 월 집계만 한다.
 */

import { UCDP_API_URL, UCDP_DATASET_VERSION } from "@/lib/ucdp";

/** UCDP GED Candidate — 매달 갱신되는 최신 후보판. 실데이터 최근 몇 달은 이쪽에만 있다. */
export const UCDP_CANDIDATE_VERSION = "26.0.10";

export type GedEvent = {
  id: number | null;
  day: string | null;
  month: string | null;
  deaths: number;
  country: string | null;
  countryId: number | null;
  typeOfViolence: number | null;
};

export type GedPage = {
  events: GedEvent[];
  totalPages: number | null;
  totalCount: number | null;
};

export function ucdpGedUrl(version: string, params: Record<string, string>): string {
  const base = UCDP_API_URL.replace(/\/gedevents\/[^/]+$/, `/gedevents/${version}`);
  const qs = new URLSearchParams(params).toString();
  return qs ? `${base}?${qs}` : base;
}

/** YYYY-MM-DD → YYYY-MM */
export function monthKeyOf(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  const m = /^(\d{4})-(\d{2})/.exec(s);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return `${m[1]}-${m[2]}`;
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * GED 응답 한 페이지 파싱. 형식이 어긋난 항목은 건너뛴다.
 * 월은 date_start 기준(없으면 date_end). UCDP 코드북의 사건 발생일 정의와 같다.
 */
export function parseGedPage(payload: unknown): GedPage {
  if (!payload || typeof payload !== "object") {
    return { events: [], totalPages: null, totalCount: null };
  }
  const root = payload as {
    TotalPages?: unknown;
    TotalCount?: unknown;
    Result?: unknown;
  };
  const rows = Array.isArray(root.Result) ? root.Result : [];
  const events: GedEvent[] = [];
  for (const row of rows as Array<Record<string, unknown>>) {
    if (!row || typeof row !== "object") continue;
    const startMonth = monthKeyOf(row.date_start);
    const endMonth = monthKeyOf(row.date_end);
    const month = startMonth ?? endMonth;
    if (!month) continue;
    const best = numOrNull(row.best) ?? 0;
    events.push({
      id: numOrNull(row.id),
      day: typeof row.date_start === "string" ? row.date_start.slice(0, 10) : null,
      month,
      deaths: best > 0 ? Math.round(best) : 0,
      country: typeof row.country === "string" ? row.country : null,
      countryId: numOrNull(row.country_id),
      typeOfViolence: numOrNull(row.type_of_violence),
    });
  }
  return {
    events,
    totalPages: numOrNull(root.TotalPages),
    totalCount: numOrNull(root.TotalCount),
  };
}

export type MonthStat = {
  /** YYYY-MM */
  month: string;
  events: number;
  deaths: number;
};

export type CountryStat = {
  country: string;
  events: number;
  deaths: number;
};

export type GedMonthly = {
  months: MonthStat[];
  /** 창 안에서 사건이 가장 많은 달 */
  peakMonth: MonthStat | null;
  totals: { events: number; deaths: number };
  /** 마지막으로 집계가 끝난 달의 국가별 순위 */
  latestMonth: string | null;
  topCountries: CountryStat[];
  /** 월별로 사건을 세는 데 쓰인 사건 수 */
  eventCount: number;
};

/** YYYY-MM 목록 만들기 — endMonth부터 months개 */
export function monthRange(endMonth: string, months: number): string[] {
  const [y, m] = endMonth.split("-").map(Number);
  const out: string[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const idx = y * 12 + (m - 1) - i;
    const year = Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    out.push(`${year}-${String(month).padStart(2, "0")}`);
  }
  return out;
}

/**
 * 월 집계. `endMonth`(마지막 집계 대상 달)까지 `months`개 달을 채운다.
 * 사건이 없는 달은 0으로 채우지 않고 available=false로 남긴다 — 자료 없음과
 * 실제 0건을 화면에서 구분하기 위해서다.
 */
export function aggregateGedMonthly(args: {
  events: GedEvent[];
  months: number;
  /** YYYY-MM */
  endMonth: string;
  /** 국가별 순위 상위 몇 개 */
  topN?: number;
}): GedMonthly {
  const range = monthRange(args.endMonth, args.months);
  const wanted = new Set(range);
  const byMonth = new Map<string, MonthStat>();
  const byCountry = new Map<string, CountryStat>();

  for (const ev of args.events) {
    if (!ev.month || !wanted.has(ev.month)) continue;
    const bucket = byMonth.get(ev.month) ?? { month: ev.month, events: 0, deaths: 0 };
    bucket.events += 1;
    bucket.deaths += ev.deaths;
    byMonth.set(ev.month, bucket);

    if (ev.month === args.endMonth) {
      const name = ev.country || "(미상)";
      const c = byCountry.get(name) ?? { country: name, events: 0, deaths: 0 };
      c.events += 1;
      c.deaths += ev.deaths;
      byCountry.set(name, c);
    }
  }

  const months = range.map(
    (month) => byMonth.get(month) ?? { month, events: 0, deaths: 0 },
  );
  const totals = months.reduce(
    (acc, m) => ({ events: acc.events + m.events, deaths: acc.deaths + m.deaths }),
    { events: 0, deaths: 0 },
  );
  const peakMonth = months.reduce<MonthStat | null>(
    (best, m) => (best == null || m.deaths > best.deaths ? m : best),
    null,
  );
  const topCountries = [...byCountry.values()]
    .sort((a, b) => b.deaths - a.deaths || b.events - a.events)
    .slice(0, args.topN ?? 6);

  return {
    months,
    peakMonth: peakMonth && peakMonth.events > 0 ? peakMonth : null,
    totals,
    latestMonth: byMonth.size > 0 ? args.endMonth : null,
    topCountries,
    eventCount: args.events.length,
  };
}

/** 오늘 기준 '마지막으로 집계가 끝났을 달' 후보 — 이번 달은 아직 진행 중이라 뺀다. */
export function previousMonth(todayIso: string): string {
  const [y, m] = todayIso.split("-").map(Number);
  const idx = y * 12 + (m - 1) - 1;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export const UCDP_MONTHLY_ATTRIBUTION = `Uppsala Conflict Data Program (UCDP) · GED ${UCDP_DATASET_VERSION}`;
