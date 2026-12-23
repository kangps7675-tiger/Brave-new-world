import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agsiApiUrl } from "@/lib/euGasStorage";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/eu-gas-storage — 공개 캐시 헤더, 30분 메모리 캐시, 키 없음 거부, 전체 실패.
 */

const EU_BODY = {
  data: [
    {
      name: "EU",
      gasDayStart: "2026-12-17",
      gasInStorage: "635.8937",
      injection: "572.08",
      withdrawal: "4891.3",
      netWithdrawal: "4319.2",
      workingGasVolume: "1132.3616",
      status: "E",
      full: "56.16",
    },
    { name: "EU", gasDayStart: "2026-12-16", full: "56.49", netWithdrawal: "3553.3", status: "E" },
  ],
};

const COUNTRY_BODY = {
  data: [
    { name: "Country", gasDayStart: "2026-12-17", full: "44.62", netWithdrawal: "475.4", status: "E" },
    { name: "Country", gasDayStart: "2026-12-16", full: "44.81", netWithdrawal: "114.1", status: "C" },
  ],
};

const ACCESS_DENIED = {
  last_page: 0,
  total: 0,
  dataset: "storage ERROR",
  error: "access denied",
  message: "Invalid or missing API key",
  data: [],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(overrides: { eu?: () => Response; country?: () => Response } = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === agsiApiUrl({ type: "eu" })) return overrides.eu ? overrides.eu() : json(EU_BODY);
    if (url.startsWith("https://agsi.gie.eu/api?country=")) {
      return overrides.country ? overrides.country() : json(COUNTRY_BODY);
    }
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const REQUEST = new Request("https://crosscheckglobe.com/api/eu-gas-storage", {
  headers: { "x-forwarded-for": "198.51.100.21" },
});

describe("GET /api/eu-gas-storage", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("GIE_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("EU 전체와 주요국이 답하면 값과 공개 캐시 헤더를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=1800, stale-while-revalidate=3600");
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.available).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.eu.fillPct).toBe(56.16);
    expect(body.eu.fillChangePctPt).toBe(-0.33);
    expect(body.countries).toHaveLength(4);
    expect(body.needsKey).toBeUndefined();
  });

  it("30분 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fn = stubFetch();
    const { GET } = await import("./route");
    await GET(REQUEST);
    expect(fn).toHaveBeenCalledTimes(5);
    const second = await GET(REQUEST);
    expect(fn).toHaveBeenCalledTimes(5);
    const body = await second.json();
    expect(body.cached).toBe(true);
  });

  it("키 없이 거절당하면 available:false·needsKey를 주고 CDN에 붙이지 않는다", async () => {
    stubFetch({ eu: () => json(ACCESS_DENIED), country: () => json(ACCESS_DENIED) });
    const { GET } = await import("./route");
    const res = await GET(new Request("https://crosscheckglobe.com/api/eu-gas-storage"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.available).toBe(false);
    expect(body.needsKey).toBe("GIE_API_KEY");
    expect(body.eu.fillPct).toBeNull();
  });

  it("상류가 500이어도 예외 대신 빈 응답과 no-store를 준다", async () => {
    stubFetch({
      eu: () => new Response("err", { status: 500 }),
      country: () => new Response("err", { status: 500 }),
    });
    const { GET } = await import("./route");
    const res = await GET(new Request("https://crosscheckglobe.com/api/eu-gas-storage"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.available).toBe(false);
    expect(body.error).toBeTruthy();
    expect(body.eu.ok).toBe(false);
  });
});
