import { beforeEach, describe, expect, it, vi } from "vitest";

const build = vi.fn();
vi.mock("@/lib/news/videoPipeline", () => ({ buildThinkTankVideoStream: (...a: unknown[]) => build(...a) }));

const item = { id: "yt-1", videoId: "aaaaaaaaaaa", title: "t", link: "l", source: "CSIS", publishedAt: "2026-12-30T00:00:00Z", thumbnailUrl: "x", topic: "defense" };

describe("GET /api/thinktank-videos", () => {
  beforeEach(() => {
    vi.resetModules();
    build.mockReset();
  });
  it("영상 메타만 돌려주고 엣지 캐시를 건다", async () => {
    build.mockResolvedValue([item]);
    const { GET } = await import("./route");
    const res = await GET();
    const json = await res.json();
    expect(json.items).toHaveLength(1);
    expect(res.headers.get("Vercel-CDN-Cache-Control") ?? "").toContain("max-age=1800");
  });
  it("30분 안에는 다시 읽지 않고, 다 실패하면 지난 사본을 둔다", async () => {
    build.mockResolvedValueOnce([item]).mockResolvedValueOnce([]);
    const { GET } = await import("./route");
    await GET();
    await GET();
    expect(build).toHaveBeenCalledTimes(1);
  });
  it("첫 읽기가 던지면 빈 목록과 no-store다", async () => {
    build.mockRejectedValue(new Error("x"));
    const { GET } = await import("./route");
    const res = await GET();
    expect((await res.json()).items).toEqual([]);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
