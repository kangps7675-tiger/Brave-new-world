import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import milHexPayload from "./data/bellingcat-mil-hexes.json";
import { adsbMaxAgeMinutes, fetchAdsbAircraft, openSkyAircraftToRow } from "./adsb";
import type { IngestEnv } from "./env";
import { ADSB_LOL_MAX_DIST_NM, ADSB_CIV_MAX_AGE_MIN, ADSB_CORE_HUBS, adsbLolHubsPerTick, adsbRotationCycleMs } from "../../../src/lib/adsbWorld";
import { resetOpenSkyAuthForTests } from "../../../src/lib/openSkyAuth";

/** 민항·군용 요청을 URL 로 갈라 응답하는 가짜 상류 */
type Route = (url: string, init?: RequestInit) => Response | Promise<Response>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function pointRadius(url: string): number | null {
  const match = url.match(/\/v2\/point\/[-\d.]+\/[-\d.]+\/(\d+)/);
  return match ? Number(match[1]) : null;
}

function state(hex: string, lat: number, lng: number): unknown[] {
  return [hex, `CS${hex.slice(0, 3)}`, "Testland", 1, 1, lng, lat, 30_000, false, 440, 90, 0, null, 30_000, "1200", false, 0, 4];
}

const WORLD_STATES = [
  state("a10001", 39, -77),
  state("a10002", 51, -0.1),
  state("a10003", 25, 55),
  state("a10004", 35, 139),
  state("a10005", -33, 151),
  state("a10006", -23, -46),
];

function envWith(patch: Partial<IngestEnv> = {}): IngestEnv {
  // 테스트에서는 허브 간격을 0 으로 — 실제 1100ms 를 기다리면 테스트가 12초씩 걸린다
  return { DB: {} as unknown as D1Database, ADSB_LOL_MIN_INTERVAL_MS: "0", ...patch };
}

const originalFetch = globalThis.fetch;

