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

export type DecadeStat = {
  /** 1990, 2000 … */
  decade: number;
  events: number;
  deaths: number;
  /** 이 10년에서 자료가 있는 해 수 */
  years: number;
  /** 10년이 다 차지 않았거나(진행 중) 앞이 잘렸다(1980년대는 1989년만) */
  partial: boolean;
};

export type GedAnnual = {
  years: YearStat[];
  decades: DecadeStat[];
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
  if (byYear.size === 0) return { years: [], decades: [], lastYear: null };

  const lastYear = Math.max(...byYear.keys());
  const years: YearStat[] = [];
  for (let year = Math.min(UCDP_GED_FIRST_YEAR, ...byYear.keys()); year <= lastYear; year += 1) {
    years.push(byYear.get(year) ?? { year, events: 0, deaths: 0 });
  }

  const decMap = new Map<number, DecadeStat>();
  for (const y of years) {
    const decade = Math.floor(y.year / 10) * 10;
    const d = decMap.get(decade) ?? { decade, events: 0, deaths: 0, years: 0, partial: false };
    d.events += y.events;
    d.deaths += y.deaths;
    d.years += 1;
    decMap.set(decade, d);
  }
  const decades = [...decMap.values()].sort((a, b) => a.decade - b.decade);
  for (const d of decades) d.partial = d.years < 10;
  return { years, decades, lastYear };
}

/** 10년 이름표 — '1990년대' / '1990s' */
export function decadeLabel(decade: number, en: boolean): string {
  return en ? `${decade}s` : `${decade}년대`;
}
