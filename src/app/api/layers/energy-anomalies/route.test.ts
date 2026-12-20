import { afterEach, describe, expect, it, vi } from "vitest";

// 라우트 시험은 상류 응답만 본다. 기준선(D1) 읽기는 신호 기준선 시험에서 따로 검증한다.
vi.mock("@/lib/signalBaselineStore", () => ({
  attachEnergyAnomalyBaselines: async (anomalies: unknown[]) => anomalies,
}));

function usgsFeature(input: {
  id: string;
  mag: number;
  lng: number;
  lat: number;
  time: number;
  place?: string;
  url?: string | null;
  type?: string;
}) {
  return {
    type: "Feature",
    id: input.id,
    properties: {
      mag: input.mag,
      place: input.place ?? "test place",
      time: input.time,
      url:
        input.url === undefined
          ? `https://earthquake.usgs.gov/earthquakes/eventpage/${input.id}`
          : input.url,
      tsunami: 0,
      type: input.type ?? "earthquake",
    },
    geometry: { type: "Point", coordinates: [input.lng, input.lat, 10] },
  };
}

function usgsFeed() {
  return {
    type: "FeatureCollection",
    metadata: { title: "USGS Magnitude 4.5+ Earthquakes, Past Day" },
    features: [
      // 아브카이크(25.9355, 49.6776) 북쪽 약 22km — M5.2 경보
      usgsFeature({ id: "us-abqaiq-1", mag: 5.2, lng: 49.6776, lat: 26.1355, time: Date.parse("2026-12-18T09:10:00Z") }),
      // M4.5 — 피드에는 있지만 경보 아님
      usgsFeature({ id: "us-small-1", mag: 4.6, lng: 160, lat: -12, time: Date.parse("2026-12-18T08:00:00Z") }),
      // M5.9 — 시설과 무관, 참고 목록에만
      usgsFeature({ id: "us-big-1", mag: 5.9, lng: -160, lat: 0, time: Date.parse("2026-12-18T07:00:00Z") }),
      // M5.6 — 참고 목록에만
      usgsFeature({ id: "us-big-2", mag: 5.6, lng: -150, lat: 0, time: Date.parse("2026-12-18T06:00:00Z") }),
    ],
  };
}

const FIRMS_CSV = [
  "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight",
  // 자포리자 원전(47.512, 34.585) 바로 위 — FRP 120MW critical
  "47.515,34.59,331.0,0.4,0.4,2026-12-17,2310,N20,high,2.0NRT,290.0,120.0,D",
  // 평소 플레어 수준 — 경보 아님
  "25.94,49.68,300.0,0.4,0.4,2026-12-17,0020,N20,nominal,2.0NRT,280.0,4.2,D",
].join("\n");

function shallowFeed() {
  return {
    type: "FeatureCollection",
    metadata: { title: "USGS Magnitude 2.5+ Earthquakes, Past Day" },
    features: [
      // 깊이 10km — 천층(0~5km) 아님
      usgsFeature({ id: "sh-deep-1", mag: 4.8, lng: 121.7, lat: 23.9, time: Date.parse("2026-12-18T09:00:00Z") }),
    ],
  };
}

function mockFetch(handlers: {
  usgs?: () => Response | Promise<Response>;
  firms?: () => Response | Promise<Response>;
  m25?: () => Response | Promise<Response>;
}) {
  return vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson") {
      return Promise.resolve(
        handlers.m25
          ? handlers.m25()
          : new Response(JSON.stringify(shallowFeed()), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }),
      );
    }
    if (url === "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson") {
      return Promise.resolve(
        handlers.usgs
          ? handlers.usgs()
          : new Response(JSON.stringify(usgsFeed()), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }),
      );
    }
    if (
      url ===
      "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv"
    ) {
      return Promise.resolve(
        handlers.firms
          ? handlers.firms()
          : new Response(FIRMS_CSV, { status: 200, headers: { "Content-Type": "text/csv" } }),
      );
    }
    throw new Error(`unexpected_url:${url}`);
  });
}

