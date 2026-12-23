import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEC_USER_AGENT } from "@/lib/secFilings";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/sec-financials?ticker=LMT
 *  - 지원 종목: 200 supported:true, 공개 CDN 캐시 6시간/12시간, SEC User-Agent 헤더
 *  - 같은 티커 재요청: 메모리 캐시(6시간)로 답하고 SEC로 다시 나가지 않는다
 *  - 원자재·ETF·미국 비상장: supported:false (재무제표를 지어내지 않는다)
 *  - 실패: 200 ok:false + no-store, 캐시하지 않는다
 *  - 빈 ticker: 400, 레이트리밋: 429
 */

type Fixture = { cik: number; tag: string; unit: string; start?: string; end: string; val: number; fy: number; fp: string; form: string; filed: string; accn: string };

function factsDoc(cik: number, entityName: string, rows: Fixture[]): unknown {
  const tags: Record<string, Record<string, Array<Record<string, unknown>>>> = {};
  for (const row of rows) {
    tags[row.tag] ??= {};
    tags[row.tag]![row.unit] ??= [];
    tags[row.tag]![row.unit]!.push({
      ...(row.start ? { start: row.start } : {}),
      end: row.end,
      val: row.val,
      accn: row.accn,
      fy: row.fy,
      fp: row.fp,
      form: row.form,
      filed: row.filed,
    });
  }
  return {
    cik,
    entityName,
    facts: {
      "us-gaap": Object.fromEntries(
        Object.entries(tags).map(([tag, units]) => [tag, { label: tag, units }]),
      ),
    },
  };
}

