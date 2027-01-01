import { beforeEach, describe, expect, it, vi } from "vitest";

const loadReportCoordPayload = vi.fn();
vi.mock("@/lib/reportExplicitCoordsFeed", () => ({ loadReportCoordPayload: () => loadReportCoordPayload() }));

let limited = false;
vi.mock("@/lib/apiRateLimit", () => ({
  enforceIpRateLimit: () => (limited ? new Response("limited", { status: 429 }) : null),
  RATE_PRESETS: { reportExplicitCoords: { key: "report-explicit-coords", limit: 30, windowMs: 60_000 } },
}));

import { GET } from "./route";

const req = () => new Request("http://x/api/report-explicit-coords", { headers: { "x-forwarded-for": "9.9.9.9" } });

describe("GET /api/report-explicit-coords", () => {
  beforeEach(() => {
    limited = false;
    loadReportCoordPayload.mockReset();
  });

  it("핀 목록을 캐시 헤더와 함께 돌려준다", async () => {
    loadReportCoordPayload.mockResolvedValue({
      state: "ok",
      generatedAt: "2027-01-01T00:00:00.000Z",
      items: [],
      checked: { research: 10, official: 0, news: 0 },
      sources: { research: "ok", official: "unavailable", news: "unavailable" },
    });
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=300, stale-while-revalidate=600");
    expect(await res.json()).toMatchObject({ state: "ok", items: [], checked: { research: 10 } });
  });

  it("원천을 하나도 못 읽은 응답은 기억하지 않는다(no-store)", async () => {
    loadReportCoordPayload.mockResolvedValue({
      state: "unavailable",
      generatedAt: "2027-01-01T00:00:00.000Z",
      items: [],
      checked: { research: 0, official: 0, news: 0 },
      sources: { research: "unavailable", official: "unavailable", news: "unavailable" },
    });
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("한도를 넘으면 429를 그대로 돌려준다", async () => {
    limited = true;
    const res = await GET(req());
    expect(res.status).toBe(429);
    expect(loadReportCoordPayload).not.toHaveBeenCalled();
  });
});
