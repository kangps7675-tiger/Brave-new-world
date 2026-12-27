import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * GET /api/ops-weather — 작전 기상 창.
 *
 *  - 달은 천문 계산(외부 호출 없음), 기상은 Open-Meteo 무료 엔드포인트 2곳만 부른다.
 *  - 조회 실패에도 달 위상은 돌려주고 기상은 unknown·가중치 1.00, 응답은 엣지에 두지 않는다.
 *  - 좌표 오류는 400, 좌표는 소수 둘째 자리로 반올림해 묻고 원래 값은 requested 에 남긴다.
 */

type Call = { url: string; init?: RequestInit };

const FORECAST_OK = {
  latitude: 33.45,
  longitude: 126.5625,
  timezone: "GMT",
  current_units: {
    time: "iso8601",
    wind_speed_10m: "km/h",
    precipitation: "mm",
    cloud_cover: "%",
    visibility: "m",
  },
  current: {
    time: "2026-12-26T11:00",
    interval: 900,
    wind_speed_10m: 24.1,
    precipitation: 0.03,
    cloud_cover: 77,
    visibility: 11080.0,
  },
};

const MARINE_OK = {
  latitude: 33.541664,
  longitude: 126.375015,
  timezone: "GMT",
  current_units: { time: "iso8601", wave_height: "m" },
  current: { time: "2026-12-26T11:00", interval: 900, wave_height: 2.2 },
};

const CALM_FORECAST = {
  latitude: 33.45,
  longitude: 126.56,
  current: {
    time: "2026-12-09T00:45",
    wind_speed_10m: 5.2,
    precipitation: 0,
    cloud_cover: 4,
    visibility: 20000,
  },
};

const CALM_MARINE = {
  latitude: 33.5,
  longitude: 126.5,
  current: { time: "2026-12-09T00:45", wave_height: 0.4 },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function installFetch(handler: (url: string) => Promise<Response> | Response): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      return handler(url);
    }),
  );
  return calls;
}

function okHandler(url: string): Response {
  return url.includes("/v1/marine") ? jsonResponse(MARINE_OK) : jsonResponse(FORECAST_OK);
}

function get(query: string): Request {
  return new Request(`http://localhost/api/ops-weather${query}`);
}

type RouteBody = {
  ok: boolean;
  error?: string;
  generatedAt?: string;
  requested?: { lat: number; lng: number };
  lat?: number;
  lng?: number;
  evaluatedAt?: string;
  moon?: {
    illuminationPct: number;
    phaseName: string;
    phaseNameKo: string;
    lowLightAdvantage: boolean;
  };
  weather?: {
    status: string;
    windSpeedKmh: number | null;
    precipitationMm: number | null;
    cloudCoverPct: number | null;
    visibilityM: number | null;
    waveHeightM: number | null;
    missing: string[];
    error: string | null;
  };
  condition?: string;
  signalConfidenceModifier?: number;
  modifierFactors?: string[];
  interpretation?: string;
  source?: Record<string, unknown>;
  attribution?: string;
  notice?: string;
  limitations?: string[];
};

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv("OPEN_METEO_API_KEY", "");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/ops-weather 좌표 검사", () => {
  it("lat·lng 가 없으면 400 missing_coordinates 이고 상류를 부르지 않는다", async () => {
    const calls = installFetch(okHandler);
    const { GET } = await import("./route");
    const res = await GET(get(""));
    const body = (await res.json()) as RouteBody;
    expect(res.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error).toBe("missing_coordinates");
    expect(calls).toHaveLength(0);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("범위를 벗어나거나 숫자가 아니면 400 invalid_coordinates 다", async () => {
    const calls = installFetch(okHandler);
    const { GET } = await import("./route");
    for (const query of ["?lat=91&lng=0", "?lat=-91&lng=0", "?lat=0&lng=181", "?lat=abc&lng=0", "?lat=0&lng="]) {
      const res = await GET(get(query));
      const body = (await res.json()) as RouteBody;
      if (query === "?lat=0&lng=") {
        expect(body.error, query).toBe("missing_coordinates");
      } else {
        expect(body.error, query).toBe("invalid_coordinates");
      }
      expect(res.status, query).toBe(400);
      expect(body.ok, query).toBe(false);
    }
    expect(calls).toHaveLength(0);
  });

  it("경계값 lat=0·lng=0 도 유효한 좌표로 받는다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T11:09:00Z"));
    installFetch(okHandler);
    const { GET } = await import("./route");
    const res = await GET(get("?lat=0&lng=0"));
    const body = (await res.json()) as RouteBody;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.requested).toEqual({ lat: 0, lng: 0 });
  });
});

