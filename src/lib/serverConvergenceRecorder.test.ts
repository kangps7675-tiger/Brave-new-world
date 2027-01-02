import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordServerConvergence } from "./serverConvergenceRecorder";
import { PRECONFLICT_FLASHPOINTS } from "./preConflictConvergence";

const mocks = vi.hoisted(() => ({
  feed: vi.fn(),
  decisions: vi.fn(),
  record: vi.fn(),
  logEvents: vi.fn(),
  logRun: vi.fn(),
}));
vi.mock("@/lib/theaterConvergenceFlash", () => ({ buildTheaterConvergenceDecisions: mocks.decisions }));
vi.mock("@/lib/convergenceScoringStore", () => ({ recordConvergenceAlerts: mocks.record }));
vi.mock("@/lib/convergenceEventLog", () => ({
  recordFollowupEvents: mocks.logEvents,
  recordCaptureRun: mocks.logRun,
}));
vi.mock("@/app/api/adsb-mil/route", () => ({ GET: (request: Request) => mocks.feed("/api/adsb-mil", request) }));
vi.mock("@/app/api/adsb-emergency/route", () => ({ GET: (request: Request) => mocks.feed("/api/adsb-emergency", request) }));
vi.mock("@/app/api/gps-jam/route", () => ({ GET: (request: Request) => mocks.feed("/api/gps-jam", request) }));
vi.mock("@/app/api/military-exercises/route", () => ({ GET: (request: Request) => mocks.feed("/api/military-exercises", request) }));
vi.mock("@/app/api/navarea/route", () => ({ GET: (request: Request) => mocks.feed("/api/navarea", request) }));
vi.mock("@/app/api/bgp-routing/route", () => ({ GET: (request: Request) => mocks.feed("/api/bgp-routing", request) }));
vi.mock("@/app/api/layers/energy-anomalies/route", () => ({ GET: (request: Request) => mocks.feed("/api/layers/energy-anomalies", request) }));
vi.mock("@/app/api/polymarket/route", () => ({ GET: (request: Request) => mocks.feed("/api/polymarket", request) }));
vi.mock("@/app/api/kalshi/route", () => ({ GET: (request: Request) => mocks.feed("/api/kalshi", request) }));
vi.mock("@/app/api/notam/route", () => ({ GET: (request: Request) => mocks.feed("/api/notam", request) }));
vi.mock("@/app/api/stock-tickers/route", () => ({ GET: (request: Request) => mocks.feed("/api/stock-tickers", request) }));
vi.mock("@/app/api/ukmto/route", () => ({ GET: (request: Request) => mocks.feed("/api/ukmto", request) }));
vi.mock("@/app/api/internet-outages/route", () => ({ GET: (request: Request) => mocks.feed("/api/internet-outages", request) }));
vi.mock("@/app/api/news-stream/route", () => ({ GET: (request: Request) => mocks.feed("/api/news-stream", request) }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.feed.mockImplementation(async (path: string) => {
    if (path === "/api/ukmto") return Response.json({ incidents: [] });
    if (path === "/api/notam") return Response.json({ alerts: [{ id: "server-notam" }] });
    if (path === "/api/news-stream") {
      return Response.json({ verified: [{ id: "n1", title: "Server news", link: "https://example.com/n1", pubDate: new Date().toISOString(), trustTier: 1 }] });
    }
    return new Response(null, { status: 503 });
  });
  mocks.decisions.mockReturnValue([{
    flashpointId: PRECONFLICT_FLASHPOINTS[0]!.id,
    tier: "elevated",
    axisCount: 3,
    axes: [{ labelKo: "a" }, { labelKo: "b" }, { labelKo: "c" }],
  }]);
  mocks.record.mockResolvedValue({ inserted: 1, skipped: 0, failed: 0 });
  mocks.logEvents.mockResolvedValue({ inserted: 0, skipped: 0, failed: 0 });
  mocks.logRun.mockResolvedValue(true);
});