describe("fetchAdsbAircraft — 민항이 한 지역에만 남던 원인 회귀", () => {
  beforeEach(() => {
    resetOpenSkyAuthForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    globalThis.fetch = originalFetch;
  });

  it("adsb.lol 은 반경 상한(250NM)을 넘겨 부르지 않는다", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        urls.push(url);
        return new Response("radius exceeds 250 NM", { status: 403 });
      }),
    );

    await fetchAdsbAircraft(envWith(), { civPerHub: 20, maxHubs: 3 });

    const civUrls = urls.filter((u) => u.includes("api.adsb.lol/v2/point"));
    expect(civUrls.length).toBeGreaterThan(0);
    expect(urls.some((u) => u.includes("/dist/"))).toBe(false);
    for (const url of civUrls) {
      const radius = pointRadius(url);
      expect(radius).not.toBeNull();
      expect(radius!).toBeLessThanOrEqual(ADSB_LOL_MAX_DIST_NM);
    }
  });

  it("adsb.lol 403 을 조용히 넘기지 않고 한 줄로 남긴다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("radius exceeds 250 NM", { status: 403 })),
    );

    const { aircraft, errors } = await fetchAdsbAircraft(envWith(), { civPerHub: 20, maxHubs: 3 });

    expect(aircraft.filter((ac) => ac.mode === "civ")).toEqual([]);
    expect(errors.filter((e) => e.startsWith("adsb.lol: HTTP 403"))).toHaveLength(1);
  });

  it("OpenSky 전세계 스냅숏으로 대륙별 민항을 채운다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("protocol/openid-connect/token")) {
          return jsonResponse({ access_token: "tok", expires_in: 1_800 });
        }
        if (url.includes("/states/all")) {
          return jsonResponse({ time: 1_797_000_000, states: WORLD_STATES });
        }
        return new Response("radius exceeds 250 NM", { status: 403 });
      }),
    );

    const { aircraft, errors } = await fetchAdsbAircraft(
      envWith({ OPENSKY_CLIENT_ID: "id", OPENSKY_CLIENT_SECRET: "secret" }),
      { civPerHub: 20, maxHubs: 3 },
    );

    const civ = aircraft.filter((ac) => ac.mode === "civ");
    expect(civ).toHaveLength(WORLD_STATES.length);
    expect(civ.every((ac) => ac.hub === "opensky-world")).toBe(true);

    const regions = new Set<string>();
    for (const ac of civ) {
      if (ac.lng < -30) regions.add("americas");
      else if (ac.lng < 40) regions.add("europe-africa");
      else if (ac.lng < 110) regions.add("mideast-asia");
      else regions.add("asia-pacific");
    }
    expect(regions.size).toBe(4);
    // OpenSky 에는 dbFlags 가 없다 — 벨링캣 군용 hex 는 민항 레이어에서 뺀다
    expect(errors.some((e) => e.startsWith("opensky-world:"))).toBe(false);
  });

  it("OpenSky 가 거절하면 그 사실을 남긴다 (자격증명이 없어도 익명으로 부른다)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/v2/mil")) return jsonResponse({ ac: [] });
        return new Response("radius exceeds 250 NM", { status: 403 });
      }),
    );

    const { errors } = await fetchAdsbAircraft(envWith(), { civPerHub: 20, maxHubs: 3 });
    expect(errors.some((e) => e.startsWith("opensky-world: http 403"))).toBe(true);
  });

  it("자격증명 없이도 OpenSky 익명 조회로 전세계를 채운다", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("/states/all")) {
          return jsonResponse({ time: 1_797_000_000, states: WORLD_STATES });
        }
        if (url.includes("/v2/mil")) return jsonResponse({ ac: [] });
        return jsonResponse({ ac: [] });
      }),
    );

    const { aircraft } = await fetchAdsbAircraft(envWith(), { civPerHub: 20, maxHubs: 1 });
    expect(aircraft.filter((ac) => ac.hub === "opensky-world")).toHaveLength(WORLD_STATES.length);
    // 토큰 왕복 없이 한 번에 받는다
    expect(calls.some((u) => u.includes("protocol/openid-connect/token"))).toBe(false);
  });

  it("키가 없으면 이번 실행에 허브를 한도만큼만 부른다", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        urls.push(url);
        return jsonResponse({ ac: [] });
      }),
    );

    await fetchAdsbAircraft(envWith({ tickIndex: 0 } as Partial<IngestEnv>), { civPerHub: 20 });
    const civCalls = urls.filter((u) => u.includes("api.adsb.lol/v2/point"));
    // 하루 500회를 144번 실행으로 나누면 3곳 — 그보다 많이 부르지 않는다
    expect(civCalls.length).toBeLessThanOrEqual(3);
  });

  it("허브를 돌려 가며 부른다 — 실행마다 같은 지역만 남지 않게", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/v2/point")) urls.push(url);
        if (url.includes("/v2/mil")) return jsonResponse({ ac: [] });
        return jsonResponse({ ac: [] });
      }),
    );

    await fetchAdsbAircraft(envWith(), { civPerHub: 20, tickIndex: 0 });
    await fetchAdsbAircraft(envWith(), { civPerHub: 20, tickIndex: 1 });
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("키가 없으면 5틱 만에 전 대륙 15거점을 다 돈다 (한 바퀴 50분)", async () => {
    const points = new Set<string>();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/v2/point")) points.add(url);
        return jsonResponse({ ac: [] });
      }),
    );

    const ticks = Math.ceil(ADSB_CORE_HUBS.length / adsbLolHubsPerTick({ hasKey: false }));
    for (let tick = 0; tick < ticks; tick += 1) {
      await fetchAdsbAircraft(envWith(), { civPerHub: 20, tickIndex: tick });
    }

    expect(points.size).toBe(ADSB_CORE_HUBS.length);
    // 한 바퀴(50분)가 D1 민항 신선도(55분) 안에서 끝나야 15거점이 동시에 살아 있다
    expect(adsbRotationCycleMs(adsbLolHubsPerTick({ hasKey: false }))).toBe(50 * 60_000);

    for (const url of points) {
      const match = url.match(/\/v2\/point\/([-\d.]+)\/([-\d.]+)\//);
      expect(match).not.toBeNull();
      const [lat, lng] = match!.slice(1).map(Number);
      // 무료일 때는 극지·대양 확장 거점까지 넘보지 않는다 — 한 바퀴가 길어지면 허브가 만료된다
      expect(ADSB_CORE_HUBS.some((h) => h.lat === lat && h.lng === lng)).toBe(true);
    }
  });
});