function lmtFactsDoc(): unknown {
  return factsDoc(936468, "LOCKHEED MARTIN CORPORATION", [
    { cik: 936468, tag: "Revenues", unit: "USD", start: "2025-01-01", end: "2025-12-31", val: 75.05, fy: 2025, fp: "FY", form: "10-K", filed: "2026-01-29", accn: "0001628280-26-004195" },
    { cik: 936468, tag: "Revenues", unit: "USD", start: "2026-06-29", end: "2026-09-27", val: 20.71, fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-10-22", accn: "0001628280-26-066928" },
    { cik: 936468, tag: "Revenues", unit: "USD", start: "2025-06-30", end: "2025-09-28", val: 18.61, fy: 2025, fp: "Q3", form: "10-Q", filed: "2025-10-21", accn: "0001628280-25-045693" },
    { cik: 936468, tag: "NetIncomeLoss", unit: "USD", start: "2026-06-29", end: "2026-09-27", val: 1.85, fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-10-22", accn: "0001628280-26-066928" },
    { cik: 936468, tag: "NetIncomeLoss", unit: "USD", start: "2025-06-30", end: "2025-09-28", val: 1.62, fy: 2025, fp: "Q3", form: "10-Q", filed: "2025-10-21", accn: "0001628280-25-045693" },
    { cik: 936468, tag: "Assets", unit: "USD", end: "2026-09-27", val: 64.51, fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-10-22", accn: "0001628280-26-066928" },
  ]);
}

function lmtSubmissions(): unknown {
  return {
    cik: 936468,
    name: "LOCKHEED MARTIN CORP",
    filings: {
      recent: {
        accessionNumber: ["0001628280-26-066928", "0001628280-26-066780"],
        filingDate: ["2026-10-22", "2026-10-22"],
        reportDate: ["2026-09-27", "2026-10-22"],
        acceptanceDateTime: ["2026-10-22T12:00:00.000Z", "2026-10-22T12:01:00.000Z"],
        form: ["10-Q", "8-K"],
        items: ["", "2.02,9.01"],
        primaryDocument: ["lmt-20260927.htm", "lmt-20261022.htm"],
      },
    },
  };
}

function directory(): unknown {
  return {
    "0": { cik_str: 936468, ticker: "LMT", title: "LOCKHEED MARTIN CORP" },
    "1": { cik_str: 2115436, ticker: "XOM", title: "ExxonMobil Holdings Corp" },
    "2": { cik_str: 1046179, ticker: "TSM", title: "TAIWAN SEMICONDUCTOR MANUFACTURING CO LTD" },
    // 정적 폴백 표에 없는 상장 개별주 — 동적 매칭이 되는지 테스트한다
    "3": { cik_str: 1321655, ticker: "PLTR", title: "Palantir Technologies Inc." },
  };
}

type StubOptions = {
  failFactsFor?: (cik: string) => boolean;
  failDirectory?: boolean;
  failPolicy?: boolean;
  policyJson?: unknown;
  extraFacts?: Record<string, unknown>;
  extraSubmissions?: Record<string, unknown>;
};

function stubSecFetch(options: StubOptions = {}) {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    void _init;
    const url = String(input);
    if (url === "https://www.sec.gov/files/company_tickers.json") {
      if (options.failDirectory) return new Response("down", { status: 503 });
      return new Response(JSON.stringify(directory()), { status: 200 });
    }
    if (url.startsWith("https://www.federalregister.gov/api/v1/documents.json")) {
      if (options.failPolicy) return new Response("down", { status: 503 });
      return new Response(JSON.stringify(options.policyJson ?? { results: [] }), { status: 200 });
    }
    const factsMatch = url.match(/^https:\/\/data\.sec\.gov\/api\/xbrl\/companyfacts\/CIK(\d{10})\.json$/);
    if (factsMatch) {
      const cik = factsMatch[1]!;
      if (options.failFactsFor?.(cik)) return new Response("down", { status: 503 });
      if (options.extraFacts?.[cik]) return new Response(JSON.stringify(options.extraFacts[cik]), { status: 200 });
      if (cik === "0000936468") return new Response(JSON.stringify(lmtFactsDoc()), { status: 200 });
      return new Response("not found", { status: 404 });
    }
    const subsMatch = url.match(/^https:\/\/data\.sec\.gov\/submissions\/CIK(\d{10})\.json$/);
    if (subsMatch) {
      const cik = subsMatch[1]!;
      if (options.extraSubmissions?.[cik]) {
        return new Response(JSON.stringify(options.extraSubmissions[cik]), { status: 200 });
      }
      if (cik === "0000936468") return new Response(JSON.stringify(lmtSubmissions()), { status: 200 });
      return new Response("not found", { status: 404 });
    }
    return new Response("unexpected", { status: 404 });
  });
}

function request(ticker: string, ip = "203.0.113.10"): Request {
  const qs = ticker === "" ? "" : `?ticker=${encodeURIComponent(ticker)}`;
  return new Request(`https://crosscheckglobe.com/api/sec-financials${qs}`, {
    headers: { "x-forwarded-for": ip },
  });
}

async function freshRoute() {
  const lib = await import("@/lib/secFinancials");
  lib.__resetSecFinancialsCachesForTests();
  const rate = await import("@/lib/apiRateLimit");
  rate.__resetRateLimitBucketsForTests();
  const { GET } = await import("./route");
  return GET;
}

describe("GET /api/sec-financials", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("지원 종목(LMT): 200 supported:true, 공개 캐시 6시간/12시간, SEC User-Agent 헤더", async () => {
    const fn = stubSecFetch();
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("lmt"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=21600");
    expect(res.headers.get("Cache-Control")).toContain("stale-while-revalidate=43200");

    const body = (await res.json()) as {
      ok: boolean;
      supported: boolean;
      ticker: string;
      cached: boolean;
      currency: string;
      summary: { period: { label: string } };
      quarters: Array<{ label: string; values: { revenue: number | null } }>;
      annuals: Array<{ label: string }>;
      filings: Array<{ form: string }>;
      primaryFiling: { form: string };
    };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(true);
    expect(body.ticker).toBe("LMT");
    expect(body.cached).toBe(false);
    expect(body.currency).toBe("USD");
    expect(body.summary.period.label).toBe("Q3 2026");
    expect(body.quarters.map((q) => q.label)).toEqual(["Q3 2026", "Q3 2025"]);
    expect(body.quarters[0].values.revenue).toBe(20.71);
    expect(body.annuals.map((a) => a.label)).toEqual(["FY2025"]);
    expect(body.filings.map((f) => f.form)).toEqual(["10-Q", "8-K"]);
    expect(body.primaryFiling.form).toBe("10-Q");

    // 모든 SEC·연방관보 요청에 앱 이름·연락처가 담긴 User-Agent를 붙였다 (directory·facts·submissions·연방관보)
    expect(fn.mock.calls.length).toBe(4);
    for (const call of fn.mock.calls) {
      const init = call[1] as RequestInit | undefined;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers["User-Agent"]).toBe(SEC_USER_AGENT);
    }
    const urls = fn.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.startsWith("https://www.federalregister.gov/api/v1/documents.json?"))).toBe(true);
  });

  it("같은 티커의 다음 요청은 메모리 캐시로 답하고 SEC로 다시 나가지 않는다", async () => {
    const fn = stubSecFetch();
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    await GET(request("LMT"));
    const afterFirst = fn.mock.calls.length;
    expect(afterFirst).toBe(4);

    const res = await GET(request("LMT"));
    const body = (await res.json()) as { ok: boolean; supported: boolean; cached: boolean; quarters: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(true);
    expect(body.cached).toBe(true);
    expect(body.quarters).toHaveLength(2);
    expect(fn.mock.calls.length).toBe(afterFirst);
  });

  it("다른 상장 개별주도 company_tickers.json에서 동적으로 찾는다 — PLTR", async () => {
    const pltrDoc = factsDoc(1321655, "Palantir Technologies Inc.", [
      { cik: 1321655, tag: "RevenueFromContractWithCustomerExcludingAssessedTax", unit: "USD", start: "2025-01-01", end: "2025-12-31", val: 4.1, fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-17", accn: "0001321655-26-000010" },
      { cik: 1321655, tag: "RevenueFromContractWithCustomerExcludingAssessedTax", unit: "USD", start: "2026-07-01", end: "2026-09-30", val: 1.2, fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-11-04", accn: "0001321655-26-000090" },
      { cik: 1321655, tag: "NetIncomeLoss", unit: "USD", start: "2026-07-01", end: "2026-09-30", val: 0.3, fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-11-04", accn: "0001321655-26-000090" },
    ]);
    const fn = stubSecFetch({ extraFacts: { "0001321655": pltrDoc }, extraSubmissions: { "0001321655": {} } });
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("PLTR"));
    const body = (await res.json()) as {
      ok: boolean;
      supported: boolean;
      companyName: string;
      summary: { period: { label: string } };
    };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(true);
    expect(body.companyName).toBe("Palantir Technologies Inc.");
    expect(body.summary.period.label).toBe("Q3 2026");
    expect(fn.mock.calls.some((call) => String(call[0]).includes("companyfacts/CIK0001321655.json"))).toBe(true);
  });

  it("원자재·환율·ETF·신탁·한국 종목·미등록 티커는 supported:false — facts를 부르지 않는다", async () => {
    const fn = stubSecFetch();
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const cases: Array<[string, string]> = [
      ["CL=F", "non_equity_symbol"],
      ["GC=F", "non_equity_symbol"],
      ["^VIX", "non_equity_symbol"],
      ["KRW=X", "non_equity_symbol"],
      ["012450.KS", "non_equity_symbol"],
      ["TTF", "non_equity_symbol"],
      ["SMH", "etf_or_fund"],
      ["ITA", "etf_or_fund"],
      ["JETS", "etf_or_fund"],
      ["URA", "etf_or_fund"],
      ["TLT", "etf_or_fund"],
      ["HYG", "etf_or_fund"],
      ["TIP", "etf_or_fund"],
      ["KRE", "etf_or_fund"],
      ["BDRY", "etf_or_fund"],
      ["SPY", "etf_or_fund"],
      ["GLD", "etf_or_fund"],
      ["USO", "etf_or_fund"],
      ["FXI", "etf_or_fund"],
      // 미국 거래소에 상장되지 않은 주식 티커
      ["BA.L", "not_listed_equity"],
      ["RHM.DE", "not_listed_equity"],
      // 주식 형식이지만 company_tickers.json에 없는 티커
      ["ZZZZ", "not_listed_equity"],
    ];
    for (const [ticker, reason] of cases) {
      const res = await GET(request(ticker, "203.0.113.21"));
      expect(res.status, ticker).toBe(200);
      const body = (await res.json()) as {
        ok: boolean;
        supported: boolean;
        ticker: string;
        reason: string;
        summary: unknown;
        quarters: unknown[];
        annuals: unknown[];
      };
      expect(body.ok, ticker).toBe(true);
      expect(body.supported, ticker).toBe(false);
      expect(body.reason, ticker).toBe(reason);
      expect(body.summary, ticker).toBeNull();
      expect(body.quarters, ticker).toEqual([]);
      expect(body.annuals, ticker).toEqual([]);
    }
    // 심볼 단계에서 걸러진 것은 네트워크를 아예 타지 않는다
    expect(fn.mock.calls.some((call) => String(call[0]).includes("companyfacts"))).toBe(false);
  });

  it("ticker가 없거나 비어 있으면 400 + no-store", async () => {
    vi.stubGlobal("fetch", stubSecFetch());
    const GET = await freshRoute();
    const res = await GET(request(""));
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("ticker_required");
  });

  it("companyfacts 실패: 200 ok:false · no-store — 실패를 캐시하지 않고 다음 요청에 다시 시도한다", async () => {
    const fn = stubSecFetch({ failFactsFor: (cik) => cik === "0000936468" });
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("LMT"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; supported: boolean; error?: string; cached: boolean; quarters: unknown[] };
    expect(body.ok).toBe(false);
    expect(body.supported).toBe(false);
    expect(body.cached).toBe(false);
    expect(body.error).toBeTruthy();
    expect(body.quarters).toEqual([]);

    const callsAfterFirst = fn.mock.calls.length;
    const res2 = await GET(request("LMT"));
    const body2 = (await res2.json()) as { ok: boolean; cached: boolean };
    expect(body2.ok).toBe(false);
    expect(body2.cached).toBe(false);
    expect(fn.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });

  it("company_tickers.json이 실패해도 노출 종목(고정 CIK)은 companyfacts·submissions로 이어 읽는다", async () => {
    const fn = stubSecFetch({ failDirectory: true });
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("LMT"));
    const body = (await res.json()) as { ok: boolean; supported: boolean; summary: { period: { label: string } } };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(true);
    expect(body.summary.period.label).toBe("Q3 2026");
  });

  it("XOM은 새 CIK와 이전 CIK의 companyfacts를 모두 읽는다", async () => {
    const newCikDoc = factsDoc(2115436, "ExxonMobil Holdings Corp", [
      { cik: 2115436, tag: "Revenues", unit: "USD", start: "2026-07-01", end: "2026-09-30", val: 113.16, fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-11-02", accn: "0002115436-26-000020" },
    ]);
    const oldCikDoc = factsDoc(34088, "Exxon Mobil Corp", [
      { cik: 34088, tag: "Revenues", unit: "USD", start: "2025-01-01", end: "2025-12-31", val: 332.24, fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-18", accn: "0000034088-26-000045" },
    ]);
    const fn = stubSecFetch({
      extraFacts: { "0002115436": newCikDoc, "0000034088": oldCikDoc },
      extraSubmissions: { "0002115436": {}, "0000034088": {} },
    });
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("XOM"));
    const body = (await res.json()) as {
      ok: boolean;
      supported: boolean;
      annuals: Array<{ label: string; values: { revenue: number | null } }>;
      quarters: Array<{ label: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(true);
    expect(body.annuals[0]?.label).toBe("FY2025");
    expect(body.annuals[0]?.values.revenue).toBe(332.24);
    expect(body.quarters[0]?.label).toBe("Q3 2026");
    const urls = fn.mock.calls.map((call) => String(call[0]));
    expect(urls).toContain("https://data.sec.gov/api/xbrl/companyfacts/CIK0002115436.json");
    expect(urls).toContain("https://data.sec.gov/api/xbrl/companyfacts/CIK0000034088.json");
  });

  it("연방관보 정책·규제 문서를 함께 싣고, 연방관보 조회가 실패해도 재무 요약은 그대로 낸다", async () => {
    const policyJson = {
      results: [
        {
          document_number: "2026-25632",
          title: "Arms Sales Notification",
          publication_date: "2026-11-20",
          html_url: "https://www.federalregister.gov/documents/2026/11/20/2026-25632/arms-sales-notification",
          type: "Notice",
          agencies: [{ name: "Defense Department" }],
          abstract: "The DoD is publishing the unclassified text of an arms sales notification.",
        },
      ],
    };
    vi.stubGlobal("fetch", stubSecFetch({ policyJson }));
    let GET = await freshRoute();
    const res = await GET(request("LMT", "203.0.113.31"));
    const body = (await res.json()) as {
      ok: boolean;
      supported: boolean;
      policyDocsStatus: string;
      policyDocs: Array<{ id: string; bisExportControl: boolean; url: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(true);
    expect(body.policyDocsStatus).toBe("ok");
    expect(body.policyDocs).toHaveLength(1);
    expect(body.policyDocs[0]?.id).toBe("2026-25632");
    expect(body.policyDocs[0]?.url).toContain("federalregister.gov");

    vi.resetModules();
    vi.stubGlobal("fetch", stubSecFetch({ failPolicy: true }));
    GET = await freshRoute();
    const res2 = await GET(request("LMT", "203.0.113.32"));
    const body2 = (await res2.json()) as {
      ok: boolean;
      supported: boolean;
      policyDocsStatus: string;
      policyDocs: unknown[];
      summary: { period: { label: string } };
    };
    expect(body2.ok).toBe(true);
    expect(body2.supported).toBe(true);
    expect(body2.summary.period.label).toBe("Q3 2026");
    expect(body2.policyDocsStatus).toBe("unavailable");
    expect(body2.policyDocs).toEqual([]);
  });

  it("같은 IP에서 분당 30회를 넘으면 429", async () => {
    vi.stubGlobal("fetch", stubSecFetch());
    const GET = await freshRoute();
    const ip = "198.51.100.77";
    for (let i = 0; i < 30; i += 1) {
      const res = await GET(request("LMT", ip));
      expect(res.status, `call ${i + 1}`).toBe(200);
    }
    const res = await GET(request("LMT", ip));
    expect(res.status).toBe(429);
  });
});
