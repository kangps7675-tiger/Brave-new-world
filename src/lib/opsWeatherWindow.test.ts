import { describe, expect, it, vi } from "vitest";
import {
  OPEN_METEO_ATTRIBUTION,
  OPS_WEATHER_THRESHOLDS,
  computeMoonIllumination,
  evaluateOpsWeatherWindow,
  fetchOpenMeteoWeather,
  moonSunElongationDeg,
  normalizeOpenMeteoTime,
  opsWeatherLimitations,
  type FetchLike,
  type WeatherObservation,
} from "./opsWeatherWindow";

function weather(overrides: Partial<WeatherObservation> = {}): WeatherObservation {
  return {
    source: "open-meteo",
    observedAt: "2026-12-26T11:00:00.000Z",
    windSpeedKmh: 12,
    precipitationMm: 0,
    cloudCoverPct: 10,
    visibilityM: 15000,
    waveHeightM: 0.6,
    waveObservedAt: "2026-12-26T11:00:00.000Z",
    gridLat: 33.46,
    gridLng: 126.57,
    waveGridLat: 33.54,
    waveGridLng: 126.38,
    ...overrides,
  };
}

const NEW_MOON_AT = "2026-12-09T00:51:00Z";
const FULL_MOON_AT = "2026-12-24T01:28:00Z";
const FIRST_QUARTER_AT = "2026-01-26T04:47:00Z";

