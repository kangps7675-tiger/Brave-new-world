import { describe, expect, it, vi } from "vitest";
import {
  buildMacroDeskLadder,
  buildNetLiquidityPoints,
  buildRatioPoints,
  computeMacroDeskStats,
  copperGoldMomentum,
  curveRegime,
  fetchFredObservations,
  fetchMacroDeskSignals,
  formatMacroDeskDelta,
  formatMacroDeskValue,
  fredObservationsToPoints,
  inflationRegime,
  liquidityRegime,
  MACRO_DESK_CADENCE,
  MACRO_DESK_CADENCE_BY_SOURCE,
  MACRO_DESK_NOTES,
  MACRO_DESK_SOURCE_URLS,
  MACRO_DESK_THRESHOLDS,
  MACRO_TGA_API_URL,
  macroFredApiUrl,
  macroFredCsvUrl,
  macroLongHistorySpec,
  macroRrpApiUrl,
  macroTgaApiUrl,
  macroYahooChartUrl,
  parseYahooChart,
  realRateRegime,
  riskRegime,
  summarizeMacroSeries,
  type MacroDeskFetchOptions,
  type MacroDeskPoint,
  type MacroDeskSeries,
} from "@/lib/macroDeskSignals";

// ── 고정 자료 ─────────────────────────────────────────────────────

const WALCL_WEEKLY: Array<[string, number]> = [
  ["2026-10-28", 6_550_000],
  ["2026-11-04", 6_560_000],
  ["2026-11-11", 6_540_000],
  ["2026-11-18", 6_500_000],
  ["2026-11-25", 6_520_000],
  ["2026-12-02", 6_600_000],
  ["2026-12-09", 6_580_000],
  ["2026-12-16", 6_600_000],
];

const TGA_ROWS: Array<[string, number]> = [
  ["2026-11-20", 960_000],
  ["2026-11-23", 955_000],
  ["2026-11-24", 950_000],
  ["2026-11-25", 940_000],
  ["2026-11-27", 935_000],
  ["2026-11-30", 930_000],
  ["2026-12-01", 925_000],
  ["2026-12-02", 920_000],
  ["2026-12-03", 915_000],
  ["2026-12-04", 910_000],
  ["2026-12-07", 905_000],
  ["2026-12-08", 900_000],
  ["2026-12-09", 910_000],
  ["2026-12-10", 920_000],
  ["2026-12-11", 930_000],
  ["2026-12-14", 925_000],
  ["2026-12-15", 920_000],
  ["2026-12-16", 910_000],
  ["2026-12-17", 900_000],
];

const RRP_ROWS: Array<[string, number]> = [
  ["2026-11-20", 2.5],
  ["2026-11-25", 2.2],
  ["2026-12-02", 2.0],
  ["2026-12-09", 1.5],
  ["2026-12-11", 1.6],
  ["2026-12-16", 0.7],
  ["2026-12-17", 0.6],
  ["2026-12-18", 0.5],
];

const HY_OAS: Array<[string, number]> = [
  ["2026-12-08", 3.55],
  ["2026-12-09", 3.6],
  ["2026-12-10", 3.58],
  ["2026-12-11", 3.62],
  ["2026-12-14", 3.65],
  ["2026-12-15", 3.91],
  ["2026-12-16", 3.89],
  ["2026-12-17", 3.71],
];

const T10Y2Y: Array<[string, number]> = [
  ["2026-12-08", 0.14],
  ["2026-12-09", 0.15],
  ["2026-12-10", 0.16],
  ["2026-12-11", 0.19],
  ["2026-12-14", 0.21],
  ["2026-12-15", 0.2],
  ["2026-12-16", 0.19],
  ["2026-12-17", 0.18],
  ["2026-12-18", 0.17],
];

const DFII10: Array<[string, number]> = [
  ["2026-12-09", 2.71],
  ["2026-12-10", 2.74],
  ["2026-12-11", 2.78],
  ["2026-12-14", 2.76],
  ["2026-12-15", 2.77],
  ["2026-12-16", 2.81],
  ["2026-12-17", 2.86],
];

const T10YIE: Array<[string, number]> = [
  ["2026-12-09", 2.05],
  ["2026-12-10", 2.06],
  ["2026-12-11", 2.1],
  ["2026-12-14", 2.08],
  ["2026-12-15", 2.09],
  ["2026-12-16", 2.09],
  ["2026-12-17", 2.13],
  ["2026-12-18", 2.14],
];

const MOVE: Array<[string, number]> = [
  ["2026-12-08", 74.2],
  ["2026-12-09", 76.8],
  ["2026-12-10", 79.4],
  ["2026-12-11", 82.1],
  ["2026-12-14", 84.6],
  ["2026-12-15", 88.3],
  ["2026-12-16", 86.2],
  ["2026-12-17", 87.04],
];

const COPPER: Array<[string, number]> = [
  ["2026-11-10", 5.3],
  ["2026-11-20", 5.36],
  ["2026-12-01", 5.4],
  ["2026-12-10", 5.42],
  ["2026-12-11", 5.45],
  ["2026-12-14", 5.44],
  ["2026-12-15", 5.49],
  ["2026-12-16", 5.47],
  ["2026-12-17", 5.466],
];

const GOLD: Array<[string, number]> = [
  ["2026-11-10", 3620.0],
  ["2026-11-20", 3631.2],
  ["2026-12-01", 3642.5],
  ["2026-12-10", 3650.2],
  ["2026-12-11", 3662.8],
  ["2026-12-14", 3671.4],
  ["2026-12-15", 3680.5],
  ["2026-12-16", 3672.9],
  ["2026-12-17", 3675.1],
];

