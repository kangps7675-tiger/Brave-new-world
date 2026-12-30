import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SP500_YAHOO_SYMBOLS } from "@/lib/sp500";
import { NASDAQ100_YAHOO_SYMBOLS } from "@/lib/nasdaq100";

/**
 * GET /api/sp500-heatmap — 기본 S&P 500(503종목), `?universe=nasdaq100`이면 나스닥 100(101종목).
 * 시세 호출은 유니버스별로 딱 한 번(같은 순간 같은 유니버스는 inflight 하나), 캐시도 유니버스별로 갈린다.
 */

const quoteCalls = vi.hoisted(() => ({ symbols: [] as string[][] }));

vi.mock("@/lib/sp500Quotes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sp500Quotes")>();
  return {
    ...actual,
    fetchSp500Quotes: vi.fn(async (_fetcher: unknown, symbols: readonly string[] = []) => {
      quoteCalls.symbols.push([...symbols]);
      return {
        ok: true,
        count: symbols.length,
        total: symbols.length,
        marketState: "REGULAR" as const,
        rows: symbols.map((s) => ({ s, p: 10, c: 1, m: 1000, t: null })),
        source: "yahoo" as const,
        attribution: "Yahoo Finance · 전일 대비 등락 · 시가총액",
      };
    }),
  };
});

let ipCounter = 0;
function request(query = ""): Request {
  ipCounter += 1;
  return new Request(`http://localhost/api/sp500-heatmap${query}`, {
    headers: { "x-forwarded-for": `10.0.0.${ipCounter}` },
  });
}

type Payload = { ok: boolean; total: number; count: number; cached: boolean; rows: Array<{ s: string }>; stub?: boolean };

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("API_STUB_MODE", "false");
  quoteCalls.symbols = [];
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/sp500-heatmap — 유니버스 전환", () => {
  it("기본(S&P 500)은 503종목을 부르고, 나스닥 100은 101종목만 따로 부른다", async () => {
    const { GET } = await import("./route");

    const sp = await GET(request());
    expect(sp.status).toBe(200);
    const spBody = (await sp.json()) as Payload;
    expect(spBody.ok).toBe(true);
    expect(spBody.total).toBe(503);
    expect(spBody.count).toBe(503);
    expect(quoteCalls.symbols).toEqual([[...SP500_YAHOO_SYMBOLS]]);

    const nq = await GET(request("?universe=nasdaq100"));
    expect(nq.status).toBe(200);
    const nqBody = (await nq.json()) as Payload;
    expect(nqBody.ok).toBe(true);
    expect(nqBody.total).toBe(101);
    expect(nqBody.count).toBe(101);
    expect(nqBody.rows.map((row) => row.s)).toContain("ASML");
    expect(nqBody.rows.map((row) => row.s)).toContain("SPCX");
    expect(quoteCalls.symbols[1]).toEqual([...NASDAQ100_YAHOO_SYMBOLS]);
    // 두 번의 요청이 두 번의 시세 호출 — 서로의 캐시를 섞지 않는다
    expect(quoteCalls.symbols).toHaveLength(2);
  });

  it("유니버스별 60초 캐시 · CDN 60초 — 두 번째 요청은 시세를 다시 부르지 않는다", async () => {
    const { GET } = await import("./route");

    const first = await GET(request("?universe=nasdaq100"));
    expect(first.headers.get("cache-control")).toContain("s-maxage=60");
    const second = await GET(request("?universe=nasdaq100"));
    const body = (await second.json()) as Payload;
    expect(body.cached).toBe(true);
    expect(quoteCalls.symbols).toHaveLength(1);

    // S&P 500 캐시는 아직 비어 있어 따로 부른다
    const sp = await GET(request());
    expect(((await sp.json()) as Payload).cached).toBe(false);
    expect(quoteCalls.symbols).toHaveLength(2);
  });

  it("모르는 universe 값은 기본 S&P 500으로 — 캐시된 503종목을 돌려준다", async () => {
    const { GET } = await import("./route");
    await GET(request());
    const res = await GET(request("?universe=bitcoin"));
    const body = (await res.json()) as Payload;
    expect(body.total).toBe(503);
    expect(body.cached).toBe(true);
    expect(quoteCalls.symbols).toHaveLength(1);
  });

  it("stub 모드에서도 유니버스별 total을 정직하게 채운다 — 101종목", async () => {
    vi.stubEnv("API_STUB_MODE", "true");
    const { GET } = await import("./route");
    const res = await GET(request("?universe=nasdaq100"));
    const body = (await res.json()) as Payload;
    expect(body.stub).toBe(true);
    expect(body.total).toBe(101);
    expect(body.rows).toEqual([]);
    expect(quoteCalls.symbols).toHaveLength(0);
  });
});