describe("computeMoonIllumination — 2026 신월·보름 검증", () => {
  it("2026년 신월 시각의 조명은 0% 근처이고 위상은 new_moon 이다", () => {
    const newMoons = [
      "2026-01-18T19:51:00Z",
      "2026-02-17T12:01:00Z",
      "2026-03-19T01:23:00Z",
      "2026-06-15T02:54:00Z",
      "2026-09-11T03:26:00Z",
      "2026-12-09T00:51:00Z",
    ];
    for (const at of newMoons) {
      const moon = computeMoonIllumination(at);
      expect(moon.illuminationPct, at).toBeLessThan(0.5);
      expect(moon.phaseName, at).toBe("new_moon");
      expect(moon.phaseNameKo, at).toBe("신월");
      expect(moon.lowLightAdvantage, at).toBe(true);
    }
  });

  it("2026년 보름 시각의 조명은 100% 근처이고 위상은 full_moon 이다", () => {
    const fullMoons = [
      "2026-01-03T10:02:00Z",
      "2026-03-03T11:37:00Z",
      "2026-04-02T02:11:00Z",
      "2026-06-29T23:56:00Z",
      "2026-09-26T16:49:00Z",
      "2026-12-24T01:28:00Z",
    ];
    for (const at of fullMoons) {
      const moon = computeMoonIllumination(at);
      expect(moon.illuminationPct, at).toBeGreaterThan(99.5);
      expect(moon.phaseName, at).toBe("full_moon");
      expect(moon.phaseNameKo, at).toBe("만월");
      expect(moon.lowLightAdvantage, at).toBe(false);
    }
  });

  it("2026년 상현·하현 시각은 조명 50% 와 방향이 맞다", () => {
    const fq = computeMoonIllumination(FIRST_QUARTER_AT);
    expect(fq.phaseName).toBe("first_quarter");
    expect(fq.phaseNameKo).toBe("상현달");
    expect(fq.illuminationPct).toBeCloseTo(50, 0);
    expect(fq.phaseAngleDeg).toBeCloseTo(90, 0);
    expect(fq.isWaxing).toBe(true);
    expect(fq.phaseAgeDays).toBeCloseTo(7.38, 1);
    expect(fq.lowLightAdvantage).toBe(false);

    const lq = computeMoonIllumination("2026-07-07T19:28:00Z");
    expect(lq.phaseName).toBe("last_quarter");
    expect(lq.phaseNameKo).toBe("하현달");
    expect(lq.illuminationPct).toBeCloseTo(50, 0);
    expect(lq.phaseAngleDeg).toBeCloseTo(270, 0);
    expect(lq.isWaxing).toBe(false);
  });

  it("2026-12-26 11:09 UTC 는 기우는 달 약 91.5% 다(외부 조회 값 91.5%, Waning Gibbous 와 대조)", () => {
    const moon = computeMoonIllumination("2026-12-26T11:09:00Z");
    expect(moon.phaseName).toBe("waning_gibbous");
    expect(moon.illuminationPct).toBeCloseTo(91.5, 0);
    expect(moon.phaseNameKo).toBe("기우는 달");
    expect(moon.lowLightAdvantage).toBe(false);
  });

  it("여덟 위상 이름이 한 삭망월에 모두 나온다", () => {
    const dates: Array<[string, string]> = [
      ["2026-12-09T00:51:00Z", "new_moon"],
      ["2026-01-20T19:51:00Z", "waxing_crescent"],
      ["2026-01-26T04:47:00Z", "first_quarter"],
      ["2026-01-29T12:00:00Z", "waxing_gibbous"],
      ["2026-02-02T00:00:00Z", "full_moon"],
      ["2026-02-05T00:00:00Z", "waning_gibbous"],
      ["2026-03-10T12:00:00Z", "last_quarter"],
      ["2026-04-15T12:00:00Z", "waning_crescent"],
    ];
    const names = dates.map(([at]) => computeMoonIllumination(at).phaseName);
    expect(names).toEqual(dates.map(([, phase]) => phase));
  });

  it("lowLightAdvantage 기준(기본 15%)을 옵션으로 바꿀 수 있다", () => {
    // 2026-01-22T19:51Z 조명 약 16.2%
    const base = computeMoonIllumination("2026-01-22T19:51:00Z");
    expect(base.illuminationPct).toBeCloseTo(16.2, 1);
    expect(base.lowLightAdvantage).toBe(false);
    const wide = computeMoonIllumination("2026-01-22T19:51:00Z", { lowLightMaxPct: 20 });
    expect(wide.lowLightAdvantage).toBe(true);
    expect(wide.lowLightMaxPct).toBe(20);
  });

  it("Date·epoch ms·문자열 입력이 같은 결과를 낸다", () => {
    const iso = "2026-12-26T11:09:00Z";
    const ms = Date.parse(iso);
    expect(computeMoonIllumination(new Date(ms))).toEqual(computeMoonIllumination(iso));
    expect(computeMoonIllumination(ms)).toEqual(computeMoonIllumination(iso));
    expect(computeMoonIllumination(iso).at).toBe("2026-12-26T11:09:00.000Z");
  });

  it("황경차는 항상 0~360 범위다", () => {
    for (let i = 0; i < 40; i += 1) {
      const deg = moonSunElongationDeg(Date.UTC(2026, 0, 1) + i * 9.7 * 86_400_000);
      expect(deg).toBeGreaterThanOrEqual(0);
      expect(deg).toBeLessThan(360);
    }
  });

  it("시각이 틀리면 RangeError 를 던진다", () => {
    expect(() => computeMoonIllumination("not-a-date")).toThrow(RangeError);
    expect(() => computeMoonIllumination(new Date(Number.NaN))).toThrow(RangeError);
    expect(() => evaluateOpsWeatherWindow({ lat: 0, lng: 0, at: "nope" })).toThrow(RangeError);
  });
});

