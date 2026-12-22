/**
 * 주요국 금리 FRED 수집 → 숫자 + 장단기차 스파크라인.
 */

import { fetchFredSeriesReading } from "@/lib/fred";
import { fetchFredObservations as fetchFredSeries } from "@/lib/macroDeskSignals";
import { downsampleChartPoints } from "@/lib/chartRanges";
import {
  SOVEREIGN_RATE_COUNTRIES,
  type SovereignRateCountry,
  type SovereignRateRow,
} from "@/lib/sovereignRates";

/**
 * 기간 10단 차트를 위해 최대 10년을 받는다. 그래프에 싣는 점은 일간 240개·월간 121개로
 * 솎아 내고 관측일을 같이 들려보낸다 — 화면이 구간(6시간~10년)으로 잘라 쓴다.
 */
const DAILY_POINTS_MAX = 240;
const MONTHLY_POINTS_MAX = 121;
const DAILY_FETCH_LIMIT = 3200;
const MONTHLY_FETCH_LIMIT = 132;
const DAILY_LOOKBACK_DAYS = 10 * 366 + 30;
const MONTHLY_LOOKBACK_DAYS = 10 * 366 + 60;
/** FRED에 한꺼번에 보내는 요청 수. CSV 주소는 몰리면 429를 돌려준다 */
const FRED_CONCURRENCY = 4;

type Obs = { date: string; value: number };

function cosdFor(lookbackDays: number, now: Date): string {
  return new Date(now.getTime() - lookbackDays * 86_400_000).toISOString().slice(0, 10);
}

/**
 * FRED 계열 하나 → 최신 먼저(desc). `FRED_API_KEY`가 있으면 API를, 없거나 실패하면
 * 키 없이 열리는 fredgraph.csv를 쓴다(`macroDeskSignals`의 공용 경로). 실패는 빈 배열.
 */
async function fetchSeriesDesc(
  fetchImpl: typeof fetch,
  seriesId: string,
  limit: number,
  cosd: string,
): Promise<Obs[]> {
  try {
    const { observations } = await fetchFredSeries(fetchImpl, seriesId, {
      cosd,
      apiKey: process.env.FRED_API_KEY?.trim() || null,
    });
    return observations
      .filter((o) => Number.isFinite(o.value))
      .slice(-Math.max(2, limit))
      .reverse();
  } catch {
    return [];
  }
}

