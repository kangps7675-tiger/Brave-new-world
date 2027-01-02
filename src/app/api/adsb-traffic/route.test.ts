import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PaidApiStore } from "@/lib/paidApiGuard";
import type { MilitaryAircraft } from "@/data/geoTypes";

/**
 * GET /api/adsb-traffic — 유료 원천(ADS-B Exchange · OpenSky) 호출 가드.
 *
 *  - 가드 허용이면 유료 호스트를 부른다.
 *  - 상한에 닿으면 유료 호스트를 부르지 않고 무료 폴백(adsb.lol) · D1 스냅샷 · capped 응답 순으로 버틴다.
 *  - OpenSky 크레딧 상한에 닿으면 OpenSky 를 부르지 않는다.
 */

const readAdsbFromD1 = vi.fn();
const readAdsbFromIngestWorker = vi.fn();
const fetchOpenSky = vi.fn();
const openSkyCredentialsFromEnv = vi.fn();
const fetchOpenSkyWorldwideCivil = vi.fn();

vi.mock("@/lib/d1MaritimeAir", () => ({
  readAdsbFromD1: (...args: unknown[]) => readAdsbFromD1(...args),
  readAdsbFromIngestWorker: (...args: unknown[]) => readAdsbFromIngestWorker(...args),
}));

vi.mock("@/lib/openSkyAuth", () => ({
  fetchOpenSky: (...args: unknown[]) => fetchOpenSky(...args),
  openSkyCredentialsFromEnv: (...args: unknown[]) => openSkyCredentialsFromEnv(...args),
}));

vi.mock("@/lib/openSkyWorld", () => ({
  fetchOpenSkyWorldwideCivil: (...args: unknown[]) => fetchOpenSkyWorldwideCivil(...args),
}));

const RAPID = "0123456789msh0123456789abcdefp0123456jsn0123456789abcdef";
const GATEWAY = "gateway-key";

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

async function loadWithStore(store: PaidApiStore) {
  const guard = await import("@/lib/paidApiGuard");
  guard.__resetPaidApiGuardForTests();
  guard.__setPaidApiStoreForTests(store);
  const route = await import("./route");
  return { guard, GET: route.GET };
}

