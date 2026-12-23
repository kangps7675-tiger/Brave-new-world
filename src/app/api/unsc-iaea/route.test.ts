import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IAEA_NEWS_RSS_URL, IAEA_TOP_NEWS_RSS_URL, UN_PRESS_RSS_URL } from "@/lib/unscIaea";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/unsc-iaea — 공개 캐시 헤더, 10분 메모리 캐시, 피드 하나가 죽으면 나머지로 답한다.
 */

const UN_RSS = `<rss version="2.0"><channel><item>
  <title>Adopting Resolution 2845 (2026), Security Council Imposes Sanctions on X</title>
  <link>https://press.un.org/en/2026/sc16550.doc.htm</link>
  <description>The Security Council today adopted a resolution imposing sanctions.</description>
  <pubDate>Fri, 18 Dec 2026 18:16:37 -0500</pubDate>
</item></channel></rss>`;

const IAEA_NEWS_RSS = `<rss version="2.0"><channel><item>
  <title>Update 380 – IAEA Director General Statement on Situation in Ukraine</title>
  <link>http://www.iaea.org/newscenter/pressreleases/update-380-iaea-director-general-statement-on-situation-in-ukraine</link>
  <description><![CDATA[]]></description>
  <category>Press Release</category>
  <guid isPermaLink="false">node/290877</guid>
  <pubDate>Fri, 18 Dec 26 10:57:15 +0100</pubDate>
</item></channel></rss>`;

function stubFetch(options: { unStatus?: number; iaeaStatus?: number } = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === UN_PRESS_RSS_URL) {
      if (options.unStatus && options.unStatus !== 200) return new Response("down", { status: options.unStatus });
      return new Response(UN_RSS, { status: 200, headers: { "content-type": "application/rss+xml" } });
    }
    if (url === IAEA_NEWS_RSS_URL) {
      if (options.iaeaStatus && options.iaeaStatus !== 200) return new Response("blocked", { status: options.iaeaStatus });
      return new Response(IAEA_NEWS_RSS, { status: 200, headers: { "content-type": "application/rss+xml" } });
    }
    if (url === IAEA_TOP_NEWS_RSS_URL) {
      if (options.iaeaStatus && options.iaeaStatus !== 200) return new Response("blocked", { status: options.iaeaStatus });
      return new Response("<rss version=\"2.0\"><channel></channel></rss>", { status: 200 });
    }
    return new Response("not found", { status: 404 });
  });
}

describe("GET /api/unsc-iaea", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("UN·IAEA 피드가 읽히면 항목과 공개 캐시 헤더를 준다", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      items: Array<{ kind: string; docNumber: string; urgent: boolean }>;
      sources: Array<{ id: string; ok: boolean; count: number }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.items.map((i) => i.kind).sort()).toEqual(["iaea", "unsc"]);
    expect(body.items.find((i) => i.kind === "unsc")).toMatchObject({ docNumber: "SC16550", urgent: true });
    expect(body.sources.find((s) => s.id === "un-press")).toMatchObject({ ok: true, count: 1 });
  });

  it("10분 안의 다음 요청은 캐시에서 답한다", async () => {
    const fn = stubFetch();
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("./route");
    await GET();
    const callsAfterFirst = fn.mock.calls.length;
    const res = await GET();
    const body = (await res.json()) as { cached: boolean; items: unknown[] };
    expect(body.cached).toBe(true);
    expect(body.items).toHaveLength(2);
    expect(fn.mock.calls.length).toBe(callsAfterFirst);
  });

  it("IAEA가 실패해도 UN 안보리 항목으로 답하고 실패를 sources에 남긴다", async () => {
    vi.stubGlobal("fetch", stubFetch({ iaeaStatus: 403 }));
    const { GET } = await import("./route");
    const res = await GET();
    const body = (await res.json()) as {
      ok: boolean;
      items: Array<{ kind: string }>;
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.items.map((i) => i.kind)).toEqual(["unsc"]);
    expect(body.sources.find((s) => s.id === "iaea-news")).toMatchObject({ ok: false });
  });

  it("모두 실패하면 ok:false·빈 목록·no-store다", async () => {
    vi.stubGlobal("fetch", stubFetch({ unStatus: 503, iaeaStatus: 503 }));
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body.ok).toBe(false);
    expect(body.cached).toBe(false);
    expect(body.items).toEqual([]);
  });
});