describe("GET /api/ops-weather 정상 응답", () => {
  it("2026-12-26 11:09 UTC · 제주 좌표 — 무료 Open-Meteo 2곳을 부르고 한계·0.85 를 돌려준다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T11:09:00Z"));
    const calls = installFetch(okHandler);
    const { GET } = await import("./route");

    const res = await GET(get("?lat=33.4567&lng=126.5678"));
    const body = (await res.json()) as RouteBody;

    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.generatedAt).toBe("2026-12-26T11:09:00.000Z");
    expect(body.evaluatedAt).toBe("2026-12-26T11:09:00.000Z");
    expect(body.requested).toEqual({ lat: 33.4567, lng: 126.5678 });
    expect(body.lat).toBe(33.46);
    expect(body.lng).toBe(126.57);

    expect(calls).toHaveLength(2);
    const forecastCall = calls.find((c) => c.url.includes("/v1/forecast"))!;
    const marineCall = calls.find((c) => c.url.includes("/v1/marine"))!;
    expect(new URL(forecastCall.url).host).toBe("api.open-meteo.com");
    expect(new URL(forecastCall.url).searchParams.get("latitude")).toBe("33.46");
    expect(new URL(forecastCall.url).searchParams.get("longitude")).toBe("126.57");
    expect(new URL(forecastCall.url).searchParams.get("timezone")).toBe("UTC");
    expect(new URL(marineCall.url).host).toBe("marine-api.open-meteo.com");
    for (const call of calls) {
      expect(call.init?.cache).toBe("no-store");
    }

    expect(body.moon?.phaseName).toBe("waning_gibbous");
    expect(body.moon?.illuminationPct).toBeCloseTo(91.5, 0);
    expect(body.moon?.lowLightAdvantage).toBe(false);
    expect(body.weather?.status).toBe("ok");
    expect(body.weather?.windSpeedKmh).toBe(24.1);
    expect(body.weather?.waveHeightM).toBe(2.2);
    expect(body.weather?.error).toBeNull();
    expect(body.condition).toBe("marginal");
    expect(body.signalConfidenceModifier).toBe(0.85);
    expect(body.interpretation).toContain("한계(marginal)");
    expect(body.modifierFactors?.join(" ")).toContain("파고 2.2 m");

    expect(body.source).toEqual({
      weather: "open-meteo",
      moon: "astronomical-calculation",
      paidApiCalls: 0,
      llmCalls: 0,
    });
    expect(body.attribution).toContain("Open-Meteo.com");
    expect(body.notice).toContain("확률 예측이 아니");
    expect(body.limitations?.length).toBeGreaterThan(0);

    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
    expect(res.headers.get("Cache-Control")).toContain("stale-while-revalidate=600");
  });

  it("신월·잔잔한 기상이면 favorable·1.15 를 돌려준다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T00:51:00Z"));
    installFetch((url) =>
      url.includes("/v1/marine") ? jsonResponse(CALM_MARINE) : jsonResponse(CALM_FORECAST),
    );
    const { GET } = await import("./route");
    const res = await GET(get("?lat=33.45&lng=126.56"));
    const body = (await res.json()) as RouteBody;
    expect(res.status).toBe(200);
    expect(body.moon?.phaseName).toBe("new_moon");
    expect(body.moon?.lowLightAdvantage).toBe(true);
    expect(body.condition).toBe("favorable");
    expect(body.signalConfidenceModifier).toBe(1.15);
    expect(body.weather?.missing).toEqual([]);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
  });

  it("해상만 실패하면 파고만 빠지고 판정·캐시는 그대로다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T11:09:00Z"));
    installFetch((url) => {
      if (url.includes("/v1/marine")) return jsonResponse({ error: true }, 500);
      return jsonResponse(FORECAST_OK);
    });
    const { GET } = await import("./route");
    const res = await GET(get("?lat=33.45&lng=126.55"));
    const body = (await res.json()) as RouteBody;
    expect(res.status).toBe(200);
    expect(body.weather?.waveHeightM).toBeNull();
    expect(body.weather?.missing).toEqual(["wave"]);
    expect(body.weather?.error).toBe("marine: HTTP 500");
    // 풍속 24.1(양호)·강수 0.03(양호)·시정 11080(양호), 파고 없음 → favorable, 밝은 달 -0.10
    expect(body.condition).toBe("favorable");
    expect(body.signalConfidenceModifier).toBe(1);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
  });
});

