import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetOpenSkyAuthForTests } from "./openSkyAuth";
import { fetchOpenSkyWorldwideCivil } from "./openSkyWorld";

/** OpenSky states/all 은 배열 순서가 고정이다: hex, callsign, country, time_pos, last_contact, lon, lat, ... */
function state(
  hex: string,
  lat: number,
  lng: number,
  callsign: string,
  extra: unknown[] = [],
): unknown[] {
  return [
    hex,
    callsign,
    "Testland",
    1_797_000_000,
    1_797_000_000,
    lng,
    lat,
    35_000,
    false,
    450,
    90,
    0,
    null,
    35_000,
    "1234",
    false,
    0,
    4,
    ...extra,
  ];
}

const WORLD_STATES = [
  state("a1b2c3", 39.1, -77.5, "UAL1"), // 미 동부
  state("a1b2c4", 47.4, -122.3, "ASA2"), // 미 서부
  state("a1b2c5", 51.5, -0.1, "BAW3"), // 유럽
  state("a1b2c6", 25.2, 55.3, "UAE4"), // 중동
  state("a1b2c7", 35.6, 139.7, "ANA5"), // 동아시아
  state("a1b2c8", -33.9, 151.2, "QFA6"), // 오세아니아
  state("a1b2c9", -23.5, -46.6, "TAM7"), // 남미
  state("a1b2ca", -26.2, 28.0, "SAA8"), // 아프리카
];

function okFetchFactory(states: unknown[]) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("protocol/openid-connect/token")) {
      return new Response(JSON.stringify({ access_token: "tok", expires_in: 1_800 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/states/all")) {
      return new Response(
        JSON.stringify({ time: 1_797_000_050, states }),
        { status: 200, headers: { "Content-Type": "application/json", "X-Rate-Limit-Remaining": "3990" } },
      );
    }
    return new Response("not found", { status: 404 });
  });
}

describe("fetchOpenSkyWorldwideCivil", () => {
  beforeEach(() => {
    resetOpenSkyAuthForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("자격증명이 없으면 익명으로 한 번 부르고, 거절되면 이유를 남긴다", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        calls.push(String(input));
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
      }),
    );
    const result = await fetchOpenSkyWorldwideCivil({ credentials: null, max: 100 });
    expect(result.aircraft).toEqual([]);
    expect(result.error).toBe("http 401 (anonymous)");
    expect(calls).toHaveLength(1);
  });

  it("자격증명이 있으면 익명보다 먼저 OAuth 로 부른다 — 익명은 25초 기다린 뒤 거절당한다", async () => {
    const calls: Array<{ url: string; auth: string | null }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, auth: new Headers(init?.headers).get("Authorization") });
        if (url.includes("protocol/openid-connect/token")) {
          return new Response(JSON.stringify({ access_token: "tok", expires_in: 1_800 }), {
            status: 200,
          });
        }
        const auth = new Headers(init?.headers).get("Authorization");
        if (!auth) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
        return new Response(JSON.stringify({ time: 1_797_000_050, states: WORLD_STATES }), {
          status: 200,
        });
      }),
    );
    const result = await fetchOpenSkyWorldwideCivil({
      credentials: { clientId: "id", clientSecret: "secret" },
      max: 20,
    });
    expect(result.error).toBeNull();
    expect(result.authenticated).toBe(true);
    expect(result.aircraft.length).toBeGreaterThan(0);
    const stateCalls = calls.filter((c) => c.url.includes("/states/all"));
    expect(stateCalls).toHaveLength(1);
    expect(stateCalls[0]!.auth).toBe("Bearer tok");
  });

  it("OAuth 가 거절당하면 익명으로 한 번 더 본다", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("protocol/openid-connect/token")) {
          return new Response(JSON.stringify({ access_token: "tok", expires_in: 1_800 }), {
            status: 200,
          });
        }
        const auth = new Headers(init?.headers).get("Authorization");
        if (auth) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
        return new Response(JSON.stringify({ time: 1_797_000_050, states: WORLD_STATES }), {
          status: 200,
        });
      }),
    );
    const result = await fetchOpenSkyWorldwideCivil({
      credentials: { clientId: "id", clientSecret: "secret" },
      max: 20,
    });
    expect(result.error).toBeNull();
    expect(result.authenticated).toBe(false);
    expect(calls.filter((u) => u.includes("/states/all"))).toHaveLength(2);
  });

  it("연결이 죽었으면 익명으로 다시 부르지 않는다 — 25초를 한 번 더 버릴 뿐이다", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("protocol/openid-connect/token")) {
          return new Response(JSON.stringify({ access_token: "tok", expires_in: 1_800 }), {
            status: 200,
          });
        }
        throw new TypeError("fetch failed");
      }),
    );
    const result = await fetchOpenSkyWorldwideCivil({
      credentials: { clientId: "id", clientSecret: "secret" },
      max: 20,
    });
    expect(result.error).toBe("network");
    expect(result.aircraft).toEqual([]);
    expect(calls.filter((u) => u.includes("/states/all"))).toHaveLength(1);
  });

  it("자격증명이 없으면 예전처럼 익명 한 번뿐이다", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        calls.push(String(input));
        return new Response(JSON.stringify({ error: "rate limited" }), { status: 429 });
      }),
    );
    const result = await fetchOpenSkyWorldwideCivil({ credentials: null, max: 50 });
    expect(result.error).toBe("http 429 (anonymous)");
    expect(calls).toHaveLength(1);
  });

  it("전 세계 state 를 대륙별로 고르게 돌려준다", async () => {
    vi.stubGlobal(
      "fetch",
      okFetchFactory([
        ...WORLD_STATES,
        // 한 지역이 상한을 다 먹지 않는지 보려고 미 동부를 많이 채운다
        ...Array.from({ length: 60 }, (_, i) => state(`b0${i}`, 38 + i * 0.01, -77, `E${i}`)),
      ]),
    );
    const result = await fetchOpenSkyWorldwideCivil({
      credentials: { clientId: "id", clientSecret: "secret" },
      max: 20,
    });
    expect(result.error).toBeNull();
    expect(result.states).toBe(68);
    expect(result.rateLimitRemaining).toBe("3990");
    expect(result.aircraft).toHaveLength(20);

    const regions = new Set<string>();
    for (const ac of result.aircraft) {
      if (ac.lng < -30) regions.add("americas");
      else if (ac.lng < 40) regions.add("europe-africa");
      else if (ac.lng < 110) regions.add("mideast-asia");
      else regions.add("asia-pacific");
    }
    expect(regions.size).toBe(4);
  });

  it("상류가 거절하면 상태와 이유를 남긴다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("protocol/openid-connect/token")) {
          return new Response(JSON.stringify({ access_token: "tok", expires_in: 1_800 }), {
            status: 200,
          });
        }
        return new Response(JSON.stringify({ error: "rate limited" }), { status: 429 });
      }),
    );
    const result = await fetchOpenSkyWorldwideCivil({
      credentials: { clientId: "id", clientSecret: "secret" },
      max: 50,
    });
    expect(result.aircraft).toEqual([]);
    expect(result.status).toBe(429);
    expect(result.error).toBe("http 429");
  });
});
