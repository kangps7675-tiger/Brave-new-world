import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import type { PipelineHealthPayload } from "@/lib/pipelineHealth";

/**
 * 파이프라인 생존 상태 경로 — 모듈을 세워 두고 «무엇을 내려 주고, 실패를 어떻게 적는가»만 본다.
 *
 * 핵심 계약
 *  - 상태 보고서를 그대로 내려 주고, 엣지 CDN 에는 5분(swr 10분) 캐시한다(수십만 트래픽 방어).
 *    실패(503)는 캐시하지 않는다(no-store).
 *  - 모듈이 터지면 「정상」이 아니라 503·ok:false로 답한다. 빈 sources로 가짜 상태를 만들지 않는다.
 *  - 한 IP가 분당 한도를 넘기면 429로 막는다.
 */
const getPipelineHealth = vi.fn();
const readOpsChecks = vi.fn();

vi.mock("@/lib/pipelineHealth", () => ({
  getPipelineHealth: (...args: unknown[]) => getPipelineHealth(...args),
  HEALTH_CACHE_TTL_MS: 300_000,
}));

vi.mock("@/lib/opsChecks", () => ({
  isOpsDiagnosticsAuthorized: (request: Request) =>
    (request.headers.get("authorization") ?? "") === "Bearer ops-test-secret",
  readOpsChecks: (...args: unknown[]) => readOpsChecks(...args),
}));

const OPS_SECRET = "ops-test-secret";

function sampleOpsChecks() {
  return {
    checkedAt: new Date(NOW).toISOString(),
    secrets: {
      ingestCronConfigured: true,
      caseEditorConfigured: false,
      gfwTokenConfigured: true,
      samGovKeyConfigured: false,
    },
    d1Schema: { navalPositionOverridesTable: true, error: null },
    security: { botGuardMode: "enabled" },
    licensing: { commercialTierEnabled: false, gfwActive: true, gtaActive: false },
  };
}

const NOW = Date.parse("2026-12-18T10:00:00Z");

function samplePayload(): PipelineHealthPayload {
  return {
    ok: true,
    allOk: true,
    checkedAt: new Date(NOW).toISOString(),
    cached: false,
    cacheTtlMs: 300_000,
    sources: [
      {
        id: "usgs",
        nameKo: "USGS 지진",
        nameEn: "USGS Earthquakes",
        siteUrl: "https://earthquake.usgs.gov/",
        apiUrl: "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson",
        cadenceKo: "지진 발생 즉시",
        cadenceEn: "Continuous",
        useKo: "지진 교차검증",
        useEn: "Quake cross-check",
        status: "ok",
        ok: true,
        httpStatus: 200,
        latencyMs: 84,
        checkedAt: new Date(NOW).toISOString(),
        error: null,
      },
    ],
    summary: { total: 1, ok: 1, degraded: 0, down: 0 },
  };
}

function get(ip = "203.0.113.70"): Request {
  return new Request("http://localhost/api/pipeline-health", {
    headers: { "x-forwarded-for": ip },
  });
}

function getOps(ip: string, authorization?: string): Request {
  const headers: Record<string, string> = { "x-forwarded-for": ip };
  if (authorization) headers.authorization = authorization;
  return new Request("http://localhost/api/pipeline-health?ops=1", { headers });
}

