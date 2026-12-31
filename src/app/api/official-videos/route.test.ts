import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/news/videoPipeline", () => ({
  buildOfficialVideoStream: vi.fn(async () => [
    {
      id: "yt-1",
      videoId: "abc12345678",
      title: "NATO statement",
      link: "https://www.youtube.com/watch?v=abc12345678",
      source: "NATO",
      publishedAt: "2026-12-30T10:00:00Z",
      thumbnailUrl: "https://i.ytimg.com/vi/abc12345678/hqdefault.jpg",
      topic: "defense",
    },
  ]),
}));

describe("GET /api/official-videos", () => {
  it("공식 채널 최신 업로드 메타를 엣지 캐시 헤더와 함께 낸다", async () => {
    const { GET } = await import("./route");
    const res = await GET();
    const body = (await res.json()) as { items: Array<{ videoId: string }> };
    expect(body.items.map((i) => i.videoId)).toEqual(["abc12345678"]);
    expect(res.headers.get("Vercel-CDN-Cache-Control") ?? res.headers.get("CDN-Cache-Control") ?? "").toContain("max-age=600");
  });
});
