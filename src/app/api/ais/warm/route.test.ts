import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PaidApiStore } from "@/lib/paidApiGuard";
import type { AisVessel } from "@/data/geoTypes";

/**
 * POST /api/ais/warm — MarineTraffic 유료 호출 가드.
 *
 *  - 가드 허용이면 shiptype 6/7/8 세 번 부른다(호출 수 3).
 *  - 상한에 닿으면 그 shiptype 부터는 upstream 을 부르지 않고 capped:true 로 보고한다.
 */

const writeAisToD1 = vi.fn();

vi.mock("@/lib/d1MaritimeAir", () => ({
  writeAisToD1: (...args: unknown[]) => writeAisToD1(...args),
}));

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
  return { guard, POST: route.POST };
}

const MT_ROW = {
  MMSI: "636012345",
  LAT: 26.6,
  LON: 56.7,
  SHIPNAME: "TEST TANKER",
  SHIPTYPE: 70,
  TIMESTAMP: "2026-12-19T01:00:00Z",
};

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function post(): Request {
  return new Request("http://localhost/api/ais/warm?max=50", { method: "POST" });
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  writeAisToD1.mockReset();
  writeAisToD1.mockImplementation(async (vessels: AisVessel[]) => vessels.length);
  vi.stubEnv("MARINETRAFFIC_API_KEY", "mt-test-key");
  vi.stubEnv("MARINETRAFFIC_ENABLED", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/ais/warm 유료 가드", () => {
  it("스위치가 없으면 키가 있어도 MarineTraffic 을 부르지 않는다", async () => {
    vi.stubEnv("MARINETRAFFIC_ENABLED", "");
    const fetchMock = vi.fn(async () => jsonResponse([MT_ROW]));
    vi.stubGlobal("fetch", fetchMock);
    const { POST } = await loadWithStore(fakeStore());
    const body = (await (await POST(post())).json()) as { ok: boolean };
    expect(fetchMock).not.toHaveBeenCalled();
    expect(body.ok).toBe(false);
  });

  it("가드 허용이면 shiptype 3회를 부르고 호출 수를 3으로 보고한다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_MARINETRAFFIC", "10");
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return jsonResponse([MT_ROW]);
      }),
    );
    const { POST } = await loadWithStore(fakeStore());
    const res = await POST(post());
    const body = (await res.json()) as {
      ok: boolean;
      written: number;
      fetched: number;
      calls: number;
      capped: boolean;
    };
    expect(urls).toHaveLength(3);
    expect(urls.every((u) => u.includes("services.marinetraffic.com"))).toBe(true);
    expect(body.ok).toBe(true);
    expect(body.calls).toBe(3);
    expect(body.capped).toBe(false);
    expect(body.fetched).toBeGreaterThan(0);
  });

  it("상한에 닿으면 MarineTraffic 을 부르지 않고 capped:true 로 보고한다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_MARINETRAFFIC", "1");
    const fetchMock = vi.fn(async () => jsonResponse([MT_ROW]));
    vi.stubGlobal("fetch", fetchMock);
    const { guard, POST } = await loadWithStore(fakeStore());
    expect((await guard.reservePaidApiCall("marinetraffic")).allowed).toBe(true);

    const res = await POST(post());
    const body = (await res.json()) as {
      ok: boolean;
      written: number;
      fetched: number;
      calls: number;
      capped: boolean;
      error?: string;
    };
    expect(fetchMock).not.toHaveBeenCalled();
    expect(body.ok).toBe(false);
    expect(body.written).toBe(0);
    expect(body.calls).toBe(0);
    expect(body.capped).toBe(true);
    expect(body.error).toContain("cap");
  });

  it("상한이 중간에 닿으면 남은 shiptype 는 부르지 않는다", async () => {
    vi.stubEnv("PAID_API_DAILY_CAP_MARINETRAFFIC", "2");
    const fetchMock = vi.fn(async () => jsonResponse([MT_ROW]));
    vi.stubGlobal("fetch", fetchMock);
    const { guard, POST } = await loadWithStore(fakeStore());
    expect((await guard.reservePaidApiCall("marinetraffic")).allowed).toBe(true);

    const res = await POST(post());
    const body = (await res.json()) as { calls: number; capped: boolean; ok: boolean };
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(body.calls).toBe(1);
    expect(body.capped).toBe(true);
    expect(body.ok).toBe(true);
  });
});
