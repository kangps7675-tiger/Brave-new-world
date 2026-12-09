import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));
vi.mock("@/lib/apiRateLimit", () => ({
  enforceIpRateLimit: () => null,
  RATE_PRESETS: { usgsQuakes: {} },
}));

const FEATURE_COLLECTION = {
  type: "FeatureCollection",
  metadata: { count: 1 },
  features: [
    {
      id: "us7000test",
      properties: {
        mag: 3.1,
        place: "12 km NE of Homs, Syria",
        time: Date.parse("2026-12-06T10:00:00Z"),
        url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test",
        type: "explosion",
        title: "M 3.1 - 12 km NE of Homs, Syria",
      },
      geometry: { type: "Point", coordinates: [36.74, 34.75, 8.2] },
    },
  ],
};

describe("USGS 천층 진동 프록시", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("응답에서 필요한 값만 옮긴다", async () => {
    const { normalizeQuakes } = await import("./route");
    const rows = normalizeQuakes(FEATURE_COLLECTION);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: "us7000test",
      mag: 3.1,
      depthKm: 8.2,
      lat: 34.75,
      lng: 36.74,
      type: "explosion",
      url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test",
    });
  });

  it("본문이 비면 빈 배열로 둔다", async () => {
    const { normalizeQuakes } = await import("./route");
    expect(normalizeQuakes(null)).toEqual([]);
    expect(normalizeQuakes({ features: [] })).toEqual([]);
    expect(normalizeQuakes({ features: [{ id: "x", properties: {}, geometry: { coordinates: [] } }] })).toEqual([]);
  });

  it("좌표가 없으면 400으로 거절한다", async () => {
    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost/api/usgs-quakes"));
    expect(response.status).toBe(400);
  });

  it("결과가 없으면 204를 빈 배열로 본다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/usgs-quakes?lat=34.73&lng=36.72&radiusKm=100&hours=24&at=1796558400000"),
    );
    const payload = (await response.json()) as { quakes: unknown[] };
    expect(response.status).toBe(200);
    expect(payload.quakes).toEqual([]);
  });

  it("상류가 실패하면 502와 빈 배열", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network unavailable")));
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/usgs-quakes?lat=34.73&lng=36.72&radiusKm=100&hours=24&at=1796558400000"),
    );
    expect(response.status).toBe(502);
    const payload = (await response.json()) as { quakes: unknown[] };
    expect(payload.quakes).toEqual([]);
  });
});