function fredCsvText(id: string, rows: Array<[string, number]>): string {
  return `observation_date,${id}\n${rows.map(([date, value]) => `${date},${value}`).join("\n")}`;
}

function yahooChartBody(rows: Array<[string, number]>) {
  return {
    chart: {
      result: [
        {
          meta: {},
          timestamp: rows.map(([date]) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 1000)),
          indicators: { quote: [{ close: rows.map(([, value]) => value) }] },
        },
      ],
      error: null,
    },
  };
}

const TGA_BODY = {
  data: TGA_ROWS.map(([date, value]) => ({
    record_date: date,
    account_type: "Treasury General Account (TGA) Closing Balance",
    close_today_bal: "null",
    open_today_bal: String(value),
  })),
};

const RRP_BODY = {
  repo: {
    operations: RRP_ROWS.map(([date, bn]) => ({
      operationDate: date,
      operationType: "Reverse Repo",
      totalAmtAccepted: bn * 1_000_000_000,
    })),
  },
};

function csvResponse(text: string): Response {
  return new Response(text, { status: 200, headers: { "content-type": "text/csv" } });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

type FixtureOverrides = {
  fredCsvFailures?: Set<string>;
  yahooFailures?: Set<string>;
  tgaFail?: boolean;
  rrpFail?: boolean;
  move?: Array<[string, number]>;
  hyOas?: Array<[string, number]>;
  flatFred?: boolean;
};

function stubMarketFetch(overrides: FixtureOverrides = {}) {
  const fredCsv: Record<string, string> = {
    WALCL: fredCsvText("WALCL", WALCL_WEEKLY),
    BAMLH0A0HYM2: fredCsvText("BAMLH0A0HYM2", overrides.hyOas ?? HY_OAS),
    T10Y2Y: fredCsvText("T10Y2Y", T10Y2Y),
    DFII10: fredCsvText("DFII10", DFII10),
    T10YIE: fredCsvText("T10YIE", T10YIE),
  };
  const yahoo: Record<string, Array<[string, number]>> = {
    "^MOVE": overrides.move ?? MOVE,
    "HG=F": COPPER,
    "GC=F": GOLD,
  };

  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("https://fred.stlouisfed.org/graph/fredgraph.csv")) {
      const id = new URL(url).searchParams.get("id") ?? "";
      if (overrides.flatFred || overrides.fredCsvFailures?.has(id) || !(id in fredCsv)) {
        return new Response("access denied", { status: 403 });
      }
      return csvResponse(fredCsv[id]!);
    }
    if (url.startsWith("https://api.stlouisfed.org/fred/series/observations")) {
      const id = new URL(url).searchParams.get("series_id") ?? "";
      const rows: Record<string, Array<[string, number]>> = {
        WALCL: WALCL_WEEKLY,
        BAMLH0A0HYM2: overrides.hyOas ?? HY_OAS,
        T10Y2Y,
        DFII10,
        T10YIE,
      };
      if (overrides.flatFred || !(id in rows)) return new Response("bad", { status: 500 });
      return jsonResponse({
        observations: rows[id]!.map(([date, value]) => ({ date, value: String(value) })),
      });
    }
    if (url.startsWith("https://query1.finance.yahoo.com/v8/finance/chart/")) {
      const symbol = decodeURIComponent(url.split("/chart/")[1]!.split("?")[0]!);
      if (overrides.flatFred || overrides.yahooFailures?.has(symbol) || !(symbol in yahoo)) {
        return new Response("upstream down", { status: 502 });
      }
      return jsonResponse(yahooChartBody(yahoo[symbol]!));
    }
    if (url === "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance?filter=account_type%3Aeq%3ATreasury+General+Account+%28TGA%29+Closing+Balance&sort=-record_date&page%5Bsize%5D=300&fields=record_date%2Caccount_type%2Cclose_today_bal%2Copen_today_bal") {
      if (overrides.flatFred || overrides.tgaFail) return new Response("down", { status: 502 });
      return jsonResponse(TGA_BODY);
    }
    if (url.startsWith("https://markets.newyorkfed.org/api/rp/reverserepo/propositions/search.json")) {
      if (overrides.flatFred || overrides.rrpFail) return new Response("down", { status: 502 });
      return jsonResponse(RRP_BODY);
    }
    return new Response("not found", { status: 404 });
  });
  return fn;
}

function baseOptions(fetchImpl: typeof fetch, extra: Partial<MacroDeskFetchOptions> = {}): MacroDeskFetchOptions {
  return {
    fetchImpl,
    now: new Date("2026-12-19T03:30:00Z"),
    fredApiKey: null,
    fredSpacingMs: 0,
    fredRetryDelayMs: 0,
    ...extra,
  };
}

function seriesOf(points: MacroDeskPoint[], extra: Partial<Parameters<typeof summarizeMacroSeries>[1]> = {}): MacroDeskSeries {
  return summarizeMacroSeries(points, {
    sourceId: "yahoo-move",
    sourceUrl: MACRO_DESK_SOURCE_URLS.move,
    unit: "index",
    digits: 1,
    ...extra,
  });
}

// ── 표기 ─────────────────────────────────────────────────────────

