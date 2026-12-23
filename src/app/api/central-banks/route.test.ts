import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CENTRAL_BANKS } from "@/lib/centralBankFeed";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/central-banks — 공개 캐시 헤더, 5분 메모리 캐시, 부분 실패, 전체 실패 시 빈 배열.
 */

const FED_MONETARY = CENTRAL_BANKS.FED.feeds[0]!;
const FED_ALL = CENTRAL_BANKS.FED.feeds[1]!;
const ECB_FEED = CENTRAL_BANKS.ECB.feeds[0]!;
const BOJ_FEED = CENTRAL_BANKS.BOJ.feeds[0]!;

const FED_XML = `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0"><channel><title>FRB</title>
<item><title>Federal Reserve issues FOMC statement</title><link>https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm</link><description>Federal Reserve issues FOMC statement</description><pubDate>Wed, 9 Dec 2026 19:00:00 GMT</pubDate></item>
</channel></rss>`;

const ECB_XML = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>ECB</title>
<item><title> Monetary policy decisions</title><link>https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html</link><pubDate>Thu, 17 Dec 2026 14:15:00 +0100</pubDate></item>
</channel></rss>`;

const BOJ_XML = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0"><channel><title>BOJ</title>
<item><title>Change in the Guideline for Money Market Operations</title><description></description><pubDate>Fri, 18 Dec 2026 12:40:00 +0900</pubDate><link>http://www.boj.or.jp/en/mopo/mpmdeci/mpr_2026/k261218a.pdf</link></item>
</channel></rss>`;

type Handler = () => Response | Promise<Response>;

function xml(body: string): Response {
  return new Response(body, { status: 200, headers: { "content-type": "application/xml" } });
}

function stubFetch(handlers: Record<string, Handler>) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const handler = handlers[url];
    if (!handler) return new Response("not found", { status: 404 });
    return handler();
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const ALL_OK: Record<string, Handler> = {
  [FED_MONETARY]: () => xml(FED_XML),
  [FED_ALL]: () => xml(FED_XML),
  [ECB_FEED]: () => xml(ECB_XML),
  [BOJ_FEED]: () => xml(BOJ_XML),
};

function failAll(urls: readonly string[]): Record<string, Handler> {
  const out: Record<string, Handler> = {};
  for (const url of urls) {
    out[url] = () => {
      throw new Error("network down");
    };
  }
  return out;
}

describe("GET /api/central-banks", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock("@/lib/centralBankFeed");
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("세 기관이 답하면 ok:true, 항목, 공개 캐시 헤더를 준다", async () => {
    stubFetch(ALL_OK);
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      items: Array<{ bank: string; tier: string; lat: number; lng: number }>;
      sources: Array<{ bank: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.items).toHaveLength(3);
    expect(new Set(body.items.map((item) => item.bank))).toEqual(new Set(["FED", "ECB", "BOJ"]));
    expect(body.sources.every((source) => source.ok)).toBe(true);
  });

  it("5분 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fetchMock = stubFetch(ALL_OK);
    const { GET } = await import("./route");
    await GET();
    const afterFirst = fetchMock.mock.calls.length;
    expect(afterFirst).toBeGreaterThan(0);

    const res = await GET();
    const body = (await res.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(body.items).toHaveLength(3);
    expect(fetchMock.mock.calls.length).toBe(afterFirst);
  });

  it("한 기관이 실패해도 나머지를 싣고 공개 캐시 헤더를 준다", async () => {
    stubFetch({
      ...ALL_OK,
      [ECB_FEED]: () => {
        throw new Error("network down");
      },
    });
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.headers.get("Cache-Control")).toContain("public");
    const body = (await res.json()) as {
      ok: boolean;
      items: Array<{ bank: string }>;
      sources: Array<{ bank: string; ok: boolean; count: number }>;
    };
    expect(body.ok).toBe(true);
    expect(body.items.map((item) => item.bank)).not.toContain("ECB");
    expect(body.items.some((item) => item.bank === "FED")).toBe(true);
    expect(body.items.some((item) => item.bank === "BOJ")).toBe(true);
    expect(body.sources.find((source) => source.bank === "ECB")).toMatchObject({ ok: false, count: 0 });
  });

  it("전부 실패하면 ok:false와 빈 배열, no-store 헤더다 — 성공을 캐시하지도 않는다", async () => {
    const fetchMock = stubFetch(failAll([FED_MONETARY, FED_ALL, ECB_FEED, BOJ_FEED]));
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      items: unknown[];
      sources: Array<{ ok: boolean; count: number }>;
    };
    expect(body.ok).toBe(false);
    expect(body.cached).toBe(false);
    expect(body.items).toEqual([]);
    expect(body.sources).toHaveLength(3);
    expect(body.sources.every((source) => !source.ok && source.count === 0)).toBe(true);

    const callsAfterFirst = fetchMock.mock.calls.length;
    const res2 = await GET();
    const body2 = (await res2.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body2.cached).toBe(false);
    expect(body2.items).toEqual([]);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });

  it("예외가 나도 200 ok:false, 빈 배열, no-store로 답한다", async () => {
    vi.doMock("@/lib/centralBankFeed", () => ({
      CENTRAL_BANKS,
      loadCentralBankFeed: vi.fn(async () => {
        throw new Error("boom");
      }),
    }));
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; items: unknown[]; error?: string; cached: boolean };
    expect(body.ok).toBe(false);
    expect(body.items).toEqual([]);
    expect(body.cached).toBe(false);
    expect(body.error).toBeTruthy();
  });
});
