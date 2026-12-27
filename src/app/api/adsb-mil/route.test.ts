import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PaidApiStore } from "@/lib/paidApiGuard";
import type { MilitaryAircraft } from "@/data/geoTypes";

/**
 * GET /api/adsb-mil — 유료 ADS-B(RapidAPI/gateway) 호출 가드.
 *
 *  - 가드 허용이면 RapidAPI 주소를 부르고 응답 캐시 헤더(s-maxage=45)를 준다.
 *  - 상한에 닿으면 유료 호스트는 부르지 않는다. 무료 폴백(adsb.lol)이나 D1 스냅샷으로 답하고,
 *    둘 다 없으면 ok:false + capped 로 답한다.
 *  - live=1 이어도 D1 스냅샷이 있으면 그걸로 버틴다.
 */

const readAdsbFromD1 = vi.fn();
const readAdsbFromIngestWorker = vi.fn();
const attachAdsbTrackHistory = vi.hoisted(() => vi.fn());

vi.mock("@/lib/d1MaritimeAir", () => ({
  readAdsbFromD1: (...args: unknown[]) => readAdsbFromD1(...args),
  readAdsbFromIngestWorker: (...args: unknown[]) => readAdsbFromIngestWorker(...args),
}));

vi.mock("@/lib/tankerSurgeTrailHistory", () => ({
  attachAdsbTrackHistory: (surges: unknown) => attachAdsbTrackHistory(surges),
}));

const RAPID = "0123456789msh0123456789abcdefp0123456jsn0123456789abcdef";

function fakeStore(): PaidApiStore {
  const rows = new Map<string, { calls: number; cappedAt: string | null }>();
  const key = (source: string, day: string) => `${source}:${day}`;
  return {
    async reserve({ source, day, cap, nowIso }) {
      const k = key(source, day);
      const row = rows.get(k) ?? { calls: 0, cappedAt: null };
      if (row.calls >= cap) {
        row.cappedAt = row.cappedAt ?? nowIso;
        rows.set(k, row);
        return { allowed: false, calls: row.calls, cappedAt: row.cappedAt };
      }
      if (cap <= 0) return { allowed: false, calls: row.calls, cappedAt: row.cappedAt };
      row.calls += 1;
      if (row.calls >= cap) row.cappedAt = row.cappedAt ?? nowIso;
      rows.set(k, row);
      return { allowed: true, calls: row.calls, cappedAt: row.cappedAt };
    },
    async readDay(day) {
      const out: Array<{ source: string; calls: number; cappedAt: string | null }> = [];
      for (const [k, row] of rows) {
        const [source, rowDay] = k.split(":");
        if (rowDay === day) out.push({ source: source!, calls: row.calls, cappedAt: row.cappedAt });
      }
      return out;
    },
  };
}

/** 모듈을 새로 불러와 저장소를 꽂는다 — 라우트와 같은 인스턴스여야 한다 */
async function loadWithStore(store: PaidApiStore) {
  const guard = await import("@/lib/paidApiGuard");
  guard.__resetPaidApiGuardForTests();
  guard.__setPaidApiStoreForTests(store);
  const route = await import("./route");
  return { guard, GET: route.GET };
}

