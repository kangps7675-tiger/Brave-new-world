import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PaidApiStore } from "@/lib/paidApiGuard";

/**
 * GET /api/sea-weather — Datalastic 유료 크레딧 원천 가드.
 *
 *  - 가드 허용이면 Datalastic 을 부른다.
 *  - 상한에 닿으면 부르지 않고, 마지막 성공값이 있으면 stale+capped 로, 없으면 capped 로 답한다.
 *  - 키가 없으면 가드를 세지 않는다(호출 자체가 없다).
 */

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

const WEATHER_BODY = {
  meta: { success: true },
  data: {
    weather: {
      latitude: 13.5,
      longitude: 42.8,
      current: {
        time: "2026-12-19T01:00",
        wave_height: 1.2,
        wind_speed_10m: 18.3,
        wave_period: 5,
      },
    },
  },
};

function weatherResponse(): Response {
  return new Response(JSON.stringify(WEATHER_BODY), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function get(): Request {
  return new Request("http://localhost/api/sea-weather?region=red-sea");
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv("API_STUB_MODE", "false");
  vi.stubEnv("DATALASTIC_API_KEY", "dl-test-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/sea-weather 유료 가드", () => {
  it("가드 허용이면 Datalastic 을 부르고 응답을 준다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_DATALASTIC", "10");
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return weatherResponse();
      }),
    );
    const { guard, GET } = await loadWithStore(fakeStore());
    const res = await GET(get());
    const body = (await res.json()) as {
      enabled: boolean;
      capped?: boolean;
      now: { waveHeightM: number } | null;
    };
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("api.datalastic.com");
    expect(body.enabled).toBe(true);
    expect(body.capped).toBeUndefined();
    expect(body.now?.waveHeightM).toBe(1.2);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=1200");
    const status = await guard.readPaidApiGuardStatus();
    expect(status?.sources.find((s) => s.source === "datalastic")?.calls).toBe(1);
  });

  it("상한에 닿으면 Datalastic 을 부르지 않고 capped 로 답한다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_DATALASTIC", "1");
    const fetchMock = vi.fn(async () => weatherResponse());
    vi.stubGlobal("fetch", fetchMock);
    const { guard, GET } = await loadWithStore(fakeStore());
    expect((await guard.reservePaidApiCall("datalastic")).allowed).toBe(true);

    const res = await GET(get());
    const body = (await res.json()) as {
      enabled: boolean;
      capped?: boolean;
      reason?: string;
      now: unknown;
    };
    expect(fetchMock).not.toHaveBeenCalled();
    expect(body.capped).toBe(true);
    expect(body.reason).toBe("capped");
    expect(body.now).toBeNull();
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=60");
  });

  it("상한에 닿았어도 마지막 성공값이 있으면 stale + capped 로 보여 준다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_DATALASTIC", "1");
    const now = Date.parse("2026-12-19T03:00:00Z");
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    vi.stubGlobal("fetch", vi.fn(async () => weatherResponse()));
    const { GET } = await loadWithStore(fakeStore());

    const first = (await (await GET(get())).json()) as { now: { waveHeightM: number } | null };
    expect(first.now?.waveHeightM).toBe(1.2);

    // 20분 캐시가 지난 뒤 다시 요청 — 이번에는 일일 상한(1회)에 닿아 있다
    clock.mockReturnValue(now + 21 * 60_000);
    const res = await GET(get());
    const body = (await res.json()) as {
      stale?: boolean;
      capped?: boolean;
      now: { waveHeightM: number } | null;
    };
    expect(body.stale).toBe(true);
    expect(body.capped).toBe(true);
    expect(body.now?.waveHeightM).toBe(1.2);
  });

  it("키가 없으면 가드를 세지 않는다", async () => {
    vi.stubEnv("DATALASTIC_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { guard, GET } = await loadWithStore(fakeStore());
    const res = await GET(get());
    const body = (await res.json()) as { enabled: boolean; reason?: string };
    expect(fetchMock).not.toHaveBeenCalled();
    expect(body.enabled).toBe(false);
    expect(body.reason).toBe("no-key");
    const status = await guard.readPaidApiGuardStatus();
    expect(status?.sources.find((s) => s.source === "datalastic")?.calls).toBe(0);
  });
});
