import { describe, expect, it, vi } from "vitest";
import type { IngestEnv } from "./env";
import {
  ANONYMOUS_AREA_DEG2,
  PERSONAL_AREA_DEG2,
  fetchOpenWatersVessels,
  openWatersRequestUrl,
  openWatersUserAgent,
  resolveOpenWatersConfig,
  selectOpenWatersBatches,
  vesselFromFeature,
} from "./openwatersAis";
import { flushVesselIdentities } from "./vesselIdentity";

const env = (overrides: Partial<IngestEnv> = {}): IngestEnv => ({ DB: {} as IngestEnv["DB"], ...overrides });

describe("resolveOpenWatersConfig", () => {
  it("falls back to the anonymous tier with no token", () => {
    const config = resolveOpenWatersConfig(env());
    expect(config.token).toBeNull();
    expect(config.areaCapDeg2).toBe(ANONYMOUS_AREA_DEG2);
    expect(config.baseUrl).toBe("https://ais.openwaters.io");
    expect(config.maxAge).toBe("30m");
    expect(config.requestsPerRun).toBe(8);
    expect(config.excludeSources).toEqual(["aishub"]);
  });

  it("uses the personal area cap with a token, and lets a plan raise it", () => {
    expect(resolveOpenWatersConfig(env({ OPENWATERS_AIS_API_KEY: "ak1.test" })).areaCapDeg2).toBe(
      PERSONAL_AREA_DEG2,
    );
    expect(
      resolveOpenWatersConfig(env({ OPENWATERS_AIS_API_KEY: "ak1.test", OPENWATERS_AIS_AREA_DEG2: "2500" }))
        .areaCapDeg2,
    ).toBe(2_500);
    expect(
      resolveOpenWatersConfig(env({ OPENWATERS_AIS_AREA_DEG2: "unlimited" })).areaCapDeg2,
    ).toBe(Number.POSITIVE_INFINITY);
  });

  it("clamps requests per run and takes the alternate token name", () => {
    const config = resolveOpenWatersConfig(
      env({ OPENWATERS_AIS_TOKEN: "ak1.alias", OPENWATERS_AIS_REQUESTS_PER_RUN: "999" }),
    );
    expect(config.token).toBe("ak1.alias");
    expect(config.requestsPerRun).toBe(60);
    expect(resolveOpenWatersConfig(env({ OPENWATERS_AIS_REQUESTS_PER_RUN: "0" })).requestsPerRun).toBe(8);
  });

  it("lets the source list be cleared for a licensed deployment", () => {
    expect(
      resolveOpenWatersConfig(env({ OPENWATERS_AIS_EXCLUDE_SOURCES: "" })).excludeSources,
    ).toEqual([]);
    expect(
      resolveOpenWatersConfig(env({ OPENWATERS_AIS_EXCLUDE_SOURCES: "aishub, AISstream" }))
        .excludeSources,
    ).toEqual(["aishub", "aisstream"]);
  });
});

describe("openWatersUserAgent", () => {
  it("names the app with a version and a contact, as the API requires", () => {
    const ua = openWatersUserAgent(resolveOpenWatersConfig(env()));
    expect(ua).toMatch(/^conflict-view-ais\/\d+\.\d+ /);
    expect(ua).toContain("http");
  });
});

describe("openWatersRequestUrl", () => {
  it("sends every box of the batch in one request", () => {
    const config = resolveOpenWatersConfig(env());
    const url = new URL(
      openWatersRequestUrl(config, {
        tier: "chokepoint",
        boxes: [
          [
            [23, 47],
            [31, 57],
          ],
          [
            [22, 56],
            [27, 62],
          ],
        ],
        areaDeg2: 128,
      }),
    );
    expect(url.origin + url.pathname).toBe("https://ais.openwaters.io/v1/vessels");
    expect(url.searchParams.getAll("bbox")).toEqual(["23,47,31,57", "22,56,27,62"]);
    expect(url.searchParams.get("kind")).toBe("vessel");
    expect(url.searchParams.get("max_age")).toBe("30m");
    expect(url.searchParams.get("key")).toBeNull();
  });
});

