import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STOCK_FINANCIALS_CLIENT_TTL_MS,
  StockFinancialsClientError,
  __resetStockFinancialsClientCacheForTests,
  __setStockFinancialsClientNowForTests,
  loadStockFinancialsClient,
  peekStockFinancialsClientCache,
} from "@/lib/stockFinancialsClient";
import type { SecFinancialsResponse } from "@/lib/secFinancials";

function payload(over: Partial<SecFinancialsResponse> = {}): SecFinancialsResponse {
  return {
    ok: true,
    supported: true,
    ticker: "LMT",
    cik: "0000936468",
    companyName: "Lockheed Martin Corp",
    currency: "USD",
    standard: "us-gaap",
    summary: null,
    quarters: [],
    annuals: [],
    filings: [],
    primaryFiling: null,
    policyDocs: [],
    policyDocsStatus: "none",
    concepts: {},
    fetchedAt: "2026-12-28T12:00:00.000Z",
    ...over,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("loadStockFinancialsClient — 클라이언트 메모리 캐시", () => {
  beforeEach(() => {
    __resetStockFinancialsClientCacheForTests();
  });
  afterEach(() => {
    __resetStockFinancialsClientCacheForTests();
  });

  it("같은 종목을 다시 부르면 네트워크를 다시 타지 않고 캐시를 돌려준다", async () => {
    const data = payload();
    const fetchImpl = vi.fn(async (input: string, init?: { cache?: RequestCache }) => {
      void input;
      void init;
      return jsonResponse(data);
    });
    const first = await loadStockFinancialsClient("LMT", { fetchImpl });
    const second = await loadStockFinancialsClient("lmt", { fetchImpl });
    expect(first).toStrictEqual(data);
    expect(second).toStrictEqual(data);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("/api/sec-financials?ticker=LMT");
    expect(peekStockFinancialsClientCache("LMT")).toStrictEqual(data);
  });

  it("동시에 같은 종목을 부르면 진행 중인 요청 하나를 함께 기다린다", async () => {
    let release!: (response: Response) => void;
    const fetchImpl = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const first = loadStockFinancialsClient("NVDA", { fetchImpl });
    const second = loadStockFinancialsClient("NVDA", { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const data = payload({ ticker: "NVDA" });
    release(jsonResponse(data));
    await expect(first).resolves.toStrictEqual(data);
    await expect(second).resolves.toStrictEqual(data);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("다른 종목은 따로 부르고 따로 캐시한다", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      const ticker = new URL(url, "https://crosscheckglobe.com").searchParams.get("ticker") ?? "";
      return jsonResponse(payload({ ticker }));
    });
    await loadStockFinancialsClient("LMT", { fetchImpl });
    await loadStockFinancialsClient("XOM", { fetchImpl });
    await loadStockFinancialsClient("LMT", { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(peekStockFinancialsClientCache("XOM")?.ticker).toBe("XOM");
  });

  it("6시간이 지나면 캐시를 버리고 다시 받는다", async () => {
    let now = 1_000_000;
    __setStockFinancialsClientNowForTests(() => now);
    const fetchImpl = vi.fn(async () => jsonResponse(payload()));
    await loadStockFinancialsClient("LMT", { fetchImpl });
    now += STOCK_FINANCIALS_CLIENT_TTL_MS - 1;
    await loadStockFinancialsClient("LMT", { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    now += 2;
    await loadStockFinancialsClient("LMT", { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("ok:false 실패 응답은 캐시하지 않아 다시 시도할 수 있다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(payload({ ok: false, supported: false, error: "upstream" })));
    const first = await loadStockFinancialsClient("LMT", { fetchImpl });
    const second = await loadStockFinancialsClient("LMT", { fetchImpl });
    expect(first.ok).toBe(false);
    expect(second.ok).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(peekStockFinancialsClientCache("LMT")).toBeNull();
  });

  it("supported:false의 안정적인 답은 캐시해 같은 종목을 다시 눌러도 한 번만 부른다", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(payload({ supported: false, reason: "no_xbrl_financials" })),
    );
    await loadStockFinancialsClient("XYZ", { fetchImpl });
    await loadStockFinancialsClient("XYZ", { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("429 레이트 리밋은 rate_limited 오류로 구분한다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ ok: false }, 429));
    await expect(loadStockFinancialsClient("LMT", { fetchImpl })).rejects.toMatchObject({
      name: "StockFinancialsClientError",
      code: "rate_limited",
      status: 429,
    });
    await expect(loadStockFinancialsClient("LMT", { fetchImpl })).rejects.toBeInstanceOf(
      StockFinancialsClientError,
    );
  });

  it("404는 not_found, 네트워크 오류는 network 오류로 구분한다", async () => {
    await expect(
      loadStockFinancialsClient("LMT", { fetchImpl: vi.fn(async () => jsonResponse({}, 404)) }),
    ).rejects.toMatchObject({ code: "not_found", status: 404 });
    await expect(
      loadStockFinancialsClient("LMT", {
        fetchImpl: vi.fn(async () => {
          throw new TypeError("offline");
        }),
      }),
    ).rejects.toMatchObject({ code: "network", status: null });
  });

  it("응답 JSON이 스키마가 아니면 invalid 오류로 처리하고 캐시하지 않는다", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ hello: "world" }));
    await expect(loadStockFinancialsClient("LMT", { fetchImpl })).rejects.toMatchObject({
      code: "invalid",
    });
    expect(peekStockFinancialsClientCache("LMT")).toBeNull();
  });
});
