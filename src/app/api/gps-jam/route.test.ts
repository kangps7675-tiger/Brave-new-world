import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cellToChildren, cellToLatLng, latLngToCell } from "h3-js";
import { gpsJamDateUtc } from "@/lib/gpsJam";

vi.mock("@/lib/gpsJamZoneNames", () => ({
  nameSurgeZones: async (zones: Array<Record<string, unknown>>) =>
    zones.map((zone) => ({ ...zone, name: "테스트권역", nameEn: "Test zone" })),
}));

const ZONE = latLngToCell(25.4, 55.4, 2);
const CHILDREN = cellToChildren(ZONE, 4);
const [ZONE_LAT, ZONE_LNG] = cellToLatLng(ZONE);

/** 어제 CSV — high 셀 1개(감시 권역이 된다)와 low 셀 1개(기준선 합산용) */
const CSV = [
  "hex,count_good_aircraft,count_bad_aircraft",
  `${CHILDREN[0]},100,20`, // 16.7% high → 지도 셀 + 감시 권역
  `${CHILDREN[1]},200,1`, // 0.5% low → 기준선에만 들어간다
].join("\n");

/** 실시간 표본 — 같은 권역에 6대 중 4대가 NIC·NACp 저하 */
const REALTIME_AC = Array.from({ length: 6 }, (_, i) => ({
  hex: `abc00${i}`,
  type: "adsb_icao",
  lat: ZONE_LAT + (i % 5) * 0.01,
  lon: ZONE_LNG + Math.floor(i / 5) * 0.01,
  nic: i < 4 ? 0 : 10,
  nac_p: i < 4 ? 0 : 10,
  seen_pos: 1,
  alt_baro: 32000,
}));

type Handler = (url: string) => Response | null;

function stubFetch(handler: Handler) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const hit = handler(url);
    if (hit) return hit;
    return new Response("not found", { status: 404 });
  });
}

const csvOk: Handler = (url) =>
  url.includes("gpsjam.org/data/") ? new Response(CSV, { status: 200 }) : null;
const adsbOk: Handler = (url) => {
  if (url.includes("api.adsb.lol/v2/mil")) {
    return new Response(JSON.stringify({ ac: [] }), { status: 200 });
  }
  if (url.includes("api.adsb.lol/v2/point/")) {
    return new Response(JSON.stringify({ ac: REALTIME_AC }), { status: 200 });
  }
  return null;
};

describe("GET /api/gps-jam", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ADSB_LOL_REALTIME_SPACING_MS", "0");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("어제 CSV에 실시간 NIC·NACp 표본과 급증 권역을 함께 돌려준다", async () => {
    const fetchMock = stubFetch((url) => adsbOk(url) ?? csvOk(url));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const response = await GET();
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=900");
    expect(json.mode).toBe("realtime+csv");
    expect(json.cells).toHaveLength(1);
    expect(json.realtimeCells).toHaveLength(1);
    expect(json.realtimeCells[0]).toMatchObject({ hex: ZONE, total: 6, bad: 4, ratio: 0.5 });
    expect(json.surgeZones).toHaveLength(1);
    expect(json.surgeZones[0]).toMatchObject({
      name: "테스트권역",
      nameEn: "Test zone",
      total: 6,
      bad: 4,
      cells: 1,
    });
    expect(json.surgeZones[0].deltaPp).toBeGreaterThanOrEqual(20);
    expect(json.surgeZones[0].lat).toBeGreaterThan(0);
    // 평시 대비 배수 — 같은 CSV가 7일 이력으로 잡혀 배수가 나오고, 일별 비율이 일정해 Z는 만들지 않는다
    expect(json.surgeZones[0].baseline.status).toBe("ok");
    expect(json.surgeZones[0].baseline.multiple).toBeGreaterThan(5);
    expect(json.surgeZones[0].baseline.zScore).toBeNull();
    expect(json.surgeZones[0].baseline.windowDays).toBe(7);
    expect(json.realtime).toMatchObject({
      status: "ok",
      aircraft: 6,
      lowAircraft: 4,
      cellCount: 1,
      watchZoneCount: 1,
    });
    expect(json.attribution).toContain("adsb.lol");
    expect(json.realtimeAttribution).toBe("ADS-B NIC/NACp · adsb.lol (ODbL)");

    const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
    // 어제 CSV 1회 + 평시 배수용 과거 7일 CSV
    expect(calledUrls.filter((u) => u.includes("gpsjam.org/data/"))).toHaveLength(8);
    expect(calledUrls.filter((u) => u.includes("api.adsb.lol/v2/mil"))).toHaveLength(1);
    const points = calledUrls.filter((u) => u.includes("api.adsb.lol/v2/point/"));
    expect(points).toHaveLength(1);
    expect(points[0]).toMatch(/\/v2\/point\/[-\d.]+\/[-\d.]+\/250$/);
  });

  it("과거 CSV가 없으면 배수를 지어내지 않고 기준선 수집 중으로 둔다", async () => {
    const yesterday = gpsJamDateUtc(1);
    const fetchMock = stubFetch((url) => {
      const adsb = adsbOk(url);
      if (adsb) return adsb;
      if (url.includes("gpsjam.org/data/")) {
        return url.includes(yesterday)
          ? new Response(CSV, { status: 200 })
          : new Response("not found", { status: 404 });
      }
      return null;
    });
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const json = await (await GET()).json();

    expect(json.surgeZones).toHaveLength(1);
    expect(json.surgeZones[0].baseline).toMatchObject({
      status: "collecting",
      sampleCount: 0,
      minSamples: 5,
      windowDays: 7,
    });
    expect(fetchMock.mock.calls.filter((c) => String(c[0]).includes("gpsjam.org/data/")).length)
      .toBeGreaterThan(1);
  });

  it("adsb.lol 이 429·실패여도 CSV만으로 200 을 주고 실시간 목록은 비워 둔다", async () => {
    const fetchMock = stubFetch((url) => {
      if (url.includes("api.adsb.lol/")) return new Response("rate limited", { status: 429 });
      return csvOk(url);
    });
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const response = await GET();
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.mode).toBe("csv-only");
    expect(json.cells).toHaveLength(1);
    expect(json.realtimeCells).toEqual([]);
    expect(json.surgeZones).toEqual([]);
    expect(json.realtime.status).toBe("unavailable");
    expect(json.realtime.rateLimited).toBe(true);
  });

  it("어제 CSV 를 못 받으면 502와 빈 목록 — 교란 데이터를 지어내지 않는다", async () => {
    const fetchMock = stubFetch(() => new Response("gone", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const response = await GET();
    const json = await response.json();

    expect(response.status).toBe(502);
    expect(json.cells).toEqual([]);
    expect(json.realtimeCells).toEqual([]);
    expect(json.surgeZones).toEqual([]);
    expect(json.mode).toBe("csv-only");
    expect(typeof json.error).toBe("string");
    // CSV 실패 시 adsb.lol 은 부르지 않는다
    expect(
      fetchMock.mock.calls.some((c) => String(c[0]).includes("api.adsb.lol")),
    ).toBe(false);
  });
});