describe("GET /api/ops-weather 상류 장애", () => {
  it("두 곳 모두 실패해도 200 으로 달 위상만 정직하게 돌려주고 엣지에 두지 않는다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T11:09:00Z"));
    installFetch(() => jsonResponse({ error: true }, 503));
    const { GET } = await import("./route");
    const res = await GET(get("?lat=33.45&lng=126.55"));
    const body = (await res.json()) as RouteBody;

    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.condition).toBe("unknown");
    expect(body.signalConfidenceModifier).toBe(1);
    expect(body.weather?.status).toBe("unavailable");
    expect(body.weather?.error).toBe("forecast: HTTP 503; marine: HTTP 503");
    expect(body.moon?.phaseName).toBe("waning_gibbous");
    expect(body.moon?.illuminationPct).toBeCloseTo(91.5, 0);
    expect(body.interpretation).toContain("판정하지 않았다(unknown)");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("상류가 문자열·null 값을 보내도 0 이나 NaN 으로 만들지 않고 빠진 값으로 다룬다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T00:51:00Z"));
    installFetch((url) =>
      url.includes("/v1/marine")
        ? jsonResponse({ current: { time: "2026-12-09T00:45", wave_height: "n/a" } })
        : jsonResponse({
            latitude: 33.45,
            longitude: 126.56,
            current: {
              time: "2026-12-09T00:45",
              wind_speed_10m: null,
              precipitation: "x",
              cloud_cover: null,
              visibility: 20000,
            },
          }),
    );
    const { GET } = await import("./route");
    const res = await GET(get("?lat=33.45&lng=126.56"));
    const body = (await res.json()) as RouteBody;
    expect(res.status).toBe(200);
    expect(body.weather?.status).toBe("partial");
    expect(body.weather?.windSpeedKmh).toBeNull();
    expect(body.weather?.precipitationMm).toBeNull();
    expect(body.weather?.visibilityM).toBe(20000);
    expect(body.weather?.waveHeightM).toBeNull();
    expect(body.weather?.missing).toEqual(["wind", "precipitation", "wave"]);
    // 핵심 지표가 비어 양호로 단정하지 않는다
    expect(body.condition).toBe("marginal");
  });
});

describe("GET /api/ops-weather Open-Meteo 상업 라이선스 경로", () => {
  it("OPEN_METEO_API_KEY 가 있으면 고객 호스트로 apikey 와 함께 보내고 응답에 키를 싣지 않는다", async () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "route-test-key");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T11:09:00Z"));
    const calls = installFetch(okHandler);
    const { GET } = await import("./route");
    const res = await GET(get("?lat=33.45&lng=126.55"));
    const raw = await res.text();
    const body = JSON.parse(raw) as RouteBody;

    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      const url = new URL(call.url);
      expect(url.host).toBe("customer-api.open-meteo.com");
      expect(url.searchParams.get("apikey")).toBe("route-test-key");
    }
    expect(raw).not.toContain("route-test-key");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
  });
});
