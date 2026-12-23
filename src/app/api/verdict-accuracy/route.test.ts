import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import type { VerdictAccuracyPayload } from "@/lib/verdictAccuracy";
import {
  buildVerdictAccuracyPayload,
  unavailableVerdictAccuracy,
  type VerdictAccuracyRecord,
} from "@/lib/verdictAccuracy";

/**
 * 공개 사건 배지 판정 적중률 경로 — 저장소를 세워 두고 «무엇을 내려 주고, 실패를 어떻게 적는가»만 본다.
 *
 * 핵심 계약
 *  - 성공 응답은 60초 기억·CDN 캐시(s-maxage=60, swr=120)로 내려 수십만 동시 요청을 흡수한다.
 *  - 0건은 정직한 200(collecting · hitRate null)이고, 저장소를 못 읽은 것은 503·ok:false 로 가른다(no-store).
 *  - 한 IP 가 분당 30회를 넘기면 429 로 막는다.
 */
const loadVerdictAccuracy = vi.fn();

vi.mock("@/lib/verdictAccuracyStore", () => ({
  loadVerdictAccuracy: (...args: unknown[]) => loadVerdictAccuracy(...args),
}));

const NOW = Date.parse("2026-12-21T00:30:00Z");

function record(over: Partial<VerdictAccuracyRecord> = {}): VerdictAccuracyRecord {
  const firstSeenAt = Math.floor(NOW / 1000) - 24 * 3600;
  return {
    id: "v1:hormuz-tanker",
    clusterId: "hormuz-tanker",
    algoVersion: "v1",
    verdict: "likely",
    independentCount: 1,
    sources: ["Reuters"],
    title: "Iran seizes tanker near Strait of Hormuz",
    link: "https://example.com/news/1",
    theater: "middle-east",
    firstSeenAt,
    recordedAt: new Date(firstSeenAt * 1000).toISOString(),
    outcome: "held",
    outcomeReason: "same_verdict",
    observedVerdict: "likely",
    observedAt: firstSeenAt + 8 * 3600,
    evaluatedAt: new Date(firstSeenAt * 1000 + 8 * 3600 * 1000).toISOString(),
    ...over,
  };
}

function livePayload(): VerdictAccuracyPayload {
  return buildVerdictAccuracyPayload([record()], { now: NOW, limit: 10 });
}

function zeroPayload(): VerdictAccuracyPayload {
  return buildVerdictAccuracyPayload([], { now: NOW, limit: 10 });
}

function get(qs = "", ip = "203.0.113.90"): Request {
  return new Request(`http://localhost/api/verdict-accuracy${qs}`, {
    headers: { "x-forwarded-for": ip },
  });
}

beforeEach(() => {
  __resetRateLimitBucketsForTests();
  loadVerdictAccuracy.mockReset();
  loadVerdictAccuracy.mockResolvedValue(livePayload());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/verdict-accuracy", () => {
  it("공개 기록을 60초 CDN 캐시로 내려 주고 limit 을 저장소에 넘긴다", async () => {
    const { GET } = await import("./route");
    const res = await GET(get("?limit=5"));
    expect(res.status).toBe(200);
    const cacheControl = res.headers.get("Cache-Control") ?? "";
    expect(cacheControl).toContain("public");
    expect(cacheControl).toContain("s-maxage=60");
    expect(cacheControl).toContain("stale-while-revalidate=120");
    expect(cacheControl).not.toContain("no-store");
    const body = (await res.json()) as VerdictAccuracyPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("live");
    expect(body.summary.totalRecords).toBe(1);
    expect(body.summary.scoredRecords).toBe(1);
    expect(loadVerdictAccuracy).toHaveBeenCalledWith({ limit: "5" });
  });

  it("limit 이 없으면 null 을 넘기고 저장소가 기본값으로 다듬는다", async () => {
    const { GET } = await import("./route");
    const res = await GET(get());
    expect(res.status).toBe(200);
    expect(loadVerdictAccuracy).toHaveBeenCalledWith({ limit: null });
  });

  it("기록이 0건이면 200 · collecting · hitRate null 로 정직하게 내려 준다", async () => {
    loadVerdictAccuracy.mockResolvedValue(zeroPayload());
    const { GET } = await import("./route");
    const res = await GET(get("", "203.0.113.91"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as VerdictAccuracyPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("collecting");
    expect(body.summary.totalRecords).toBe(0);
    expect(body.summary.hitRate).toBeNull();
    expect(body.summary.byVerdict.every((entry) => entry.hitRate === null)).toBe(true);
    expect(body.recent).toEqual([]);
  });

  it("저장소를 못 읽었으면 503 · ok:false · no-store 로 답하고 0건과 섞지 않는다", async () => {
    loadVerdictAccuracy.mockResolvedValue(unavailableVerdictAccuracy(NOW));
    const { GET } = await import("./route");
    const res = await GET(get("", "203.0.113.92"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
    const body = (await res.json()) as VerdictAccuracyPayload;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.summary.hitRate).toBeNull();
  });

  it("저장소가 던지면 503 · ok:false · no-store 로 답한다", async () => {
    loadVerdictAccuracy.mockRejectedValue(new Error("boom"));
    const { GET } = await import("./route");
    const res = await GET(get("", "203.0.113.93"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
    const body = (await res.json()) as VerdictAccuracyPayload;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("unavailable");
  });

  it("한 IP 가 분당 30회를 넘기면 429 로 막는다", async () => {
    const { GET } = await import("./route");
    const ip = "203.0.113.94";
    for (let i = 0; i < 30; i += 1) {
      const ok = await GET(get("", ip));
      expect(ok.status).toBe(200);
    }
    const blocked = await GET(get("", ip));
    expect(blocked.status).toBe(429);
  });
});
