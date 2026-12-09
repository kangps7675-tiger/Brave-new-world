/**
 * 연간·10년 통계 — UCDP 전투 관련 사망자(Battle-Related Deaths, BRD).
 *
 * GED(사건 단위)로 수십 년을 모으면 요청이 수백 번이라 화면에서 쓸 수 없다.
 * BRD는 분쟁·당사자·연도별로 미리 합쳐 둔 표라서 몇 쪽이면 1989년부터 받는다.
 * 사망자는 행마다 `bd_best`(가장 신뢰할 수 있는 추정치)만 더한다.
 * 상한(`bd_high`)은 더하면 부풀므로 쓰지 않는다.
 *
 * 네트워크는 라우트가 맡고, 여기서는 응답 파싱과 연·10년 집계만 한다.
 */

/** BRD가 시작되는 해 — 그 앞은 '0'이 아니라 '자료 없음'이다. */
export const UCDP_BRD_FIRST_YEAR = 1989;

export type BrdRow = { year: number; deaths: number };

export type BrdPage = {
  rows: BrdRow[];
  totalPages: number | null;
  totalCount: number | null;
};

export const UCDP_BRD_BASE = "https://ucdpapi.pcr.uu.se/api/battledeaths";

export function ucdpBrdUrl(version: string, params: Record<string, string>): string {
  const qs = new URLSearchParams(params).toString();
  return qs ? `${UCDP_BRD_BASE}/${version}?${qs}` : `${UCDP_BRD_BASE}/${version}`;
}

function num(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : (value as number);
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** UCDP 응답 한 쪽 → 연도·사망자 행. 연도가 없는 행은 버린다. */
export function parseBrdPage(json: unknown): BrdPage {
  const root = (json ?? {}) as Record<string, unknown>;
  const raw = Array.isArray(root.Result) ? (root.Result as Record<string, unknown>[]) : [];
  const rows: BrdRow[] = [];
  for (const r of raw) {
    const year = num(r.year);
    if (year == null || year < 1900 || year > 2100) continue;
    const best = num(r.bd_best) ?? num(r.best) ?? 0;
    rows.push({ year: Math.round(year), deaths: Math.max(0, best) });
  }
  return { rows, totalPages: num(root.TotalPages), totalCount: num(root.TotalCount) };
}

export type YearStat = {
  year: number;
  deaths: number;
  /** 이 해 자료가 있는가 (false면 0이 아니라 '모름') */
  covered: boolean;
};

export type DecadeStat = {
  /** 1990, 2000 … */
  decade: number;
  deaths: number;
  /** 이 10년에서 자료가 있는 해 수 */
  years: number;
  /** 10년이 다 차지 않았거나(진행 중) 앞이 잘렸다(1980년대는 1989년만) */
  partial: boolean;
};

export type BrdAnnual = {
  years: YearStat[];
  decades: DecadeStat[];
  lastYear: number | null;
  totalRows: number;
};

export function aggregateBrdAnnual(rows: BrdRow[], coveredThrough?: number): BrdAnnual {
  const byYear = new Map<number, number>();
  for (const r of rows) byYear.set(r.year, (byYear.get(r.year) ?? 0) + r.deaths);
  const lastYear = byYear.size ? Math.max(...byYear.keys()) : null;
  const end = coveredThrough ?? lastYear;
  if (end == null) return { years: [], decades: [], lastYear: null, totalRows: rows.length };

  const years: YearStat[] = [];
  for (let y = UCDP_BRD_FIRST_YEAR; y <= end; y += 1) {
    years.push({ year: y, deaths: byYear.get(y) ?? 0, covered: true });
  }

  const decMap = new Map<number, DecadeStat>();
  for (const y of years) {
    const decade = Math.floor(y.year / 10) * 10;
    const d = decMap.get(decade) ?? { decade, deaths: 0, years: 0, partial: false };
    d.deaths += y.deaths;
    d.years += 1;
    decMap.set(decade, d);
  }
  const decades = [...decMap.values()].sort((a, b) => a.decade - b.decade);
  for (const d of decades) d.partial = d.years < 10;

  return { years, decades, lastYear, totalRows: rows.length };
}

/** 10년 이름표 — '1990년대' / 'the 1990s' */
export function decadeLabel(decade: number, en: boolean): string {
  return en ? `${decade}s` : `${decade}년대`;
}
