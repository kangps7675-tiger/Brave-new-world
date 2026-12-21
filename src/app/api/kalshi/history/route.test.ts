import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetKalshiHistoryStateForTests } from "@/lib/kalshi/history";

/**
 * GET /api/kalshi/history — Kalshi 공개 캔들 시계열을 그대로(가짜 점 없이) 돌려준다.
 */

const DAY = 86_400;
const T0 = Math.floor(Date.parse("2026-12-01T00:00:00Z") / 1000);

function candlesResponse() {
  return {
    ticker: "KXHORMUZWEEKLY-26DEC20-T5",
    candlesticks: [
      { end_period_ts: T0, price: { close_dollars: "0.92" }, volume_fp: "10.00" },
      { end_period_ts: T0 + DAY, price: {}, volume_fp: "0.00" },
      { end_period_ts: T0 + 2 * DAY, price: { close_dollars: "0.95" }, volume_fp: "20.00" },
      { end_period_ts: T0 + 3 * DAY, price: { close_dollars: "0.98" }, volume_fp: "30.00" },
    ],
  };
}

function get(path: string): Request {
  return new Request(`http://localhost${path}`);
}

beforeEach(() => {
  __resetKalshiHistoryStateForTests();
});

afterEach(() => {
  __resetKalshiHistoryStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/kalshi/history", () => {
  it("티커가 없거나 형식이 어긋나면 400", async () => {
    const { GET } = await import("./route");
    for (const path of [
      "/api/kalshi/history",
      "/api/kalshi/history?ticker=KX/../../secret",
      "/api/kalshi/history?ticker=KXTEST&series=bad/series",
    ]) {
      const res = await GET(get(path));
      expect(res.status).toBe(400);
      const body = (await res.json()) as { ok: boolean; error: string };
      expect(body.ok).toBe(false);
      expect(["invalid_ticker", "invalid_series"]).toContain(body.error);
    }
  });

  it("실제 캔들을 점으로 돌려주고, 시리즈가 없으면 티커에서 뽑아 부른다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(candlesResponse()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");

    const res = await GET(get("/api/kalshi/history?ticker=KXHORMUZWEEKLY-26DEC20-T5&interval=1m"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      ticker: string;
      seriesTicker: string;
      interval: string;
      points: Array<{ t: number; p: number }>;
      pointCount: number;
      source: string;
    };
    expect(body.ok).toBe(true);
    expect(body.seriesTicker).toBe("KXHORMUZWEEKLY");
    expect(body.interval).toBe("1m");
    expect(body.source).toBe("live");
    // 거래 없는 캔들은 빠지고 실제 종가 3점만 남는다
    expect(body.points).toEqual([
      { t: T0, p: 0.92 },
      { t: T0 + 2 * DAY, p: 0.95 },
      { t: T0 + 3 * DAY, p: 0.98 },
    ]);
    expect(body.pointCount).toBe(3);

    const calledUrl = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(calledUrl).toContain("/trade-api/v2/series/KXHORMUZWEEKLY/markets/KXHORMUZWEEKLY-26DEC20-T5/candlesticks?");
    expect(calledUrl).toContain("period_interval=1440");
    expect(res.headers.get("Cache-Control") ?? "").toContain("s-maxage=300");
  });

  it("모르는 interval은 기본 1m으로 본다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(candlesResponse()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(get("/api/kalshi/history?ticker=KXOTHER-27&interval=9y"));
    const body = (await res.json()) as { interval: string };
    expect(body.interval).toBe("1m");
    const calledUrl = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(calledUrl).toContain("/series/KXOTHER/markets/KXOTHER-27/candlesticks?");
  });

  it("같은 티커를 다시 부르면 상류를 또 부르지 않고 캐시로 답한다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(candlesResponse()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    await GET(get("/api/kalshi/history?ticker=KXCACHE-27&interval=1m"));
    const res = await GET(get("/api/kalshi/history?ticker=KXCACHE-27&interval=1m"));
    const body = (await res.json()) as { source: string; ok: boolean };
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(body.source).toBe("cache");
    expect(body.ok).toBe(true);
  });

  it("상류가 실패하면 가짜 점 없이 ok:false와 no-store로 답한다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const { GET } = await import("./route");
    const res = await GET(get("/api/kalshi/history?ticker=KXDOWN-27&interval=1m"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; points: unknown[]; source: string; error?: string };
    expect(body.ok).toBe(false);
    expect(body.points).toEqual([]);
    expect(body.source).toBe("error");
    expect(body.error).toBe("history_unavailable");
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
  });

  it("점이 2개 미만이면 ok:false — 화면은 차트를 그리지 않는다", async () => {
    const one = {
      candlesticks: [{ end_period_ts: T0, price: { close_dollars: "0.5" } }],
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(one), { status: 200 })));
    const { GET } = await import("./route");
    const res = await GET(get("/api/kalshi/history?ticker=KXONE-27&interval=1m"));
    const body = (await res.json()) as { ok: boolean; pointCount: number; notes: string[] };
    expect(body.ok).toBe(false);
    expect(body.pointCount).toBe(1);
    expect(body.notes.join(" ")).toContain("2점 미만");
  });
});