beforeEach(() => {
  __resetRateLimitBucketsForTests();
  getPipelineHealth.mockReset();
  getPipelineHealth.mockResolvedValue(samplePayload());
  readOpsChecks.mockReset();
  readOpsChecks.mockResolvedValue(sampleOpsChecks());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/pipeline-health", () => {
  it("상태 보고서를 그대로 내려 주고 엣지 CDN 에 5분 캐시한다", async () => {
    const { GET } = await import("./route");
    const res = await GET(get());
    expect(res.status).toBe(200);
    const cacheControl = res.headers.get("Cache-Control") ?? "";
    expect(cacheControl).toContain("public");
    expect(cacheControl).toContain("s-maxage=300");
    expect(cacheControl).toContain("stale-while-revalidate=600");
    expect(cacheControl).not.toContain("no-store");
    const body = (await res.json()) as PipelineHealthPayload;
    expect(body.ok).toBe(true);
    expect(body.sources).toHaveLength(1);
    expect(body.sources[0]?.id).toBe("usgs");
    expect(body.summary).toEqual({ total: 1, ok: 1, degraded: 0, down: 0 });
    // 공개 호출에는 운영 자가진단(opsChecks)이 붙지 않는다
    expect("opsChecks" in body).toBe(false);
    expect(getPipelineHealth).toHaveBeenCalledTimes(1);
    expect(readOpsChecks).not.toHaveBeenCalled();
  });

  it("상태가 하나라도 down이면 allOk는 false지만 보고서는 그대로 내려 준다", async () => {
    const payload = samplePayload();
    payload.allOk = false;
    payload.sources[0] = {
      ...payload.sources[0],
      status: "down",
      ok: false,
      httpStatus: 503,
      latencyMs: null,
      error: "http_503",
    };
    payload.summary = { total: 1, ok: 0, degraded: 0, down: 1 };
    getPipelineHealth.mockResolvedValue(payload);

    const { GET } = await import("./route");
    const res = await GET(get("203.0.113.71"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as PipelineHealthPayload;
    expect(body.ok).toBe(true);
    expect(body.allOk).toBe(false);
    expect(body.sources[0]?.ok).toBe(false);
    expect(body.sources[0]?.status).toBe("down");
  });

  it("모듈이 터지면 503·ok:false로 답하고 가짜 상태를 만들지 않는다", async () => {
    getPipelineHealth.mockRejectedValue(new Error("boom"));
    const { GET } = await import("./route");
    const res = await GET(get("203.0.113.72"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(false);
    expect(body.allOk).toBe(false);
    expect(body.sources).toEqual([]);
    expect(body.summary).toEqual({ total: 0, ok: 0, degraded: 0, down: 0 });
    expect(body.error).toBe("unavailable");
  });

  it("한 IP가 분당 한도를 넘기면 429로 막는다", async () => {
    const { GET } = await import("./route");
    for (let i = 0; i < 30; i += 1) {
      const res = await GET(get("203.0.113.73"));
      expect(res.status).toBe(200);
    }
    const blocked = await GET(get("203.0.113.73"));
    expect(blocked.status).toBe(429);
    expect(getPipelineHealth).toHaveBeenCalledTimes(30);
  });

  it("인증 없이 ?ops=1 을 부르면 401 — 설정 유무조차 내려 주지 않는다", async () => {
    const { GET } = await import("./route");
    const res = await GET(getOps("203.0.113.80"));
    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ error: "unauthorized" });
    expect(readOpsChecks).not.toHaveBeenCalled();
  });

  it("틀린 Bearer 로 ?ops=1 을 부르면 401", async () => {
    const { GET } = await import("./route");
    const res = await GET(getOps("203.0.113.81", "Bearer wrong-secret"));
    expect(res.status).toBe(401);
    expect(readOpsChecks).not.toHaveBeenCalled();
  });

  it("유효한 Bearer 로 ?ops=1 을 부르면 opsChecks 를 붙이고 CDN 에 캐시하지 않는다", async () => {
    const { GET } = await import("./route");
    const res = await GET(getOps("203.0.113.82", `Bearer ${OPS_SECRET}`));
    expect(res.status).toBe(200);
    const cacheControl = res.headers.get("Cache-Control") ?? "";
    expect(cacheControl).toContain("private");
    expect(cacheControl).toContain("no-store");
    expect(cacheControl).not.toContain("s-maxage");
    const body = (await res.json()) as PipelineHealthPayload & { opsChecks?: ReturnType<typeof sampleOpsChecks> };
    expect(body.ok).toBe(true);
    expect(body.sources).toHaveLength(1);
    expect(body.opsChecks).toEqual(sampleOpsChecks());
    expect(readOpsChecks).toHaveBeenCalledTimes(1);
  });
});
