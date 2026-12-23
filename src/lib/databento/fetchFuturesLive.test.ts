import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FUTURES_LIVE_MAX_CLAMP_LAG_MS, parseDatabentoErrorBody } from "@/lib/databento/fetchFuturesLive";

const NOW = Date.parse("2026-12-23T03:00:00Z");

function errorBody(availableUpTo: string): string {
  return JSON.stringify({
    detail: {
      case: "data_end_after_available_end",
      message: `The dataset GLBX.MDP3 has data available up to '${availableUpTo}'. Try requesting with an earlier end.`,
    },
  });
}

describe("parseDatabentoErrorBody", () => {
  it("구분과 읽을 수 있는 마지막 시각을 꺼낸다", () => {
    const out = parseDatabentoErrorBody(errorBody("2026-12-23 02:55:00+00:00"));
    expect(out.reason).toBe("data_end_after_available_end");
    expect(out.availableEnd).toBe("2026-12-23T02:55:00.000Z");
  });

  it("JSON이 아니어도 문구에서 시각을 찾는다", () => {
    const out = parseDatabentoErrorBody("data available up to '2024-04-30 00:00:00+00:00'");
    expect(out.reason).toBeNull();
    expect(out.availableEnd).toBe("2024-04-30T00:00:00.000Z");
  });
});

describe("fetchFuturesLiveTickersCached", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    process.env.DATABENTO_API_KEY = "db-test";
    process.env.DATABENTO_ENABLED = "1";
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete process.env.DATABENTO_API_KEY;
    delete process.env.DATABENTO_ENABLED;
  });

  it("422로 끝나면 8종 모두 null이고 이유를 남긴다", async () => {
    const mod = await import("@/lib/databento/fetchFuturesLive");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(errorBody("2026-12-22 01:00:00+00:00"), { status: 422 })),
    );
    const tickers = await mod.fetchFuturesLiveTickersCached();
    expect(tickers).toHaveLength(8);
    expect(tickers.every((t) => t.price === null)).toBe(true);
    expect(mod.getFuturesLiveIssue()).toMatchObject({ reason: "data_end_after_available_end", status: 422 });
  });

  it("읽을 수 있는 끝이 몇 분 안이면 그 시각까지로 줄여 다시 묻는다", async () => {
    const mod = await import("@/lib/databento/fetchFuturesLive");
    const end = new Date(NOW - 5 * 60_000).toISOString();
    expect(5 * 60_000).toBeLessThanOrEqual(FUTURES_LIVE_MAX_CLAMP_LAG_MS);
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const params = new URLSearchParams(String(init.body));
        calls.push(params.get("end") ?? "");
        if (calls.length === 1) return new Response(errorBody(end.replace("T", " ").replace(".000Z", "+00:00")), { status: 422 });
        const line = JSON.stringify({ hd: { ts_event: end }, close: "75.5", symbol: "CLG7" });
        return new Response(line + "\n", { status: 200 });
      }),
    );
    const tickers = await mod.fetchFuturesLiveTickersCached();
    expect(calls).toHaveLength(2);
    expect(calls[1]).toBe(end);
    expect(tickers.find((t) => t.symbol === "CL=F")?.price).toBe(75.5);
    expect(mod.getFuturesLiveIssue()).toBeNull();
  });

  it("지연이 크면 줄여 묻지 않는다", async () => {
    const mod = await import("@/lib/databento/fetchFuturesLive");
    const fetchMock = vi.fn(async () => new Response(errorBody("2026-12-22 01:00:00+00:00"), { status: 422 }));
    vi.stubGlobal("fetch", fetchMock);
    await mod.fetchFuturesLiveTickersCached();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("200인데 봉이 없으면 no_rows로 적는다", async () => {
    const mod = await import("@/lib/databento/fetchFuturesLive");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 200 })));
    await mod.fetchFuturesLiveTickersCached();
    expect(mod.getFuturesLiveIssue()?.reason).toBe("no_rows");
  });

  it("DATABENTO_ENABLED가 없으면 키가 있어도 요청하지 않는다", async () => {
    delete process.env.DATABENTO_ENABLED;
    const mod = await import("@/lib/databento/fetchFuturesLive");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const tickers = await mod.fetchFuturesLiveTickersCached();
    expect(tickers).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
