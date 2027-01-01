import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRECONFLICT_FLASHPOINTS } from "@/lib/preConflictConvergence";
import {
  buildConvergenceAccuracyPayload,
  scoreConvergenceAlert,
  unavailableConvergenceAccuracy,
  type ConvergenceAccuracyPayload,
} from "@/lib/convergenceScoring";

/**
 * /api/convergence-accuracy
 *  - GET: 200 · CDN 60초 · 기록 0건이면 collecting · hitRate null · 저장소 실패는 503 no-store.
 *  - POST: 수렴 경보 발화 보고를 검증해 저장 — 잘못된 보고는 400 + rejected, 저장 실패는 503.
 *  - 한 IP 분당 30회 초과는 429(읽기·쓰기 다른 키).
 */

const loadConvergenceAccuracy = vi.fn();
const recordConvergenceAlerts = vi.fn();

vi.mock("@/lib/convergenceScoringStore", () => ({
  loadConvergenceAccuracy: (...args: unknown[]) => loadConvergenceAccuracy(...args),
  recordConvergenceAlerts: (...args: unknown[]) => recordConvergenceAlerts(...args),
}));

const NOW = Date.parse("2026-12-26T12:00:00Z");
const FP_ID = PRECONFLICT_FLASHPOINTS[0]!.id;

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

function post(body: unknown, ip = "203.0.113.40"): Request {
  return new Request("https://crosscheckglobe.com/api/convergence-accuracy", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function freshRoute() {
  vi.resetModules();
  const rate = await import("@/lib/apiRateLimit");
  rate.__resetRateLimitBucketsForTests();
  return import("./route");
}

beforeEach(() => {
  loadConvergenceAccuracy.mockReset();
  recordConvergenceAlerts.mockReset();
  loadConvergenceAccuracy.mockResolvedValue(livePayload());
  recordConvergenceAlerts.mockResolvedValue({ inserted: 1, skipped: 0, failed: 0 });
});

afterEach(() => {
  vi.restoreAllMocks();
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
  it("울린 수렴 경보 보고를 검증해 저장하고 결과를 돌려준다 (no-store)", async () => {
    const { POST } = await freshRoute();
    const res = await POST(
      post({
        alerts: [
          {
            flashpointId: FP_ID,
            triggeredAt: Date.now() - 60_000,
            axisCount: 3,
            axes: ["항공·해상", "예측시장", "공식발표"],
            // 클라이언트가 보낸 좌표는 무시돼야 한다
            center: { lat: 0, lng: 0 },
          },
        ],
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ ok: true, received: 1, inserted: 1, skipped: 0, failed: 0 });
    expect(recordConvergenceAlerts).toHaveBeenCalledTimes(1);
    const [records, now] = recordConvergenceAlerts.mock.calls[0] as [Array<Record<string, unknown>>, number];
    expect(records).toHaveLength(1);
    expect(records[0]!.flashpointId).toBe(FP_ID);
    expect(records[0]!.centerLat).toBe(PRECONFLICT_FLASHPOINTS[0]!.lat);
    expect(typeof now).toBe("number");
  });

  it("알 수 없는 화약고·축 부족 보고는 400 invalid_report + rejected", async () => {
    const { POST } = await freshRoute();
    const res = await POST(
      post({ alerts: [{ flashpointId: "fp-nowhere", triggeredAt: Date.now() - 1000, axisCount: 3 }] }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string; rejected: Array<{ reason: string }> };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("invalid_report");
    expect(body.rejected[0]!.reason).toBe("unknown_flashpoint");
    expect(recordConvergenceAlerts).not.toHaveBeenCalled();
  });

  it("빈 alerts 는 400 no_alerts, 깨진 JSON 은 400 invalid_body", async () => {
    const { POST } = await freshRoute();
    const empty = await POST(post({ alerts: [] }, "203.0.113.41"));
    expect(empty.status).toBe(400);
    expect(((await empty.json()) as { error: string }).error).toBe("no_alerts");

    const broken = await POST(post("{not-json", "203.0.113.42"));
    expect(broken.status).toBe(400);
    expect(((await broken.json()) as { error: string }).error).toBe("invalid_body");
  });

  it("저장소 실패는 503 store_unavailable", async () => {
    recordConvergenceAlerts.mockResolvedValue({ inserted: 0, skipped: 0, failed: 1 });
    const { POST } = await freshRoute();
    const res = await POST(post({ flashpointId: FP_ID, triggeredAt: Date.now() - 1000, axisCount: 3, axes: ["a", "b", "c"] }));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toBe("store_unavailable");
  });

  it("저장소가 예외를 던져도 503 store_unavailable", async () => {
    recordConvergenceAlerts.mockRejectedValue(new Error("boom"));
    const { POST } = await freshRoute();
    const res = await POST(post({ flashpointId: FP_ID, triggeredAt: Date.now() - 1000, axisCount: 3, axes: ["a", "b", "c"] }));
    expect(res.status).toBe(503);
  });
});
