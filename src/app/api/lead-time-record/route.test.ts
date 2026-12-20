import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import type { LeadTimeRecordPayload } from "@/lib/leadTimeRecord";

/**
 * 공개 선행 적중 기록 경로 — 저장소를 세워 두고 «무엇을 내려 주고, 실패를 어떻게 적는가»만 본다.
 *
 * 핵심 계약
 *  - 성공 응답은 60초 기억·CDN 캐시(s-maxage=60, swr=120)로 내려 수십만 동시 요청을 흡수한다.
 *  - 0건은 정직한 200(collecting)이고, 저장소를 못 읽은 것은 503·ok:false 로 가른다(no-store).
 *  - 한 IP 가 분당 30회를 넘기면 429 로 막는다.
 */
const loadLeadTimeRecord = vi.fn();

vi.mock("@/lib/leadTimeRecordStore", () => ({
  loadLeadTimeRecord: (...args: unknown[]) => loadLeadTimeRecord(...args),
}));

const NOW = Date.parse("2026-12-20T00:30:00Z");

function livePayload(): LeadTimeRecordPayload {
  const signalAt = Date.parse("2026-12-20T00:00:00Z");
  const matchedNewsAt = signalAt + 12 * 60_000;
  return {
    ok: true,
    fetchedAt: new Date(NOW).toISOString(),
    status: "live",
    total: 1,
    cases: [
      {
        id: "market:0xmarket1:1797724800000",
        kind: "market",
        eventGroup: "market",
        titleKo: "호르무즈 봉쇄 확률 +8.2%p 급등",
        titleEn: "Hormuz closure odds +8.2%p surge",
        provider: "Polymarket",
        signalAt,
        matchedNewsAt,
        detectedAt: matchedNewsAt + 3 * 60_000,
        leadMs: 12 * 60_000,
        leadMinutes: 12,
        ahead: true,
        newsTitle: "Hormuz traffic halted",
        newsSource: "Reuters",
        newsUrl: "https://example.com/news-1",
        signalUrl: "https://polymarket.com/event/hormuz",
        relation: "signal_followup",
        insightKo: "시장 확률이 12분 먼저 상승한 뒤 같은 사안 보도가 나와 가능성이 있습니다.",
        insightEn: "Market odds rose 12m before the report — may have been priced in first.",
        moveDirection: "spike",
        moveDelta: 0.082,
      },
    ],
    summary: {
      verifiedCount: 1,
      aheadCount: 1,
      averageLeadMinutes: 12,
      medianLeadMinutes: 12,
      maxLeadMinutes: 12,
      byKind: { market: 1, energy: 0, firms: 0, physical: 0 },
    },
  };
}

function zeroPayload(): LeadTimeRecordPayload {
  return {
    ok: true,
    fetchedAt: new Date(NOW).toISOString(),
    status: "collecting",
    total: 0,
    cases: [],
    summary: {
      verifiedCount: 0,
      aheadCount: 0,
      averageLeadMinutes: null,
      medianLeadMinutes: null,
      maxLeadMinutes: null,
      byKind: { market: 0, energy: 0, firms: 0, physical: 0 },
    },
  };
}

function get(qs = "", ip = "203.0.113.90"): Request {
  return new Request(`http://localhost/api/lead-time-record${qs}`, {
    headers: { "x-forwarded-for": ip },
  });
}

beforeEach(() => {
  __resetRateLimitBucketsForTests();
  loadLeadTimeRecord.mockReset();
  loadLeadTimeRecord.mockResolvedValue(livePayload());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/lead-time-record", () => {
  it("공개 기록을 60초 CDN 캐시로 내려 주고 limit 을 저장소에 넘긴다", async () => {
    const { GET } = await import("./route");
    const res = await GET(get("?limit=20"));
    expect(res.status).toBe(200);
    const cacheControl = res.headers.get("Cache-Control") ?? "";
    expect(cacheControl).toContain("public");
    expect(cacheControl).toContain("s-maxage=60");
    expect(cacheControl).toContain("stale-while-revalidate=120");
    expect(cacheControl).not.toContain("no-store");
    const body = (await res.json()) as LeadTimeRecordPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("live");
    expect(body.cases).toHaveLength(1);
    expect(body.cases[0]!.leadMinutes).toBe(12);
    expect(loadLeadTimeRecord).toHaveBeenCalledWith({ limit: "20" });
  });

  it("limit 이 없으면 null 을 넘기고 저장소가 기본값으로 다듬는다", async () => {
    const { GET } = await import("./route");
    const res = await GET(get());
    expect(res.status).toBe(200);
    expect(loadLeadTimeRecord).toHaveBeenCalledWith({ limit: null });
  });

  it("발동 기록이 0건이면 200 · collecting · 0건으로 정직하게 내려 준다", async () => {
    loadLeadTimeRecord.mockResolvedValue(zeroPayload());
    const { GET } = await import("./route");
    const res = await GET(get("", "203.0.113.91"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as LeadTimeRecordPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("collecting");
    expect(body.total).toBe(0);
    expect(body.summary.verifiedCount).toBe(0);
    expect(body.summary.averageLeadMinutes).toBeNull();
    expect(body.cases).toEqual([]);
  });

  it("저장소를 못 읽었으면 503 · ok:false · no-store 로 답하고 0건과 섞지 않는다", async () => {
    loadLeadTimeRecord.mockResolvedValue({
      ok: false,
      fetchedAt: new Date(NOW).toISOString(),
      status: "unavailable",
      total: 0,
      cases: [],
      summary: zeroPayload().summary,
      error: "unavailable",
    });
    const { GET } = await import("./route");
    const res = await GET(get("", "203.0.113.92"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as LeadTimeRecordPayload;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.error).toBe("unavailable");
  });

  it("저장소가 던지면 503 · ok:false 로 답한다", async () => {
    loadLeadTimeRecord.mockRejectedValue(new Error("boom"));
    const { GET } = await import("./route");
    const res = await GET(get("", "203.0.113.93"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as LeadTimeRecordPayload;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
  });

  it("한 IP 가 분당 30회를 넘기면 429 로 막는다", async () => {
    const { GET } = await import("./route");
    for (let i = 0; i < 30; i += 1) {
      const res = await GET(get("", "203.0.113.94"));
      expect(res.status).toBe(200);
    }
    const blocked = await GET(get("", "203.0.113.94"));
    expect(blocked.status).toBe(429);
    expect(loadLeadTimeRecord).toHaveBeenCalledTimes(30);
  });
});
