/**
 * CFTC Commitments of Traders (COT) — 투기 포지션 극단치.
 *
 * 미국 상품선물거래위원회(CFTC) 공개 보고서를 키 없이 Socrata JSON API에서 읽는다.
 *  - Legacy Futures Only(`6dca-aqww`): 비상업(non-commercial) 롱·숏 계약 수. 여섯 시장 모두 있다.
 *  - Disaggregated Futures Only(`72hh-3qpy`): 관리형 머니(leveraged money) 롱·숏.
 *    WTI 원유·금·구리 세 상품에만 붙인다. 10년 국채·엔·S&P 500 E-mini는 이 데이터셋에 없다.
 *
 * 최근 5년(260개 주간 보고)을 표본으로 순포지션(롱 - 숏)의 백분위를 잰다.
 *  - 90%ile 이상 `long-extreme`, 10%ile 이하 `short-extreme`
 *  - 75%ile 이상 `long-stretch`, 25%ile 이하 `short-stretch`
 * 백분위는 중위순위(midrank)다: (자기보다 작은 표본 수 + 같은 값 수의 절반) / 표본 수 × 100.
 * 받은 값만 쓴다. 원천이 실패하면 `ok:false`이고 시장 목록을 지어내지 않는다.
 */

export const COT_SOURCE_URL = "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm";

export const COT_API_BASE = "https://publicreporting.cftc.gov/resource";

/** 백분위 표본 기간 — 주간 보고 5년 */
export const COT_WINDOW_WEEKS = 260;

/** 화면 스파크라인에 싣는 최근 점 수 */
export const COT_HISTORY_POINTS = 52;

export const COT_CONTRACTS = [
  { id: "wti", code: "067651", nameKo: "WTI 원유", nameEn: "WTI Crude" },
  { id: "gold", code: "088691", nameKo: "금", nameEn: "Gold" },
  { id: "copper", code: "085692", nameKo: "구리", nameEn: "Copper" },
  { id: "ust10y", code: "043602", nameKo: "미 10년 국채", nameEn: "UST 10Y Note" },
  { id: "jpy", code: "097741", nameKo: "일본 엔", nameEn: "Japanese Yen" },
  { id: "spx", code: "13874A", nameKo: "S&P 500 E-mini", nameEn: "S&P 500 E-mini" },
] as const;

export type CotMarketId = (typeof COT_CONTRACTS)[number]["id"];

/** Disaggregated 보고서에 관리형 머니가 실리는 계약 — 상품 세 가지 */
export const COT_LEVERAGED_CODES: readonly string[] = ["067651", "088691", "085692"];

export type CotZone =
  | "long-extreme"
  | "short-extreme"
  | "long-stretch"
  | "short-stretch"
  | "neutral";

export type CotPosition = {
  long: number;
  short: number;
  /** 롱 - 숏 */
  net: number;
  /** 직전 주간 보고 대비 순포지션 변화 */
  weeklyChange: number | null;
  /** 최근 표본(최대 5년) 안에서 이 순포지션의 백분위 (0~100) */
  percentile: number | null;
  /** 백분위 표본 수(주) */
  sampleSize: number;
  zone: CotZone;
  /** 최근 순포지션 흐름(오래된 → 최신, 최대 52개) */
  history: number[];
  reportDate: string;
};

export type CotMarket = {
  id: CotMarketId;
  code: string;
  nameKo: string;
  nameEn: string;
  reportDate: string;
  openInterest: number | null;
  nonCommercial: CotPosition;
  /** 관리형 머니(레버리지 자금). 상품 세 가지에만 있고 없으면 null */
  leveraged: CotPosition | null;
};

export type CotSourceStatus = {
  id: "cftc-legacy" | "cftc-disaggregated";
  ok: boolean;
  count: number;
  error?: string;
};

export type CftcCotPayload = {
  /** 비상업 데이터를 하나라도 읽었으면 true */
  ok: boolean;
  fetchedAt: string;
  /** 가장 최근 보고 기준일 (화요일) */
  reportDate: string | null;
  /** 실제 백분위 표본 주 수(최대 COT_WINDOW_WEEKS) */
  windowWeeks: number;
  markets: CotMarket[];
  sources: CotSourceStatus[];
  notes: string[];
};

export type CotObservation = {
  date: string;
  long: number;
  short: number;
  openInterest: number | null;
};

function parseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.toLowerCase() === "null" || text === ".") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function isoDateOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match ? match[1]! : null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * 중위순위 백분위. `history`(표본) 안에서 `value`가 차지하는 위치를 0~100으로 낸다.
 * 표본에 같은 값이 없으면 null이다(값이 표본 밖이라는 뜻).
 */
export function percentileRank(history: readonly number[], value: number): number | null {
  const n = history.length;
  if (n === 0) return null;
  let less = 0;
  let equal = 0;
  for (const sample of history) {
    if (sample < value) less += 1;
    else if (sample === value) equal += 1;
  }
  if (equal === 0) return null;
  return round1(((less + 0.5 * equal) / n) * 100);
}