/** 작업을 최대 `limit`개씩만 동시에 돌린다 */
async function mapLimited<T, R>(items: readonly T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await run(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

function latest(obs: Obs[]): Obs | null {
  return obs[0] ?? null;
}

/** 두 시계열을 날짜 교집합으로 맞춰 A−B (오래된→최신) */
function alignedDiff(longObs: Obs[], shortObs: Obs[], maxPoints: number): Obs[] {
  const shortByDate = new Map(shortObs.map((o) => [o.date, o.value]));
  const diffs: Obs[] = [];
  for (const lo of longObs) {
    const s = shortByDate.get(lo.date);
    if (s == null) continue;
    diffs.push({ date: lo.date, value: lo.value - s });
  }
  // desc → take newest maxPoints → reverse to ascending for sparkline
  return diffs.slice(0, maxPoints).reverse();
}

/** 값·날짜를 같이 균등하게 솎아 낸다 — 첫 점과 마지막 점은 남긴다 */
function downsampleObs(obs: Obs[], maxPoints: number): Obs[] {
  return downsampleChartPoints(obs, maxPoints);
}

function isDailyCountry(c: SovereignRateCountry): boolean {
  return c.id === "US";
}

function seriesIdsOf(country: SovereignRateCountry): string[] {
  return [country.policySeries, country.shortSeries, country.longSeries, country.spreadSeries].filter(
    (id): id is string => Boolean(id),
  );
}

function buildCountryRow(country: SovereignRateCountry, obsMap: ReadonlyMap<string, Obs[]>): SovereignRateRow {
  const daily = isDailyCountry(country);
  const limit = daily ? DAILY_FETCH_LIMIT : MONTHLY_FETCH_LIMIT;
  const pointsMax = daily ? DAILY_POINTS_MAX : MONTHLY_POINTS_MAX;

  const policyObs = country.policySeries ? obsMap.get(country.policySeries) ?? [] : [];
  const shortObs = country.shortSeries ? obsMap.get(country.shortSeries) ?? [] : [];
  const longObs = obsMap.get(country.longSeries) ?? [];
  const spreadObs = country.spreadSeries ? obsMap.get(country.spreadSeries) ?? [] : [];

  const policy = latest(policyObs);
  const short = latest(shortObs);
  const long = latest(longObs);

  let spread: number | null = null;
  let spreadAsOf: string | null = null;
  let spreadSparkline: number[] = [];
  let spreadSparklineDates: string[] = [];

  if (spreadObs.length >= 2) {
    const latestSpread = latest(spreadObs);
    spread = latestSpread?.value ?? null;
    spreadAsOf = latestSpread?.date ?? null;
    const asc = spreadObs.slice(0, limit).reverse();
    const shown = downsampleObs(asc, pointsMax);
    spreadSparkline = shown.map((o) => o.value);
    spreadSparklineDates = shown.map((o) => o.date);
  } else if (longObs.length && shortObs.length) {
    const diff = alignedDiff(longObs, shortObs, limit);
    const shown = downsampleObs(diff, pointsMax);
    spreadSparkline = shown.map((o) => o.value);
    spreadSparklineDates = shown.map((o) => o.date);
    if (spreadSparkline.length) {
      spread = spreadSparkline[spreadSparkline.length - 1] ?? null;
      // asOf = long's latest shared date
      const shortDates = new Set(shortObs.map((o) => o.date));
      const shared = longObs.find((o) => shortDates.has(o.date));
      spreadAsOf = shared?.date ?? long?.date ?? null;
    }
  }

  return {
    id: country.id,
    nameKo: country.nameKo,
    nameEn: country.nameEn,
    policyRate: policy?.value ?? null,
    policyAsOf: policy?.date ?? null,
    shortYield: short?.value ?? null,
    shortAsOf: short?.date ?? null,
    longYield: long?.value ?? null,
    longAsOf: long?.date ?? null,
    spread,
    spreadAsOf,
    spreadLabelKo: country.spreadLabelKo,
    spreadLabelEn: country.spreadLabelEn,
    spreadSparkline,
    spreadSparklineDates,
    spreadCadence: daily ? "daily" : "monthly",
  };
}

/**
 * 주요국 금리 수집. 키가 없어도 fredgraph.csv로 받는다.
 * 여러 나라가 같은 계열(ECBDFR 등)을 쓰므로 계열 id 단위로 한 번씩만 받는다.
 */
export async function fetchSovereignRates(
  options: { fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<SovereignRateRow[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? new Date();
  const wanted = new Map<string, { limit: number; cosd: string }>();
  for (const country of SOVEREIGN_RATE_COUNTRIES) {
    const daily = isDailyCountry(country);
    const limit = daily ? DAILY_FETCH_LIMIT : MONTHLY_FETCH_LIMIT;
    const cosd = cosdFor(daily ? DAILY_LOOKBACK_DAYS : MONTHLY_LOOKBACK_DAYS, now);
    for (const id of seriesIdsOf(country)) {
      const prev = wanted.get(id);
      // 같은 계열을 일간·월간 나라가 같이 쓰면 더 긴 쪽으로 받는다
      if (!prev || limit > prev.limit || cosd < prev.cosd) {
        wanted.set(id, { limit: Math.max(limit, prev?.limit ?? 0), cosd: prev && prev.cosd < cosd ? prev.cosd : cosd });
      }
    }
  }
  const ids = [...wanted.keys()];
  const results = await mapLimited(ids, FRED_CONCURRENCY, (id) => {
    const spec = wanted.get(id)!;
    return fetchSeriesDesc(fetchImpl, id, spec.limit, spec.cosd);
  });
  const obsMap = new Map<string, Obs[]>(ids.map((id, index) => [id, results[index] ?? []]));

  const rows = SOVEREIGN_RATE_COUNTRIES.map((c) => buildCountryRow(c, obsMap));
  // 장기금리가 하나도 없으면 시리즈 실패로 보고 제외
  return rows.filter((r) => r.longYield != null || r.policyRate != null || r.spread != null);
}

/** stub / 키 없을 때 레이아웃용 빈 행 */
export function stubSovereignRates(): SovereignRateRow[] {
  return SOVEREIGN_RATE_COUNTRIES.map((c) => ({
    id: c.id,
    nameKo: c.nameKo,
    nameEn: c.nameEn,
    policyRate: null,
    policyAsOf: null,
    shortYield: null,
    shortAsOf: null,
    longYield: null,
    longAsOf: null,
    spread: null,
    spreadAsOf: null,
    spreadLabelKo: c.spreadLabelKo,
    spreadLabelEn: c.spreadLabelEn,
    spreadSparkline: [],
    spreadSparklineDates: [],
    spreadCadence: isDailyCountry(c) ? "daily" : "monthly",
  }));
}

/** 스모크 — FRED 단일 시리즈 읽기 가능 여부 */
export async function pingFredSeries(seriesId: string): Promise<boolean> {
  const reading = await fetchFredSeriesReading(seriesId, 3);
  return reading != null && reading.price != null;
}
