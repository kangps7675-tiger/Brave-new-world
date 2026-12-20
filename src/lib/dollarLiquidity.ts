/**
 * 월가 달러 유동성 — 재무부 TGA 잔액, 연준 ON RRP 잔액, SOFR.
 *
 * 세 곳 모두 키 없이 열리는 공식 JSON만 읽는다.
 *  - U.S. Treasury Fiscal Data: Daily Treasury Statement Operating Cash Balance (백만 달러)
 *  - FRBNY Markets Data: ON RRP(역환매조건부) 결과 (달러)
 *  - FRBNY Markets Data: SOFR 최근 관측 (%)
 *
 * 받은 값만 쓴다. 어느 원천이 실패하면 그 계열은 `ok:false`와 null이고, 넷 방향은
 * TGA·RRP 둘 다 있을 때만 계산한다. 없는 값을 0으로 채우지 않는다.
 *
 * 순유동성 방향은 TGA·ON RRP 두 항목만의 변화다. 둘 다 은행 준비금을 빨아들이면(증가)
 * `drain`, 내보내면(감소) `supply`다. 연준 자산(WALCL)·현금유통 등은 빼고 본 값이라
 * 화면에도 그 한계를 적는다.
 */

export const LIQUIDITY_SOURCE_URLS = {
  treasuryTga:
    "https://fiscaldata.treasury.gov/datasets/daily-treasury-statement/operating-cash-balance",
  nyFedRrp: "https://www.newyorkfed.org/markets/desk-operations/reverse-repo",
  nyFedSofr: "https://www.newyorkfed.org/markets/reference-rates/sofr",
} as const;

export type LiquiditySourceId = "treasury-tga" | "nyfed-rrp" | "nyfed-sofr";

export type LiquidityUnit = "usd_bn" | "pct";

export type LiquiditySeries = {
  ok: boolean;
  /** 최신 공개값. 단위는 `unit`. */
  value: number | null;
  date: string | null;
  /** 직전 공개값 대비 변화 (같은 단위) */
  change: number | null;
  previousDate: string | null;
  /** 1주 전(또는 그 이전 가장 가까운 공개일) 대비 변화 */
  weeklyChange: number | null;
  weekAgoDate: string | null;
  unit: LiquidityUnit;
  sourceId: LiquiditySourceId;
  sourceUrl: string;
  /** 시계열 점(공통 영업일 정렬용). 실패하면 없다 */
  points?: LiquidityPoint[];
  /** 화면에는 쓰지 않고 진단에만 쓰는 사유 */
  error?: string;
};

export type LiquidityDirection = "drain" | "supply" | "flat";

export type LiquidityNet = {
  ok: boolean;
  /** 합산 기준 공통 영업일 (YYYY-MM-DD). 합산하지 못하면 null */
  date?: string | null;
  /** 합산하지 못한 이유 — missing_series(계열 실패) / date_mismatch(공통 영업일 없음) */
  reason?: "missing_series" | "date_mismatch";
  /** 일간 TGA·RRP 변화의 합(십억 달러). 양수 = 시중 유동성 흡수, 음수 = 공급. */
  dailyDrainBn: number | null;
  /** 주간 TGA·RRP 변화의 합(십억 달러). 양수 = 흡수, 음수 = 공급. */
  weeklyDrainBn: number | null;
  /** 주간 값의 부호로 정한 방향 */
  direction: LiquidityDirection | null;
};

export type LiquiditySourceStatus = {
  id: LiquiditySourceId;
  ok: boolean;
  error?: string;
};

export type DollarLiquidityPayload = {
  /** 하나라도 받았으면 true. 셋 다 실패하면 false. */
  ok: boolean;
  fetchedAt: string;
  tga: LiquiditySeries;
  rrp: LiquiditySeries;
  sofr: LiquiditySeries;
  net: LiquidityNet;
  sources: LiquiditySourceStatus[];
  notes: string[];
};