function snapshotAircraft(): MilitaryAircraft {
  return {
    id: "abc123",
    hex: "abc123",
    callsign: "SNAP2",
    registration: null,
    lat: 26.6,
    lng: 56.7,
    altitude: 12000,
    altitudeGeom: null,
    groundSpeed: 450,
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
    type: "A320",
    category: null,
    dbFlags: 0,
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
  return new Request(`http://localhost/api/adsb-traffic${query}`);
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  readAdsbFromD1.mockReset();
  readAdsbFromIngestWorker.mockReset();
  fetchOpenSky.mockReset();
  openSkyCredentialsFromEnv.mockReset();
  fetchOpenSkyWorldwideCivil.mockReset();
  readAdsbFromD1.mockResolvedValue(null);
  readAdsbFromIngestWorker.mockResolvedValue(null);
  openSkyCredentialsFromEnv.mockReturnValue({ clientId: "id", clientSecret: "secret" });
  vi.stubEnv("API_STUB_MODE", "false");
  vi.stubEnv("ADSBEXCHANGE_API_KEY", GATEWAY);
  // OpenSky 자격증명은 stub env 로 켠다 (hasOpenSkyCredentials 가 env 를 읽는다)
  vi.stubEnv("OPENSKY_CLIENT_ID", "id");
  vi.stubEnv("OPENSKY_CLIENT_SECRET", "secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/adsb-traffic 뷰포트 유료 가드", () => {
  it("RapidAPI 키는 뷰포트에 쓰지 않는다 (전 세계 군용기 전용)", async () => {
    vi.stubEnv("ADSBEXCHANGE_API_KEY", RAPID);
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return jsonResponse({ ac: [{ hex: "abc123", lat: 26.6, lon: 56.7 }] });
      }),
    );
    fetchOpenSky.mockResolvedValue({ response: jsonResponse({ states: [], time: 0 }), authenticated: true });
    const { GET } = await loadWithStore(fakeStore());
    await GET(get("?lat=26.6&lng=56.7"));
    expect(urls.some((u) => u.includes("api.adsb.lol"))).toBe(true);
    expect(urls.some((u) => u.includes("rapidapi"))).toBe(false);
  });

  it("가드 허용이면 게이트웨이 뷰포트 주소를 부르고 CDN 캐시 헤더를 준다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "10");
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return jsonResponse({
          ac: [{ hex: "abc123", flight: "TEST1", lat: 26.6, lon: 56.7, alt_baro: 12000, gs: 450 }],
        });
      }),
    );
    // OpenSky bbox 는 비워 두어 adsbx 경로를 본다
    fetchOpenSky.mockResolvedValue({
      response: jsonResponse({ states: [], time: 0 }),
      authenticated: true,
    });
    const { GET } = await loadWithStore(fakeStore());
    const res = await GET(get("?lat=26.6&lng=56.7"));
    const body = (await res.json()) as { provider: string; capped?: boolean };
    expect(urls.some((u) => u.includes("adsbexchange"))).toBe(true);
    expect(body.provider).toBe("adsbx");
    expect(body.capped).toBeUndefined();
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=45");
  });

  it("ADS-B 상한에 닿으면 ADS-B Exchange 를 부르지 않고 무료 폴백(adsb.lol)으로 답한다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "1");
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return jsonResponse({
          ac: [{ hex: "abc123", flight: "TEST1", lat: 26.6, lon: 56.7, alt_baro: 12000, gs: 450 }],
        });
      }),
    );
    fetchOpenSky.mockResolvedValue({
      response: jsonResponse({ states: [], time: 0 }),
      authenticated: true,
    });
    const { guard, GET } = await loadWithStore(fakeStore());
    expect((await guard.reservePaidApiCall("adsb")).allowed).toBe(true);
    const res = await GET(get("?lat=26.6&lng=56.7"));
    const body = (await res.json()) as { provider: string; capped?: boolean };
    expect(urls.some((u) => u.includes("adsbexchange"))).toBe(false);
    expect(urls.some((u) => u.includes("api.adsb.lol"))).toBe(true);
    expect(body.provider).toBe("adsb.lol");
    expect(body.capped).toBe(true);
  });

  it("상한에 닿고 무료 폴백도 비면 live=1 이어도 D1 스냅샷으로 답한다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "1");
    readAdsbFromD1.mockResolvedValue({
      source: "d1",
      receivedAt: "2026-12-19T02:00:00.000Z",
      count: 1,
      aircraft: [snapshotAircraft()],
    });
    fetchOpenSky.mockResolvedValue({
      response: jsonResponse({ states: [], time: 0 }),
      authenticated: true,
    });
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return new Response("fail", { status: 503 });
      }),
    );
    const { guard, GET } = await loadWithStore(fakeStore());
    expect((await guard.reservePaidApiCall("adsb")).allowed).toBe(true);
    const res = await GET(get("?lat=26.6&lng=56.7&live=1"));
    const body = (await res.json()) as { source: string; count: number; capped?: boolean };
    expect(urls.some((u) => u.includes("adsbexchange"))).toBe(false);
    expect(body.source).toBe("d1");
    expect(body.capped).toBe(true);
    expect(body.count).toBe(1);
  });

  it("상한에 닿고 스냅샷도 없으면 ok:false + capped 로 답한다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "1");
    fetchOpenSky.mockResolvedValue({
      response: jsonResponse({ states: [], time: 0 }),
      authenticated: true,
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("fail", { status: 503 })));
    const { guard, GET } = await loadWithStore(fakeStore());
    expect((await guard.reservePaidApiCall("adsb")).allowed).toBe(true);
    const res = await GET(get("?lat=26.6&lng=56.7&live=1"));
    const body = (await res.json()) as { ok: boolean; capped: boolean; source: string; count: number };
    expect(body.ok).toBe(false);
    expect(body.capped).toBe(true);
    expect(body.source).toBe("capped");
    expect(body.count).toBe(0);
  });
});

describe("GET /api/adsb-traffic OpenSky 가드", () => {
  it("OpenSky 상한에 닿으면 fetchOpenSky 를 부르지 않고 D1 스냅샷으로 답한다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_OPENSKY", "1");
    readAdsbFromD1.mockResolvedValue({
      source: "d1",
      receivedAt: "2026-12-19T02:00:00.000Z",
      count: 1,
      aircraft: [snapshotAircraft()],
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("fail", { status: 503 })));
    const { guard, GET } = await loadWithStore(fakeStore());
    expect((await guard.reservePaidApiCall("opensky")).allowed).toBe(true);

    const res = await GET(get("?lat=26.6&lng=56.7"));
    const body = (await res.json()) as { source: string; count: number };
    expect(fetchOpenSky).not.toHaveBeenCalled();
    expect(body.source).toBe("d1");
    expect(body.count).toBe(1);
  });

  it("전세계 조회도 OpenSky 상한에 닿으면 fetchOpenSkyWorldwideCivil 을 부르지 않는다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_OPENSKY", "1");
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "0");
    readAdsbFromD1.mockResolvedValue({
      source: "d1",
      receivedAt: "2026-12-19T02:00:00.000Z",
      count: 1,
      aircraft: [snapshotAircraft()],
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("fail", { status: 503 })));
    const { guard, GET } = await loadWithStore(fakeStore());
    expect((await guard.reservePaidApiCall("opensky")).allowed).toBe(true);

    const res = await GET(get());
    const body = (await res.json()) as { source: string; count: number; openskyNote?: string };
    expect(fetchOpenSkyWorldwideCivil).not.toHaveBeenCalled();
    expect(body.source).toBe("d1");
    expect(body.openskyNote).toBe("capped");
    expect(body.count).toBe(1);
  });
});
