import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 기본 신선도 읽기는 D1·시세를 부른다 — 이 파일은 1차 출처 다섯 곳만 본다
vi.mock("@/lib/dataFreshness", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/dataFreshness")>();
  return { ...actual, readDataFreshness: async () => [] };
});
import {
  DEGRADED_LATENCY_MS,
  HEALTH_CACHE_TTL_MS,
  PIPELINE_SOURCE_IDS,
  __resetPipelineHealthCacheForTests,
  getPipelineHealth,
  type FetchLike,
  type PipelineSourceId,
} from "./pipelineHealth";

/**
 * 실시간 파이프라인 생존 상태 — 실제 응답에서만 상태가 나오는지 본다.
 *
 * 핵심 계약
 *  - 다섯 무료 1차 출처(USGS·연방관보·IODA·Gamma·ADSB.lol)를 실제 상류 주소로 찌른다.
 *  - 응답을 못 받으면 down·ok:false, 모양이 깨졌거나 느리면 degraded·ok:false.
 *  - 응답을 지어내지 않는다. 실패한 출처 외의 상태는 그대로 내려 준다.
 *  - 5분 기억 밖에서만 상류를 다시 부른다.
 */

const NOW = Date.parse("2026-12-18T10:00:00Z");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const HOST_FIXTURES: Array<[string, () => Response]> = [
  ["earthquake.usgs.gov", () => jsonResponse({ type: "FeatureCollection", features: [{ id: "us1" }] })],
  ["federalregister.gov", () => jsonResponse({ count: 1, results: [{ title: "x" }] })],
  ["api.ioda.inetintel.cc.gatech.edu", () => jsonResponse({ data: [{ level: "warning" }] })],
  ["gamma-api.polymarket.com", () => jsonResponse([{ id: "16183" }])],
  ["api.adsb.lol", () => jsonResponse({ ac: [{ hex: "ae0001" }] })],
];

function okFetch(calls?: string[]): FetchLike {
  return async (url) => {
    calls?.push(url);
    for (const [host, make] of HOST_FIXTURES) {
      if (url.includes(host)) return make();
    }
    throw new Error(`unexpected url ${url}`);
  };
}

function brokenHost(host: string, make: () => Promise<Response>): FetchLike {
  return async (url) => {
    if (url.includes(host)) return make();
    return okFetch()(url);
  };
}

