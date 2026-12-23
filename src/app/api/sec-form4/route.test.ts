import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEC_USER_AGENT } from "@/lib/secFilings";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/sec-form4?ticker=LMT
 *  - 지원 종목: 200 supported:true, 공개 CDN 캐시 6시간/12시간, SEC User-Agent 헤더
 *  - 같은 티커 재요청: 메모리 캐시(6시간)로 답하고 SEC로 다시 나가지 않는다
 *  - 미국 상장 개별주가 아닌 심볼: supported:false
 *  - 실패: 200 ok:false + no-store, 캐시하지 않는다
 *  - 빈 ticker: 400, 레이트리밋: 429
 */

function form4Xml(): string {
  return `<?xml version="1.0"?>
<ownershipDocument>
  <documentType>4</documentType>
  <periodOfReport>2026-12-04</periodOfReport>
  <issuer>
    <issuerCik>0000936468</issuerCik>
    <issuerName>LOCKHEED MARTIN CORP</issuerName>
    <issuerTradingSymbol>LMT</issuerTradingSymbol>
  </issuer>
  <reportingOwner>
    <reportingOwnerId>
      <rptOwnerCik>0001218672</rptOwnerCik>
      <rptOwnerName>TAICLET JAMES D JR</rptOwnerName>
    </reportingOwnerId>
  </reportingOwner>
  <aff10b5One>0</aff10b5One>
  <nonDerivativeTable>
    <nonDerivativeTransaction>
      <securityTitle><value>Common Stock</value></securityTitle>
      <transactionDate><value>2026-12-04</value></transactionDate>
      <transactionCoding><transactionFormType>4</transactionFormType><transactionCode>P</transactionCode></transactionCoding>
      <transactionAmounts>
        <transactionShares><value>1000</value></transactionShares>
        <transactionPricePerShare><value>500</value></transactionPricePerShare>
        <transactionAcquiredDisposedCode><value>A</value></transactionAcquiredDisposedCode>
      </transactionAmounts>
    </nonDerivativeTransaction>
    <nonDerivativeTransaction>
      <securityTitle><value>Common Stock</value></securityTitle>
      <transactionDate><value>2026-12-03</value></transactionDate>
      <transactionCoding><transactionFormType>4</transactionFormType><transactionCode>S</transactionCode></transactionCoding>
      <transactionAmounts>
        <transactionShares><value>200</value></transactionShares>
        <transactionPricePerShare><value>510</value></transactionPricePerShare>
        <transactionAcquiredDisposedCode><value>D</value></transactionAcquiredDisposedCode>
      </transactionAmounts>
    </nonDerivativeTransaction>
  </nonDerivativeTable>
</ownershipDocument>`;
}

function directory(): unknown {
  return { "0": { cik_str: 936468, ticker: "LMT", title: "LOCKHEED MARTIN CORP" } };
}

function submissions(): unknown {
  return {
    cik: 936468,
    name: "LOCKHEED MARTIN CORP",
    filings: {
      recent: {
        form: ["4", "8-K"],
        filingDate: ["2026-12-08", "2026-12-01"],
        reportDate: ["2026-12-04", ""],
        acceptanceDateTime: ["2026-12-08T12:00:00.000Z", "2026-12-01T12:00:00.000Z"],
        accessionNumber: ["0001225208-26-009522", "0001225208-26-009500"],
        primaryDocument: ["xslF345X06/doc4.xml", "lmt-8k.htm"],
      },
    },
  };
}

function stubSecFetch(options: { failSubmissions?: boolean } = {}) {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    void _init;
    const url = String(input);
    if (url === "https://www.sec.gov/files/company_tickers.json") {
      return new Response(JSON.stringify(directory()), { status: 200 });
    }
    if (url === "https://data.sec.gov/submissions/CIK0000936468.json") {
      if (options.failSubmissions) return new Response("down", { status: 503 });
      return new Response(JSON.stringify(submissions()), { status: 200 });
    }
    if (url === "https://www.sec.gov/Archives/edgar/data/936468/000122520826009522/doc4.xml") {
      return new Response(form4Xml(), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  });
}

