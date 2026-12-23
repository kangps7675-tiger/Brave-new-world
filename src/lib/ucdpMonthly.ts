/**
 * 월간 통계 — UCDP GED(실제 확인된 교전 사건) 계산.
 *
 * GDELT 쪽(실시간)은 '보도 빈도'이고, 이쪽은 사건 단위로 확인·집계된 실제 교전 기록이다.
 * 사망자는 사건별 `best`(가장 신뢰할 수 있는 추정치)만 더한다. `high`는 상한이라
 * 더하면 사망자가 부풀므로 쓰지 않는다.
 *
 * 네트워크는 라우트가 맡고, 여기서는 응답 파싱과 월 집계만 한다.
 */

import { UCDP_DATASET_VERSION } from "@/lib/ucdp";

/** 확정판 GED가 닫혀 있는 마지막 날 — 이 뒤의 달은 후보판(Candidate)에만 있다. */
export const UCDP_FINAL_LAST_MONTH = "2025-12";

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

export const UCDP_GED_BASE = "https://ucdpapi.pcr.uu.se/api/gedevents";

export function ucdpGedUrl(version: string, params: Record<string, string>): string {
  const qs = new URLSearchParams(params).toString();
  return qs
    ? `${UCDP_GED_BASE}/${version}?${qs}`
    : `${UCDP_GED_BASE}/${version}`;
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
 * 월은 date_start 기준(없으면 date_end).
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
  /** 이 달 자료를 실제로 받았는지 (false면 0이 아니라 '모름') */
  covered: boolean;
};

export type CountryStat = {
  country: string;
  events: number;
  deaths: number;
};

export type GedMonthly = {
  months: MonthStat[];
  peakMonth: MonthStat | null;
  totals: { events: number; deaths: number };
  /** 자료가 있는 마지막 달 */
  latestMonth: string | null;
  topCountries: CountryStat[];
  /** 달마다의 국가 순위(사망자 내림차순) — 달을 골라 볼 때 쓴다 */
  countriesByMonth: Record<string, CountryStat[]>;
  eventCount: number;
};

/** YYYY-MM 목록 만들기 — endMonth부터 months개 */
export function monthRange(endMonth: string, months: number): string[] {
  const [y, m] = endMonth.split("-").map(Number);
  const out: string[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const idx = y * 12 + (m - 1) - i;
    out.push(`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`);
  }
  return out;
}

/** YYYY-MM 기준 이전/다음 달 */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export function monthStart(month: string): string {
  return `${month}-01`;
}

export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

/**
 * 그 달을 담고 있는 UCDP GED 버전.
 *  - 확정판(26.1)이 닫힌 달: 확정판
 *  - 그 뒤: 후보판 월간 배포 `YY.0.M` (예: 2026-10 → 26.0.10)
 */
export function gedVersionForMonth(month: string): { version: string; dataset: string } {
  if (month <= UCDP_FINAL_LAST_MONTH) {
    return { version: UCDP_DATASET_VERSION, dataset: "UCDP GED" };
  }
  const [y, m] = month.split("-");
  return { version: `${y.slice(2)}.0.${Number(m)}`, dataset: "UCDP GED Candidate" };
}

/**
 * 오늘 기준으로 받을 수 있는 마지막 달.
 * 후보판 월간 배포는 다음 달 21일에 나오므로, 21일 전에는 두 달 전까지가 최신이다.
 * (예: 2026-12-09 → 2026-10)
 */
export function latestPublishedMonth(todayIso: string): string {
  const [y, m, d] = todayIso.split("-").map(Number);
  const thisMonth = `${y}-${String(m).padStart(2, "0")}`;
  const prev = shiftMonth(thisMonth, -1);
  return d >= 21 ? prev : shiftMonth(prev, -1);
}

export function aggregateGedMonthly(args: {
  events: GedEvent[];
  months: string[];
  coveredMonths: Set<string>;
  topN?: number;
}): GedMonthly {
  const byMonth = new Map<string, MonthStat>();
  const byCountry = new Map<string, CountryStat>();
  const byMonthCountry = new Map<string, Map<string, CountryStat>>();
  const latestCovered = [...args.coveredMonths]
    .filter((m) => args.months.includes(m))
    .sort()
    .at(-1) ?? null;
  const seen = new Set<string>();

  for (const ev of args.events) {
    if (!ev.month || !args.coveredMonths.has(ev.month)) continue;
    const key = ev.id != null ? `id:${ev.id}` : `${ev.month}|${ev.day}|${ev.deaths}|${ev.country}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const bucket = byMonth.get(ev.month) ?? {
      month: ev.month,
      events: 0,
      deaths: 0,
      covered: true,
    };
    bucket.events += 1;
    bucket.deaths += ev.deaths;
    byMonth.set(ev.month, bucket);

    {
      const name = ev.country || "(미상)";
      const perMonth = byMonthCountry.get(ev.month) ?? new Map<string, CountryStat>();
      const c = perMonth.get(name) ?? { country: name, events: 0, deaths: 0 };
      c.events += 1;
      c.deaths += ev.deaths;
      perMonth.set(name, c);
      byMonthCountry.set(ev.month, perMonth);
    }

    if (latestCovered && ev.month === latestCovered) {
      const name = ev.country || "(미상)";
      const c = byCountry.get(name) ?? { country: name, events: 0, deaths: 0 };
      c.events += 1;
      c.deaths += ev.deaths;
      byCountry.set(name, c);
    }
  }

  const months: MonthStat[] = args.months.map(
    (month) =>
      byMonth.get(month) ?? {
        month,
        events: 0,
        deaths: 0,
        covered: args.coveredMonths.has(month),
      },
  );
  const covered = months.filter((m) => m.covered);
  const totals = covered.reduce(
    (acc, m) => ({ events: acc.events + m.events, deaths: acc.deaths + m.deaths }),
    { events: 0, deaths: 0 },
  );
  const peakMonth = covered.reduce<MonthStat | null>(
    (best, m) => (best == null || m.deaths > best.deaths ? m : best),
    null,
  );
  const topCountries = [...byCountry.values()]
    .sort((a, b) => b.deaths - a.deaths || b.events - a.events)
    .slice(0, args.topN ?? 6);

  const countriesByMonth: Record<string, CountryStat[]> = {};
  for (const [month, perMonth] of byMonthCountry) {
    countriesByMonth[month] = [...perMonth.values()]
      .sort((a, b) => b.deaths - a.deaths || b.events - a.events)
      .slice(0, 8);
  }

  return {
    months,
    countriesByMonth,
    peakMonth: peakMonth && peakMonth.events > 0 ? peakMonth : null,
    totals,
    latestMonth: latestCovered,
    topCountries,
    eventCount: seen.size,
  };
}
