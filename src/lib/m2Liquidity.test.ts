import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchM2Liquidity,
  findObservationOnOrBefore,
  parseM2ApiJson,
  parseM2Csv,
  shiftIsoMonths,
  summarizeM2Monthly,
  summarizeM2Weekly,
  yoySparklineFromSeries,
  type M2Observation,
  type M2SeriesPoint,
} from "@/lib/m2Liquidity";

const MONTHLY: M2Observation[] = [
  { date: "2025-01-01", value: 19000 },
  { date: "2025-02-01", value: 19500 },
  { date: "2025-03-01", value: 21000 },
  { date: "2025-04-01", value: 20000 },
  { date: "2025-05-01", value: 20100 },
  { date: "2025-06-01", value: 20200 },
  { date: "2025-07-01", value: 20300 },
  { date: "2025-08-01", value: 20400 },
  { date: "2025-09-01", value: 20500 },
  { date: "2025-10-01", value: 20600 },
  { date: "2025-11-01", value: 20700 },
  { date: "2025-12-01", value: 22000 },
  { date: "2026-01-01", value: 22500 },
  { date: "2026-02-01", value: 23000 },
  { date: "2026-03-01", value: 23100 },
];

const M2SL_CSV = [
  "observation_date,M2SL",
  ...MONTHLY.map((row) => `${row.date},${row.value.toFixed(1)}`),
].join("\n");

const WM2NS_CSV = [
  "observation_date,WM2NS",
  "2026-02-02,22900.0",
  "2026-02-09,22950.5",
  "2026-02-16,23012.5",
].join("\n");

