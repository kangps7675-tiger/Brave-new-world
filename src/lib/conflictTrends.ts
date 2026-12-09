/**
 * 충돌 추세 — 실시간(뉴스 보도) 쪽 계산.
 *
 * GDELT 2.0 DOC API의 `timelinevolraw`는 날짜별 (1) 해당 질의에 걸린 기사 수
 * (`value`)와 (2) 그날 GDELT가 색인한 전체 기사 수(`norm`)를 같이 준다.
 * 원시 건수는 GDELT 색인량이 날마다 크게 흔들려(같은 기간에도 20배 가까이)
 * 추세선으로 쓰면 없던 급등락이 생긴다. 그래서 추세와 비교는 **전체 보도 대비
 * 비중(%)** 으로 하고, 건수는 참고 숫자로만 쓴다. 화면 문구도 이 기준을 밝힌다.
 *
 * 여기에는 네트워크가 없다. 순수 계산만 두고 라우트에서 쓴다.
 */

export type TrendScopeId = "world" | "fronts" | "local";

export type TrendSeriesDef = {
  id: string;
  scope: TrendScopeId;
  labelKo: string;
  labelEn: string;
  /** GDELT DOC query */
  query: string;
};

/** 전선·국지전 질의에 공통으로 붙는 교전 어휘. 보도 빈도 프록시라 어휘를 넓게 둔다. */
const FIGHT_TERMS =
  'airstrike OR shelling OR offensive OR fighting OR troops OR drone OR missile';

function front(places: string): string {
  return `(${places}) (${FIGHT_TERMS})`;
}

export const WORLD_QUERY =
  '(airstrike OR "air strike" OR shelling OR "ground offensive" OR "armed clashes" OR "drone strike" OR "missile strike" OR fighting OR troops)';

/**
 * 5대 전선 — 사이트의 전장 정의(theaterCombat.ts: 우크라이나·중동·대만·한반도)에
 * 북극(oceanGeopoliticsTheaters.ts의 arctic bbox)을 더한 다섯.
 * 국지전은 따로 묶어 GDELT DOC의 국가 필터 대신 지명 어휘로 잡는다.
 */
export const TREND_SERIES: TrendSeriesDef[] = [
  {
    id: "world",
    scope: "world",
    labelKo: "전 세계",
    labelEn: "World",
    query: WORLD_QUERY,
  },
  {
    id: "front-ru",
    scope: "fronts",
    labelKo: "우크라이나·러시아",
    labelEn: "Ukraine / Russia",
    query: front(
      "Ukraine OR Kyiv OR Kharkiv OR Donetsk OR Donbas OR Zaporizhzhia OR Kursk OR Crimea",
    ),
  },
  {
    id: "front-me",
    scope: "fronts",
    labelKo: "중동·홍해",
    labelEn: "Middle East / Red Sea",
    query: front(
      'Israel OR Gaza OR Lebanon OR Hezbollah OR Iran OR Houthi OR Yemen OR Syria OR "Red Sea"',
    ),
  },
  {
    id: "front-tw",
    scope: "fronts",
    labelKo: "대만해협·남중국해",
    labelEn: "Taiwan Strait / SCS",
    query: front(
      'Taiwan OR "Taiwan Strait" OR "South China Sea" OR PLA OR Scarborough',
    ),
  },
  {
    id: "front-kr",
    scope: "fronts",
    labelKo: "한반도",
    labelEn: "Korean Peninsula",
    query: front('"North Korea" OR "South Korea" OR Pyongyang OR DMZ OR "Yellow Sea"'),
  },
  {
    id: "front-arctic",
    scope: "fronts",
    labelKo: "북극",
    labelEn: "Arctic",
    query:
      '(Arctic OR Greenland OR Svalbard OR "Northern Sea Route" OR Barents) (military OR troops OR patrol OR exercise OR warship OR drone)',
  },
  {
    id: "local-mm",
    scope: "local",
    labelKo: "미얀마",
    labelEn: "Myanmar",
    query: front('Myanmar OR Rohingya OR Rakhine OR Kachin OR Karen OR "Arakan Army"'),
  },
  {
    id: "local-sd",
    scope: "local",
    labelKo: "수단",
    labelEn: "Sudan",
    query: front('Sudan OR Darfur OR Khartoum OR "El Fasher" OR RSF'),
  },
  {
    id: "local-sahel",
    scope: "local",
    labelKo: "사헬",
    labelEn: "Sahel",
    query: front('Sahel OR Mali OR "Burkina Faso" OR Niger OR JNIM OR Tuareg'),
  },
  {
    id: "local-cd",
    scope: "local",
    labelKo: "콩고민주공화국",
    labelEn: "DR Congo",
    query: front('"DR Congo" OR "Democratic Republic of Congo" OR M23 OR Goma OR Kivu'),
  },
];

