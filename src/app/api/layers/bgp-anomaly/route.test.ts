import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BGP_ANOMALY_DEFAULT_ASNS, BGP_ANOMALY_MAX_RESOURCES } from "@/lib/bgpAnomaly";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

type BgpAnomalyLayerStatus = "insufficient_history" | "normal" | "watch" | "anomaly" | "unavailable";

type BgpAnomalyBody = {
  ok: boolean;
  cached: boolean;
  status: BgpAnomalyLayerStatus;
  watchlist: string[];
  watchlistSource: "query" | "env" | "default";
  ignoredResources: string[];
  baselineHours: number;
  count: number;
  signals: Array<{ resource: string; status: string; findings: Array<{ code: string }> }>;
  results: Array<{ resource: string; status: string; reasons: string[] }>;
  failures: Array<{ resource: string; phase: string; error: string }>;
  stats: { total: number; anomaly: number; watch: number; normal: number; insufficientHistory: number; failed: number };
  error?: string;
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function historyJson(options: {
  origin: string;
  baselineV4: number;
  currentV4: number;
  start?: string;
  end?: string;
  includeV6?: boolean;
}) {
  const start = options.start ?? "2026-12-24T11:00:00";
  const end = options.end ?? "2026-12-26T08:00:00";
  const prefixes: Array<{ prefix: string; timelines: Array<{ starttime: string; endtime: string; full_peers_seeing: number }> }> = [];
  const common = Math.min(options.baselineV4, options.currentV4);
  const gone = options.baselineV4 - common;
  const added = options.currentV4 - common;
  for (let i = 0; i < common; i += 1) {
    prefixes.push({
      prefix: `10.${i}.0.0/16`,
      timelines: [{ starttime: start, endtime: end, full_peers_seeing: 324 }],
    });
  }
  for (let i = 0; i < gone; i += 1) {
    prefixes.push({
      prefix: `11.${i}.0.0/16`,
      timelines: [{ starttime: start, endtime: "2026-12-25T15:59:59", full_peers_seeing: 324 }],
    });
  }
  for (let i = 0; i < added; i += 1) {
    prefixes.push({
      prefix: `12.${i}.0.0/16`,
      timelines: [{ starttime: "2026-12-25T12:00:00", endtime: end, full_peers_seeing: 324 }],
    });
  }
  if (options.includeV6 !== false) {
    prefixes.push({
      prefix: "2001:db8::/32",
      timelines: [{ starttime: start, endtime: end, full_peers_seeing: 313 }],
    });
  }
  return {
    status: "ok",
    data: {
      query_starttime: start,
      query_endtime: end,
      time_granularity: 28800,
      latest_max_ff_peers: { v4: 324, v6: 313 },
      by_origin: [{ origin: options.origin, prefixes }],
    },
  };
}

/** AS별 현재/기준선 v4 프리픽스 수를 정한 routing-history fetch 스텁 */
function stubFetch(options: {
  v4ByAsn?: Record<string, { current: number; baseline: number }>;
  fail?: (url: string) => boolean;
  failAll?: boolean;
  noBaselinePrefixes?: boolean;
} = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (options.failAll) throw new Error("network down");
    if (options.fail?.(url)) return new Response("boom", { status: 500 });
    const match = url.match(/resource=(AS\d+)/);
    const asn = match?.[1] ?? "";
    const entry = options.v4ByAsn?.[asn] ?? { current: 100, baseline: 100 };
    if (options.noBaselinePrefixes) {
      return jsonResponse(
        historyJson({
          origin: asn.replace(/^AS/, ""),
          baselineV4: 0,
          currentV4: entry.current,
          start: "2026-12-24T11:00:00",
          end: "2026-12-26T08:00:00",
          includeV6: false,
        }),
      );
    }
    return jsonResponse(historyJson({ origin: asn.replace(/^AS/, ""), baselineV4: entry.baseline, currentV4: entry.current }));
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function req(query = "", ip = "203.0.113.10"): Request {
  return new Request(`http://localhost/api/layers/bgp-anomaly${query}`, {
    headers: { "x-forwarded-for": ip },
  });
}

describe("GET /api/layers/bgp-anomaly", () => {
  const originalEnv = process.env.BGP_ANOMALY_ASNS;

  beforeEach(() => {
    vi.resetModules();
    delete process.env.BGP_ANOMALY_ASNS;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
    if (originalEnv === undefined) delete process.env.BGP_ANOMALY_ASNS;
    else process.env.BGP_ANOMALY_ASNS = originalEnv;
  });

  it("기본 감시 ASN으로 현재·기준선을 읽어 normal이면 공개 캐시 헤더로 답한다", async () => {
    const fn = stubFetch();
    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=120, stale-while-revalidate=240");

    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.status).toBe("normal");
    expect(body.watchlist).toEqual([...BGP_ANOMALY_DEFAULT_ASNS]);
    expect(body.watchlistSource).toBe("default");
    expect(body.results).toHaveLength(BGP_ANOMALY_DEFAULT_ASNS.length);
    expect(body.stats.normal).toBe(BGP_ANOMALY_DEFAULT_ASNS.length);
    expect(body.count).toBe(0);
    // routing-history 한 AS당 한 번
    expect(fn.mock.calls.length).toBe(BGP_ANOMALY_DEFAULT_ASNS.length);
  });

  it("?asns=로 감시 목록을 바꾸고, 잘못된 값은 ignoredResources에 남긴다", async () => {
    stubFetch({ v4ByAsn: { AS3356: { current: 80, baseline: 100 } } });
    const { GET } = await import("./route");
    const res = await GET(req("?asns=AS3356,as1299,evil,http://x"));
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.watchlist).toEqual(["AS3356", "AS1299"]);
    expect(body.watchlistSource).toBe("query");
    expect(body.ignoredResources).toEqual(["evil", "http://x"]);
    expect(body.status).toBe("anomaly");
    expect(body.count).toBe(1);
    expect(body.signals[0]!.resource).toBe("AS3356");
    expect(body.signals[0]!.findings.map((f) => f.code)).toContain("prefix_drop_v4");
  });

  it("형식이 맞는 AS가 하나도 없으면 기본 목록으로 되돌아간다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(req("?asns=not-an-asn,AS-1"));
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.watchlistSource).toBe("default");
    expect(body.watchlist).toEqual([...BGP_ANOMALY_DEFAULT_ASNS]);
    expect(body.ignoredResources).toEqual(["not-an-asn", "AS-1"]);
  });

  it("한 AS가 실패하면 빼고 failures에 남긴다", async () => {
    stubFetch({ fail: (url) => url.includes("resource=AS1299") });
    const { GET } = await import("./route");
    const res = await GET(req("?asns=AS3356,AS1299"));
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.ok).toBe(true);
    expect(body.results.map((r) => r.resource)).toEqual(["AS3356"]);
    expect(body.failures).toEqual([{ resource: "AS1299", phase: "current", error: "upstream_http_500" }]);
    expect(body.stats.failed).toBe(1);
  });

  it("전부 실패하면 ok:false · status unavailable · no-store로 답한다", async () => {
    stubFetch({ failAll: true });
    const { GET } = await import("./route");
    const res = await GET(req("?asns=AS3356"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.results).toEqual([]);
    expect(body.failures).toEqual([{ resource: "AS3356", phase: "current", error: "network down" }]);
    expect(body.error).toBe("network down");
  });

  it("기준선 시각에 활성 프리픽스가 없으면 지어내지 않고 insufficient_history로 둔다", async () => {
    stubFetch({ noBaselinePrefixes: true });
    const { GET } = await import("./route");
    const res = await GET(req("?asns=AS3356"));
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("insufficient_history");
    expect(body.results[0]!.status).toBe("insufficient_history");
    expect(body.results[0]!.reasons).toContain("no_baseline_snapshot");
    expect(body.failures).toEqual([{ resource: "AS3356", phase: "baseline", error: "no_prefixes_at_baseline" }]);
    expect(body.count).toBe(0);
  });

  it("두 번째 호출은 메모리 TTL 캐시로 답한다", async () => {
    const fn = stubFetch();
    const { GET } = await import("./route");
    await GET(req("?asns=AS3356"));
    const callsAfterFirst = fn.mock.calls.length;
    const res = await GET(req("?asns=AS3356"));
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.cached).toBe(true);
    expect(fn.mock.calls.length).toBe(callsAfterFirst);
  });

  it("BGP_ANOMALY_ASNS 환경변수로 감시 목록을 바꾼다", async () => {
    process.env.BGP_ANOMALY_ASNS = "AS2914, as3356";
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(req());
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.watchlistSource).toBe("env");
    expect(body.watchlist).toEqual(["AS2914", "AS3356"]);
  });

  it("baselineHours는 6~168로 잘라 창 시작이 그만큼 당겨진다", async () => {
    const fn = stubFetch();
    const before = Date.now();
    const { GET } = await import("./route");
    const res = await GET(req("?asns=AS3356&baselineHours=999"));
    const after = Date.now();
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.baselineHours).toBe(168);
    const url = String(fn.mock.calls[0]?.[0]);
    const m = url.match(/starttime=([^&]+)/);
    expect(m).not.toBeNull();
    const startMs = Date.parse(`${decodeURIComponent(m![1])}:00Z`);
    // 창 시작 = 요청시각 − (168h + 여유 24h) = 192시간 전
    expect(before - 192 * 3_600_000 - 60_000).toBeLessThanOrEqual(startMs);
    expect(startMs).toBeLessThanOrEqual(after - 192 * 3_600_000 + 60_000);
  });

  it("목록은 상한(12개)에서 자른다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const asns = Array.from({ length: BGP_ANOMALY_MAX_RESOURCES + 2 }, (_, i) => `AS${2000 + i}`).join(",");
    const res = await GET(req(`?asns=${asns}`));
    const body = (await res.json()) as BgpAnomalyBody;
    expect(body.watchlist).toHaveLength(BGP_ANOMALY_MAX_RESOURCES);
    expect(body.ignoredResources).toHaveLength(2);
  });

  it("같은 IP가 한도를 넘기면 429를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    for (let i = 0; i < 20; i += 1) {
      const res = await GET(req("?asns=AS3356", "198.51.100.7"));
      expect(res.status).toBe(200);
    }
    const limited = await GET(req("?asns=AS3356", "198.51.100.7"));
    expect(limited.status).toBe(429);
  });
});