describe("server convergence recorder", () => {
  it("server feeds determine the recorded alerts", async () => {
    const result = await recordServerConvergence("https://crosscheckglobe.com");
    const snapshot = mocks.decisions.mock.calls[0]![0];
    expect(snapshot.notam).toEqual([{ id: "server-notam" }]);
    expect(snapshot.ukmto).toEqual([]);
    expect(snapshot.adsbMil).toBeNull();
    expect(snapshot.news).toHaveLength(1);
    expect(snapshot.news[0].title).toBe("Server news");
    const records = mocks.record.mock.calls[0]![0];
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      id: expect.stringMatching(/^server:/),
      flashpointId: PRECONFLICT_FLASHPOINTS[0]!.id,
      centerLat: PRECONFLICT_FLASHPOINTS[0]!.lat,
      axisCount: 3,
    });
    expect(result).toMatchObject({ detected: 1, inserted: 1, successfulFeeds: 4, failedFeeds: 11 });
  });

  it("does not record when all feeds fail", async () => {
    mocks.feed.mockImplementation(async () => new Response(null, { status: 503 }));
    await expect(recordServerConvergence("https://crosscheckglobe.com")).rejects.toThrow("No convergence feeds available");
    expect(mocks.record).not.toHaveBeenCalled();
  });

  it("stores no alerts when the server detects none", async () => {
    mocks.decisions.mockReturnValue([]);
    mocks.record.mockResolvedValue({ inserted: 0, skipped: 0, failed: 0 });
    await recordServerConvergence("https://crosscheckglobe.com");
    expect(mocks.record.mock.calls[0]![0]).toEqual([]);
  });
});

describe("후속 사건 기록장 수집", () => {
  const recent = () => new Date(Date.now() - 30 * 60_000).toISOString();

  function newsFeed(items: unknown[]) {
    mocks.feed.mockImplementation(async (path: string) => {
      if (path === "/api/ukmto") return Response.json({ incidents: [] });
      if (path === "/api/news-stream") return Response.json({ verified: items });
      return new Response(null, { status: 503 });
    });
  }

  it("화약고 상자 안의 확인 사건만 기록장에 쌓고 수집 실행을 남긴다", async () => {
    newsFeed([
      {
        id: "in-box",
        title: "Chinese drone strike hits Taiwan island base, soldiers killed",
        link: "https://example.com/in",
        pubDate: recent(),
        trustTier: 1,
        lat: 24.6,
        lng: 119.4,
      },
      {
        id: "far-away",
        title: "Chinese drone strike hits Taiwan island base, soldiers killed",
        link: "https://example.com/far",
        pubDate: recent(),
        trustTier: 1,
        lat: -30,
        lng: -60,
      },
      {
        id: "tier3",
        title: "Chinese drone strike hits Taiwan island base, soldiers killed",
        link: "https://example.com/t3",
        pubDate: recent(),
        trustTier: 3,
        lat: 24.6,
        lng: 119.4,
      },
      { id: "no-coords", title: "Server news", link: "https://example.com/n", pubDate: recent(), trustTier: 1 },
    ]);
    mocks.logEvents.mockResolvedValue({ inserted: 1, skipped: 0, failed: 0 });
    const result = await recordServerConvergence("https://crosscheckglobe.com");
    const logged = mocks.logEvents.mock.calls[0]![0] as Array<{ id: string; kind: string }>;
    expect(logged.map((e) => e.id)).toEqual(["news:in-box"]);
    expect(logged[0]!.kind).toBe("kinetic");
    expect(mocks.logRun).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ loggedEvents: 1, captureRun: true, captureFailed: 0 });
  });

  it("뉴스를 못 받았으면 수집 실행을 남기지 않는다 — 그 사이는 덮이지 않은 구간이다", async () => {
    mocks.feed.mockImplementation(async (path: string) => {
      if (path === "/api/ukmto") return Response.json({ incidents: [] });
      return new Response(null, { status: 503 });
    });
    const result = await recordServerConvergence("https://crosscheckglobe.com");
    expect(mocks.logEvents).not.toHaveBeenCalled();
    expect(mocks.logRun).not.toHaveBeenCalled();
    expect(result).toMatchObject({ captureRun: false, loggedEvents: 0 });
  });

  it("사건 쌓기가 실패하면 수집 실행도 남기지 않는다", async () => {
    newsFeed([
      {
        id: "in-box",
        title: "Chinese drone strike hits Taiwan island base, soldiers killed",
        link: "https://example.com/in",
        pubDate: recent(),
        trustTier: 1,
        lat: 24.6,
        lng: 119.4,
      },
    ]);
    mocks.logEvents.mockResolvedValue({ inserted: 0, skipped: 0, failed: 1 });
    const result = await recordServerConvergence("https://crosscheckglobe.com");
    expect(mocks.logRun).not.toHaveBeenCalled();
    expect(result).toMatchObject({ captureRun: false, captureFailed: 1 });
  });
});
