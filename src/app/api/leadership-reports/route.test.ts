import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));
vi.mock("@/lib/apiRateLimit", () => ({ enforceIpRateLimit: () => null, RATE_PRESETS: { leadershipReports: {} } }));

const now = new Date().toISOString();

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
});