function csvResponse(text: string, status = 200): Response {
  return new Response(text, { status, headers: { "content-type": "text/csv; charset=utf-8" } });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("M2 관측 파싱", () => {
  it("FRED CSV를 날짜순으로 읽고 결측 '.'은 건너뛴다", () => {
    const text = [
      "observation_date,M2SL",
      "2026-02-01,.",
      "2026-01-01,22500.0",
      "2025-12-01,22000.0",
    ].join("\n");
    expect(parseM2Csv(text)).toEqual([
      { date: "2025-12-01", value: 22000 },
      { date: "2026-01-01", value: 22500 },
    ]);
  });

  it("FRED API JSON에서 숫자만 남기고 정렬한다", () => {
    const parsed = parseM2ApiJson({
      observations: [
        { date: "2026-03-01", value: "23100" },
        { date: "2026-02-01", value: "23000.5" },
        { date: "2026-01-01", value: "." },
        { date: "bad", value: "1" },
        { date: "2025-12-01", value: null },
      ],
    });
    expect(parsed).toEqual([
      { date: "2026-02-01", value: 23000.5 },
      { date: "2026-03-01", value: 23100 },
    ]);
  });

  it("달 이동은 윤년·연 경계를 넘어도 맞다", () => {
    expect(shiftIsoMonths("2026-03-01", -12)).toBe("2025-03-01");
    expect(shiftIsoMonths("2026-03-01", -3)).toBe("2025-12-01");
    expect(shiftIsoMonths("2025-12-01", 1)).toBe("2026-01-01");
  });

  it("같은 달 베이스가 없으면 30일 넘게 떨어진 관측을 끌어오지 않는다", () => {
    const withoutMarch = MONTHLY.filter((row) => row.date !== "2025-03-01");
    expect(findObservationOnOrBefore(withoutMarch, "2025-03-01")).toBeNull();
    expect(findObservationOnOrBefore(MONTHLY, "2025-03-01")?.value).toBe(21000);
  });
});

describe("summarizeM2Monthly", () => {
  it("최신 M2(조 달러)·MoM·YoY·3개월 연환산을 계산한다", () => {
    const summary = summarizeM2Monthly(MONTHLY);
    expect(summary).not.toBeNull();
    expect(summary!.latestBn).toBe(23100);
    expect(summary!.latestDate).toBe("2026-03-01");
    expect(summary!.momPct).toBe(0.43);
    // 23100 / 21000 - 1 = 10.00%
    expect(summary!.yoyPct).toBe(10);
    expect(summary!.yoyBaseDate).toBe("2025-03-01");
    expect(summary!.yoyBaseBn).toBe(21000);
    // (23100 / 22000)^4 - 1 = 21.550625%
    expect(summary!.impulse3mAnnualizedPct).toBe(21.55);
    expect(summary!.impulseBaseDate).toBe("2025-12-01");
    expect(summary!.series).toHaveLength(15);
    expect(summary!.series[0]).toEqual({ date: "2025-01-01", valueTrillion: 19 });
    expect(summary!.series[14]).toEqual({ date: "2026-03-01", valueTrillion: 23.1 });
    expect(summary!.sparkline).toHaveLength(15);
  });

  it("최근 24점만 남긴다", () => {
    const long: M2Observation[] = Array.from({ length: 40 }, (_, i) => {
      const year = 2023 + Math.floor(i / 12);
      const month = (i % 12) + 1;
      return { date: `${year}-${String(month).padStart(2, "0")}-01`, value: 20000 + i * 50 };
    });
    const summary = summarizeM2Monthly(long);
    expect(summary!.series).toHaveLength(24);
    expect(summary!.sparkline).toHaveLength(24);
    expect(summary!.series[0]!.date).toBe(long[16]!.date);
    expect(summary!.series[23]!.date).toBe(long[39]!.date);
  });

  it("1년 전 관측이 없으면 YoY를 지어내지 않고 null로 둔다", () => {
    const short = MONTHLY.filter((row) => row.date > "2025-03-01");
    const summary = summarizeM2Monthly(short);
    expect(summary!.yoyPct).toBeNull();
    expect(summary!.yoyBaseDate).toBeNull();
    expect(summary!.impulse3mAnnualizedPct).not.toBeNull();
  });

  it("관측이 없으면 null이다", () => {
    expect(summarizeM2Monthly([])).toBeNull();
  });
});

describe("summarizeM2Weekly · yoySparklineFromSeries", () => {
  it("주간 관측의 최신값과 전주 대비를 낸다", () => {
    const weekly = summarizeM2Weekly([
      { date: "2026-02-02", value: 22900 },
      { date: "2026-02-09", value: 22950.5 },
      { date: "2026-02-16", value: 23012.5 },
    ]);
    expect(weekly.ok).toBe(true);
    expect(weekly.latestTrillion).toBe(23.013);
    expect(weekly.latestDate).toBe("2026-02-16");
    expect(weekly.weeklyChangeBn).toBe(62);
    expect(weekly.series).toHaveLength(3);
  });

  it("주간 관측이 없으면 ok:false이고 값을 비운다", () => {
    const weekly = summarizeM2Weekly([], { error: "HTTP 403" });
    expect(weekly.ok).toBe(false);
    expect(weekly.latestTrillion).toBeNull();
    expect(weekly.error).toBe("HTTP 403");
  });

  it("시리즈에서 12개월 전이 있는 구간만 YoY 점을 만든다", () => {
    const series: M2SeriesPoint[] = MONTHLY.map((row) => ({ date: row.date, valueTrillion: row.value / 1000 }));
    const yoy = yoySparklineFromSeries(series);
    expect(yoy).toEqual([18.42, 17.95, 10]);
    expect(yoySparklineFromSeries(series.slice(0, 12))).toEqual([]);
  });
});

describe("fetchM2Liquidity", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("키가 없으면 키 없는 fredgraph.csv(M2SL·WM2NS)를 읽는다", async () => {
    vi.stubEnv("FRED_API_KEY", "");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("id=M2SL")) return csvResponse(M2SL_CSV);
      if (url.includes("id=WM2NS")) return csvResponse(WM2NS_CSV);
      return new Response("not found", { status: 404 });
    });
    const payload = await fetchM2Liquidity({ fetchImpl: fetchMock as unknown as typeof fetch });

    expect(payload.ok).toBe(true);
    expect(payload.source).toBe("fred-csv");
    expect(payload.latest).toEqual({ valueTrillion: 23.1, valueBn: 23100, date: "2026-03-01" });
    expect(payload.yoyPct).toBe(10);
    expect(payload.impulse3mAnnualizedPct).toBe(21.55);
    expect(payload.series).toHaveLength(15);
    expect(payload.weekly.ok).toBe(true);
    expect(payload.weekly.latestTrillion).toBe(23.013);
    expect(payload.sources).toEqual([
      { id: "m2sl", ok: true, via: "fred-csv" },
      { id: "wm2ns", ok: true, via: "fred-csv" },
    ]);
    expect(fetchMock.mock.calls.every(([input]) => String(input).startsWith("https://fred.stlouisfed.org/graph/fredgraph.csv?id="))).toBe(true);
  });

  it("FRED_API_KEY가 있으면 api.stlouisfed.org를 먼저 읽는다", async () => {
    vi.stubEnv("FRED_API_KEY", "test-key-abc");
    const monthlyDesc = [...MONTHLY].reverse().map((row) => ({ date: row.date, value: String(row.value) }));
    const weeklyDesc = [
      { date: "2026-02-16", value: "23012.5" },
      { date: "2026-02-09", value: "22950.5" },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin + url.pathname).toBe("https://api.stlouisfed.org/fred/series/observations");
      expect(url.searchParams.get("api_key")).toBe("test-key-abc");
      if (url.searchParams.get("series_id") === "M2SL") return jsonResponse({ observations: monthlyDesc });
      if (url.searchParams.get("series_id") === "WM2NS") return jsonResponse({ observations: weeklyDesc });
      return new Response("not found", { status: 404 });
    });
    const payload = await fetchM2Liquidity({ fetchImpl: fetchMock as unknown as typeof fetch });

    expect(payload.ok).toBe(true);
    expect(payload.source).toBe("fred-api");
    expect(payload.yoyPct).toBe(10);
    expect(payload.weekly.ok).toBe(true);
    expect(payload.sources).toEqual([
      { id: "m2sl", ok: true, via: "fred-api" },
      { id: "wm2ns", ok: true, via: "fred-api" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("API가 실패하면 키 없는 CSV로 다시 받는다", async () => {
    vi.stubEnv("FRED_API_KEY", "test-key-abc");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://api.stlouisfed.org/")) return new Response("server error", { status: 500 });
      if (url.includes("id=M2SL")) return csvResponse(M2SL_CSV);
      if (url.includes("id=WM2NS")) return new Response("denied", { status: 403 });
      return new Response("not found", { status: 404 });
    });
    const payload = await fetchM2Liquidity({ fetchImpl: fetchMock as unknown as typeof fetch });

    expect(payload.ok).toBe(true);
    expect(payload.source).toBe("fred-csv");
    expect(payload.sources[0]).toEqual({ id: "m2sl", ok: true, via: "fred-csv" });
    expect(payload.weekly.ok).toBe(false);
    expect(payload.sources[1]).toMatchObject({ id: "wm2ns", ok: false, via: "none" });
    expect(payload.notes.some((note) => note.includes("fredgraph.csv"))).toBe(true);
  });

  it("CSV가 HTML로 오면(차단) 값이 아니라 실패로 본다", async () => {
    vi.stubEnv("FRED_API_KEY", "");
    const fetchMock = vi.fn(async () => new Response("<html>Access Denied</html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    }));
    const payload = await fetchM2Liquidity({ fetchImpl: fetchMock as unknown as typeof fetch });

    expect(payload.ok).toBe(false);
    expect(payload.source).toBe("none");
    expect(payload.latest).toBeNull();
    expect(payload.yoyPct).toBeNull();
    expect(payload.impulse3mAnnualizedPct).toBeNull();
    expect(payload.series).toEqual([]);
    expect(payload.sparkline).toEqual([]);
    expect(payload.sources.every((source) => !source.ok)).toBe(true);
    expect(payload.error).toContain("non-csv");
  });

  it("모두 실패하면 값을 지어내지 않고 ok:false를 돌려준다", async () => {
    vi.stubEnv("FRED_API_KEY", "");
    const fetchMock = vi.fn(async () => new Response("boom", { status: 503 }));
    const payload = await fetchM2Liquidity({ fetchImpl: fetchMock as unknown as typeof fetch });

    expect(payload.ok).toBe(false);
    expect(payload.latest).toBeNull();
    expect(payload.weekly.ok).toBe(false);
    expect(payload.series).toEqual([]);
    expect(payload.error).toContain("HTTP 503");
  });
});