describe("숫자 표기", () => {
  it("단위별 꼴로 적는다", () => {
    expect(formatMacroDeskValue(5.6995, "usd_tn", 2)).toBe("$5.70T");
    expect(formatMacroDeskValue(0.903, "usd_tn", 3)).toBe("$0.903T");
    expect(formatMacroDeskValue(0.5, "usd_bn", 1)).toBe("$0.5B");
    expect(formatMacroDeskValue(5.466, "usd", 3)).toBe("$5.466");
    expect(formatMacroDeskValue(3675.1, "usd", 1)).toBe("$3,675.1");
    expect(formatMacroDeskValue(17, "bps", 0)).toBe("+17bp");
    expect(formatMacroDeskValue(-3, "bps", 0)).toBe("-3bp");
    expect(formatMacroDeskValue(3.71, "pct", 2)).toBe("3.71%");
    expect(formatMacroDeskValue(87.04, "index", 1)).toBe("87.0");
    expect(formatMacroDeskValue(0.001487, "ratio", 6)).toBe("0.001487");
    expect(formatMacroDeskValue(null, "pct")).toBe("—");
  });

  it("변화는 같은 단위의 부호 있는 차이로 적는다", () => {
    expect(formatMacroDeskDelta(0.0511, "usd_tn", 2)).toBe("+$0.05T");
    expect(formatMacroDeskDelta(-11.3, "usd_bn", 1)).toBe("-$11.3B");
    expect(formatMacroDeskDelta(-1, "bps", 0)).toBe("-1bp");
    expect(formatMacroDeskDelta(0.03, "pct", 2)).toBe("+0.03%p");
    expect(formatMacroDeskDelta(-0.00001, "ratio", 6)).toBe("-0.000010");
    expect(formatMacroDeskDelta(null, "pct")).toBe("—");
  });
});

// ── 파싱 · 계산 ──────────────────────────────────────────────────

describe("원천 파싱과 계산", () => {
  it("Yahoo chart 응답에서 날짜별 종가를 읽고 결측 봉은 버린다", () => {
    const body = yahooChartBody([
      ["2026-12-15", 84.6],
      ["2026-12-16", 86.2],
      ["2026-12-17", 87.04],
    ]) as { chart: { result: Array<{ indicators: { quote: Array<{ close: Array<number | null> }> } }> } };
    body.chart.result[0]!.indicators.quote[0]!.close[1] = null;
    const points = parseYahooChart(body);
    expect(points).toEqual([
      { date: "2026-12-15", value: 84.6 },
      { date: "2026-12-17", value: 87.04 },
    ]);
    expect(parseYahooChart({ chart: { result: [] } })).toEqual([]);
    expect(parseYahooChart(null)).toEqual([]);
  });

  it("구리/금 비율은 두 계열의 같은 날짜만 맞춘다", () => {
    const ratio = buildRatioPoints(
      [
        { date: "2026-12-16", value: 5.47 },
        { date: "2026-12-17", value: 5.466 },
        { date: "2026-12-18", value: 5.5 },
      ],
      [
        { date: "2026-12-16", value: 3672.9 },
        { date: "2026-12-17", value: 3675.1 },
      ],
      6,
    );
    expect(ratio).toEqual([
      { date: "2026-12-16", value: 0.001489 },
      { date: "2026-12-17", value: 0.001487 },
    ]);
  });

  it("순유동성은 WALCL − TGA − ON RRP, WALCL은 그 날짜 이전 주간값을 이어 쓴다", () => {
    const walcl: MacroDeskPoint[] = [
      { date: "2026-12-09", value: 6.58 },
      { date: "2026-12-16", value: 6.6 },
    ];
    const tga: MacroDeskPoint[] = [
      { date: "2026-12-10", value: 0.92 },
      { date: "2026-12-11", value: 0.93 },
      { date: "2026-12-16", value: 0.91 },
      { date: "2026-12-17", value: 0.9 },
    ];
    const rrp: MacroDeskPoint[] = [
      { date: "2026-12-10", value: 0.0015 },
      { date: "2026-12-11", value: 0.0016 },
      { date: "2026-12-16", value: 0.0007 },
      { date: "2026-12-17", value: 0.0006 },
      { date: "2026-12-18", value: 0.0005 },
    ];
    const net = buildNetLiquidityPoints(walcl, tga, rrp);
    expect(net[0]).toEqual({ date: "2026-12-10", value: 5.6585 });
    expect(net[net.length - 1]).toEqual({ date: "2026-12-18", value: 5.6995 });
    expect(net.find((p) => p.date === "2026-12-16")).toEqual({ date: "2026-12-16", value: 5.6893 });
    expect(buildNetLiquidityPoints([], tga, rrp)).toEqual([]);
  });

  it("분위수와 최신값 백분위를 낸다", () => {
    const points: MacroDeskPoint[] = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((value, index) => ({
      date: `2026-12-${String(index + 1).padStart(2, "0")}`,
      value,
    }));
    const stats = computeMacroDeskStats(points, 365);
    expect(stats).not.toBeNull();
    expect(stats!.min).toBe(10);
    expect(stats!.max).toBe(100);
    expect(stats!.minDate).toBe("2026-12-01");
    expect(stats!.maxDate).toBe("2026-12-10");
    expect(stats!.p25).toBe(30);
    expect(stats!.median).toBe(50);
    expect(stats!.p75).toBe(70);
    expect(stats!.p90).toBe(90);
    expect(stats!.percentile).toBe(95);
    expect(computeMacroDeskStats([])).toBeNull();
  });

  it("계열 요약 — 최신·직전·전주 대비·분위수·1년 창", () => {
    const points: MacroDeskPoint[] = [
      { date: "2026-12-01", value: 80 },
      { date: "2026-12-08", value: 82 },
      { date: "2026-12-16", value: 86.2 },
      { date: "2026-12-17", value: 87.04 },
    ];
    const series = seriesOf(points);
    expect(series.ok).toBe(true);
    expect(series.value).toBe(87);
    expect(series.date).toBe("2026-12-17");
    expect(series.previous).toBe(86.2);
    expect(series.change).toBe(0.8);
    expect(series.weekAgo).toBe(82);
    expect(series.weekAgoDate).toBe("2026-12-08");
    expect(series.weeklyChange).toBe(5);
    expect(series.stats?.count).toBe(4);
    expect(series.history).toHaveLength(4);
  });

  it("관측이 없으면 ok:false로 남긴다", () => {
    const empty = summarizeMacroSeries([], {
      sourceId: "fred-t10y2y",
      sourceUrl: MACRO_DESK_SOURCE_URLS.t10y2y,
      unit: "bps",
      digits: 0,
    });
    expect(empty.ok).toBe(false);
    expect(empty.value).toBeNull();
    expect(empty.error).toBe("no observations");
  });
});

