import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));
vi.mock("@/lib/apiRateLimit", () => ({ enforceIpRateLimit: () => null, RATE_PRESETS: { leadershipReports: {} } }));

const today = new Date().toUTCString();
const FEED = `<rss><channel>
  <item><title>Russia purges generals after reshuffle</title><link>https://rusi.org/a</link><pubDate>${today}</pubDate></item>
  <item><title>Ransomware trends</title><link>https://rusi.org/b</link><pubDate>${today}</pubDate></item>
</channel></rss>`;

describe("동향 보고서 수집 경로", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("조직·인사 제목만 남기고, 열쇠가 없으면 CRS를 못 받았다고 밝힌다", async () => {
    vi.stubEnv("CONGRESS_API_KEY", "");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(FEED, { status: 200 })));
    const { GET } = await import("./route");
    const payload = (await (await GET(new Request("http://localhost/api/leadership-reports"))).json()) as {
      reports: { title: string }[];
      sources: { id: string; ok: boolean; error?: string }[];
    };
    expect(payload.reports.map((r) => r.title)).toEqual(["Russia purges generals after reshuffle"]);
    expect(payload.sources.find((s) => s.id === "crs")).toMatchObject({ ok: false, error: "no_api_key" });
    expect(payload.sources.find((s) => s.id === "rusi")?.ok).toBe(true);
  });

  it("열쇠가 있으면 CRS 공식 주소로 부르고, 주소의 열쇠를 응답에 싣지 않는다", async () => {
    vi.stubEnv("CONGRESS_API_KEY", "SECRET123");
    const fetchMock = vi.fn().mockImplementation((url: string) =>
      Promise.resolve(
        String(url).startsWith("https://api.congress.gov/v3/crsreport")
          ? new Response(JSON.stringify({ CRSReports: [{ id: "R1", title: "Iran: new leadership and succession", updateDate: new Date().toISOString() }] }), { status: 200 })
          : new Response("<rss><channel></channel></rss>", { status: 200 }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const text = await (await GET(new Request("http://localhost/api/leadership-reports"))).text();
    expect(text).toContain("https://www.congress.gov/crs-product/R1");
    expect(text).not.toContain("SECRET123");
    const called = fetchMock.mock.calls.map((c) => String(c[0])).find((u) => u.startsWith("https://api.congress.gov"));
    expect(called).toContain("api_key=SECRET123");
  });

  it("모든 곳이 실패하면 기억하지 않고 다시 시도한다", async () => {
    vi.stubEnv("CONGRESS_API_KEY", "");
    const fetchMock = vi.fn().mockRejectedValue(new Error("down"));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    await GET(new Request("http://localhost/api/leadership-reports"));
    const first = fetchMock.mock.calls.length;
    await GET(new Request("http://localhost/api/leadership-reports"));
    expect(fetchMock.mock.calls.length).toBeGreaterThan(first);
  });
});