describe("evaluateOpsWeatherWindow — 기상 창과 신뢰도 가중치", () => {
  it("신월·맑음·잔잔함 → favorable, 가중치 1.15", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: NEW_MOON_AT,
      weather: weather(),
    });
    expect(out.condition).toBe("favorable");
    expect(out.weather.status).toBe("ok");
    expect(out.weather.missing).toEqual([]);
    expect(out.grades).toEqual({ wind: 0, precipitation: 0, visibility: 0, wave: 0 });
    expect(out.signalConfidenceModifier).toBe(1.15);
    expect(out.moon.lowLightAdvantage).toBe(true);
    expect(out.interpretation).toContain("양호(favorable)");
    expect(out.interpretation).toContain("1.15");
    const factors = out.modifierFactors.join(" | ");
    expect(factors).toContain("저조도 이점");
    expect(factors).toContain("+0.10");
    expect(factors).toContain("+0.05");
    expect(out.attribution).toBe(OPEN_METEO_ATTRIBUTION);
    expect(out.weather.source).toBe("open-meteo");
    expect(out.lat).toBe(33.45);
    expect(out.lng).toBe(126.55);
    expect(out.evaluatedAt).toBe("2026-12-09T00:51:00.000Z");
  });

  it("만월·악천후 → degraded, 가중치 0.65", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: FULL_MOON_AT,
      weather: weather({
        windSpeedKmh: 58,
        precipitationMm: 6.5,
        visibilityM: 1200,
        waveHeightM: 3.4,
      }),
    });
    expect(out.condition).toBe("degraded");
    expect(out.grades).toEqual({ wind: 2, precipitation: 2, visibility: 2, wave: 2 });
    expect(out.moon.illuminationPct).toBeGreaterThanOrEqual(99.5);
    expect(out.signalConfidenceModifier).toBe(0.65);
    expect(out.interpretation).toContain("악화(degraded)");
    expect(out.interpretation).toContain("0.65");
    const factors = out.modifierFactors.join(" | ");
    expect(factors).toContain("밝은 달");
    expect(factors).toContain("-0.25");
    expect(factors).toContain("-0.10");
  });

  it("상현(50%)·한계 기상 → marginal, 달 가중치 없이 0.95", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: FIRST_QUARTER_AT,
      weather: weather({
        windSpeedKmh: 30,
        precipitationMm: 0.5,
        visibilityM: 5000,
        waveHeightM: 1.8,
      }),
    });
    expect(out.condition).toBe("marginal");
    expect(out.grades).toEqual({ wind: 1, precipitation: 1, visibility: 1, wave: 1 });
    expect(out.moon.illuminationPct).toBeCloseTo(50, 0);
    expect(out.signalConfidenceModifier).toBe(0.95);
    expect(out.modifierFactors.join(" ")).toContain("달 가중치 없음");
  });

  it("양호 기상이라도 밝은 달이면 가중치 1.00", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: FULL_MOON_AT,
      weather: weather(),
    });
    expect(out.condition).toBe("favorable");
    expect(out.signalConfidenceModifier).toBe(1);
  });

  it("지표 하나만 악화여도 degraded 로 내려간다(신월 + 저시정 → 0.80)", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: NEW_MOON_AT,
      weather: weather({ visibilityM: 1500 }),
    });
    expect(out.condition).toBe("degraded");
    expect(out.grades.visibility).toBe(2);
    expect(out.grades.wind).toBe(0);
    expect(out.signalConfidenceModifier).toBe(0.8);
  });

  it("파고가 없어도(내륙·해상 자료 없음) 풍속·강수·시정이 모두 양호하면 favorable 이다", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 37.56,
      lng: 126.97,
      at: NEW_MOON_AT,
      weather: weather({ waveHeightM: null, waveObservedAt: null }),
    });
    expect(out.weather.status).toBe("ok");
    expect(out.weather.missing).toEqual(["wave"]);
    expect(out.grades.wave).toBeNull();
    expect(out.condition).toBe("favorable");
    expect(out.signalConfidenceModifier).toBe(1.15);
    expect(out.modifierFactors.join(" ")).toContain("파고 값 없음");
  });

  it("핵심 지표가 비면 partial 이고 양호로 단정하지 않는다", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: FIRST_QUARTER_AT,
      weather: weather({ precipitationMm: null, visibilityM: null }),
    });
    expect(out.weather.status).toBe("partial");
    expect(out.weather.missing).toEqual(["precipitation", "visibility"]);
    expect(out.grades.wind).toBe(0);
    expect(out.grades.wave).toBe(0);
    expect(out.condition).toBe("marginal");
    expect(out.signalConfidenceModifier).toBe(0.95);
    expect(out.modifierFactors.join(" ")).toContain("핵심 지표");
  });

  it("기상 자료가 없으면 달만 계산하고 unknown·가중치 1.00 이다", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: "2026-12-26T11:09:00Z",
      weather: null,
      weatherError: "forecast: HTTP 503",
    });
    expect(out.condition).toBe("unknown");
    expect(out.weather.status).toBe("unavailable");
    expect(out.weather.source).toBeNull();
    expect(out.weather.error).toBe("forecast: HTTP 503");
    expect(out.weather.missing).toEqual(["wind", "precipitation", "visibility", "wave"]);
    expect(out.signalConfidenceModifier).toBe(1);
    expect(out.moon.phaseName).toBe("waning_gibbous");
    expect(out.moon.illuminationPct).toBeCloseTo(91.5, 0);
    expect(out.grades).toEqual({
      wind: null,
      precipitation: null,
      visibility: null,
      wave: null,
    });
    expect(out.interpretation).toContain("판정하지 않았다(unknown)");
    expect(out.interpretation).toContain("1.00");
    expect(out.modifierFactors.join(" ")).toContain("기상 자료 없음");
  });

  it("기상 객체가 있어도 값이 전부 null 이면 unknown 이다", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: NEW_MOON_AT,
      weather: weather({
        windSpeedKmh: null,
        precipitationMm: null,
        visibilityM: null,
        waveHeightM: null,
        cloudCoverPct: null,
      }),
    });
    expect(out.condition).toBe("unknown");
    expect(out.weather.status).toBe("unavailable");
    expect(out.signalConfidenceModifier).toBe(1);
  });

  it("음수·NaN 값은 없는 값으로 다룬다", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: NEW_MOON_AT,
      weather: weather({
        windSpeedKmh: -5,
        precipitationMm: Number.NaN,
        visibilityM: -1,
        waveHeightM: Number.POSITIVE_INFINITY,
      }),
    });
    expect(out.condition).toBe("unknown");
    expect(out.weather.status).toBe("unavailable");
    expect(out.weather.windSpeedKmh).toBeNull();
  });

  it("구름량은 판정과 가중치를 바꾸지 않는다", () => {
    const clear = evaluateOpsWeatherWindow({
      lat: 0,
      lng: 0,
      at: NEW_MOON_AT,
      weather: weather({ cloudCoverPct: 0 }),
    });
    const overcast = evaluateOpsWeatherWindow({
      lat: 0,
      lng: 0,
      at: NEW_MOON_AT,
      weather: weather({ cloudCoverPct: 100 }),
    });
    expect(overcast.condition).toBe(clear.condition);
    expect(overcast.signalConfidenceModifier).toBe(clear.signalConfidenceModifier);
    expect(overcast.grades).toEqual(clear.grades);
    expect(overcast.modifierFactors.join(" ")).toContain("구름량 100%");
  });

  it("문턱값을 넘기면 판정이 따라 바뀐다", () => {
    const out = evaluateOpsWeatherWindow({
      lat: 0,
      lng: 0,
      at: FIRST_QUARTER_AT,
      weather: weather({ windSpeedKmh: 15, precipitationMm: 0, visibilityM: 15000, waveHeightM: null }),
      thresholds: { windGoodKmh: 10 },
    });
    expect(out.grades.wind).toBe(1);
    expect(out.condition).toBe("marginal");
    expect(out.signalConfidenceModifier).toBe(0.95);
  });

  it("가중치는 0.60~1.20 밖으로 나가지 않는다", () => {
    const high = evaluateOpsWeatherWindow({
      lat: 0,
      lng: 0,
      at: NEW_MOON_AT,
      weather: weather(),
      thresholds: { weatherFavorableDelta: 5, moonLowLightDelta: 5 },
    });
    expect(high.signalConfidenceModifier).toBe(1.2);
    const low = evaluateOpsWeatherWindow({
      lat: 0,
      lng: 0,
      at: FULL_MOON_AT,
      weather: weather({ windSpeedKmh: 80, precipitationMm: 10, visibilityM: 500, waveHeightM: 6 }),
      thresholds: { weatherDegradedDelta: -5, moonBrightDelta: -5 },
    });
    expect(low.signalConfidenceModifier).toBe(0.6);
  });

  it("한계 문구에 Open-Meteo 약관·시작값·달 고도 미계산을 밝힌다", () => {
    const out = evaluateOpsWeatherWindow({ lat: 0, lng: 0, at: NEW_MOON_AT, weather: weather() });
    const text = out.limitations.join("\n");
    expect(text).toContain("확률 예측이 아니라");
    expect(text).toContain("비상업");
    expect(text).toContain("유료 라이선스");
    expect(text).toContain("월출·월몰");
    expect(text).toContain("시작값");
    expect(text).toContain(`풍속 ${OPS_WEATHER_THRESHOLDS.windGoodKmh}/${OPS_WEATHER_THRESHOLDS.windBadKmh}`);
    expect(opsWeatherLimitations().length).toBe(out.limitations.length);
    expect(text).toContain("OPEN_METEO_API_KEY");
  });
});