export function seriesForScope(scope: TrendScopeId): TrendSeriesDef[] {
  return TREND_SERIES.filter((s) => s.scope === scope);
}

export function seriesById(id: string): TrendSeriesDef | null {
  return TREND_SERIES.find((s) => s.id === id) ?? null;
}

export function isTrendScope(value: string | null): value is TrendScopeId {
  return value === "world" || value === "fronts" || value === "local";
}

/** GDELT DOC 2.0 — 날짜별 보도량. 30일 창이면 일 단위로 돌려준다. */
export function gdeltTimelineUrl(query: string, days: number): string {
  const params = new URLSearchParams({
    query,
    mode: "timelinevolraw",
    timespan: `${Math.max(1, Math.round(days))}d`,
    format: "json",
  });
  return `https://api.gdeltproject.org/api/v2/doc/doc?${params.toString()}`;
}

export type RawPoint = {
  /** YYYY-MM-DD (UTC) */
  day: string;
  count: number;
  total: number;
};

/** GDELT date 표기 `20261208T000000Z` / `20261208` → YYYY-MM-DD */
export function gdeltDayOf(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(s);
  if (!m) return null;
  const [, y, mo, d] = m;
  const month = Number(mo);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${y}-${mo}-${d}`;
}

/**
 * timelinevolraw 응답 파싱. 형식이 어긋나면 빈 배열을 준다(가짜 값 금지).
 * GDELT는 결과가 없거나 오류일 때 `{error: "..."}` 또는 평문을 주기도 한다.
 */
export function parseGdeltTimeline(payload: unknown): RawPoint[] {
  if (!payload || typeof payload !== "object") return [];
  const timeline = (payload as { timeline?: unknown }).timeline;
  if (!Array.isArray(timeline) || timeline.length === 0) return [];
  const first = timeline[0] as { data?: unknown };
  if (!Array.isArray(first?.data)) return [];

  const byDay = new Map<string, RawPoint>();
  for (const row of first.data as Array<Record<string, unknown>>) {
    const day = gdeltDayOf(row?.date);
    if (!day) continue;
    const count = Number(row?.value);
    const total = Number(row?.norm);
    if (!Number.isFinite(count) || count < 0) continue;
    const point: RawPoint = {
      day,
      count: Math.round(count),
      total: Number.isFinite(total) && total > 0 ? Math.round(total) : 0,
    };
    const prev = byDay.get(day);
    if (prev) {
      byDay.set(day, {
        day,
        count: prev.count + point.count,
        total: Math.max(prev.total, point.total),
      });
    } else {
      byDay.set(day, point);
    }
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

export type TrendDay = {
  day: string;
  /** 없으면 null — 0으로 채우지 않는다 */
  count: number | null;
  total: number | null;
  /** 전체 보도 대비 비중(%) — 추세·비교의 기준 */
  sharePct: number | null;
};

export type TrendPeak = {
  day: string;
  sharePct: number;
  deltaPct: number;
};

export type TrendSeries = {
  id: string;
  labelKo: string;
  labelEn: string;
  days: TrendDay[];
  windowEnd: string | null;
  /** 창 안에서 집계된 기사 수 합 (있는 날만) */
  totalCount: number;
  /** 전체 보도 대비 평균 비중(%) */
  avgSharePct: number | null;
  /** 마지막 7일 vs 그 앞 7일 — 비중 기준 증감률(%) */
  change7dPct: number | null;
  /** 비중이 가장 크게 뛴 날 */
  peak: TrendPeak | null;
  /** 값이 있는 날 수 */
  observedDays: number;
};

function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d) + delta * 86_400_000;
  const dt = new Date(t);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate(),
  ).padStart(2, "0")}`;
}

export function shiftDay(day: string, delta: number): string {
  return addDays(day, delta);
}

/**
 * 원시 포인트를 `days`일 창으로 편다. 비어 있는 날은 null(집계 없음)로 둔다.
 * 창의 끝은 데이터가 있는 마지막 날(없으면 기준일).
 */