// ── 레짐 래더 ────────────────────────────────────────────────────

describe("호가창 모양 레짐 래더", () => {
  const ladderPoints: MacroDeskPoint[] = [
    { date: "2026-01-02", value: 60 },
    { date: "2026-02-02", value: 68 },
    { date: "2026-03-02", value: 75 },
    { date: "2026-04-02", value: 82 },
    { date: "2026-05-02", value: 88 },
    { date: "2026-06-02", value: 95 },
    { date: "2026-07-02", value: 105 },
    { date: "2026-08-02", value: 118 },
    { date: "2026-09-02", value: 92 },
    { date: "2026-10-02", value: 87.04 },
  ];

  it("위(빨강)에 최고·분위수·임계선, 가운데 현재, 아래(초록)에 최저·분위수를 세운다", () => {
    const series = seriesOf(ladderPoints);
    const ladder = buildMacroDeskLadder(series, {
      labelKo: "^MOVE 채권 변동성",
      labelEn: "^MOVE bond volatility",
      thresholds: [
        { value: MACRO_DESK_THRESHOLDS.moveStress, labelKo: "스트레스 경계", labelEn: "Stress line", tone: "danger" },
      ],
    });
    expect(ladder).not.toBeNull();
    expect(ladder!.current).toBe(87);
    expect(ladder!.unit).toBe("index");

    const above = ladder!.rows.filter((r) => r.side === "above");
    const current = ladder!.rows.filter((r) => r.side === "current");
    const below = ladder!.rows.filter((r) => r.side === "below");
    expect(current).toHaveLength(1);
    expect(current[0]!.sharePct).toBe(ladder!.percentile);

    // 위쪽은 높은 순으로 내려온다
    const aboveValues = above.map((r) => r.value);
    expect([...aboveValues].sort((a, b) => b - a)).toEqual(aboveValues);
    expect(aboveValues[0]).toBe(118);
    expect(above.some((r) => r.kind === "threshold" && r.value === 110)).toBe(true);
    expect(above.every((r) => r.value > 87)).toBe(true);

    // 아래쪽은 현재값에 가까운 것부터
    const belowValues = below.map((r) => r.value);
    expect([...belowValues].sort((a, b) => b - a)).toEqual(belowValues);
    expect(belowValues[belowValues.length - 1]).toBe(60);
    expect(below.every((r) => r.value < 87)).toBe(true);

    // 가장 높은 줄의 막대는 관측일 1/10 = 10%, 최고 118 이상은 1/10
    const high = above.find((r) => r.value === 118)!;
    expect(high.kind).toBe("observed-extreme");
    expect(high.date).toBe("2026-08-02");
    expect(high.sharePct).toBe(10);
    // 임계선 110 이상은 118 한 번뿐 → 10%
    expect(above.find((r) => r.kind === "threshold")!.sharePct).toBe(10);
  });

  it("계열이 실패했으면 래더를 만들지 않는다", () => {
    const failed = summarizeMacroSeries([], {
      sourceId: "yahoo-move",
      sourceUrl: MACRO_DESK_SOURCE_URLS.move,
      unit: "index",
      digits: 1,
    });
    expect(
      buildMacroDeskLadder(failed, { labelKo: "MOVE", labelEn: "MOVE", thresholds: [] }),
    ).toBeNull();
  });
});

// ── 레짐 판정 ────────────────────────────────────────────────────