describe("GET /api/layers/energy-anomalies", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("USGS·FIRMS 응답을 시설 경보와 M5.5+ 참고 목록으로 돌려주고 CDN 캐시 헤더를 단다", async () => {
    const fetchMock = mockFetch({});
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      receivedAt: string;
      source: string;
      earthquakesCount: number;
      thermalAvailable: boolean;
      anomalies: Array<Record<string, unknown>>;
      majorQuakes: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, s-maxage=300, stale-while-revalidate=600");
    expect(body.ok).toBe(true);
    expect(body.source).toBe("USGS · NASA FIRMS");
    expect(Number.isFinite(Date.parse(body.receivedAt))).toBe(true);
    expect(body.earthquakesCount).toBe(4);
    expect(body.thermalAvailable).toBe(true);
    expect((body as { shallowAvailable?: boolean }).shallowAvailable).toBe(true);

    // 경보 둘: 자포리자 원전 열점(critical) → 아브카이크 지진(warning)
    expect(body.anomalies).toHaveLength(2);
    const [thermal, seismic] = body.anomalies as Array<Record<string, unknown>>;
    expect(thermal).toMatchObject({
      id: "thermal:zaporizhzhia-npp:firms-2026-12-17-2310-47.515-34.590",
      kind: "thermal",
      facilityId: "zaporizhzhia-npp",
      facilityName: "Zaporizhzhia NPP",
      facilityNameKo: "자포리자 원전",
      facilityType: "nuclear",
      countryCode: "UA",
      severity: "critical",
      magnitudeOrFrp: 120,
      lat: 47.512,
      lng: 34.585,
      eventLat: 47.515,
      eventLng: 34.59,
      occurredAt: "2026-12-17T23:10:00.000Z",
    });
    expect(String(thermal!.sourceUrl)).toMatch(/^https:\/\/firms\.modaps\.eosdis\.nasa\.gov\/map\//);

    expect(seismic).toMatchObject({
      id: "seismic:us-abqaiq-1:abqaiq",
      kind: "seismic",
      facilityId: "abqaiq",
      facilityType: "refinery",
      countryCode: "SA",
      severity: "warning",
      magnitudeOrFrp: 5.2,
      lat: 25.9355,
      lng: 49.6776,
      eventLat: 26.1355,
      eventLng: 49.6776,
      occurredAt: "2026-12-18T09:10:00.000Z",
      sourceUrl: "https://earthquake.usgs.gov/earthquakes/eventpage/us-abqaiq-1",
    });
    expect(seismic!.distanceKm as number).toBeGreaterThan(20);
    expect(seismic!.distanceKm as number).toBeLessThan(25);

    // 전 세계 M5.5+ 참고 목록 — 규모 큰 순
    expect(body.majorQuakes.map((q) => q.id)).toEqual(["us-big-1", "us-big-2"]);
    expect(body.majorQuakes[0]).toMatchObject({
      id: "us-big-1",
      magnitude: 5.9,
      lat: 0,
      lng: -160,
      sourceUrl: "https://earthquake.usgs.gov/earthquakes/eventpage/us-big-1",
    });

    // 상류 주소는 키 없는 공개 주소 그대로다
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls).toContain("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson");
    expect(urls).toContain(
      "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv",
    );
    for (const url of urls) expect(url).not.toMatch(/key=|token=|apikey=/i);
  });

  it("평시에는 경보 0건이고 가짜 경보를 만들지 않는다", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch({
        usgs: () =>
          new Response(
            JSON.stringify({
              type: "FeatureCollection",
              features: [
                usgsFeature({ id: "us-far", mag: 5.8, lng: -160, lat: 0, time: Date.parse("2026-12-18T01:00:00Z") }),
                usgsFeature({ id: "us-small", mag: 4.7, lng: 49.68, lat: 25.94, time: Date.parse("2026-12-18T01:00:00Z") }),
              ],
            }),
            { status: 200 },
          ),
        firms: () => new Response("latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight\n", { status: 200 }),
      }),
    );

    const { GET } = await import("./route");
    const body = (await (await GET()).json()) as {
      ok: boolean;
      earthquakesCount: number;
      anomalies: unknown[];
      majorQuakes: unknown[];
    };
    expect(body.ok).toBe(true);
    expect(body.earthquakesCount).toBe(2);
    expect(body.anomalies).toEqual([]);
    expect(body.majorQuakes).toHaveLength(1);
  });

  it("5분 캐시 안에서는 상류를 다시 부르지 않는다", async () => {
    const fetchMock = mockFetch({});
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const first = (await (await GET()).json()) as { ok: boolean; anomalies: unknown[] };
    const second = (await (await GET()).json()) as { ok: boolean; anomalies: unknown[] };

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(second.anomalies).toHaveLength(2);
    // USGS 4.5 피드 1회 + FIRMS 1회 + USGS 2.5 천층 피드 1회
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("상류가 실패하면 ok:false·빈 목록·no-store로 답하고 가짜 경보를 만들지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      source: string;
      earthquakesCount: number;
      thermalAvailable: boolean;
      anomalies: unknown[];
      majorQuakes: unknown[];
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body.ok).toBe(false);
    expect(body.source).toBe("USGS · NASA FIRMS");
    expect(body.earthquakesCount).toBe(0);
    expect(body.thermalAvailable).toBe(false);
    expect(body.anomalies).toEqual([]);
    expect(body.majorQuakes).toEqual([]);
  });

  it("USGS가 5xx를 주면 실패로 본다", async () => {
    vi.stubGlobal("fetch", mockFetch({ usgs: () => new Response("upstream error", { status: 503 }) }));

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as { ok: boolean; anomalies: unknown[]; majorQuakes: unknown[] };

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body.ok).toBe(false);
    expect(body.anomalies).toEqual([]);
    expect(body.majorQuakes).toEqual([]);
  });

  it("USGS 응답 모양이 다르면 지진 0건으로 속이지 않고 실패로 본다", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch({
        usgs: () => new Response(JSON.stringify({ error: "rate limited" }), { status: 200 }),
      }),
    );

    const { GET } = await import("./route");
    const body = (await (await GET()).json()) as { ok: boolean; anomalies: unknown[] };
    expect(body.ok).toBe(false);
    expect(body.anomalies).toEqual([]);
  });

  it("FIRMS만 실패하면 지진 결과는 그대로 두고 thermalAvailable:false로 알린다", async () => {
    vi.stubGlobal("fetch", mockFetch({ firms: () => new Response("nope", { status: 500 }) }));

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      thermalAvailable: boolean;
      anomalies: Array<{ kind: string }>;
      majorQuakes: unknown[];
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, s-maxage=300, stale-while-revalidate=600");
    expect(body.ok).toBe(true);
    expect(body.thermalAvailable).toBe(false);
    expect(body.anomalies).toHaveLength(1);
    expect(body.anomalies[0]!.kind).toBe("seismic");
    expect(body.majorQuakes).toHaveLength(2);
  });

  it("USGS 2.5 천층 피드만 실패하면 shallowAvailable:false — 빈 배열을 「0건」과 구분한다", async () => {
    vi.stubGlobal("fetch", mockFetch({ m25: () => new Response("nope", { status: 503 }) }));
    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      shallowAvailable: boolean;
      shallowQuakes: unknown[];
    };
    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.shallowAvailable).toBe(false);
    expect(body.shallowQuakes).toEqual([]);
  });

  it("receivedAt은 요청 시각이 아니라 캐시된 스냅샷 시각을 유지한다", async () => {
    vi.stubGlobal("fetch", mockFetch({}));
    const { GET } = await import("./route");
    const first = (await (await GET()).json()) as { receivedAt: string };
    await new Promise((r) => setTimeout(r, 5));
    const second = (await (await GET()).json()) as { receivedAt: string; cached?: boolean };
    expect(second.receivedAt).toBe(first.receivedAt);
  });
});
