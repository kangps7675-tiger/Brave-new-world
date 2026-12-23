import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SPACE_WEATHER_SOURCE_URL } from "@/lib/spaceWeather";

/**
 * GET /api/space-weather — NOAA 행성 K 지수(3시간) 공개 캐시, 15분 메모리 캐시,
 * 상류 실패 시 수치 없이 `{ available: false, reason }` + no-store.
 */

const KP_FEED = [
  { time_tag: "2026-12-23T09:00:00", Kp: 3.33, a_running: 18, station_count: 8 },
  { time_tag: "2026-12-23T12:00:00", Kp: 5.67, a_running: 61, station_count: 8 },
];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stubFetch(responder: () => Response = () => json(KP_FEED)) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(String(input)).toBe(SPACE_WEATHER_SOURCE_URL);
    expect(init?.signal).toBeTruthy();
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers.Accept).toBe("application/json");
    expect(headers["User-Agent"]).toContain("CrossCheckGlobe");
    return responder();
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("GET /api/space-weather", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("실측 꼴 응답에서 최신 Kp·G 등급을 돌려주고 공개 캐시 헤더를 붙인다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "public, s-maxage=600, stale-while-revalidate=1200",
    );
    const body = await res.json();
    expect(body.available).toBe(true);
    expect(body.kp).toBe(5.67);
    expect(body.gScale).toBe(1);
    expect(body.gLabel).toBe("G1");
    expect(body.observedAt).toBe("2026-12-23T12:00:00Z");
    expect(body.attribution).toContain("NOAA SWPC");
    expect(body.cached).toBe(false);
  });

  it("15분 안의 두 번째 요청은 메모리 캐시로 답하고 상류를 다시 치지 않는다", async () => {
    const fn = stubFetch();
    const { GET } = await import("./route");
    await GET();
    expect(fn).toHaveBeenCalledTimes(1);
    const second = await GET();
    expect(fn).toHaveBeenCalledTimes(1);
    const body = await second.json();
    expect(body.cached).toBe(true);
    expect(body.kp).toBe(5.67);
  });

  it("상류가 500이면 가짜 수치 없이 available:false·reason 을 주고 캐시하지 않는다", async () => {
    stubFetch(() => new Response("upstream error", { status: 500 }));
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(502);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = await res.json();
    expect(body.available).toBe(false);
    expect(body.reason).toContain("500");
    expect(body.kp).toBeUndefined();
    expect(body.gScale).toBeUndefined();
  });

  it("빈 응답이면 수치를 지어내지 않고 available:false 를 준다", async () => {
    stubFetch(() => json([]));
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.available).toBe(false);
    expect(body.reason).toContain("no usable rows");
  });
});