describe("vesselFromFeature", () => {
  const feature = {
    id: 307078000,
    geometry: { coordinates: [102.43, 1.92] },
    properties: {
      mmsi: 307078000,
      name: "URANUS",
      type: 80,
      sog: 0.3,
      cog: 97.7,
      heading: 6,
      seen: "2026-12-15T00:46:26Z",
      draught: 11,
      destination: "HIGH SEA",
      length: 333,
      beam: 60,
      imo: 9307633,
      callsign: "P4AG13",
      source: "aishub",
    },
  };

  it("maps a GeoJSON feature to an ais_vessels row", () => {
    const row = vesselFromFeature(feature, { excludeSources: [] });
    expect(row).not.toBeNull();
    expect(row).toMatchObject({
      id: "307078000",
      mmsi: "307078000",
      ship_name: "URANUS",
      lat: 1.92,
      lng: 102.43,
      sog: 0.3,
      cog: 97.7,
      true_heading: 6,
      ship_type: 80,
      ship_type_label: "Tanker",
      category: "commercial",
      provider: "openwaters",
      timestamp: "2026-12-15T00:46:26Z",
      draught: 11,
      destination: "HIGH SEA",
      length_m: 333,
      beam_m: 60,
    });
  });

  it("drops a source that forbids passing positions on (AISHub)", () => {
    expect(vesselFromFeature(feature, { excludeSources: ["aishub"] })).toBeNull();
    const openSource = { ...feature, properties: { ...feature.properties, source: "kystverket" } };
    expect(vesselFromFeature(openSource, { excludeSources: ["aishub"] })).not.toBeNull();
  });

  it("classifies a warship by ship type and by name", () => {
    const byType = vesselFromFeature({
      id: 1,
      geometry: { coordinates: [10, 50] },
      properties: { mmsi: 1, type: 35 },
    });
    expect(byType?.category).toBe("military");
    const byName = vesselFromFeature({
      id: 2,
      geometry: { coordinates: [10, 50] },
      properties: { mmsi: 2, name: "USS GERALD R FORD" },
    });
    expect(byName?.category).toBe("military");
  });

  it("skips a feature with no position or no MMSI", () => {
    expect(vesselFromFeature({ id: 1, properties: { mmsi: 1 } })).toBeNull();
    expect(
      vesselFromFeature({ geometry: { coordinates: [10, 50] }, properties: { name: "NO MMSI" } }),
    ).toBeNull();
  });

  it("hands the IMO and call sign to vessel_identity", async () => {
    const captured: unknown[][] = [];
    const db = {
      prepare: () => ({ bind: (...values: unknown[]) => ({ values }) }),
      batch: async (statements: Array<{ values: unknown[] }>) => {
        for (const statement of statements) captured.push(statement.values);
      },
    };
    vesselFromFeature(feature, { excludeSources: [] });
    await flushVesselIdentities(db as never);
    const bound = captured.find((values) => values[0] === "307078000");
    expect(bound).toBeTruthy();
    expect(bound?.[1]).toBe("9307633");
    expect(bound?.[2]).toBe("P4AG13");
  });
});

describe("selectOpenWatersBatches", () => {
  it("plans a run per area cap and rotates on a ten minute clock", () => {
    const personal = resolveOpenWatersConfig(env({ OPENWATERS_AIS_API_KEY: "ak1.test" }));
    const first = selectOpenWatersBatches(personal, Date.UTC(2026, 11, 15, 0, 0));
    const next = selectOpenWatersBatches(personal, Date.UTC(2026, 11, 15, 0, 10));
    expect(first.selected).toHaveLength(8);
    expect(first.deferred).toBeGreaterThan(0);
    expect(first.fullSweep).toBe(false);
    expect(JSON.stringify(first.selected)).not.toBe(JSON.stringify(next.selected));

    const world = resolveOpenWatersConfig(env({ OPENWATERS_AIS_AREA_DEG2: "unlimited" }));
    const sweep = selectOpenWatersBatches(world, Date.UTC(2026, 11, 15, 0, 0));
    expect(sweep.fullSweep).toBe(true);
    expect(sweep.deferred).toBe(0);
  });
});

describe("fetchOpenWatersVessels", () => {
  const okBody = {
    attribution: { kystverket: "Open Waters AIS (https://openwaters.io/ais/)" },
    features: [
      {
        id: 257090090,
        geometry: { coordinates: [10.75, 59.88] },
        properties: {
          mmsi: 257090090,
          name: "TESTBAT",
          type: 70,
          sog: 12,
          seen: "2026-12-15T00:51:58Z",
          source: "kystverket",
        },
      },
    ],
  };

  it("reads features into rows and reports the source", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(okBody), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchOpenWatersVessels(
      env({ OPENWATERS_AIS_API_KEY: "ak1.test", OPENWATERS_AIS_REQUESTS_PER_RUN: "1" }),
      10,
      { nowMs: Date.UTC(2026, 11, 15, 0, 0) },
    );
    expect(result.vessels).toHaveLength(1);
    expect(result.vessels[0]).toMatchObject({ mmsi: "257090090", provider: "openwaters" });
    expect(result.sources).toEqual(["kystverket"]);
    expect(result.requests).toBe(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new URL(url).pathname).toBe("/v1/vessels");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer ak1.test");
    expect((init.headers as Record<string, string>)["User-Agent"]).toContain("conflict-view-ais/");
    vi.unstubAllGlobals();
  });

  it("stops the run on 429 and keeps what it already had", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response("held: rate limit", {
          status: 429,
          headers: { "Retry-After": "60" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchOpenWatersVessels(env({ OPENWATERS_AIS_REQUESTS_PER_RUN: "8" }), 10, {
      nowMs: Date.UTC(2026, 11, 15, 0, 0),
    });
    expect(result.requests).toBe(1);
    expect(result.vessels).toHaveLength(0);
    expect(result.errors.join(" ")).toContain("429");
    expect(result.errors.join(" ")).toContain("Retry-After 60");
    expect(result.errors.join(" ")).toContain("OPENWATERS_AIS_API_KEY");
    vi.unstubAllGlobals();
  });

  it("refuses the free anonymous tier in a commercial build", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchOpenWatersVessels(
      env({ COMMERCIAL_TIER_ENABLED: "true" }),
      10,
      { nowMs: Date.UTC(2026, 11, 15, 0, 0) },
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.vessels).toHaveLength(0);
    expect(result.errors.join(" ")).toContain("비상업 전용");
    vi.unstubAllGlobals();
  });

  it("surfaces a rejected box instead of pretending the area is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bbox not allowed for this key", { status: 400 })),
    );
    const result = await fetchOpenWatersVessels(env(), 10, { nowMs: Date.UTC(2026, 11, 15, 0, 0) });
    expect(result.errors.join(" ")).toContain("HTTP 400");
    expect(result.errors.join(" ")).toContain("bbox not allowed");
    vi.unstubAllGlobals();
  });
});
