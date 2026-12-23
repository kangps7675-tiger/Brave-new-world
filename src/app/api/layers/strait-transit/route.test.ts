import { afterEach, describe, expect, it, vi } from "vitest";
import { PORTWATCH_CHOKEPOINT_DAILY_QUERY_URL, shiftIsoDate } from "@/lib/straitTransit";

const LATEST = "2026-12-13";

/** 2026-12-13 을 0일차로 두고 101일치: 최근 7일은 50척, 그 앞은 100척으로 만든 ArcGIS 응답 */
function portWatchSample() {
  const features: Array<{ attributes: Record<string, unknown> }> = [];
  for (let offset = 0; offset < 101; offset += 1) {
    const recent = offset <= 6;
    const total = recent ? 50 : 100;
    const tanker = recent ? 10 : 40;
    const cargo = total - tanker;
    features.push({
      attributes: {
        portid: "chokepoint6",
        date: shiftIsoDate(LATEST, -offset),
        n_total: total,
        n_tanker: tanker,
        n_cargo: cargo,
      },
    });
  }
  return { features };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("GET /api/layers/strait-transit", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("PortWatch 일일 통과량을 급감 지수로 정규화해 CDN 캐시 헤더와 함께 돌려준다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(portWatchSample()));
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      receivedAt: string;
      cached: boolean;
      source: string;
      sourceUrl: string;
      count: number;
      latestDate: string | null;
      latestAgeDays: number | null;
      windowDays: number;
      baselineDays: number;
      thresholds: { dropPct: number; severeDropPct: number };
      straits: Array<{
        id: string;
        portid: string;
        lat: number;
        lng: number;
        latestDate: string | null;
        status: string;
        dropIndex: number | null;
        source: string;
        sourceUrl: string;
        total: {
          recentAvg: number | null;
          baselineAvg: number | null;
          changePct: number | null;
          latestCount: number | null;
          status: string;
        };
        tanker: { recentAvg: number | null; changePct: number | null; status: string; latestCount: number | null };
        cargo: { recentAvg: number | null; changePct: number | null; status: string; latestCount: number | null };
      }>;
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "public, s-maxage=21600, stale-while-revalidate=43200",
    );
    expect(body.ok).toBe(true);
    expect(body.source).toBe("IMF PortWatch (IMF/Oxford)");
    expect(body.sourceUrl).toBe(
      "https://portwatch.imf.org/datasets/42132aa4e2fc4d41bdaf9a445f688931/about",
    );
    expect(Number.isFinite(Date.parse(body.receivedAt))).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.count).toBe(4);
    expect(body.latestDate).toBe(LATEST);
    expect(typeof body.latestAgeDays).toBe("number");
    expect(body.windowDays).toBe(7);
    expect(body.baselineDays).toBe(90);
    expect(body.thresholds).toEqual({ dropPct: -20, severeDropPct: -40 });
    expect(body.straits.map((s) => s.id)).toEqual([
      "hormuz",
      "bab-el-mandeb",
      "suez",
      "malacca",
    ]);

    const hormuz = body.straits[0]!;
    expect(hormuz.portid).toBe("chokepoint6");
    expect(hormuz.lat).toBe(26.58);
    expect(hormuz.lng).toBe(56.25);
    expect(hormuz.latestDate).toBe(LATEST);
    expect(hormuz.status).toBe("severe_drop");
    expect(hormuz.dropIndex).toBe(75);
    expect(hormuz.source).toBe("IMF PortWatch (IMF/Oxford)");
    expect(hormuz.sourceUrl).toBe(
      "https://portwatch.imf.org/datasets/42132aa4e2fc4d41bdaf9a445f688931/about",
    );
    expect(hormuz.total.recentAvg).toBe(50);
    expect(hormuz.total.baselineAvg).toBe(100);
    expect(hormuz.total.changePct).toBe(-50);
    expect(hormuz.total.latestCount).toBe(50);
    expect(hormuz.total.status).toBe("severe_drop");
    expect(hormuz.tanker.recentAvg).toBe(10);
    expect(hormuz.tanker.changePct).toBe(-75);
    expect(hormuz.tanker.latestCount).toBe(10);
    expect(hormuz.tanker.status).toBe("severe_drop");
    expect(hormuz.cargo.recentAvg).toBe(40);
    expect(hormuz.cargo.changePct).toBe(-33.3);
    expect(hormuz.cargo.status).toBe("drop");
    expect(hormuz.cargo.latestCount).toBe(40);

    // 자료가 없는 해협은 지어내지 않고 unknown 으로 둔다
    for (const missing of body.straits.slice(1)) {
      expect(missing.status).toBe("unknown");
      expect(missing.latestDate).toBeNull();
      expect(missing.total.recentAvg).toBeNull();
      expect(missing.total.changePct).toBeNull();
      expect(missing.dropIndex).toBeNull();
    }

    // 상류 요청은 키 없이 4개 portid 를 조회한다
    const calledUrl = new URL(String(fetchMock.mock.calls[0]![0]));
    expect(calledUrl.origin + calledUrl.pathname).toBe(PORTWATCH_CHOKEPOINT_DAILY_QUERY_URL);
    const where = calledUrl.searchParams.get("where") ?? "";
    for (const portid of ["chokepoint6", "chokepoint4", "chokepoint1", "chokepoint5"]) {
      expect(where).toContain(`'${portid}'`);
    }
    expect(calledUrl.searchParams.get("outFields")).toBe("portid,date,n_total,n_tanker,n_cargo");
    expect(calledUrl.searchParams.get("f")).toBe("json");
    expect(calledUrl.toString()).not.toMatch(/token=|key=|apikey=/i);
  });

  it("6시간 캐시 안에서는 상류를 다시 부르지 않는다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(portWatchSample()));
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const first = (await (await GET()).json()) as { ok: boolean; cached: boolean };
    const second = (await (await GET()).json()) as { ok: boolean; cached: boolean };

    expect(first.ok).toBe(true);
    expect(first.cached).toBe(false);
    expect(second.ok).toBe(true);
    expect(second.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("상류가 실패하면 ok:false·빈 배열·no-store 로 답하고 가짜 수치를 만들지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      source: string;
      count: number;
      latestDate: string | null;
      straits: unknown[];
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body.ok).toBe(false);
    expect(body.source).toBe("IMF PortWatch (IMF/Oxford)");
    expect(body.count).toBe(0);
    expect(body.latestDate).toBeNull();
    expect(body.straits).toEqual([]);
  });

  it("상류가 5xx 를 주면 실패로 본다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("upstream error", { status: 503 })));

    const { GET } = await import("./route");
    const response = await GET();
    const body = (await response.json()) as { ok: boolean; straits: unknown[] };

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body.ok).toBe(false);
    expect(body.straits).toEqual([]);
  });

  it("ArcGIS 가 error 본문을 주거나 features 가 비면 실패로 본다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ error: { message: "Invalid query" } })),
    );
    const { GET } = await import("./route");
    const errored = (await (await GET()).json()) as { ok: boolean; straits: unknown[] };
    expect(errored.ok).toBe(false);
    expect(errored.straits).toEqual([]);

    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ features: [] })));
    const { GET: GET2 } = await import("./route");
    const emptyResponse = await GET2();
    const empty = (await emptyResponse.json()) as { ok: boolean; straits: unknown[] };
    expect(emptyResponse.headers.get("cache-control")).toBe("private, no-store");
    expect(empty.ok).toBe(false);
    expect(empty.straits).toEqual([]);
  });
});
