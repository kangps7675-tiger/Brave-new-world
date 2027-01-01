import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const FEED = `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>
<item><title>Brand new piece about Pacific logistics - CSIS | Center for Strategic and International Studies</title><link>https://news.google.com/rss/articles/abc?oc=5</link><pubDate>${new Date(Date.now() - 86_400_000).toUTCString()}</pubDate><description>x</description><source url="https://www.csis.org">CSIS | Center for Strategic and International Studies</source></item>
</channel></rss>`;

describe("GET /api/csis-new-analysis", () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("구글 뉴스 RSS에서 제목·링크·시각만 내고 이름을 밝힌 User-Agent로 부른다", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(FEED, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET();
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.items).toHaveLength(1);
    expect(body.items[0].title).toBe("Brand new piece about Pacific logistics");
    expect(Object.keys(body.items[0]).sort()).toEqual(["link", "publishedAt", "title"]);
    const init = fetchMock.mock.calls[0]![1]!;
    expect(String((init.headers as Record<string, string>)["User-Agent"])).toContain("CrossCheckGlobe");
    expect(String(fetchMock.mock.calls[0]![0])).toContain("news.google.com/rss/search");
    expect(res.headers.get("Vercel-CDN-Cache-Control")).toContain("max-age=900");
  });

  it("상류가 실패하고 지난 사본도 없으면 빈 목록과 no-store를 낸다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    const { GET } = await import("./route");
    const res = await GET();
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.items).toEqual([]);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("두 번째 호출은 서버 메모리 사본을 쓰고 상류를 다시 치지 않는다", async () => {
    const fetchMock = vi.fn(async () => new Response(FEED, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    await GET();
    await GET();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
