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
});