describe("레짐 판정", () => {
  function moveSeries(value: number, extra: Partial<MacroDeskSeries> = {}): MacroDeskSeries {
    return {
      ...seriesOf([{ date: "2026-12-17", value }]),
      ...extra,
    };
  }

  it("순유동성 주간 변화의 부호로 확장/긴축", () => {
    const base = moveSeries(5.7);
    expect(liquidityRegime({ ...base, weeklyChange: 0.05 })?.id).toBe("expansion");
    expect(liquidityRegime({ ...base, weeklyChange: -0.04 })?.id).toBe("contraction");
    expect(liquidityRegime({ ...base, weeklyChange: 0 })?.id).toBe("flat");
    expect(liquidityRegime({ ...base, weeklyChange: null })).toBeNull();
  });

  it("^MOVE > 110 또는 HY OAS > 4.0%면 위험", () => {
    const hy = (value: number) =>
      summarizeMacroSeries([{ date: "2026-12-17", value }], {
        sourceId: "fred-hy-oas",
        sourceUrl: MACRO_DESK_SOURCE_URLS.hyOas,
        unit: "pct",
        digits: 2,
      });
    expect(riskRegime(moveSeries(87.04), hy(3.71))?.id).toBe("calm");
    expect(riskRegime(moveSeries(110), hy(3.71))?.id).toBe("calm");
    expect(riskRegime(moveSeries(110.1), hy(3.71))?.id).toBe("stress");
    expect(riskRegime(moveSeries(87.04), hy(4.01))?.id).toBe("stress");
    expect(riskRegime(moveSeries(87.04), hy(4.0))?.id).toBe("calm");
    const failed = summarizeMacroSeries([], {
      sourceId: "yahoo-move",
      sourceUrl: MACRO_DESK_SOURCE_URLS.move,
      unit: "index",
      digits: 1,
    });
    expect(riskRegime(failed, hy(3.71))?.id).toBe("calm");
    expect(riskRegime(failed, summarizeMacroSeries([], { sourceId: "fred-hy-oas", sourceUrl: MACRO_DESK_SOURCE_URLS.hyOas, unit: "pct", digits: 2 }))).toBeNull();
  });

  it("T10Y2Y가 0 아래면 역전, DFII10으로 실질금리 레짐", () => {
    const t = (bps: number) =>
      summarizeMacroSeries([{ date: "2026-12-18", value: bps }], {
        sourceId: "fred-t10y2y",
        sourceUrl: MACRO_DESK_SOURCE_URLS.t10y2y,
        unit: "bps",
        digits: 0,
      });
    const r = (pct: number) =>
      summarizeMacroSeries([{ date: "2026-12-17", value: pct }], {
        sourceId: "fred-dfii10",
        sourceUrl: MACRO_DESK_SOURCE_URLS.dfii10,
        unit: "pct",
        digits: 2,
      });
    expect(curveRegime(t(17))?.id).toBe("normal");
    expect(curveRegime(t(-5))?.id).toBe("inverted");
    expect(realRateRegime(r(2.86))?.id).toBe("restrictive");
    expect(realRateRegime(r(2.0))?.id).toBe("restrictive");
    expect(realRateRegime(r(0.5))?.id).toBe("neutral");
    expect(realRateRegime(r(-0.2))?.id).toBe("accommodative");
  });

  it("기대인플레 2.5% 이상은 경계, 구리/금 1개월 추이로 상승·하락", () => {
    const be = (pct: number) =>
      summarizeMacroSeries([{ date: "2026-12-18", value: pct }], {
        sourceId: "fred-t10yie",
        sourceUrl: MACRO_DESK_SOURCE_URLS.t10yie,
        unit: "pct",
        digits: 2,
      });
    expect(inflationRegime(be(2.14))?.id).toBe("contained");
    expect(inflationRegime(be(2.5))?.id).toBe("elevated");

    const ratio = (values: Array<[string, number]>) =>
      summarizeMacroSeries(
        values.map(([date, value]) => ({ date, value })),
        { sourceId: "derived-copper-gold", sourceUrl: MACRO_DESK_SOURCE_URLS.copper, unit: "ratio", digits: 6 },
      );
    expect(
      copperGoldMomentum(
        ratio([
          ["2026-11-10", 0.00145],
          ["2026-12-17", 0.001487],
        ]),
      )?.id,
    ).toBe("copper-gold-up");
    expect(
      copperGoldMomentum(
        ratio([
          ["2026-11-10", 0.00155],
          ["2026-12-17", 0.001487],
        ]),
      )?.id,
    ).toBe("copper-gold-down");
  });
});

// ── 서버 fetch ───────────────────────────────────────────────────

