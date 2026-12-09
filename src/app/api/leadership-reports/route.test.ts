import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));
vi.mock("@/lib/apiRateLimit", () => ({ enforceIpRateLimit: () => null, RATE_PRESETS: { leadershipReports: {} } }));

const now = new Date().toISOString();

/** 연구기관 피드는 이 모의로 갈음한다. 기본은 피드가 열렸지만 글이 없는 상태 */
const loadFeedItems = vi.fn();
vi.mock("@/lib/deepReport/load", () => ({ loadFeedItems: (...args: unknown[]) => loadFeedItems(...args) }));

function crsFetch(details: Record<string, string>) {
  return vi.fn().mockImplementation((raw: string) => {
    const url = new URL(String(raw));
    const detail = /\/crsreport\/([A-Z0-9]+)$/.exec(url.pathname);
    if (detail) {
      return Promise.resolve(new Response(JSON.stringify({ CRSReport: { summary: details[detail[1]!] ?? "", topics: [{ topic: "Foreign Affairs" }] } }), { status: 200 }));
    }
    return Promise.resolve(
      new Response(
        JSON.stringify({
          CRSReports: [
            { id: "R1", title: "Iran: Politics and Succession", updateDate: now },
            { id: "R2", title: "Iran: Oil Exports", updateDate: now },
            { id: "R3", title: "Defense Primer: The NDAA Process", updateDate: now },
          ],
        }),
        { status: 200 },
      ),
    );
  });
}

describe("CRS 동향 보고서 수집 경로", () => {
  beforeEach(() => {
    loadFeedItems.mockReset();
    loadFeedItems.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("열쇠가 없으면 받지 못했다고 밝히고 빈 목록을 보고서 없음으로 읽게 하지 않는다", async () => {
    vi.stubEnv("CONGRESS_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost/api/leadership-reports"));
    const payload = (await response.json()) as { reports: unknown[]; sources: { id: string; ok: boolean; error?: string }[] };
    expect(payload.sources[0]).toMatchObject({ id: "crs", ok: false, error: "no_api_key" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("제목에 나라가 있는 후보만 상세를 열고, 요약이 인사·조직 보고서인 것만 남긴다. 열쇠는 응답에 싣지 않는다", async () => {
    vi.stubEnv("CONGRESS_API_KEY", "SECRET123");
    const fetchMock = crsFetch({
      R1: "Covers succession to the supreme leader and the leadership of the Revolutionary Guard.",
      R2: "Covers sanctions and oil exports.",
      R3: "Succession and leadership of the Pentagon.",
    });
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const text = await (await GET(new Request("http://localhost/api/leadership-reports"))).text();
    const payload = JSON.parse(text) as { reports: { id: string; url: string; title: string }[]; sources: { ok: boolean }[] };
    expect(payload.reports.map((row) => row.id)).toEqual(["crs-R1"]);
    expect(payload.reports[0]!.url).toBe("https://www.congress.gov/crs-product/R1");
    expect(text).not.toContain("SECRET123");
    expect(text).not.toContain("supreme leader");
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls.some((u) => u.includes("/crsreport/R3"))).toBe(false);
    expect(urls.every((u) => u.includes("api_key=SECRET123"))).toBe(true);
    expect(payload.sources[0]!.ok).toBe(true);
  });

  it("목록 요청이 실패하면 기억하지 않고 다시 시도한다", async () => {
    vi.stubEnv("CONGRESS_API_KEY", "K");
    const fetchMock = vi.fn().mockRejectedValue(new Error("down"));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    await GET(new Request("http://localhost/api/leadership-reports"));
    const first = fetchMock.mock.calls.length;
    const payload = (await (await GET(new Request("http://localhost/api/leadership-reports"))).json()) as { sources: { ok: boolean }[] };
    expect(fetchMock.mock.calls.length).toBeGreaterThan(first);
    expect(payload.sources[0]!.ok).toBe(false);
  });

  it("연구기관 글은 나라·인사 낱말이 맞을 때만 올리고, 출처를 연구기관으로 표시한다", async () => {
    vi.stubEnv("CONGRESS_API_KEY", "");
    vi.stubGlobal("fetch", vi.fn());
    const at = now;
    loadFeedItems.mockResolvedValue([
      { id: "jt-1", sourceId: "jamestown", source: "Jamestown Foundation", title: "China's Central Military Commission shake-up", url: "https://jt.example/1", at, excerpt: "A purge and reshuffle of the Central Military Commission leadership continues." },
      { id: "jt-2", sourceId: "jamestown", source: "Jamestown Foundation", title: "China's soybean imports rise", url: "https://jt.example/2", at, excerpt: "Soybean imports from Brazil rose again this quarter." },
      { id: "jt-3", sourceId: "jamestown", source: "Jamestown Foundation", title: "A reshuffle at an unnamed ministry", url: "https://jt.example/3", at, excerpt: "A reshuffle of the leadership at the ministry." },
    ]);
    const { GET } = await import("./route");
    const payload = (await (await GET(new Request("http://localhost/api/leadership-reports"))).json()) as {
      reports: { url: string; origin?: string }[];
      sources: { id: string; ok: boolean }[];
    };
    expect(payload.reports.map((r) => r.url)).toEqual(["https://jt.example/1"]);
    expect(payload.reports[0]!.origin).toBe("think-tank");
    // CRS 열쇠가 없어도 연구기관은 보인다
    expect(payload.sources.find((row) => row.id === "crs")!.ok).toBe(false);
    expect(payload.sources.find((row) => row.id === "think-tank")!.ok).toBe(true);
  });

  it("연구기관 피드가 전부 막히면 못 받았다고 밝힌다", async () => {
    vi.stubEnv("CONGRESS_API_KEY", "");
    vi.stubGlobal("fetch", vi.fn());
    loadFeedItems.mockRejectedValue(new Error("down"));
    const { GET } = await import("./route");
    const payload = (await (await GET(new Request("http://localhost/api/leadership-reports"))).json()) as { sources: { id: string; ok: boolean; error?: string }[] };
    expect(payload.sources.find((row) => row.id === "think-tank")).toMatchObject({ ok: false, error: "all_feeds_failed" });
  });
});
