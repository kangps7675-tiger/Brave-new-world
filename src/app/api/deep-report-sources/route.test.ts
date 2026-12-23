import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));
vi.mock("@/lib/apiRateLimit", () => ({ enforceIpRateLimit: () => null, RATE_PRESETS: { deepReportSources: {} } }));

const recent = new Date(Date.now() - 86_400_000).toUTCString();
const old = new Date(Date.now() - 40 * 86_400_000).toUTCString();

const xml = (items: string) => `<rss version="2.0"><channel>${items}</channel></rss>`;
const item = (title: string, link: string, date: string, desc: string) =>
  `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate><description>${desc}</description></item>`;

const NUCLEAR = item(
  "New START expiry and the future of nuclear arms control",
  "https://example.org/n1",
  recent,
  "Warheads and deterrence now dominate the arms control debate in Washington and Moscow. Negotiators say the window for a replacement treaty is closing fast.",
);
const OLD = item("Old nuclear piece on arms control and deterrence", "https://example.org/n0", old, "Nuclear warheads were discussed at length in an older article that is long enough.");

describe("심층 보고서 인용 근거 경로", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("분야와 기간으로 거르고, 인용은 요약 문장 그대로 담는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(xml(NUCLEAR + OLD), { status: 200 })));
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/deep-report-sources?category=nuclear&days=14"));
    const body = (await res.json()) as {
      items: { url: string; categories: string[]; citations: { quote: string }[] }[];
      sources: { ok: boolean }[];
    };
    const urls = new Set(body.items.map((i) => i.url));
    expect(urls.has("https://example.org/n1")).toBe(true);
    expect(urls.has("https://example.org/n0")).toBe(false);
    const row = body.items.find((i) => i.url === "https://example.org/n1")!;
    expect(row.categories).toContain("nuclear");
    expect(row.citations[0]!.quote).toBe("Warheads and deterrence now dominate the arms control debate in Washington and Moscow.");
    expect(body.sources.every((s) => s.ok)).toBe(true);
  });

  it("피드를 하나도 못 받으면 못 받았다고 밝히고 기억하지 않는다", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("down"));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const first = (await (await GET(new Request("http://localhost/api/deep-report-sources"))).json()) as { sources: { ok: boolean }[] };
    expect(first.sources.every((s) => !s.ok)).toBe(true);
    const calls = fetchMock.mock.calls.length;
    await GET(new Request("http://localhost/api/deep-report-sources"));
    expect(fetchMock.mock.calls.length).toBeGreaterThan(calls);
  });

  it("cluster=1이면 같은 사안을 서로 다른 기관 3곳 이상이 다룬 묶음을 돌려준다", async () => {
    const story = (title: string, desc: string, link: string) => xml(item(title, link, recent, desc));
    const bySource: Record<string, string> = {
      "https://www.csis.org/rss.xml": story(
        "Houthi missile strikes on Red Sea shipping force rerouting",
        "Houthi missile strikes on commercial vessels in the Red Sea have forced shipping companies to reroute around Africa. Insurers have raised war risk premiums sharply this quarter.",
        "https://example.org/c1",
      ),
      "https://www.lowyinstitute.org/the-interpreter/rss.xml": story(
        "Houthi strikes in the Red Sea reshape shipping routes",
        "Houthi missile strikes on commercial vessels in the Red Sea are pushing shipping companies to reroute, and importers are bracing for higher costs. Insurers charge higher war risk premiums.",
        "https://example.org/l1",
      ),
      "https://www.rusi.org/rss/latest-publications.xml": story(
        "Naval escorts and Houthi missile strikes in the Red Sea",
        "Naval escorts have struggled to stop Houthi missile strikes on commercial vessels in the Red Sea. Shipping companies continue to reroute around Africa despite the escorts.",
        "https://example.org/r1",
      ),
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (u: string) => new Response(bySource[String(u)] ?? xml(""), { status: 200 })),
    );
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/deep-report-sources?category=domains&cluster=1&minOrgs=3"));
    const body = (await res.json()) as {
      clusters: { orgs: number; regions: string[]; members: { source: string; summary: string; citations: { quote: string }[] }[] }[];
    };
    expect(body.clusters).toHaveLength(1);
    expect(body.clusters[0]!.orgs).toBe(3);
    expect(body.clusters[0]!.members.every((m) => m.citations.length > 0)).toBe(true);
    // 묶음에는 글이 살어 온 요약도 함께 실린다 — 메일이 문장의 앞뒤 맥락을 읽는 재료다
    expect(body.clusters[0]!.members.every((m) => m.summary.length > 0)).toBe(true);
    expect(body.clusters[0]!.members[0]!.summary).toContain("Houthi");
    // 요약 전체(rawItems)는 응답에 싣지 않는다
    expect(JSON.stringify(body)).not.toContain('"excerpt"');
  });
});