// ---------------------------------------------------------------------------
// Open-Meteo 조회 (fetch 주입)
// ---------------------------------------------------------------------------

const LIVE_FORECAST_FIXTURE = {
  latitude: 33.45,
  longitude: 126.5625,
  utc_offset_seconds: 0,
  timezone: "GMT",
  current_units: {
    time: "iso8601",
    interval: "seconds",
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

const LIVE_MARINE_FIXTURE = {
  latitude: 33.541664,
  longitude: 126.375015,
  utc_offset_seconds: 0,
  timezone: "GMT",
  current_units: { time: "iso8601", wave_height: "m" },
  current: {
    time: "2026-12-26T11:00",
    interval: 900,
    wave_height: 2.2,
  },
};

type Call = { url: string; init?: RequestInit };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetch(handler: (url: string) => Promise<Response> | Response): {
  fetchImpl: FetchLike;
  calls: Call[];
} {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return handler(url);
  };
  return { fetchImpl, calls };
}

const okHandler = (url: string): Response =>
  url.includes("/v1/marine") ? jsonResponse(LIVE_MARINE_FIXTURE) : jsonResponse(LIVE_FORECAST_FIXTURE);

describe("fetchOpenMeteoWeather — 무료 엔드포인트 2곳", () => {
  it("예보·해상 두 곳을 부르고 값을 그대로 옮긴다(2026-12-26 실조회 응답 모양)", async () => {
    const { fetchImpl, calls } = mockFetch(okHandler);
    const result = await fetchOpenMeteoWeather(33.45, 126.55, { fetchImpl, apiKey: "" });
    expect(result.errors).toEqual([]);
    expect(calls).toHaveLength(2);

    const forecastCall = calls.find((c) => c.url.includes("/v1/forecast"))!;
    const marineCall = calls.find((c) => c.url.includes("/v1/marine"))!;
    expect(forecastCall.url).toBe(
      "https://api.open-meteo.com/v1/forecast?latitude=33.45&longitude=126.55&current=wind_speed_10m,precipitation,cloud_cover,visibility&timezone=UTC",
    );
    expect(marineCall.url).toBe(
      "https://marine-api.open-meteo.com/v1/marine?latitude=33.45&longitude=126.55&current=wave_height&timezone=UTC",
    );
    for (const call of calls) {
      expect(call.init?.cache).toBe("no-store");
      expect(call.init?.signal).toBeInstanceOf(AbortSignal);
    }

    expect(result.weather).toEqual({
      source: "open-meteo",
      observedAt: "2026-12-26T11:00:00.000Z",
      windSpeedKmh: 24.1,
      precipitationMm: 0.03,
      cloudCoverPct: 77,
      visibilityM: 11080,
      waveHeightM: 2.2,
      waveObservedAt: "2026-12-26T11:00:00.000Z",
      gridLat: 33.45,
      gridLng: 126.5625,
      waveGridLat: 33.541664,
      waveGridLng: 126.375015,
    });
  });

  it("실조회 값 그대로 판정하면 한계 기상·기우는 달 91.5% → 가중치 0.85 다", async () => {
    const { fetchImpl } = mockFetch(okHandler);
    const fetched = await fetchOpenMeteoWeather(33.45, 126.55, { fetchImpl, apiKey: "" });
    const out = evaluateOpsWeatherWindow({
      lat: 33.45,
      lng: 126.55,
      at: "2026-12-26T11:09:00Z",
      weather: fetched.weather,
    });
    expect(out.moon.illuminationPct).toBeCloseTo(91.5, 0);
    // 풍속 24.1(양호)·강수 0.03(양호)·시정 11080(양호)·파고 2.2(한계) → marginal, 밝은 달
    expect(out.condition).toBe("marginal");
    expect(out.grades).toEqual({ wind: 0, precipitation: 0, visibility: 0, wave: 1 });
    expect(out.signalConfidenceModifier).toBe(0.85);
  });

  it("예보 호스트가 503 이면 weather 는 null, 오류에 forecast 가 남는다", async () => {
    const { fetchImpl } = mockFetch((url) =>
      url.includes("/v1/forecast") ? jsonResponse({ error: true }, 503) : jsonResponse(LIVE_MARINE_FIXTURE),
    );
    const result = await fetchOpenMeteoWeather(33.45, 126.55, { fetchImpl, apiKey: "" });
    expect(result.weather).toBeNull();
    expect(result.errors).toEqual(["forecast: HTTP 503"]);
  });

  it("예보가 성공하고 해상만 실패하면 파고만 빠지고 weather 는 산다", async () => {
    const { fetchImpl } = mockFetch((url) => {
      if (url.includes("/v1/marine")) throw new Error("boom");
      return jsonResponse(LIVE_FORECAST_FIXTURE);
    });
    const result = await fetchOpenMeteoWeather(33.45, 126.55, { fetchImpl, apiKey: "" });
    expect(result.errors).toEqual(["marine: boom"]);
    expect(result.weather?.windSpeedKmh).toBe(24.1);
    expect(result.weather?.waveHeightM).toBeNull();
    expect(result.weather?.waveObservedAt).toBeNull();
    expect(result.weather?.waveGridLat).toBeNull();
  });

  it("해상 응답이 내륙이라 current 가 null 이어도 오류로 세지 않고 파고만 null 로 둔다", async () => {
    const { fetchImpl } = mockFetch((url) =>
      url.includes("/v1/marine")
        ? jsonResponse({ latitude: 37.5, longitude: 127.0, current: { time: "2026-12-26T11:00", wave_height: null } })
        : jsonResponse(LIVE_FORECAST_FIXTURE),
    );
    const result = await fetchOpenMeteoWeather(37.56, 126.97, { fetchImpl, apiKey: "" });
    expect(result.errors).toEqual([]);
    expect(result.weather?.waveHeightM).toBeNull();
  });

  it("타임아웃·잘못된 JSON 을 짧은 문구로 정리한다", async () => {
    const timeout = Object.assign(new Error("The operation was aborted due to timeout"), {
      name: "TimeoutError",
    });
    const timeoutMock = mockFetch((url) => {
      if (url.includes("/v1/forecast")) return Promise.reject(timeout);
      return jsonResponse(LIVE_MARINE_FIXTURE);
    });
    const t = await fetchOpenMeteoWeather(0, 0, { fetchImpl: timeoutMock.fetchImpl, apiKey: "" });
    expect(t.errors).toEqual(["forecast: timeout"]);

    const badJsonFetch: FetchLike = async (url) =>
      url.includes("/v1/forecast")
        ? new Response("<html>oops</html>", { status: 200, headers: { "Content-Type": "text/html" } })
        : jsonResponse(LIVE_MARINE_FIXTURE);
    const bad = await fetchOpenMeteoWeather(0, 0, { fetchImpl: badJsonFetch, apiKey: "" });
    expect(bad.weather).toBeNull();
    expect(bad.errors).toEqual(["forecast: invalid_json"]);
  });

  it("예보 응답에 current 가 없으면 오류로 남기고 weather 는 null 이다", async () => {
    const { fetchImpl } = mockFetch((url) =>
      url.includes("/v1/forecast")
        ? jsonResponse({ latitude: 0, longitude: 0, current: null })
        : jsonResponse(LIVE_MARINE_FIXTURE),
    );
    const result = await fetchOpenMeteoWeather(0, 0, { fetchImpl, apiKey: "" });
    expect(result.weather).toBeNull();
    expect(result.errors).toEqual(["forecast: current 없음"]);
  });

  it("OPEN_METEO_API_KEY 또는 옵션이 있으면 고객 호스트로 apikey 와 함께 보내고 오류에 키를 안 남긴다", async () => {
    const prev = process.env.OPEN_METEO_API_KEY;
    process.env.OPEN_METEO_API_KEY = "env-key-123";
    try {
      const { fetchImpl, calls } = mockFetch(okHandler);
      const result = await fetchOpenMeteoWeather(33.45, 126.55, { fetchImpl });
      expect(result.errors).toEqual([]);
      for (const call of calls) {
        const url = new URL(call.url);
        expect(url.host).toBe("customer-api.open-meteo.com");
        expect(url.searchParams.get("apikey")).toBe("env-key-123");
      }

      const failMock = mockFetch(() => jsonResponse({}, 401));
      const failed = await fetchOpenMeteoWeather(33.45, 126.55, {
        fetchImpl: failMock.fetchImpl,
        apiKey: "option-key-456",
      });
      expect(failed.errors).toEqual(["forecast: HTTP 401", "marine: HTTP 401"]);
      expect(failed.errors.join(" ")).not.toContain("option-key-456");
      expect(failMock.calls[0]?.url).toContain("option-key-456");
    } finally {
      if (prev === undefined) delete process.env.OPEN_METEO_API_KEY;
      else process.env.OPEN_METEO_API_KEY = prev;
    }
  });

  it("기본 fetch 를 쓰면 전역 fetch 를 부른다", async () => {
    const spy = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/v1/marine") ? jsonResponse(LIVE_MARINE_FIXTURE) : jsonResponse(LIVE_FORECAST_FIXTURE),
    );
    vi.stubGlobal("fetch", spy);
    try {
      const result = await fetchOpenMeteoWeather(33.45, 126.55, { apiKey: "" });
      expect(spy).toHaveBeenCalledTimes(2);
      expect(result.weather?.windSpeedKmh).toBe(24.1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("normalizeOpenMeteoTime", () => {
  it("UTC 분 표기를 ISO 로 바꾸고 해석 불가면 null 이다", () => {
    expect(normalizeOpenMeteoTime("2026-12-26T11:00")).toBe("2026-12-26T11:00:00.000Z");
    expect(normalizeOpenMeteoTime("2026-12-26T11:00:30")).toBe("2026-12-26T11:00:30.000Z");
    expect(normalizeOpenMeteoTime("2026-12-26T11:00:00Z")).toBe("2026-12-26T11:00:00.000Z");
    expect(normalizeOpenMeteoTime("nope")).toBeNull();
    expect(normalizeOpenMeteoTime(null)).toBeNull();
    expect(normalizeOpenMeteoTime(123)).toBeNull();
  });
});
