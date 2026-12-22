import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRateLimit", () => ({
  enforceIpRateLimit: () => null,
  RATE_PRESETS: { reefwatch: {} },
}));
vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));
vi.mock("@/lib/apiStubMode", () => ({ isApiStubMode: () => false }));
vi.mock("@/lib/auth/clientIdentity", () => ({
  publicErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

describe("ReefWatch upstream failures", () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns static features and explicit source failure without a 502 on a cold cache", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network unavailable")));
    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost/api/reefwatch"));
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(payload.features.length).toBeGreaterThan(0);
    expect(payload.traffic).toEqual([]);
    expect(payload.sourceHealth.opensky.status).toBe("error");
    expect(payload.errors.length).toBeGreaterThan(0);
  });

  it("캐시가 묵으면 상류를 기다리지 않고 바로 stale 로 답하고 갱신은 뒤에서 이어 간다", async () => {
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    let releaseSecond!: (res: Response) => void;
    const secondPending = new Promise<Response>((resolve) => {
      releaseSecond = resolve;
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ states: [], time: now / 1000 })))
      .mockReturnValueOnce(secondPending);
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const first = await (await GET(new Request("http://localhost/api/reefwatch"))).json();
    clock.mockReturnValue(now + 91_000);
    // 두 번째 상류 응답은 아직 오지 않았는데도 GET 은 기다리지 않고 바로 돌아온다
    const response = await GET(new Request("http://localhost/api/reefwatch"));
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("X-ReefWatch-Cache")).toBe("stale");
    expect(payload.features).toEqual(first.features);
    expect(payload.traffic).toEqual(first.traffic);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // 뒤에서 끝난 갱신이 캐시를 새 값으로 바꾼다
    releaseSecond(new Response(JSON.stringify({ states: [], time: (now + 91_000) / 1000 })));
    await new Promise((resolve) => setTimeout(resolve, 0));
    clock.mockReturnValue(now + 95_000);
    const hit = await GET(new Request("http://localhost/api/reefwatch"));
    expect(hit.headers.get("X-ReefWatch-Cache")).toBe("hit");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("콜드 캐시에 동시에 들어온 요청은 상류 호출 하나를 나눠 쓴다", async () => {
    let release!: (res: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(pending);
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const first = GET(new Request("http://localhost/api/reefwatch"));
    const second = GET(new Request("http://localhost/api/reefwatch"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release(new Response(JSON.stringify({ states: [], time: Date.now() / 1000 })));
    const [res1, res2] = await Promise.all([first, second]);
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res1.headers.get("X-ReefWatch-Cache")).toBe("miss");
    expect(res2.headers.get("X-ReefWatch-Cache")).toBe("miss");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("상류가 COLD_WAIT_MS 안에 답하지 않으면 정적 features 로 먼저 warming 응답을 준다", async () => {
    vi.useFakeTimers();
    let release!: (res: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(pending);
    vi.stubGlobal("fetch", fetchMock);
    try {
      const { GET } = await import("./route");
      const { REEFWATCH_COLD_WAIT_MS } = await import("@/lib/reefWatch");
      const responsePromise = GET(new Request("http://localhost/api/reefwatch"));
      await vi.advanceTimersByTimeAsync(REEFWATCH_COLD_WAIT_MS + 10);
      const response = await responsePromise;
      const payload = await response.json();
      expect(response.status).toBe(200);
      expect(response.headers.get("X-ReefWatch-Cache")).toBe("warming");
      expect(payload.features.length).toBeGreaterThan(0);
      expect(payload.traffic).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      // 백그라운드 갱신을 끝내 두어 타이머를 정리한다
      release(new Response(JSON.stringify({ states: [], time: Date.now() / 1000 })));
      await vi.advanceTimersByTimeAsync(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("OpenSky 일일 상한에 닿으면 OpenSky 를 부르지 않고 capped 로 답한다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const guard = await import("@/lib/paidApiGuard");
    guard.__resetPaidApiGuardForTests();
    guard.__setPaidApiStoreForTests({
      async reserve({ cap }) {
        return { allowed: false, calls: cap, cappedAt: new Date().toISOString() };
      },
      async readDay() {
        return [];
      },
    });
    try {
      const { GET } = await import("./route");
      const response = await GET(new Request("http://localhost/api/reefwatch"));
      const payload = await response.json();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(response.status).toBe(200);
      expect(response.headers.get("X-ReefWatch-Cache")).toBe("capped");
      expect(payload.sourceHealth.opensky.message).toBe("OpenSky daily cap reached");
      expect(payload.features.length).toBeGreaterThan(0);
    } finally {
      guard.__resetPaidApiGuardForTests();
    }
  });
});