export function buildTrendSeries(
  def: Pick<TrendSeriesDef, "id" | "labelKo" | "labelEn">,
  points: RawPoint[],
  opts: { days: number; todayIso: string },
): TrendSeries {
  const days = Math.max(1, Math.round(opts.days));
  const observed = points.filter((p) => p.day <= opts.todayIso);
  const end = observed.length > 0 ? observed[observed.length - 1].day : opts.todayIso;
  const start = addDays(end, -(days - 1));

  const byDay = new Map(observed.map((p) => [p.day, p]));
  const out: TrendDay[] = [];
  for (let i = 0; i < days; i += 1) {
    const day = addDays(start, i);
    const point = byDay.get(day);
    out.push({
      day,
      count: point ? point.count : null,
      total: point ? point.total || null : null,
      sharePct:
        point && point.total > 0
          ? Math.round((point.count / point.total) * 1000 * 100) / 1000
          : null,
    });
  }

  const withShare = out.filter((d) => d.sharePct != null) as Array<
    TrendDay & { sharePct: number }
  >;

  const totalCount = out.reduce((sum, d) => sum + (d.count ?? 0), 0);
  const avgSharePct =
    withShare.length > 0
      ? withShare.reduce((s, d) => s + d.sharePct, 0) / withShare.length
      : null;

  return {
    ...def,
    days: out,
    windowEnd: observed.length > 0 ? end : null,
    totalCount,
    avgSharePct: avgSharePct == null ? null : round3(avgSharePct),
    change7dPct: changeOverWindows(out, 7),
    peak: biggestJump(out),
    observedDays: withShare.length,
  };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * 마지막 7일 평균 비중 vs 그 앞 7일 평균 비중. 값이 4일 미만인 창은 아예 계산하지 않는다
 * (표본이 적으면 증감률이 의미를 잃는다).
 */
export function changeOverWindows(days: TrendDay[], size: number): number | null {
  const valid = days.filter((d) => d.sharePct != null);
  if (valid.length < size * 2) {
    // 값이 듬성한 경우: 있는 날 기준으로 뒤에서 size일씩 자른다
    if (valid.length < 4) return null;
  }
  const tail = valid.slice(-size);
  const prior = valid.slice(-size * 2, -size);
  if (tail.length < 4 || prior.length < 4) return null;
  const avg = (xs: TrendDay[]) =>
    xs.reduce((s, d) => s + (d.sharePct as number), 0) / xs.length;
  const now = avg(tail);
  const before = avg(prior);
  if (!(before > 0)) return null;
  return Math.round(((now - before) / before) * 1000) / 10;
}

/** 비중이 가장 크게 뛴 날 (전날 대비). */
export function biggestJump(days: TrendDay[]): TrendPeak | null {
  let best: TrendPeak | null = null;
  let prev: number | null = null;
  for (const d of days) {
    if (d.sharePct == null) continue;
    if (prev != null) {
      const delta = d.sharePct - prev;
      if (delta > 0 && (best == null || delta > best.deltaPct)) {
        best = { day: d.day, sharePct: round3(d.sharePct), deltaPct: round3(delta) };
      }
    }
    prev = d.sharePct;
  }
  return best;
}

export type TrendPayload = {
  scope: TrendScopeId;
  days: number;
  series: TrendSeries[];
  /** 집계하지 못한 시리즈 id → 이유 */
  unavailable: Array<{ id: string; reason: string }>;
  /** 아직 받지 못한 시리즈 수 — 응답에만 붙는다 */
  remaining?: number;
  /** GDELT 응답이 없어 예전 값을 그대로 쓴 시리즈 id */
  stale?: string[];
  fetchedAt: string;
  attribution: string;
};

export function buildTrendPayload(args: {
  scope: TrendScopeId;
  defs: TrendSeriesDef[];
  points: Map<string, RawPoint[] | { error: string }>;
  days: number;
  todayIso: string;
  fetchedAt: string;
}): TrendPayload {
  const series: TrendSeries[] = [];
  const unavailable: Array<{ id: string; reason: string }> = [];
  for (const def of args.defs) {
    const got = args.points.get(def.id);
    if (!got || Array.isArray(got) === false) {
      const reason = got && !Array.isArray(got) ? got.error : "no_response";
      unavailable.push({ id: def.id, reason });
      continue;
    }
    if (got.length === 0) {
      unavailable.push({ id: def.id, reason: "empty" });
      continue;
    }
    series.push(
      buildTrendSeries(def, got, { days: args.days, todayIso: args.todayIso }),
    );
  }
  return {
    scope: args.scope,
    days: args.days,
    series,
    unavailable,
    fetchedAt: args.fetchedAt,
    attribution: "GDELT 2.0 DOC API · 날짜별 보도 기사 수와 그날 전체 색인 기사 수",
  };
}
