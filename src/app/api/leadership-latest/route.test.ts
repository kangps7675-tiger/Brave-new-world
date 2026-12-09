import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));
vi.mock("@/lib/apiRateLimit", () => ({ enforceIpRateLimit: () => null, RATE_PRESETS: { leadershipLatest: {} } }));

const rss = (rows: { title: string; link: string; date: string }[]) =>
  `<rss><channel>${rows.map((r) => `<item><title>${r.title}</title><link>${r.link}</link><pubDate>${r.date}</pubDate></item>`).join("")}</channel></rss>`;

const call = async (id: string) => {
  const { GET } = await import("./route");
  return GET(new Request(`http://localhost/api/leadership-latest?id=${id}`));
};

describe("인물 가장 최근 발언·동향", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("모르는 인물은 404", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect((await call("nobody")).status).toBe(404);
  });

  it("가장 최근 발언·동향을 근거 링크와 함께 돌려준다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(
            rss([
              { title: "Putin vows to take Donetsk", link: "https://n.example/1", date: "Tue, 09 Dec 2026 10:00:00 GMT" },
              { title: "Putin meets Xi in Beijing", link: "https://n.example/2", date: "Mon, 08 Dec 2026 10:00:00 GMT" },
            ]),
            { status: 200 },
          ),
        ),
      ),
    );
    const body = (await (await call("putin")).json()) as { state: string; statement: { url: string }; activity: { url: string }; searched: number };
    expect(body.state).toBe("ok");
    expect(body.statement.url).toBe("https://n.example/1");
    expect(body.activity.url).toBe("https://n.example/2");
    expect(body.searched).toBe(1);
  });

  it("1차에서 못 찾으면 1년 범위로 넓혀 다시 찾는다", async () => {
    const fetchMock = vi.fn().mockImplementation((raw: string) => {
      const wide = decodeURIComponent(String(raw)).includes("when:365d");
      return Promise.resolve(
        new Response(wide ? rss([{ title: "Putin warns the West", link: "https://n.example/old", date: "Sat, 06 Dec 2025 10:00:00 GMT" }]) : rss([]), { status: 200 }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const body = (await (await call("putin")).json()) as { statement: { url: string } | null; searched: number };
    expect(body.searched).toBe(2);
    expect(body.statement?.url).toBe("https://n.example/old");
  });

  it("검색이 전부 실패하면 실패로 밝히고 기억하지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom")));
    const res = await call("putin");
    const body = (await res.json()) as { state: string };
    expect(body.state).toBe("failed");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
