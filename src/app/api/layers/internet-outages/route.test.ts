import { afterEach, describe, expect, it, vi } from "vitest";

function samplePayload(nowSec: number) {
  return {
    type: "outages.alerts",
    error: null,
    data: [
      {
        datasource: "merit-nt",
        entity: { code: "IL", name: "Israel", type: "country", subnames: [], attrs: {} },
        time: nowSec - 900,
        level: "critical",
        condition: "< 0.25",
        value: 33,
        historyValue: 174,
        method: "median",
      },
      {
        datasource: "merit-nt",
        entity: { code: "IL", name: "Israel", type: "country", subnames: [], attrs: {} },
        time: nowSec - 300,
        level: "normal",
        condition: "normal",
        value: 45,
        historyValue: 174,
        method: "median",
      },
      // bgp 잡음 — 걸러져야 한다
      {
        datasource: "bgp",
        entity: { code: "UA", name: "Ukraine", type: "country", subnames: [], attrs: {} },
        time: nowSec - 600,
        level: "critical",
        condition: "< 0.25",
        value: 983,
        historyValue: 1000,
        method: "median",
      },
    ],
  };
}

describe("GET /api/layers/internet-outages", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("IODA 응답을 정규화해 ok·source·outages 로 돌려주고 CDN 캐시 헤더를 단다", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(samplePayload(nowSec)), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      receivedAt: string;
      source: string;
      count: number;
      outages: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, s-maxage=300, stale-while-revalidate=600");
    expect(body.ok).toBe(true);
    expect(body.source).toBe("IODA (Georgia Tech)");
    expect(Number.isFinite(Date.parse(body.receivedAt))).toBe(true);
    expect(body.count).toBe(1);
    expect(body.outages).toHaveLength(1);

    const il = body.outages[0]!;
    expect(il).toMatchObject({
      countryCode: "IL",
      countryName: "Israel",
      entityName: "Israel",
      level: "critical",
      datasource: "merit-nt",
      lat: 30.91,
      lng: 34.85,
      sourceUrl: "https://ioda.inetintel.cc.gatech.edu/country/IL",
      startedAt: new Date((nowSec - 900) * 1000).toISOString(),
      observedValue: 33,
      baselineValue: 174,
    });
    expect(typeof il.id).toBe("string");
    expect(typeof il.score).toBe("number");

    // 상류 요청은 키 없이 IODA 국가 단위 alert 를 24시간 창으로 부른다
    const calledUrl = new URL(String(fetchMock.mock.calls[0]![0]));
    expect(calledUrl.origin + calledUrl.pathname).toBe(
      "https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts",
    );
    expect(calledUrl.searchParams.get("entityType")).toBe("country");
    expect(Number(calledUrl.searchParams.get("until")) - Number(calledUrl.searchParams.get("from"))).toBe(
      86_400,
    );
    expect(calledUrl.toString()).not.toMatch(/key=|token=|apikey=/i);
  });

  it("5분 캐시 안에서는 상류를 다시 부르지 않는다", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(samplePayload(nowSec)), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const first = (await (await GET()).json()) as { ok: boolean; count: number };
    const second = (await (await GET()).json()) as { ok: boolean; count: number };

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(second.count).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("상류가 실패하면 ok:false·빈 배열·no-store 로 답하고 가짜 경보를 만들지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      source: string;
      count: number;
      outages: unknown[];
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body.ok).toBe(false);
    expect(body.source).toBe("IODA (Georgia Tech)");
    expect(body.count).toBe(0);
    expect(body.outages).toEqual([]);
  });

  it("상류가 5xx 를 주면 실패로 본다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("upstream error", { status: 503 })));

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as { ok: boolean; outages: unknown[] };

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body.ok).toBe(false);
    expect(body.outages).toEqual([]);
  });
});
