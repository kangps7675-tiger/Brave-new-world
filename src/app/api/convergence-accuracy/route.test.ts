import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildConvergenceAccuracyPayload,
  scoreConvergenceAlert,
  unavailableConvergenceAccuracy,
  type ConvergenceAccuracyPayload,
} from "@/lib/convergenceScoring";

/**
 * /api/convergence-accuracy
 *  - GET: 200 · CDN 60초 · 기록 0건이면 collecting · hitRate null · 저장소 실패는 503 no-store.
 *  - POST: 인증된 내부 요청만 서버 판정을 시작한다.
 *  - 한 IP 분당 30회 초과는 429(읽기·쓰기 다른 키).
 */

const loadConvergenceAccuracy = vi.hoisted(() => vi.fn());
const recordServerConvergence = vi.hoisted(() => vi.fn());

vi.mock("@/lib/convergenceScoringStore", () => ({
  loadConvergenceAccuracy: (...args: unknown[]) => loadConvergenceAccuracy(...args),
}));

vi.mock("@/lib/serverConvergenceRecorder", () => ({
  recordServerConvergence: (...args: unknown[]) => recordServerConvergence(...args),
}));

const NOW = Date.parse("2026-12-26T12:00:00Z");

function livePayload(): ConvergenceAccuracyPayload {
  const caseHit = scoreConvergenceAlert(
    { id: "fp-1:1", triggeredAt: NOW - 80 * 3_600_000, center: { lat: 24.5, lng: 119.5 }, axes: ["a", "b", "c"] },
    [
      {
        id: "ev-1",
        timestamp: NOW - 70 * 3_600_000,
        lat: 24.6,
        lng: 119.6,
        title: "official event",
        sourceTier: 1,
      },
    ],
    NOW,
  )!;
  return buildConvergenceAccuracyPayload({
    alertsRecorded: 1,
    cases: [caseHit],
    eventsConsidered: 1,
    officialEvents: 1,
    newsEvents: 0,
    now: NOW,
  });
}

function collectingPayload(): ConvergenceAccuracyPayload {
  return buildConvergenceAccuracyPayload({
    alertsRecorded: 0,
    cases: [],
    eventsConsidered: 0,
    officialEvents: 0,
    newsEvents: 0,
    now: NOW,
  });
}

function get(qs = "", ip = "203.0.113.30"): Request {
  return new Request(`https://crosscheckglobe.com/api/convergence-accuracy${qs}`, {
    headers: { "x-forwarded-for": ip },
  });
}

function post(authorization?: string, ip = "203.0.113.40"): Request {
  const headers: Record<string, string> = { "content-type": "application/json", "x-forwarded-for": ip };
  if (authorization) headers.authorization = authorization;
  return new Request("https://crosscheckglobe.com/api/convergence-accuracy", {
    method: "POST",
    headers,
    body: JSON.stringify({ alerts: [{ flashpointId: "forged", axisCount: 12 }] }),
  });
}

async function freshRoute() {
  vi.resetModules();
  const auth = await import("@/lib/auth/cronAuth");
  auth.__resetAuthThrottleForTests();
  const rate = await import("@/lib/apiRateLimit");
  rate.__resetRateLimitBucketsForTests();
  return import("./route");
}

