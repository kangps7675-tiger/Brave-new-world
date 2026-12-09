/**
 * 연간·10년 통계 — 월 단위와 같은 UCDP GED(사건 단위 확정판)를 연·10년으로 묶는다.
 *
 * 월 단위 화면과 같은 자료·같은 계산(사건마다 best 사망자 합)이라 숫자가 서로 맞는다.
 * 1989년부터 수십만 건을 매번 받을 수는 없어서, 확정판 전체를 한 번 받아
 * 달마다 (사건 수, 사망자)로 줄여 둔 파일(`src/data/ucdp-ged-history.json`)을
 * 스크립트(`npm run data:ucdp-history`)가 만들고, 여기서는 그 파일을 연·10년으로 합친다.
 */

/** GED가 시작되는 해 — 그 앞은 '0'이 아니라 '자료 없음'이다. */
export const UCDP_GED_FIRST_YEAR = 1989;

export type MonthTotals = { events: number; deaths: number };
export type GedHistory = {
  generatedAt: string | null;
  version: string | null;
  months: Record<string, MonthTotals>;
};

export type YearStat = { year: number; events: number; deaths: number };

export type GedAnnual = {
  years: YearStat[];
  lastYear: number | null;
};

export function aggregateGedAnnual(history: GedHistory): GedAnnual {
  const byYear = new Map<number, YearStat>();
  for (const [month, t] of Object.entries(history.months ?? {})) {
    const m = /^(\d{4})-(\d{2})$/.exec(month);
    if (!m) continue;
    const year = Number(m[1]);
    const y = byYear.get(year) ?? { year, events: 0, deaths: 0 };
    y.events += t.events;
    y.deaths += t.deaths;
    byYear.set(year, y);
  }
  if (byYear.size === 0) return { years: [], lastYear: null };

  const lastYear = Math.max(...byYear.keys());
  const years: YearStat[] = [];
  for (let year = Math.min(UCDP_GED_FIRST_YEAR, ...byYear.keys()); year <= lastYear; year += 1) {
    years.push(byYear.get(year) ?? { year, events: 0, deaths: 0 });
  }

  return { years, lastYear };
}

/**
 * 최근 10년 추세 창 — 올해와 10년 전 해를 모두 포함한다(예: 2026이면 2016~2026).
 * 확정판 파일에 없는 해(올해)는 `extra`(월 단위 후보판 합계)로 채우고 `partial`로 표시한다.
 */
export type TenYearPoint = YearStat & { partial: boolean; throughMonth: number | null };

export function tenYearWindow(
  annual: GedAnnual,
  thisYear: number,
  extra?: { year: number; events: number; deaths: number; throughMonth: number },
): TenYearPoint[] {
  const out: TenYearPoint[] = [];
  for (let year = thisYear - 10; year <= thisYear; year += 1) {
    const base = annual.years.find((y) => y.year === year);
    if (base) {
      out.push({ ...base, partial: false, throughMonth: null });
    } else if (extra && extra.year === year) {
      out.push({ year, events: extra.events, deaths: extra.deaths, partial: true, throughMonth: extra.throughMonth });
    }
  }
  return out;
}