describe("openSkyAircraftToRow", () => {
  it("D1 행의 payload_json 이 화면 스키마(MilitaryAircraft)로 되읽힌다", () => {
    const row = openSkyAircraftToRow({
      id: "abc123",
      hex: "ABC123",
      callsign: "KAL1",
      registration: null,
      lat: 37.5,
      lng: 127,
      altitude: 30_000,
      altitudeGeom: 31_000,
      groundSpeed: 450,
      indicatedAirspeed: null,
      trueAirspeed: null,
      mach: null,
      track: 90,
      trackRate: null,
      roll: null,
      magHeading: null,
      trueHeading: null,
      baroRate: 0,
      geomRate: null,
      squawk: "1200",
      emergency: null,
      type: null,
      category: "large",
      dbFlags: null,
      windDirection: null,
      windSpeed: null,
      navAltitudeMcp: null,
      navHeading: null,
      navModes: null,
      seen: 0,
      seenPos: 0,
      rssi: null,
      acasAdvisory: null,
      timestamp: new Date().toISOString(),
    });
    expect(row.id).toBe("civ:abc123");
    expect(row.hex).toBe("abc123");
    expect(row.mode).toBe("civ");
    expect(row.hub).toBe("opensky-world");
    const payload = JSON.parse(row.payload_json) as { hex: string; lat: number; lng: number };
    expect(payload.hex).toBe("ABC123");
    expect(payload.lat).toBe(37.5);
    expect(payload.lng).toBe(127);
  });

  it("벨링캣 군용 hex 목록을 실제로 갖고 있다(민항 필터 근거)", () => {
    expect((milHexPayload.hexes as string[]).length).toBeGreaterThan(100);
  });
});

describe("adsbMaxAgeMinutes — /adsb 가 읽을 신선도", () => {
  it("민항은 허브 한 바퀴(50분)를 기다린다 — 15분이면 0건이 흔했다", () => {
    expect(adsbMaxAgeMinutes("civ")).toBe(ADSB_CIV_MAX_AGE_MIN);
    expect(adsbMaxAgeMinutes("civ")).toBe(55);
    expect(adsbMaxAgeMinutes("mil")).toBe(15);
    expect(adsbMaxAgeMinutes("civ")).toBeGreaterThan(adsbRotationCycleMs(adsbLolHubsPerTick({ hasKey: false })) / 60_000);
  });
});

describe("OpenSky 우선 — 허브는 폴백", () => {
  beforeEach(() => resetOpenSkyAuthForTests());
  afterEach(() => {
    vi.unstubAllGlobals();
    globalThis.fetch = originalFetch;
  });

  it("OpenSky 가 전세계를 채우면 adsb.lol 허브를 부르지 않는다 (무료 예산을 아낀다)", async () => {
    const urls: string[] = [];
    const many = Array.from({ length: 300 }, (_, i) =>
      state(`c${i.toString(16).padStart(5, "0")}`, -60 + (i % 120), -170 + ((i * 7) % 340)),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        urls.push(url);
        if (url.includes("protocol/openid-connect/token")) {
          return jsonResponse({ access_token: "tok", expires_in: 1_800 });
        }
        if (url.includes("/states/all")) return jsonResponse({ time: 1_797_000_050, states: many });
        return jsonResponse({ ac: [] });
      }),
    );

    const result = await fetchAdsbAircraft(
      envWith({ OPENSKY_CLIENT_ID: "id", OPENSKY_CLIENT_SECRET: "secret" }),
      { civPerHub: 20, tickIndex: 0 },
    );

    expect(urls.filter((u) => u.includes("/v2/point"))).toHaveLength(0);
    expect(result.aircraft.filter((ac) => ac.hub === "opensky-world").length).toBeGreaterThan(0);
    expect(result.errors.some((e) => e.includes("OpenSky 우선"))).toBe(true);
  });

  it("OpenSky 가 비면 허브로 채운다 — 막힌 회선의 실제 동작", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        urls.push(url);
        if (url.includes("/states/all")) return jsonResponse({ error: "rate limited" }, 429);
        if (url.includes("/v2/point")) {
          return jsonResponse({ ac: [{ hex: "aa11bb", lat: 30, lon: 31, flight: "MSR1" }] });
        }
        return jsonResponse({ ac: [] });
      }),
    );

    const result = await fetchAdsbAircraft(envWith(), { civPerHub: 20, tickIndex: 0 });

    expect(urls.filter((u) => u.includes("/v2/point")).length).toBeGreaterThan(0);
    expect(result.aircraft.some((ac) => ac.hub && ac.hub !== "opensky-world")).toBe(true);
  });
});