beforeEach(() => {
  loadConvergenceAccuracy.mockReset();
  recordServerConvergence.mockReset();
  loadConvergenceAccuracy.mockResolvedValue(livePayload());
  recordServerConvergence.mockResolvedValue({ detected: 1, inserted: 1, skipped: 0, failed: 0, successfulFeeds: 15, failedFeeds: 0 });
  vi.stubEnv("INGEST_CRON_SECRET", "test-internal");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("GET /api/convergence-accuracy", () => {
  it("적중률을 60초 CDN 캐시로 내려 주고 limit 을 저장소에 넘긴다", async () => {
    const { GET } = await freshRoute();
    const res = await GET(get("?limit=5"));
    expect(res.status).toBe(200);
    const cacheControl = res.headers.get("Cache-Control") ?? "";
    expect(cacheControl).toContain("public");
    expect(cacheControl).toContain("s-maxage=60");
    expect(cacheControl).toContain("stale-while-revalidate=120");
    const body = (await res.json()) as ConvergenceAccuracyPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("live");
    expect(body.summary.hits).toBe(1);
    expect(body.summary.hitRate).toBeNull(); // 표본 1건 — 비율을 말하지 않는다
    expect(body.summary.sampleStatus).toBe("insufficient");
    expect(loadConvergenceAccuracy).toHaveBeenCalledWith({ limit: "5" });
  });

  it("limit 이 없으면 null 을 넘긴다", async () => {
    const { GET } = await freshRoute();
    await GET(get("", "203.0.113.31"));
    expect(loadConvergenceAccuracy).toHaveBeenCalledWith({ limit: null });
  });

  it("기록이 0건이면 200 · collecting · hitRate null 로 정직하게 답한다", async () => {
    loadConvergenceAccuracy.mockResolvedValue(collectingPayload());
    const { GET } = await freshRoute();
    const res = await GET(get("", "203.0.113.32"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ConvergenceAccuracyPayload;
    expect(body.status).toBe("collecting");
    expect(body.summary.hitRate).toBeNull();
    expect(body.summary.totalEvaluated).toBe(0);
    expect(body.recent).toEqual([]);
  });

  it("저장소를 못 읽었으면 503 · ok:false · no-store", async () => {
    loadConvergenceAccuracy.mockResolvedValue(unavailableConvergenceAccuracy(NOW));
    const { GET } = await freshRoute();
    const res = await GET(get("", "203.0.113.33"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
    const body = (await res.json()) as ConvergenceAccuracyPayload;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
  });

  it("저장소가 예외를 던져도 503 unavailable(no-store)로 답한다", async () => {
    loadConvergenceAccuracy.mockRejectedValue(new Error("boom"));
    const { GET } = await freshRoute();
    const res = await GET(get("", "203.0.113.34"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
  });

  it("한 IP 분당 30회를 넘기면 429", async () => {
    const { GET } = await freshRoute();
    for (let i = 0; i < 30; i += 1) {
      const res = await GET(get("", "203.0.113.60"));
      expect(res.status).toBe(200);
    }
    expect((await GET(get("", "203.0.113.60"))).status).toBe(429);
  });
});

describe("POST /api/convergence-accuracy", () => {
  it.each([undefined, "Bearer wrong"])("인증 없는 요청과 잘못된 인증은 401 (%s)", async (authorization) => {
    const { POST } = await freshRoute();
    const res = await POST(post(authorization));
    expect(res.status).toBe(401);
    expect(recordServerConvergence).not.toHaveBeenCalled();
  });

  it("시크릿이 없으면 개발 환경에서도 거부한다", async () => {
    vi.stubEnv("INGEST_CRON_SECRET", "");
    vi.stubEnv("NODE_ENV", "development");
    const { POST } = await freshRoute();
    expect((await POST(post("Bearer anything"))).status).toBe(401);
    expect(recordServerConvergence).not.toHaveBeenCalled();
  });

  it("인증된 요청은 본문을 쓰지 않고 서버에서 판정한다", async () => {
    const { POST } = await freshRoute();
    const res = await POST(post("Bearer test-internal"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
    expect(await res.json()).toMatchObject({ ok: true, detected: 1, inserted: 1 });
    expect(recordServerConvergence).toHaveBeenCalledExactlyOnceWith("https://crosscheckglobe.com");
  });

  it("일부 저장 실패와 서버 예외는 503", async () => {
    const { POST } = await freshRoute();
    recordServerConvergence.mockResolvedValueOnce({ detected: 2, inserted: 1, skipped: 0, failed: 1 });
    expect((await POST(post("Bearer test-internal"))).status).toBe(503);
    recordServerConvergence.mockRejectedValueOnce(new Error("boom"));
    expect((await POST(post("Bearer test-internal"))).status).toBe(503);
  });

  it("쓰기 요청도 한 IP 분당 30회를 넘기면 429", async () => {
    const { POST } = await freshRoute();
    for (let i = 0; i < 30; i++) expect((await POST(post())).status).toBe(401);
    expect((await POST(post())).status).toBe(429);
  });
});