function snapshotAircraft(): MilitaryAircraft {
  return {
    id: "af351f",
    hex: "af351f",
    callsign: "SNAP1",
    registration: null,
    lat: 25.77,
    lng: 56.75,
    altitude: 20000,
    altitudeGeom: null,
    groundSpeed: 488,
    indicatedAirspeed: null,
    trueAirspeed: null,
    mach: null,
    track: null,
    trackRate: null,
    roll: null,
    magHeading: null,
    trueHeading: null,
    baroRate: null,
    geomRate: null,
    squawk: null,
    emergency: null,
    type: "F35",
    category: null,
    dbFlags: 1,
    windDirection: null,
    windSpeed: null,
    navAltitudeMcp: null,
    navHeading: null,
    navModes: null,
    seen: null,
    seenPos: null,
    rssi: null,
    acasAdvisory: null,
    timestamp: "2026-12-19T02:00:00.000Z",
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function get(query = ""): Request {
  return new Request(`http://localhost/api/adsb-mil${query}`);
}

/** 상한 1회를 이미 써서 오늘 상한에 닿게 만든다 */
async function capReached(guard: typeof import("@/lib/paidApiGuard")) {
  vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "1");
  const first = await guard.reservePaidApiCall("adsb");
  expect(first.allowed).toBe(true);
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  readAdsbFromD1.mockReset();
  readAdsbFromIngestWorker.mockReset();
  attachAdsbTrackHistory.mockReset();
  attachAdsbTrackHistory.mockImplementation(async (surges: unknown) => surges);
  readAdsbFromD1.mockResolvedValue(null);
  readAdsbFromIngestWorker.mockResolvedValue(null);
  vi.stubEnv("API_STUB_MODE", "false");
  vi.stubEnv("ADSBEXCHANGE_API_KEY", RAPID);
  vi.stubEnv("ADSBEXCHANGE_MIL_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/adsb-mil 유료 가드", () => {
  it("가드 허용이면 RapidAPI 를 부르고 CDN 캐시 헤더를 준다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "10");
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return jsonResponse({
          ac: [{ hex: "af351f", t: "F35", lat: 25.77, lon: 56.75, dbFlags: 1, alt_baro: 20000, gs: 488 }],
        });
      }),
    );
    const { GET } = await loadWithStore(fakeStore());
    const res = await GET(get("?live=1"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { provider: string; count: number; capped?: boolean };
    expect(urls[0]).toContain("rapidapi");
    expect(body.provider).toBe("adsbx");
    expect(body.count).toBeGreaterThan(0);
    expect(body.capped).toBeUndefined();
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=45");
  });

  it("상한에 닿으면 RapidAPI 를 부르지 않고 무료 폴백(adsb.lol)으로 답한다", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return jsonResponse({
          ac: [{ hex: "af351f", t: "F35", lat: 25.77, lon: 56.75, dbFlags: 1, alt_baro: 20000, gs: 488 }],
        });
      }),
    );
    const { guard, GET } = await loadWithStore(fakeStore());
    await capReached(guard);
    const res = await GET(get("?live=1"));
    const body = (await res.json()) as { provider: string; capped?: boolean };
    expect(urls.some((u) => u.includes("rapidapi"))).toBe(false);
    expect(urls[0]).toContain("api.adsb.lol");
    expect(body.provider).toBe("adsb.lol");
    expect(body.capped).toBe(true);
  });

  it("상한에 닿고 무료 폴백도 비면 live=1 이어도 D1 스냅샷으로 답한다", async () => {
    readAdsbFromD1.mockResolvedValue({
      source: "d1",
      receivedAt: "2026-12-19T02:00:00.000Z",
      count: 1,
      aircraft: [snapshotAircraft()],
    });
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return jsonResponse({ ac: [] });
      }),
    );
    const { guard, GET } = await loadWithStore(fakeStore());
    await capReached(guard);
    const res = await GET(get("?live=1"));
    const body = (await res.json()) as { source: string; count: number; capped?: boolean; provider: string };
    expect(urls.some((u) => u.includes("rapidapi"))).toBe(false);
    expect(body.source).toBe("d1");
    expect(body.provider).toBe("d1");
    expect(body.capped).toBe(true);
    expect(body.count).toBe(1);
  });

  it("상한에 닿고 무료 폴백·D1 스냅샷이 모두 없으면 ok:false + capped 로 답한다", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return new Response("fail", { status: 503 });
      }),
    );
    const { guard, GET } = await loadWithStore(fakeStore());
    await capReached(guard);
    const res = await GET(get("?live=1"));
    const body = (await res.json()) as { ok: boolean; capped: boolean; source: string; count: number };
    expect(urls.some((u) => u.includes("rapidapi"))).toBe(false);
    expect(body.ok).toBe(false);
    expect(body.capped).toBe(true);
    expect(body.source).toBe("capped");
    expect(body.count).toBe(0);
  });

  it("live 가 아니면 유료 호출 없이 D1 스냅샷을 그대로 준다", async () => {
    readAdsbFromD1.mockResolvedValue({
      source: "d1",
      receivedAt: "2026-12-19T02:00:00.000Z",
      count: 1,
      aircraft: [snapshotAircraft()],
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await loadWithStore(fakeStore());
    const res = await GET(get());
    const body = (await res.json()) as { source: string; count: number };
    expect(fetchMock).not.toHaveBeenCalled();
    expect(body.source).toBe("d1");
    expect(body.count).toBe(1);
  });

  it("전략 정찰·핵지휘기(RC-135S·WC-135R·E-6B)를 전 세계 스냅샷에서 별도 식별한다", async () => {
    readAdsbFromD1.mockResolvedValue({
      source: "d1",
      receivedAt: "2026-12-19T02:00:00.000Z",
      count: 3,
      aircraft: [
        { ...snapshotAircraft(), id: "ae01", hex: "ae01", type: "RC135S", callsign: "COBRA 42", lat: 64.5, lng: -150.2 },
        { ...snapshotAircraft(), id: "ae02", hex: "ae02", type: "WC135R", callsign: "PHOENIX", lat: 74.1, lng: 56.3 },
        { ...snapshotAircraft(), id: "ae03", hex: "ae03", type: "E6B", callsign: "SHADOW 5", lat: 36.2, lng: -115.9 },
      ],
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await loadWithStore(fakeStore());
    const res = await GET(get());
    const body = (await res.json()) as {
      aircraft: Array<{ hex: string; strategicRecon?: string | null }>;
      strategicReconAircraft: Array<{ id: string; hex: string; labelKo: string }>;
    };
    expect(body.aircraft.map((a) => a.strategicRecon)).toEqual(["cobra-ball", "constant-phoenix", "mercury"]);
    expect(body.strategicReconAircraft.map((c) => c.id)).toEqual(["cobra-ball", "constant-phoenix", "mercury"]);
    expect(body.strategicReconAircraft[0].labelKo).toContain("코브라볼");
    expect(body.strategicReconAircraft[0].hex).toBe("ae01");
  });

  it("권역 밖 플로리다 급유기 6대가 같은 방향이면 전역 클러스터로 응답하고 D1 궤적을 붙인다", async () => {
    const spots: Array<[number, number]> = [
      [30.5, -88.0],
      [33.0, -85.0],
      [29.0, -82.5],
      [31.0, -80.0],
      [32.0, -86.0],
      [28.8, -84.5],
    ];
    const tankers = spots.map(([lat, lng], i) => ({
      ...snapshotAircraft(),
      id: `ae51${String(i).padStart(2, "0")}`,
      hex: `ae51${String(i).padStart(2, "0")}`,
      callsign: i === 0 ? "DECOR73" : null,
      registration: i === 0 ? null : `59-14${70 + i}`,
      type: i % 2 === 0 ? "KC135" : "KC46",
      lat,
      lng,
      altitude: 30000,
      track: 86 + i,
    }));
    readAdsbFromD1.mockResolvedValue({
      source: "d1",
      receivedAt: "2026-12-25T18:00:00.000Z",
      asOf: "2026-12-25T18:00:00.000Z",
      stale: false,
      count: tankers.length,
      aircraft: tankers,
    });
    attachAdsbTrackHistory.mockImplementation(async (surges: unknown) => {
      const list = surges as Array<{ aircraft: Array<{ hex: string; trail?: unknown[] }> }>;
      for (const surge of list) {
        for (const ac of surge.aircraft) {
          ac.trail = [
            { lat: 29.5, lng: -89.0, at: "2026-12-25T16:30:00.000Z" },
            { lat: ac.hex === "ae5100" ? 30.5 : 29.5, lng: -88.0, at: "2026-12-25T17:00:00.000Z" },
          ];
        }
      }
      return list;
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await loadWithStore(fakeStore());
    const res = await GET(get());
    const body = (await res.json()) as {
      tankerVipSurges: Array<{
        detectionMode: string;
        regionId: string;
        tankerCount: number;
        triggers: string[];
        aircraft: Array<{ hex: string; trail?: unknown[] }>;
      }>;
    };
    expect(fetchMock).not.toHaveBeenCalled();
    expect(attachAdsbTrackHistory).toHaveBeenCalledTimes(1);
    expect(body.tankerVipSurges).toHaveLength(1);
    const surge = body.tankerVipSurges[0]!;
    expect(surge.detectionMode).toBe("global_cluster");
    expect(surge.regionId).toBe("global:us-southeast");
    expect(surge.tankerCount).toBe(6);
    expect(surge.triggers).toContain("tankers");
    expect(surge.aircraft.every((ac) => Array.isArray(ac.trail) && ac.trail.length === 2)).toBe(true);
  });

  it("집결이 없으면 D1 궤적 조회를 부르지 않는다", async () => {
    readAdsbFromD1.mockResolvedValue({
      source: "d1",
      receivedAt: "2026-12-19T02:00:00.000Z",
      count: 1,
      aircraft: [snapshotAircraft()],
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await loadWithStore(fakeStore());
    const res = await GET(get());
    const body = (await res.json()) as { tankerVipSurges: unknown[] };
    expect(body.tankerVipSurges).toEqual([]);
    expect(attachAdsbTrackHistory).not.toHaveBeenCalled();
  });
});