const FETCH_TIMEOUT_MS = 12_000;
const USER_AGENT = "conflict-view/0.2 (+https://conflict-view.vercel.app; dollar liquidity feed)";

/** TGA 종가 잔액 — 최근 30영업일(약 6주). 값은 백만 달러. */
export const TGA_API_URL =
  "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance" +
  "?filter=account_type%3Aeq%3ATreasury+General+Account+%28TGA%29+Closing+Balance" +
  "&sort=-record_date&page%5Bsize%5D=30" +
  "&fields=record_date%2Caccount_type%2Cclose_today_bal%2Copen_today_bal";

const RRP_API_BASE =
  "https://markets.newyorkfed.org/api/rp/reverserepo/propositions/search.json";

/** SOFR 최근 10영업일 — 주간 변화까지 재려면 5일로는 모자란다. */
export const SOFR_API_URL = "https://markets.newyorkfed.org/api/rates/secured/sofr/last/10.json";

const RRP_LOOKBACK_DAYS = 45;

export function shiftIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function buildRrpApiUrl(now: Date): string {
  const end = now.toISOString().slice(0, 10);
  const start = shiftIsoDate(end, -RRP_LOOKBACK_DAYS);
  return `${RRP_API_BASE}?startDate=${start}&endDate=${end}`;
}

function parseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.toLowerCase() === "null" || text === "." || text.toUpperCase() === "N/A") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function isoDateOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match ? match[1]! : null;
}

export type TgaPoint = { date: string; balanceMillion: number };

/**
 * Treasury DTS Operating Cash Balance 응답에서 TGA 종가 잔액 행만 읽는다.
 *
 * 실제 응답에서는 종가 잔액 행의 `close_today_bal`이 `"null"`이고 값이 `open_today_bal`
 * 칸에 실려 온다(2026-12-18 확인). 그래서 `close_today_bal`이 수치일 때만 쓰고,
 * 아니면 `open_today_bal`을 쓴다.
 */
