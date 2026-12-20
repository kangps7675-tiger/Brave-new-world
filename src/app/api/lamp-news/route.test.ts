import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * GET /api/lamp-news
 *  - 주 패키지를 요청마다 새로 긁지 않는다(preferLive 없이 사본부터 읽는다)
 *  - 사본이 아직 없을 때(「모으는 중」)만 끝까지 긁는다
 *  - 고른 결과는 메모리에 남겨 같은 요청에 다시 고르지 않고, 엣지 캐시 헤더를 붙인다
 *  - 빈 결과는 엣지·메모리에 고정하지 않는다
 */

const resolveNewsStream = vi.fn();
const buildLampFeaturedFromPayloads = vi.fn();
const buildWeeklyRecapFeaturedFromPayloads = vi.fn();

vi.mock("@/lib/news/newsStreamService", () => ({
  parseLangParam: (raw: string | null) => (raw === "en" ? "en" : "ko"),
  resolveNewsStream: (...args: unknown[]) => resolveNewsStream(...args),
}));

vi.mock("@/lib/news/lampNewsPool", () => ({
  buildLampFeaturedFromPayloads: (...args: unknown[]) => buildLampFeaturedFromPayloads(...args),
  buildWeeklyRecapFeaturedFromPayloads: (...args: unknown[]) =>
    buildWeeklyRecapFeaturedFromPayloads(...args),
}));

const payload = (pending = false) => ({
  fetchedAt: "2026-12-20T00:00:00Z",
  hero: null,
  verified: [],
  stateMedia: [],
  pending,
});

async function load() {
  const memo = await import("@/lib/news/lampNewsMemo");
  memo.__resetLampMemoForTests();
  return import("./route");
}

describe("GET /api/lamp-news", () => {
  beforeEach(() => {
    resolveNewsStream.mockReset();
    buildLampFeaturedFromPayloads.mockReset();
    buildWeeklyRecapFeaturedFromPayloads.mockReset();
  });

  it("reads the cached copy instead of forcing a live rebuild", async () => {
    resolveNewsStream.mockResolvedValue({ payload: payload(), source: "memory" });
    buildLampFeaturedFromPayloads.mockResolvedValue([{ title: "a" }]);
    const { GET } = await load();

    const res = await GET(new Request("https://x.test/api/lamp-news?mode=conflict&lang=ko"));
    expect(res.status).toBe(200);
    expect(resolveNewsStream).toHaveBeenCalledTimes(2);
    for (const call of resolveNewsStream.mock.calls) {
      expect((call[0] as { preferLive?: boolean }).preferLive).toBeUndefined();
    }
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
  });

  it("answers a repeat request from memory without rebuilding", async () => {
    resolveNewsStream.mockResolvedValue({ payload: payload(), source: "d1" });
    buildLampFeaturedFromPayloads.mockResolvedValue([{ title: "a" }]);
    const { GET } = await load();

    await GET(new Request("https://x.test/api/lamp-news?mode=economy&lang=en"));
    const second = await GET(new Request("https://x.test/api/lamp-news?mode=economy&lang=en"));
    const body = (await second.json()) as { featuredNews: unknown[] };
    expect(body.featuredNews).toHaveLength(1);
    expect(resolveNewsStream).toHaveBeenCalledTimes(2);
    expect(buildLampFeaturedFromPayloads).toHaveBeenCalledTimes(1);
  });

  it("falls back to a live build only while the copy is still warming", async () => {
    resolveNewsStream
      .mockResolvedValueOnce({ payload: payload(true), source: "warming" })
      .mockResolvedValueOnce({ payload: payload(), source: "memory" })
      .mockResolvedValueOnce({ payload: payload(), source: "live" });
    buildLampFeaturedFromPayloads.mockResolvedValue([{ title: "a" }]);
    const { GET } = await load();

    const res = await GET(new Request("https://x.test/api/lamp-news?mode=conflict&lang=ko"));
    const body = (await res.json()) as { source: string };
    expect(body.source).toBe("live");
    expect(resolveNewsStream).toHaveBeenCalledTimes(3);
    expect((resolveNewsStream.mock.calls[2]![0] as { preferLive?: boolean }).preferLive).toBe(true);
  });

  it("does not pin an empty pick at the edge or in memory", async () => {
    resolveNewsStream.mockResolvedValue({ payload: payload(), source: "memory" });
    buildLampFeaturedFromPayloads.mockResolvedValue([]);
    const { GET } = await load();

    const first = await GET(new Request("https://x.test/api/lamp-news?mode=conflict&lang=ko"));
    expect(first.headers.get("Cache-Control")).toContain("no-store");
    await GET(new Request("https://x.test/api/lamp-news?mode=conflict&lang=ko"));
    expect(buildLampFeaturedFromPayloads).toHaveBeenCalledTimes(2);
  });
});