export function cotExtremeZone(percentile: number | null): CotZone {
  if (percentile == null) return "neutral";
  if (percentile >= 90) return "long-extreme";
  if (percentile <= 10) return "short-extreme";
  if (percentile >= 75) return "long-stretch";
  if (percentile <= 25) return "short-stretch";
  return "neutral";
}

/** Socrata 응답 배열을 계약 코드별로 묶어 오래된 순으로 정렬한다. */
export function parseCotObservations(
  rows: unknown,
  keys: { longKey: string; shortKey: string; openInterestKey?: string },
): Map<string, CotObservation[]> {
  const out = new Map<string, Map<string, CotObservation>>();
  if (!Array.isArray(rows)) return new Map();

  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const code = typeof row.cftc_contract_market_code === "string" ? row.cftc_contract_market_code : null;
    const date = isoDateOf(row.report_date_as_yyyy_mm_dd);
    if (!code || !date) continue;
    const long = parseNumber(row[keys.longKey]);
    const short = parseNumber(row[keys.shortKey]);
    if (long == null || short == null) continue;
    const openInterest = keys.openInterestKey ? parseNumber(row[keys.openInterestKey]) : null;

    let byDate = out.get(code);
    if (!byDate) {
      byDate = new Map<string, CotObservation>();
      out.set(code, byDate);
    }
    byDate.set(date, { date, long, short, openInterest });
  }

  const result = new Map<string, CotObservation[]>();
  for (const [code, byDate] of out) {
    result.set(
      code,
      [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    );
  }
  return result;
}

export function parseLegacyCotRows(rows: unknown): Map<string, CotObservation[]> {
  return parseCotObservations(rows, {
    longKey: "noncomm_positions_long_all",
    shortKey: "noncomm_positions_short_all",
    openInterestKey: "open_interest_all",
  });
}

export function parseLeveragedCotRows(rows: unknown): Map<string, CotObservation[]> {
  return parseCotObservations(rows, {
    longKey: "m_money_positions_long_all",
    shortKey: "m_money_positions_short_all",
  });
}

/** 관측 목록(오래된 → 최신)에서 최근 표본의 순포지션 통계를 낸다. */
export function buildCotPosition(observations: readonly CotObservation[]): CotPosition | null {
  if (observations.length === 0) return null;
  const window = observations.slice(-COT_WINDOW_WEEKS);
  const nets = window.map((obs) => obs.long - obs.short);
  const latest = window[window.length - 1]!;
  const latestNet = nets[nets.length - 1]!;
  const previousNet = nets.length >= 2 ? nets[nets.length - 2]! : null;
  const percentile = percentileRank(nets, latestNet);
  return {
    long: latest.long,
    short: latest.short,
    net: latestNet,
    weeklyChange: previousNet == null ? null : latestNet - previousNet,
    percentile,
    sampleSize: window.length,
    zone: cotExtremeZone(percentile),
    history: nets.slice(-COT_HISTORY_POINTS),
    reportDate: latest.date,
  };
}

/**
 * 두 원천의 응답을 합쳐 시장 목록을 만든다.
 * 비상업 데이터에 없는 계약은 목록에서 빼고, 관리형 머니는 있는 계약에만 붙인다.
 */
export function buildCftcCotPayload(
  legacyRows: unknown,
  leveragedRows: unknown,
  options: { leveragedOk?: boolean; leveragedError?: string } = {},
): CftcCotPayload {
  const legacy = parseLegacyCotRows(legacyRows);
  const leveraged = leveragedRows == null ? new Map<string, CotObservation[]>() : parseLeveragedCotRows(leveragedRows);

  const markets: CotMarket[] = [];
  let legacyCount = 0;
  for (const contract of COT_CONTRACTS) {
    const observations = legacy.get(contract.code) ?? [];
    legacyCount += observations.length;
    const nonCommercial = buildCotPosition(observations);
    if (!nonCommercial) continue;

    const levObservations = COT_LEVERAGED_CODES.includes(contract.code)
      ? (leveraged.get(contract.code) ?? [])
      : [];
    const levPosition = buildCotPosition(levObservations);

    markets.push({
      id: contract.id,
      code: contract.code,
      nameKo: contract.nameKo,
      nameEn: contract.nameEn,
      reportDate: nonCommercial.reportDate,
      openInterest: observations[observations.length - 1]!.openInterest,
      nonCommercial,
      leveraged: levPosition,
    });
  }

  const latestDates = markets.map((m) => m.reportDate).sort();
  const reportDate = latestDates.length > 0 ? latestDates[latestDates.length - 1]! : null;
  const windowWeeks = markets.reduce((max, m) => Math.max(max, m.nonCommercial.sampleSize), 0);

  const leveragedCount = [...leveraged.values()].reduce((sum, rows) => sum + rows.length, 0);
  const leveragedPresent = markets.some((m) => m.leveraged != null);
  const leveragedOk = options.leveragedOk ?? leveragedPresent;

  const sources: CotSourceStatus[] = [
    { id: "cftc-legacy", ok: markets.length > 0, count: legacyCount },
    {
      id: "cftc-disaggregated",
      ok: leveragedOk,
      count: leveragedCount,
      ...(leveragedOk ? {} : { error: options.leveragedError ?? "no managed money rows" }),
    },
  ];

  return {
    ok: markets.length > 0,
    fetchedAt: new Date().toISOString(),
    reportDate,
    windowWeeks,
    markets,
    sources,
    notes: [
      "Non-commercial net = noncommercial long − short contracts, CFTC Legacy Futures Only report (6dca-aqww).",
      `Percentile is midrank over the last ${COT_WINDOW_WEEKS} weekly reports (up to 5 years).`,
      "Leveraged money = managed money net (m_money positions), CFTC Disaggregated Futures Only report (72hh-3qpy). Available for WTI, Gold and Copper only.",
      "90th percentile or above = long extreme, 10th or below = short extreme.",
    ],
  };
}