describe("fetchMacroDeskSignals", () => {
  it("FRED CSV · Yahoo · Treasury · NY Fed를 읽어 네 지표를 만든다", async () => {
    const fetchImpl = stubMarketFetch();
    const payload = await fetchMacroDeskSignals(baseOptions(fetchImpl as unknown as typeof fetch));

    expect(payload.ok).toBe(true);
    expect(payload.indicators.map((i) => i.id)).toEqual(["liquidity", "risk", "curve", "inflation"]);
    expect(payload.sources.every((s) => s.ok)).toBe(true);
    expect(payload.sources).toHaveLength(10);

    const [liquidity, risk, curve, inflation] = payload.indicators;
    const net = liquidity!.series.find((s) => s.sourceId === "derived-net-liquidity")!;
    expect(net.ok).toBe(true);
    expect(net.value).toBe(5.7);
    expect(net.unit).toBe("usd_tn");
    expect(net.date).toBe("2026-12-18");
    expect(net.weeklyChange).toBe(0.05);
    expect(net.cadenceId).toBe("mixed-weekly-daily");
    expect(liquidity!.regime?.id).toBe("expansion");
    expect(liquidity!.ladders).toHaveLength(1);
    // 구성 계열: WALCL($T) · TGA($T) · ON RRP($B)
    const walcl = liquidity!.series.find((s) => s.sourceId === "fred-walcl")!;
    expect(walcl.value).toBe(6.6);
    expect(walcl.cadenceId).toBe("fed-weekly-thursday");
    const tga = liquidity!.series.find((s) => s.sourceId === "treasury-tga")!;
    expect(tga.value).toBe(0.9);
    const rrp = liquidity!.series.find((s) => s.sourceId === "nyfed-rrp")!;
    expect(rrp.unit).toBe("usd_bn");
    expect(rrp.value).toBe(0.5);

    const move = risk!.series.find((s) => s.sourceId === "yahoo-move")!;
    expect(move.ok).toBe(true);
    expect(move.value).toBe(87);
    expect(move.cadenceId).toBe("yahoo-delayed-15m");
    const hy = risk!.series.find((s) => s.sourceId === "fred-hy-oas")!;
    expect(hy.value).toBe(3.71);
    expect(hy.cadenceId).toBe("fed-daily-close");
    expect(risk!.regime?.id).toBe("calm");
    expect(risk!.ladders).toHaveLength(2);

    const t10y2y = curve!.series.find((s) => s.sourceId === "fred-t10y2y")!;
    expect(t10y2y.unit).toBe("bps");
    expect(t10y2y.value).toBe(17);
    expect(t10y2y.cadenceId).toBe("fed-daily-close");
    expect(curve!.regime?.id).toBe("normal");
    const dfii10 = curve!.series.find((s) => s.sourceId === "fred-dfii10")!;
    expect(dfii10.value).toBe(2.86);
    expect(curve!.secondaryRegime?.id).toBe("restrictive");

    const be = inflation!.series.find((s) => s.sourceId === "fred-t10yie")!;
    expect(be.value).toBe(2.14);
    expect(inflation!.regime?.id).toBe("contained");
    const ratio = inflation!.series.find((s) => s.sourceId === "derived-copper-gold")!;
    expect(ratio.ok).toBe(true);
    expect(ratio.value).toBe(0.001487);
    expect(ratio.cadenceId).toBe("yahoo-delayed-15m");
    expect(inflation!.secondaryRegime?.id).toBe("copper-gold-up");
  });

  it("^MOVE가 110을 넘거나 HY OAS가 4.0%를 넘으면 위험으로 표시한다", async () => {
    const stressedMove = stubMarketFetch({ move: MOVE.map(([d, v], i) => [d, i === MOVE.length - 1 ? 112.5 : v] as [string, number]) });
    const payload = await fetchMacroDeskSignals(baseOptions(stressedMove as unknown as typeof fetch));
    expect(payload.indicators[1]!.regime?.id).toBe("stress");
    expect(payload.indicators[1]!.series[0]!.value).toBe(112.5);

    const stressedHy = stubMarketFetch({ hyOas: HY_OAS.map(([d, v], i) => [d, i === HY_OAS.length - 1 ? 4.2 : v] as [string, number]) });
    const payload2 = await fetchMacroDeskSignals(baseOptions(stressedHy as unknown as typeof fetch));
    expect(payload2.indicators[1]!.regime?.id).toBe("stress");
  });

  it("FRED_API_KEY가 있으면 API를 먼저 쓰고, API가 실패하면 CSV로 폴백한다", async () => {
    const apiOnly = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://api.stlouisfed.org/fred/series/observations")) {
        const id = new URL(url).searchParams.get("series_id") ?? "";
        const rows: Record<string, Array<[string, number]>> = {
          WALCL: WALCL_WEEKLY,
          BAMLH0A0HYM2: HY_OAS,
          T10Y2Y,
          DFII10,
          T10YIE,
        };
        return jsonResponse({ observations: rows[id]!.map(([date, value]) => ({ date, value: String(value) })) });
      }
      return new Response("should not be called", { status: 500 });
    });
    const api = await fetchMacroDeskSignals(
      baseOptions(apiOnly as unknown as typeof fetch, { fredApiKey: "test-key" }),
    );
    expect(api.ok).toBe(true);
    expect(api.indicators[2]!.series[0]!.value).toBe(17);
    expect(apiOnly.mock.calls.some(([u]) => String(u).includes("api.stlouisfed.org"))).toBe(true);
    expect(apiOnly.mock.calls.some(([u]) => String(u).includes("fredgraph.csv"))).toBe(false);

    // API는 500, CSV는 정상 → CSV로 폴백
    const fallback = stubMarketFetch();
    const wrapped = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://api.stlouisfed.org/fred/series/observations")) {
        return new Response("nope", { status: 500 });
      }
      return fallback(input);
    });
    const result = await fetchMacroDeskSignals(
      baseOptions(wrapped as unknown as typeof fetch, { fredApiKey: "test-key" }),
    );
    expect(result.ok).toBe(true);
    expect(wrapped.mock.calls.some(([u]) => String(u).includes("fredgraph.csv"))).toBe(true);
    expect(result.indicators[0]!.series[0]!.value).toBe(5.7);
  });

  it("WALCL을 못 받으면 순유동성은 계산하지 않고 사유를 남긴다", async () => {
    const fetchImpl = stubMarketFetch({ fredCsvFailures: new Set(["WALCL"]) });
    const payload = await fetchMacroDeskSignals(baseOptions(fetchImpl as unknown as typeof fetch));
    expect(payload.ok).toBe(true);
    const liquidity = payload.indicators[0]!;
    expect(liquidity.ok).toBe(true);
    const net = liquidity.series.find((s) => s.sourceId === "derived-net-liquidity")!;
    expect(net.ok).toBe(false);
    expect(net.value).toBeNull();
    expect(net.error).toContain("WALCL");
    expect(net.error).toContain("순유동성 계산 불가");
    expect(liquidity.ladders).toHaveLength(0);
    expect(liquidity.regime).toBeNull();
    expect(payload.sources.find((s) => s.id === "fred-walcl")?.ok).toBe(false);
    expect(payload.sources.find((s) => s.id === "fred-hy-oas")?.ok).toBe(true);
    expect(payload.indicators[1]!.series[1]!.ok).toBe(true);
  });

  it("한 계열이 실패해도 나머지는 싣고, 전부 실패하면 ok:false다", async () => {
    const partial = stubMarketFetch({ yahooFailures: new Set(["^MOVE"]), rrpFail: true });
    const payload = await fetchMacroDeskSignals(baseOptions(partial as unknown as typeof fetch));
    expect(payload.ok).toBe(true);
    expect(payload.indicators[0]!.series.find((s) => s.sourceId === "derived-net-liquidity")!.ok).toBe(false);
    expect(payload.indicators[0]!.series.find((s) => s.sourceId === "derived-net-liquidity")!.error).toContain("ON RRP");
    expect(payload.indicators[1]!.series[0]!.ok).toBe(false);
    expect(payload.indicators[1]!.series[1]!.ok).toBe(true);
    expect(payload.indicators[1]!.regime?.id).toBe("calm");
    expect(payload.sources.find((s) => s.id === "yahoo-move")?.ok).toBe(false);

    const allFail = stubMarketFetch({ flatFred: true });
    const dead = await fetchMacroDeskSignals(baseOptions(allFail as unknown as typeof fetch));
    expect(dead.ok).toBe(false);
    expect(dead.sources.every((s) => !s.ok)).toBe(true);
    expect(dead.indicators.every((i) => !i.ok)).toBe(true);
    expect(dead.indicators.every((i) => i.ladders.length === 0 && i.regime === null)).toBe(true);
  });

  it("발표 주기·지연을 계열마다 붙이고 notes에 알아보기 쉬운 출처로 적는다", () => {
    const notes = MACRO_DESK_NOTES.join(" ");
    expect(notes).toContain("15 minutes delayed");
    expect(notes).toContain("business-day official closes");
    expect(notes).toContain("every Thursday");
    expect(notes).toContain("US Federal Reserve (St. Louis Fed)");
    expect(notes).not.toMatch(/\bFRED\b/);

    expect(MACRO_DESK_CADENCE_BY_SOURCE["yahoo-move"]).toBe("yahoo-delayed-15m");
    expect(MACRO_DESK_CADENCE_BY_SOURCE["yahoo-copper"]).toBe("yahoo-delayed-15m");
    expect(MACRO_DESK_CADENCE_BY_SOURCE["yahoo-gold"]).toBe("yahoo-delayed-15m");
    expect(MACRO_DESK_CADENCE_BY_SOURCE["fred-t10y2y"]).toBe("fed-daily-close");
    expect(MACRO_DESK_CADENCE_BY_SOURCE["fred-dfii10"]).toBe("fed-daily-close");
    expect(MACRO_DESK_CADENCE_BY_SOURCE["fred-t10yie"]).toBe("fed-daily-close");
    expect(MACRO_DESK_CADENCE_BY_SOURCE["fred-hy-oas"]).toBe("fed-daily-close");
    expect(MACRO_DESK_CADENCE_BY_SOURCE["fred-walcl"]).toBe("fed-weekly-thursday");
    expect(MACRO_DESK_CADENCE_BY_SOURCE["derived-net-liquidity"]).toBe("mixed-weekly-daily");

    expect(MACRO_DESK_CADENCE["yahoo-delayed-15m"].shortKo).toBe("약 15분 지연");
    expect(MACRO_DESK_CADENCE["fed-daily-close"].longKo).toContain("미 연준(세인트루이스 연은) 공식 일간");
    expect(MACRO_DESK_CADENCE["fed-daily-close"].longKo).toContain("영업일 종가");
    expect(MACRO_DESK_CADENCE["fed-weekly-thursday"].longKo).toContain("매주 목요일");
    expect(MACRO_DESK_CADENCE["yahoo-delayed-15m"].longEn).toContain("~15m delayed");
    expect(MACRO_DESK_CADENCE["fed-daily-close"].longEn).toContain("US Federal Reserve (St. Louis Fed)");
  });

  it("URL 조립 — FRED CSV·API, Yahoo chart, RRP 기간", () => {
    expect(macroFredCsvUrl("WALCL", "2025-11-14")).toBe(
      "https://fred.stlouisfed.org/graph/fredgraph.csv?id=WALCL&cosd=2025-11-14",
    );
    expect(macroFredCsvUrl("WALCL")).toBe("https://fred.stlouisfed.org/graph/fredgraph.csv?id=WALCL");
    expect(macroFredApiUrl("T10Y2Y", "k", "2025-11-14")).toContain("series_id=T10Y2Y");
    expect(macroFredApiUrl("T10Y2Y", "k", "2025-11-14")).toContain("api_key=k");
    expect(macroYahooChartUrl("^MOVE")).toBe(
      "https://query1.finance.yahoo.com/v8/finance/chart/%5EMOVE?range=1y&interval=1d",
    );
    expect(macroRrpApiUrl(new Date("2026-12-19T00:00:00Z"))).toBe(
      "https://markets.newyorkfed.org/api/rp/reverserepo/propositions/search.json?startDate=2025-12-04&endDate=2026-12-19",
    );
  });

  it("fetchFredObservations — 키 없이 CSV를 읽고 '.' 결측은 거른다", async () => {
    const fetchImpl = vi.fn(async () =>
      csvResponse("observation_date,T10Y2Y\n2026-12-16,0.19\n2026-12-17,.\n2026-12-18,0.17\n"),
    );
    const result = await fetchFredObservations(fetchImpl as unknown as typeof fetch, "T10Y2Y", {
      cosd: "2025-11-14",
      retryDelayMs: 0,
    });
    expect(result.via).toBe("csv");
    expect(result.observations).toEqual([
      { date: "2026-12-16", value: 0.19 },
      { date: "2026-12-18", value: 0.17 },
    ]);
  });

  it("fredObservationsToPoints는 변환 함수를 그대로 적용한다", () => {
    const points = fredObservationsToPoints(
      [
        { date: "2026-12-17", value: 0.18 },
        { date: "2026-12-18", value: 0.17 },
      ],
      (v) => v * 100,
    );
    expect(points).toEqual([
      { date: "2026-12-17", value: 18 },
      { date: "2026-12-18", value: 17 },
    ]);
  });
});