function request(ticker: string, ip = "203.0.113.20"): Request {
  const qs = ticker === "" ? "" : `?ticker=${encodeURIComponent(ticker)}`;
  return new Request(`https://crosscheckglobe.com/api/sec-form4${qs}`, {
    headers: { "x-forwarded-for": ip },
  });
}

async function freshRoute() {
  const lib = await import("@/lib/secForm4");
  lib.__resetSecForm4CachesForTests();
  const rate = await import("@/lib/apiRateLimit");
  rate.__resetRateLimitBucketsForTests();
  const { GET } = await import("./route");
  return GET;
}

describe("GET /api/sec-form4", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("지원 종목(LMT): 200 supported:true, 공개 캐시 6시간/12시간, SEC User-Agent 헤더", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T09:00:00Z"));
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
      cik: string;
      cached: boolean;
      summary: {
        fromDate: string;
        toDate: string;
        filingsInWindow: number;
        acquisitions: { count: number; amountUsd: number };
        dispositions: { count: number; amountUsd: number };
      };
    };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(true);
    expect(body.ticker).toBe("LMT");
    expect(body.cik).toBe("0000936468");
    expect(body.cached).toBe(false);
    expect(body.summary.fromDate).toBe("2026-09-22");
    expect(body.summary.toDate).toBe("2026-12-21");
    expect(body.summary.filingsInWindow).toBe(1);
    expect(body.summary.acquisitions).toEqual({ count: 1, shares: 1000, amountUsd: 500_000, unpricedCount: 0 });
    expect(body.summary.dispositions).toEqual({ count: 1, shares: 200, amountUsd: 102_000, unpricedCount: 0 });

    for (const call of fn.mock.calls) {
      const init = call[1] as RequestInit | undefined;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers["User-Agent"]).toBe(SEC_USER_AGENT);
    }
  });

  it("같은 티커의 다음 요청은 메모리 캐시로 답하고 SEC로 다시 나가지 않는다", async () => {
    const fn = stubSecFetch();
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    await GET(request("LMT"));
    const afterFirst = fn.mock.calls.length;

    const res = await GET(request("LMT"));
    const body = (await res.json()) as { ok: boolean; supported: boolean; cached: boolean };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(true);
    expect(body.cached).toBe(true);
    expect(fn.mock.calls.length).toBe(afterFirst);
  });

  it("미국 상장 개별주가 아닌 심볼은 supported:false이고 SEC를 부르지 않는다", async () => {
    const fn = vi.fn();
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("CL=F"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; supported: boolean; reason: string };
    expect(body.ok).toBe(true);
    expect(body.supported).toBe(false);
    expect(body.reason).toBe("not_listed_equity");
    expect(fn).not.toHaveBeenCalled();
  });

  it("빈 ticker는 400이고 캐시하지 않는다", async () => {
    const GET = await freshRoute();
    const res = await GET(request(""));
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("ticker_required");
  });

  it("원천 실패는 200 ok:false + no-store이고 다음 요청에서 다시 시도한다", async () => {
    const fn = stubSecFetch({ failSubmissions: true });
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("LMT"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; summary: unknown; cached: boolean };
    expect(body.ok).toBe(false);
    expect(body.summary).toBeNull();
    expect(body.cached).toBe(false);

    const callsAfterFail = fn.mock.calls.length;
    await GET(request("LMT"));
    expect(fn.mock.calls.length).toBeGreaterThan(callsAfterFail);
  });

  it("같은 IP에서 분당 30회를 넘으면 429", async () => {
    const fn = stubSecFetch();
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    await GET(request("LMT"));
    for (let i = 0; i < 29; i += 1) await GET(request("LMT"));
    const res = await GET(request("LMT"));
    expect(res.status).toBe(429);
  });
});