beforeEach(() => {
  __resetPipelineHealthCacheForTests();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getPipelineHealth", () => {
  it("다섯 무료 1차 출처를 실제로 찌르고 상태·지연·확인 시각·원문 URL을 적는다", async () => {
    const calls: string[] = [];
    const payload = await getPipelineHealth({ fetchImpl: okFetch(calls), nowMs: NOW });

    expect(payload.ok).toBe(true);
    expect(payload.allOk).toBe(true);
    expect(payload.cached).toBe(false);
    expect(payload.checkedAt).toBe(new Date(NOW).toISOString());
    expect(payload.cacheTtlMs).toBe(HEALTH_CACHE_TTL_MS);
    expect(payload.summary).toEqual({ total: 5, ok: 5, degraded: 0, down: 0 });
    expect(payload.sources.map((s) => s.id)).toEqual([...PIPELINE_SOURCE_IDS]);
    expect(calls).toHaveLength(5);

    for (const source of payload.sources) {
      expect(source.status).toBe("ok");
      expect(source.ok).toBe(true);
      expect(source.httpStatus).toBe(200);
      expect(source.latencyMs).not.toBeNull();
      expect(source.latencyMs as number).toBeGreaterThanOrEqual(0);
      expect(source.checkedAt).toBe(new Date(NOW).toISOString());
      expect(source.error).toBeNull();
      expect(source.siteUrl).toMatch(/^https:\/\//);
      expect(source.apiUrl).toMatch(/^https:\/\//);
      expect(source.nameKo.length).toBeGreaterThan(0);
      expect(source.nameEn.length).toBeGreaterThan(0);
      expect(source.cadenceKo.length).toBeGreaterThan(0);
      expect(source.cadenceEn.length).toBeGreaterThan(0);
    }
  });

  it("상류 주소는 저장소가 실제로 쓰는 원문 API다", async () => {
    const payload = await getPipelineHealth({ fetchImpl: okFetch(), nowMs: NOW });
    const byId = Object.fromEntries(payload.sources.map((s) => [s.id, s])) as Record<
      PipelineSourceId,
      (typeof payload.sources)[number]
    >;

    expect(byId.usgs.apiUrl).toContain("https://earthquake.usgs.gov/fdsnws/event/1/query");
    expect(byId.usgs.apiUrl).toContain("format=geojson");
    expect(byId["federal-register"].apiUrl).toContain(
      "https://www.federalregister.gov/api/v1/documents.json",
    );
    expect(byId.ioda.apiUrl).toContain(
      "https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts",
    );
    expect(byId.ioda.apiUrl).toContain("entityType=country");
    expect(byId.ioda.apiUrl).toContain(`until=${Math.floor(NOW / 1000)}`);
    expect(byId["polymarket-gamma"].apiUrl).toContain("https://gamma-api.polymarket.com/events");
    expect(byId["adsb-lol"].apiUrl).toBe("https://api.adsb.lol/v2/mil");
    expect(byId.ioda.siteUrl).toBe("https://ioda.inetintel.cc.gatech.edu/");
  });

  it("HTTP 503이면 그 출처만 down·ok:false로 적고 나머지는 그대로 둔다", async () => {
    const fetchImpl = brokenHost("api.adsb.lol", async () => jsonResponse({ error: "nope" }, 503));
    const payload = await getPipelineHealth({ fetchImpl, nowMs: NOW });

    expect(payload.ok).toBe(true);
    expect(payload.allOk).toBe(false);
    expect(payload.summary).toEqual({ total: 5, ok: 4, degraded: 0, down: 1 });
    const adsb = payload.sources.find((s) => s.id === "adsb-lol");
    expect(adsb?.status).toBe("down");
    expect(adsb?.ok).toBe(false);
    expect(adsb?.httpStatus).toBe(503);
    expect(adsb?.error).toBe("http_503");
    for (const source of payload.sources.filter((s) => s.id !== "adsb-lol")) {
      expect(source.status).toBe("ok");
      expect(source.ok).toBe(true);
    }
  });

  it("네트워크 오류는 가짜 정상으로 채우지 않는다", async () => {
    const fetchImpl = brokenHost("gamma-api.polymarket.com", async () => {
      throw new Error("ECONNREFUSED");
    });
    const payload = await getPipelineHealth({ fetchImpl, nowMs: NOW });
    const gamma = payload.sources.find((s) => s.id === "polymarket-gamma");

    expect(gamma?.status).toBe("down");
    expect(gamma?.ok).toBe(false);
    expect(gamma?.httpStatus).toBeNull();
    expect(gamma?.latencyMs).toBeNull();
    expect(gamma?.error).toBe("network");
    expect(payload.summary.down).toBe(1);
    expect(payload.summary.ok).toBe(4);
  });

  it("기대한 모양이 아니면 degraded·unexpected_shape로 적는다", async () => {
    const fetchImpl = brokenHost("earthquake.usgs.gov", async () =>
      jsonResponse({ type: "FeatureCollection", features: "not-an-array" }),
    );
    const payload = await getPipelineHealth({ fetchImpl, nowMs: NOW });
    const usgs = payload.sources.find((s) => s.id === "usgs");

    expect(usgs?.status).toBe("degraded");
    expect(usgs?.ok).toBe(false);
    expect(usgs?.httpStatus).toBe(200);
    expect(usgs?.error).toBe("unexpected_shape");
    expect(payload.summary.degraded).toBe(1);
    expect(payload.allOk).toBe(false);
  });

  it("JSON이 아니면 degraded·invalid_json으로 적는다", async () => {
    const fetchImpl = brokenHost(
      "federalregister.gov",
      async () => new Response("<html>not json</html>", { status: 200 }),
    );
    const payload = await getPipelineHealth({ fetchImpl, nowMs: NOW });
    const fr = payload.sources.find((s) => s.id === "federal-register");

    expect(fr?.status).toBe("degraded");
    expect(fr?.ok).toBe(false);
    expect(fr?.error).toBe("invalid_json");
  });

  it("응답이 기준보다 느리면 살아 있어도 degraded·slow로 적는다", async () => {
    let nowCalls = 0;
    vi.spyOn(Date, "now").mockImplementation(() => {
      nowCalls += 1;
      // 첫 다섯 번은 probeSource가 응답 전에 찍는 시작 시각 — 그 뒤 응답 시각을 기준 이상으로 민다
      return nowCalls <= 5 ? 1_000 : 1_000 + DEGRADED_LATENCY_MS + 1;
    });
    const payload = await getPipelineHealth({ fetchImpl: okFetch(), nowMs: NOW });

    for (const source of payload.sources) {
      expect(source.status).toBe("degraded");
      expect(source.ok).toBe(false);
      expect(source.error).toBe("slow");
      expect(source.latencyMs).toBe(DEGRADED_LATENCY_MS + 1);
    }
    expect(payload.summary).toEqual({ total: 5, ok: 0, degraded: 5, down: 0 });
  });

  it("시간 초과는 down·timeout으로 적는다", async () => {
    const fetchImpl: FetchLike = (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        });
      });
    const payload = await getPipelineHealth({ fetchImpl, nowMs: NOW, timeoutMs: 5 });

    for (const source of payload.sources) {
      expect(source.status).toBe("down");
      expect(source.ok).toBe(false);
      expect(source.error).toBe("timeout");
      expect(source.httpStatus).toBeNull();
    }
    expect(payload.summary.down).toBe(5);
    expect(payload.allOk).toBe(false);
  });

  it("5분 기억 안에는 상류를 다시 부르지 않고, 5분이 지나면 다시 부른다", async () => {
    const calls: string[] = [];
    const fetchImpl = okFetch(calls);

    const first = await getPipelineHealth({ fetchImpl, nowMs: NOW });
    expect(first.cached).toBe(false);
    expect(calls).toHaveLength(5);

    const second = await getPipelineHealth({ fetchImpl, nowMs: NOW + 60_000 });
    expect(second.cached).toBe(true);
    expect(second.checkedAt).toBe(first.checkedAt);
    expect(second.sources).toEqual(first.sources);
    expect(calls).toHaveLength(5);

    const third = await getPipelineHealth({ fetchImpl, nowMs: NOW + HEALTH_CACHE_TTL_MS - 1 });
    expect(third.cached).toBe(true);
    expect(calls).toHaveLength(5);

    const fourth = await getPipelineHealth({ fetchImpl, nowMs: NOW + HEALTH_CACHE_TTL_MS });
    expect(fourth.cached).toBe(false);
    expect(calls).toHaveLength(10);
    expect(fourth.checkedAt).toBe(new Date(NOW + HEALTH_CACHE_TTL_MS).toISOString());
  });

  it("bypassCache가 있으면 기억을 건너뛰고 다시 찌른다", async () => {
    const calls: string[] = [];
    const fetchImpl = okFetch(calls);
    await getPipelineHealth({ fetchImpl, nowMs: NOW });
    const again = await getPipelineHealth({ fetchImpl, nowMs: NOW + 1_000, bypassCache: true });
    expect(again.cached).toBe(false);
    expect(calls).toHaveLength(10);
  });

  it("유료 API 상한 상태를 저장소 카운터에서 읽어 payload.paidApi 로 싣는다", async () => {
    const guard = await import("./paidApiGuard");
    guard.__resetPaidApiGuardForTests();
    guard.__setPaidApiStoreForTests({
      async reserve() {
        return { allowed: true, calls: 1, cappedAt: null };
      },
      async readDay(day) {
        return [
          { source: "adsb", calls: 25, cappedAt: "2026-12-18T09:00:00.000Z" },
          { source: "marinetraffic", calls: 12, cappedAt: null },
        ].filter(() => day === "2026-12-18");
      },
    });
    try {
      const payload = await getPipelineHealth({ fetchImpl: okFetch(), nowMs: NOW });
      expect(payload.paidApi?.day).toBe("2026-12-18");
      expect(payload.paidApi?.sources).toHaveLength(4);
      const adsb = payload.paidApi?.sources.find((s) => s.source === "adsb");
      expect(adsb).toMatchObject({ calls: 25, cap: 25, capped: true });
      const marinetraffic = payload.paidApi?.sources.find((s) => s.source === "marinetraffic");
      expect(marinetraffic).toMatchObject({ calls: 12, capped: false });
      expect(payload.paidApi?.cappedCount).toBe(1);
    } finally {
      guard.__resetPaidApiGuardForTests();
    }
  });

  it("핵심 해역에 배가 없으면 출처 다섯 곳이 정상이어도 allOk가 아니다", async () => {
    const payload = await getPipelineHealth({
      fetchImpl: okFetch(),
      nowMs: NOW,
      readFreshness: async () => [
        {
          id: "ais-hormuz",
          kind: "ais",
          nameKo: "호르무즈 해협 선박",
          nameEn: "Strait of Hormuz vessels",
          status: "down",
          count: 0,
          newestAt: null,
          detailKo: "0척 · 최근 6시간 위치 없음",
          detailEn: "0 vessels · no position in 6h",
        },
      ],
    });
    expect(payload.summary).toEqual({ total: 5, ok: 5, degraded: 0, down: 0 });
    expect(payload.freshnessSummary).toEqual({ total: 1, ok: 0, degraded: 0, down: 1, unknown: 0 });
    expect(payload.allOk).toBe(false);
  });

  it("신선도 읽기가 터져도 상태 보고서는 그대로 내려 준다", async () => {
    const payload = await getPipelineHealth({
      fetchImpl: okFetch(),
      nowMs: NOW,
      readFreshness: async () => {
        throw new Error("d1 down");
      },
    });
    expect(payload.ok).toBe(true);
    expect(payload.freshness).toEqual([]);
  });
});