function selectParam(fields: string): string {
  return encodeURIComponent(fields);
}

export function buildLegacyCotApiUrl(): string {
  const codes = COT_CONTRACTS.map((c) => `'${c.code}'`).join(",");
  const where = `cftc_contract_market_code in(${codes})`;
  return (
    `${COT_API_BASE}/6dca-aqww.json?` +
    `$limit=1700&$order=${selectParam("report_date_as_yyyy_mm_dd DESC")}` +
    `&$where=${selectParam(where)}` +
    `&$select=${selectParam("report_date_as_yyyy_mm_dd,cftc_contract_market_code,open_interest_all,noncomm_positions_long_all,noncomm_positions_short_all")}`
  );
}

export function buildLeveragedCotApiUrl(): string {
  const codes = COT_LEVERAGED_CODES.map((c) => `'${c}'`).join(",");
  const where = `cftc_contract_market_code in(${codes})`;
  return (
    `${COT_API_BASE}/72hh-3qpy.json?` +
    `$limit=900&$order=${selectParam("report_date_as_yyyy_mm_dd DESC")}` +
    `&$where=${selectParam(where)}` +
    `&$select=${selectParam("report_date_as_yyyy_mm_dd,cftc_contract_market_code,m_money_positions_long_all,m_money_positions_short_all")}`
  );
}

const FETCH_TIMEOUT_MS = 20_000;
const USER_AGENT = "conflict-view/0.2 (+https://conflict-view.vercel.app; CFTC COT feed)";

async function fetchJson(fetchImpl: typeof fetch, url: string, label: string): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${label} HTTP ${res.status}`);
  return res.json();
}

function errorText(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

/**
 * 비상업 보고서와 관리형 머니 보고서를 동시에 읽는다.
 * 비상업이 실패하면 전체 ok:false·빈 목록이다. 관리형 머니만 실패하면 시장 목록은 그대로 두고
 * 그 원천만 ok:false로 남긴다.
 */
export async function fetchCftcCot(options: { fetchImpl?: typeof fetch } = {}): Promise<CftcCotPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const settled = await Promise.allSettled([
    fetchJson(fetchImpl, buildLegacyCotApiUrl(), "cftc-legacy"),
    fetchJson(fetchImpl, buildLeveragedCotApiUrl(), "cftc-disaggregated"),
  ]);

  const legacySettled = settled[0]!;
  const leveragedSettled = settled[1]!;

  if (legacySettled.status !== "fulfilled") {
    const message = errorText(legacySettled.reason);
    return {
      ok: false,
      fetchedAt: new Date().toISOString(),
      reportDate: null,
      windowWeeks: 0,
      markets: [],
      sources: [
        { id: "cftc-legacy", ok: false, count: 0, error: message },
        {
          id: "cftc-disaggregated",
          ok: leveragedSettled.status === "fulfilled",
          count: 0,
          ...(leveragedSettled.status === "fulfilled" ? {} : { error: errorText(leveragedSettled.reason) }),
        },
      ],
      notes: ["CFTC Legacy report could not be read. No values are filled in."],
    };
  }

  const leveragedOk = leveragedSettled.status === "fulfilled";
  const payload = buildCftcCotPayload(
    legacySettled.value,
    leveragedOk ? leveragedSettled.value : null,
    leveragedOk ? {} : { leveragedOk: false, leveragedError: errorText(leveragedSettled.reason) },
  );
  if (leveragedOk) {
    // 관리형 머니 응답은 받았지만 행이 없을 수 있다 — 그때는 ok를 실제 행 유무로 둔다
    const source = payload.sources.find((s) => s.id === "cftc-disaggregated");
    if (source) source.ok = payload.markets.some((m) => m.leveraged != null);
  }
  return payload;
}