// ── 기간 10단 차트 이력(3년·5년·10년) ───────────────────────────

describe("기간 10단 차트 이력 — 긴 구간(3년·5년·10년)", () => {
  it("1년 이하는 추가 조회가 필요 없고 3년·5년·10년만 기간·조회 폭이 늘어난다", () => {
    expect(macroLongHistorySpec("6H")).toBeNull();
    expect(macroLongHistorySpec("1W")).toBeNull();
    expect(macroLongHistorySpec("1Y")).toBeNull();
    expect(macroLongHistorySpec("3Y")).toEqual({
      chartWindowDays: 3 * 365,
      lookbackDays: 3 * 365 + 35,
      chartHistoryLimit: 220,
    });
    expect(macroLongHistorySpec("10Y")).toEqual({
      chartWindowDays: 10 * 365,
      lookbackDays: 10 * 365 + 35,
      chartHistoryLimit: 200,
    });
  });

  it("긴 구간 URL — TGA는 날짜 필터·5,000행, Yahoo는 period1·period2", () => {
    expect(macroTgaApiUrl()).toBe(MACRO_TGA_API_URL);
    const longTga = macroTgaApiUrl({ lookbackDays: 1130, now: new Date("2026-12-19T00:00:00Z") });
    expect(longTga).toContain("record_date%3Agte%3A2023-11-15");
    expect(longTga).toContain("page%5Bsize%5D=5000");
    const longYahoo = macroYahooChartUrl("^MOVE", {
      lookbackDays: 1130,
      nowMs: Date.parse("2026-12-19T00:00:00Z"),
    });
    expect(longYahoo).toContain("period1=");
    expect(longYahoo).toContain("period2=");
    expect(longYahoo).toContain("interval=1d");
    expect(macroRrpApiUrl(new Date("2026-12-19T00:00:00Z"), 1130)).toContain("startDate=2023-11-15");
  });

  it("차트 history만 긴 창으로 솎고, 최신값·직전·전주·분위수는 1년 통계 창 그대로다", () => {
    // 2021-01 ~ 2026-12 월간 72점
    const points: MacroDeskPoint[] = [];
    for (let i = 0; i < 72; i += 1) {
      const year = 2021 + Math.floor(i / 12);
      const month = (i % 12) + 1;
      points.push({ date: `${year}-${String(month).padStart(2, "0")}-01`, value: 100 + i });
    }
    const base = seriesOf(points);
    // 기본: 1년 창(13점)만
    expect(base.history).toHaveLength(13);
    expect(base.history[base.history.length - 1]!.date).toBe("2026-12-01");

    const long = seriesOf(points, { chartWindowDays: 5 * 365, chartHistoryLimit: 30 });
    expect(long.history).toHaveLength(30); // 5년(61점)을 30점으로 솎음
    expect(long.history[0]!.date < "2022-02-01").toBe(true); // 1년보다 훨씬 이전까지
    expect(long.history[long.history.length - 1]!.date).toBe("2026-12-01");
    // 통계는 1년 창 그대로 — 직전(2026-11)·전주 아님
    expect(long.value).toBe(base.value);
    expect(long.previous).toBe(base.previous);
    expect(long.previousDate).toBe(base.previousDate);
    expect(long.stats?.count).toBe(base.stats?.count);
  });

  it("fetchMacroDeskSignals에 긴 구간을 넘기면 조회 시작일이 앞당겨지고 차트 history가 길어진다", async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.startsWith("https://fred.stlouisfed.org/graph/fredgraph.csv")) {
        const id = new URL(url).searchParams.get("id") ?? "";
        if (id === "WALCL") return csvResponse(fredCsvText("WALCL", WALCL_WEEKLY));
        if (id === "BAMLH0A0HYM2") return csvResponse(fredCsvText("BAMLH0A0HYM2", HY_OAS));
        if (id === "T10Y2Y") return csvResponse(fredCsvText("T10Y2Y", T10Y2Y));
        if (id === "DFII10") return csvResponse(fredCsvText("DFII10", DFII10));
        if (id === "T10YIE") return csvResponse(fredCsvText("T10YIE", T10YIE));
        return new Response("no", { status: 404 });
      }
      if (url.startsWith("https://query1.finance.yahoo.com/v8/finance/chart/")) {
        const symbol = decodeURIComponent(url.split("/chart/")[1]!.split("?")[0]!);
        if (symbol === "^MOVE") return jsonResponse(yahooChartBody(MOVE));
        if (symbol === "HG=F") return jsonResponse(yahooChartBody(COPPER));
        if (symbol === "GC=F") return jsonResponse(yahooChartBody(GOLD));
        return new Response("no", { status: 404 });
      }
      if (url.includes("api.fiscaldata.treasury.gov")) return jsonResponse(TGA_BODY);
      if (url.includes("markets.newyorkfed.org")) return jsonResponse(RRP_BODY);
      return new Response("not found", { status: 404 });
    });

    const payload = await fetchMacroDeskSignals(
      baseOptions(fetchImpl as unknown as typeof fetch, {
        lookbackDays: 3 * 365 + 35,
        chartWindowDays: 3 * 365,
        chartHistoryLimit: 220,
      }),
    );
    expect(payload.ok).toBe(true);
    const fredUrl = urls.find((u) => u.includes("id=T10Y2Y"))!;
    expect(fredUrl).toContain("cosd=2023-11-15");
    const yahooUrl = urls.find((u) => u.includes("%5EMOVE"))!;
    expect(yahooUrl).toContain("period1=");
    const tgaUrl = urls.find((u) => u.includes("api.fiscaldata.treasury.gov"))!;
    expect(tgaUrl).toContain("page%5Bsize%5D=5000");
  });
});