export function parseTgaRows(payload: unknown): TgaPoint[] {
  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown }).data)
      ? ((payload as { data: unknown[] }).data ?? [])
      : [];

  const byDate = new Map<string, number>();
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const date = isoDateOf(row.record_date);
    const accountType = typeof row.account_type === "string" ? row.account_type : "";
    if (!date) continue;
    if (!/Treasury General Account \(TGA\) Closing Balance/i.test(accountType)) continue;
    const value = parseNumber(row.close_today_bal) ?? parseNumber(row.open_today_bal);
    if (value == null) continue;
    byDate.set(date, value);
  }

  return [...byDate.entries()]
    .map(([date, balanceMillion]) => ({ date, balanceMillion }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type RrpPoint = { date: string; acceptedBn: number };

/** FRBNY ON RRP 결과에서 운영일별 낙찰액 합계(십억 달러)를 읽는다. */
export function parseRrpOperations(payload: unknown): RrpPoint[] {
  const repo =
    payload && typeof payload === "object" ? (payload as { repo?: unknown }).repo : undefined;
  const operations =
    repo && typeof repo === "object" && Array.isArray((repo as { operations?: unknown }).operations)
      ? ((repo as { operations: unknown[] }).operations ?? [])
      : [];

  const byDate = new Map<string, number>();
  for (const raw of operations) {
    if (!raw || typeof raw !== "object") continue;
    const op = raw as Record<string, unknown>;
    const date = isoDateOf(op.operationDate);
    if (!date) continue;
    const type = typeof op.operationType === "string" ? op.operationType : "";
    if (type && !/reverse/i.test(type)) continue;
    const amount = parseNumber(op.totalAmtAccepted);
    if (amount == null) continue;
    byDate.set(date, (byDate.get(date) ?? 0) + amount / 1_000_000_000);
  }

  return [...byDate.entries()]
    .map(([date, acceptedBn]) => ({ date, acceptedBn }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type SofrPoint = { date: string; rate: number };

/** FRBNY SOFR 응답에서 관측일별 금리(%)를 읽는다. */
export function parseSofrRates(payload: unknown): SofrPoint[] {
  const rates =
    payload && typeof payload === "object" && Array.isArray((payload as { refRates?: unknown }).refRates)
      ? ((payload as { refRates: unknown[] }).refRates ?? [])
      : [];

  const byDate = new Map<string, number>();
  for (const raw of rates) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const date = isoDateOf(row.effectiveDate);
    if (!date) continue;
    const type = typeof row.type === "string" ? row.type : "SOFR";
    if (type.toUpperCase() !== "SOFR") continue;
    const rate = parseNumber(row.percentRate);
    if (rate == null) continue;
    byDate.set(date, rate);
  }

  return [...byDate.entries()]
    .map(([date, rate]) => ({ date, rate }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type LiquidityPoint = { date: string; value: number };

function pickWeekAgo(points: readonly LiquidityPoint[], latestDate: string): LiquidityPoint | null {
  const target = shiftIsoDate(latestDate, -7);
  let found: LiquidityPoint | null = null;
  for (const point of points) {
    if (point.date >= latestDate) continue;
    if (point.date <= target) found = point;
  }
  return found;
}

/** 정렬된 점 목록에서 최신값·직전값 대비·1주 전 대비를 낸다. 점이 없으면 ok:false. */
export function summarizeLiquiditySeries(
  rawPoints: readonly LiquidityPoint[],
  meta: { unit: LiquidityUnit; sourceId: LiquiditySourceId; sourceUrl: string; digits: number },
): LiquiditySeries {
  const points = [...rawPoints].sort((a, b) => a.date.localeCompare(b.date));
  const latest = points[points.length - 1];
  if (!latest) {
    return {
      ok: false,
      value: null,
      date: null,
      change: null,
      previousDate: null,
      weeklyChange: null,
      weekAgoDate: null,
      unit: meta.unit,
      sourceId: meta.sourceId,
      sourceUrl: meta.sourceUrl,
      error: "no data",
    };
  }

  const previous = points.length >= 2 ? points[points.length - 2]! : null;
  const weekAgo = pickWeekAgo(points, latest.date);
  return {
    ok: true,
    value: round(latest.value, meta.digits),
    date: latest.date,
    change: previous ? round(latest.value - previous.value, meta.digits) : null,
    previousDate: previous?.date ?? null,
    weeklyChange: weekAgo ? round(latest.value - weekAgo.value, meta.digits) : null,
    weekAgoDate: weekAgo?.date ?? null,
    unit: meta.unit,
    sourceId: meta.sourceId,
    sourceUrl: meta.sourceUrl,
    points: points.map((p) => ({ date: p.date, value: p.value })),
  };
}

/**
 * TGA·RRP 변화의 합으로 순유동성 방향을 정한다. 둘 다 있어야 계산한다.
 *
 * 두 계열의 날짜가 다르면(예: TGA 12-17, RRP 12-18) 각자의 최신 변화를 그냥 더하지 않는다.
 * 두 계열에 공통으로 있는 가장 늦은 영업일을 기준으로, 그 날의 값과 그 이전 값·1주 전 값의
 * 차이끼리 합산한다. 공통 영업일이 없으면 추정하지 않고 `ok:false`·`reason:"date_mismatch"`다.
 */
export function computeLiquidityNet(tga: LiquiditySeries, rrp: LiquiditySeries): LiquidityNet {
  const missing = (): LiquidityNet => ({
    ok: false,
    date: null,
    reason: "missing_series",
    dailyDrainBn: null,
    weeklyDrainBn: null,
    direction: null,
  });
  if (!tga.ok || !rrp.ok) return missing();

  const mismatch = (): LiquidityNet => ({
    ok: false,
    date: null,
    reason: "date_mismatch",
    dailyDrainBn: null,
    weeklyDrainBn: null,
    direction: null,
  });

  let date: string | null = null;
  let tgaDaily: number | null = null;
  let rrpDaily: number | null = null;
  let tgaWeekly: number | null = null;
  let rrpWeekly: number | null = null;

  if (tga.points && tga.points.length > 0 && rrp.points && rrp.points.length > 0) {
    const tgaByDate = new Map(tga.points.map((p) => [p.date, p.value]));
    const rrpByDate = new Map(rrp.points.map((p) => [p.date, p.value]));
    const common = tga.points
      .map((p) => p.date)
      .filter((d) => rrpByDate.has(d))
      .sort((a, b) => a.localeCompare(b));
    const latest = common[common.length - 1];
    if (!latest) return mismatch();
    date = latest;
    const changeAt = (points: readonly LiquidityPoint[], latestValue: number): { daily: number | null; weekly: number | null } => {
      const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
      let previous: LiquidityPoint | null = null;
      let weekAgo: LiquidityPoint | null = null;
      const target = shiftIsoDate(latest, -7);
      for (const p of sorted) {
        if (p.date >= latest) break;
        previous = p;
        if (p.date <= target) weekAgo = p;
      }
      return {
        daily: previous ? latestValue - previous.value : null,
        weekly: weekAgo ? latestValue - weekAgo.value : null,
      };
    };
    const tChange = changeAt(tga.points, tgaByDate.get(latest)!);
    const rChange = changeAt(rrp.points, rrpByDate.get(latest)!);
    tgaDaily = tChange.daily;
    tgaWeekly = tChange.weekly;
    rrpDaily = rChange.daily;
    rrpWeekly = rChange.weekly;
  } else {
    // 점 목록 없이 요약만 넘어온 경우: 최신 기준일이 같을 때만 합산한다
    if (!tga.date || !rrp.date) return mismatch();
    if (tga.date !== rrp.date) return mismatch();
    date = tga.date;
    tgaDaily = tga.change;
    rrpDaily = rrp.change;
    tgaWeekly = tga.weeklyChange;
    rrpWeekly = rrp.weeklyChange;
  }

  const dailyDrainBn =
    tgaDaily != null && rrpDaily != null ? round(tgaDaily + rrpDaily, 3) : null;
  const weeklyDrainBn =
    tgaWeekly != null && rrpWeekly != null ? round(tgaWeekly + rrpWeekly, 3) : null;
  const direction: LiquidityDirection | null =
    weeklyDrainBn == null ? null : weeklyDrainBn > 0 ? "drain" : weeklyDrainBn < 0 ? "supply" : "flat";
  return {
    ok: dailyDrainBn != null || weeklyDrainBn != null,
    date,
    dailyDrainBn,
    weeklyDrainBn,
    direction,
  };
}

function failedSeries(
  meta: { unit: LiquidityUnit; sourceId: LiquiditySourceId; sourceUrl: string },
  error: string,
): LiquiditySeries {
  return {
    ok: false,
    value: null,
    date: null,
    change: null,
    previousDate: null,
    weeklyChange: null,
    weekAgoDate: null,
    unit: meta.unit,
    sourceId: meta.sourceId,
    sourceUrl: meta.sourceUrl,
    error,
  };
}

async function fetchJson(
  fetchImpl: typeof fetch,
  url: string,
  label: string,
): Promise<unknown> {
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
 * 세 원천을 동시에 읽는다. 하나가 실패해도 나머지는 그대로 싣고, 그 계열만 ok:false다.
 * 셋 다 실패하면 전체 ok:false.
 */
export async function fetchDollarLiquidity(
  options: { fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<DollarLiquidityPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? new Date();

  const settled = await Promise.allSettled([
    fetchJson(fetchImpl, TGA_API_URL, "treasury-tga"),
    fetchJson(fetchImpl, buildRrpApiUrl(now), "nyfed-rrp"),
    fetchJson(fetchImpl, SOFR_API_URL, "nyfed-sofr"),
  ]);

  const sources: LiquiditySourceStatus[] = [];

  let tga: LiquiditySeries;
  if (settled[0]!.status === "fulfilled") {
    const points = parseTgaRows(settled[0]!.value).map((p) => ({ date: p.date, value: p.balanceMillion / 1000 }));
    tga = summarizeLiquiditySeries(points, {
      unit: "usd_bn",
      sourceId: "treasury-tga",
      sourceUrl: LIQUIDITY_SOURCE_URLS.treasuryTga,
      digits: 3,
    });
    if (!tga.ok) {
      tga.error = "no TGA closing balance rows";
    }
  } else {
    const message = errorText(settled[0]!.reason);
    tga = failedSeries(
      { unit: "usd_bn", sourceId: "treasury-tga", sourceUrl: LIQUIDITY_SOURCE_URLS.treasuryTga },
      message,
    );
  }
  sources.push({ id: "treasury-tga", ok: tga.ok, ...(tga.ok ? {} : { error: tga.error }) });

  let rrp: LiquiditySeries;
  if (settled[1]!.status === "fulfilled") {
    const points = parseRrpOperations(settled[1]!.value).map((p) => ({ date: p.date, value: p.acceptedBn }));
    rrp = summarizeLiquiditySeries(points, {
      unit: "usd_bn",
      sourceId: "nyfed-rrp",
      sourceUrl: LIQUIDITY_SOURCE_URLS.nyFedRrp,
      digits: 3,
    });
    if (!rrp.ok) {
      rrp.error = "no ON RRP operations";
    }
  } else {
    const message = errorText(settled[1]!.reason);
    rrp = failedSeries(
      { unit: "usd_bn", sourceId: "nyfed-rrp", sourceUrl: LIQUIDITY_SOURCE_URLS.nyFedRrp },
      message,
    );
  }
  sources.push({ id: "nyfed-rrp", ok: rrp.ok, ...(rrp.ok ? {} : { error: rrp.error }) });

  let sofr: LiquiditySeries;
  if (settled[2]!.status === "fulfilled") {
    const points = parseSofrRates(settled[2]!.value).map((p) => ({ date: p.date, value: p.rate }));
    sofr = summarizeLiquiditySeries(points, {
      unit: "pct",
      sourceId: "nyfed-sofr",
      sourceUrl: LIQUIDITY_SOURCE_URLS.nyFedSofr,
      digits: 3,
    });
    if (!sofr.ok) {
      sofr.error = "no SOFR observations";
    }
  } else {
    const message = errorText(settled[2]!.reason);
    sofr = failedSeries(
      { unit: "pct", sourceId: "nyfed-sofr", sourceUrl: LIQUIDITY_SOURCE_URLS.nyFedSofr },
      message,
    );
  }
  sources.push({ id: "nyfed-sofr", ok: sofr.ok, ...(sofr.ok ? {} : { error: sofr.error }) });

  const net = computeLiquidityNet(tga, rrp);
  const notes = [
    "TGA: U.S. Treasury Fiscal Data, Daily Treasury Statement Operating Cash Balance (closing balance, USD millions → USD billions).",
    "ON RRP: FRBNY reverse repo propositions (totalAmtAccepted, USD → USD billions).",
    "SOFR: FRBNY secured overnight financing rate (%).",
    "Net direction = weekly change of TGA + ON RRP only, aligned to their latest common business date. Fed balance sheet (WALCL) and other factors are excluded.",
    ...(net.reason === "date_mismatch"
      ? ["TGA and ON RRP have no common business date — net liquidity is not summed."]
      : []),
  ];

  return {
    ok: tga.ok || rrp.ok || sofr.ok,
    fetchedAt: new Date().toISOString(),
    tga,
    rrp,
    sofr,
    net,
    sources,
    notes,
  };
}
