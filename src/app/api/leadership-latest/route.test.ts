import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));
vi.mock("@/lib/apiRateLimit", () => ({ enforceIpRateLimit: () => null, RATE_PRESETS: { leadershipLatest: {} } }));
// 번역은 따로 시험한다(translateRecords.test.ts). 여기서는 경로가 lang을 넘기고 결과를 그대로 싣는지만 본다
vi.mock("@/lib/leadership/translateRecords", () => ({
  translateRecords: async (rows: { title: string }[], lang: "ko" | "en") =>
    rows.map((row) => ({ ...row, translatedTitle: `번역(${lang}): ${row.title}`, translatedLang: lang })),
}));

const rss = (rows: { title: string; link: string; date: string }[]) =>
  `<rss><channel>${rows.map((r) => `<item><title>${r.title}</title><link>${r.link}</link><pubDate>${r.date}</pubDate></item>`).join("")}</channel></rss>`;

const call = async (query: string) => {
  const { GET } = await import("./route");
  return GET(new Request(`http://localhost/api/leadership-latest?${query}`));
};

type Body = {
  state: string;
  statement: { url: string; titleKo?: string } | null;
  activity: { url: string } | null;
  statements: { url: string; title: string; translatedTitle?: string }[];
  activities: { url: string }[];
  searched: number;
  reviewed: number;
};

const PUTIN_MANY = rss([
  { title: "Putin vows to take Donetsk", link: "https://n.example/1", date: "Tue, 09 Dec 2026 10:00:00 GMT" },
  { title: "Putin warns the West over missiles", link: "https://n.example/2", date: "Mon, 08 Dec 2026 10:00:00 GMT" },
  { title: "Putin says talks are possible", link: "https://n.example/3", date: "Sun, 07 Dec 2026 10:00:00 GMT" },
  { title: "Putin meets Xi in Beijing", link: "https://n.example/4", date: "Tue, 09 Dec 2026 08:00:00 GMT" },
  { title: "Putin visits Tehran for talks", link: "https://n.example/5", date: "Sat, 06 Dec 2026 10:00:00 GMT" },
  { title: "Putin signs security pact in Minsk", link: "https://n.example/6", date: "Fri, 05 Dec 2026 10:00:00 GMT" },
]);

describe("인물 최근 발언·동향", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("모르는 인물은 404", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect((await call("id=nobody")).status).toBe(404);
  });

  it("발언·동향을 갈래마다 최신순으로 여러 건 돌려주고, 첫 건은 예전 칸에도 넣는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(new Response(PUTIN_MANY, { status: 200 }))));
    const body = (await (await call("id=putin")).json()) as Body;
    expect(body.state).toBe("ok");
    expect(body.statements.length).toBe(3);
    expect(body.activities.length).toBe(3);
    expect(body.statements.map((row) => row.url)).toEqual(["https://n.example/1", "https://n.example/2", "https://n.example/3"]);
    expect(body.statement?.url).toBe("https://n.example/1");
    expect(body.activity?.url).toBe("https://n.example/4");
    expect(body.searched).toBe(1);
  });

  it("갈래마다 3건이 안 되면 1년 범위로 넓혀 다시 찾는다", async () => {
    const fetchMock = vi.fn().mockImplementation((raw: string) => {
      const wide = decodeURIComponent(String(raw)).includes("when:365d");
      return Promise.resolve(
        new Response(wide ? rss([{ title: "Putin warns the West", link: "https://n.example/old", date: "Sat, 06 Dec 2025 10:00:00 GMT" }]) : rss([]), {
          status: 200,
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const body = (await (await call("id=putin")).json()) as Body;
    expect(body.searched).toBe(2);
    expect(body.statement?.url).toBe("https://n.example/old");
  });

  it("lang=ko면 기사마다 한국어 제목을 함께 싣는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(new Response(PUTIN_MANY, { status: 200 }))));
    const body = (await (await call("id=putin&lang=ko")).json()) as Body;
    expect(body.statements[0]?.translatedTitle).toBe("번역(ko): Putin vows to take Donetsk");
    expect(body.statements.length).toBeGreaterThan(1);
    expect(body.statements.every((row) => row.translatedTitle)).toBe(true);
  });

  it("lang=en이면 비영어 기사도 영어 제목을 싣는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(new Response(PUTIN_MANY, { status: 200 }))));
    const body = (await (await call("id=putin&lang=en")).json()) as Body;
    expect(body.statements[0]?.translatedTitle).toBe("번역(en): Putin vows to take Donetsk");
  });

  it("검색이 전부 실패하면 실패로 밝히고 기억하지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom")));
    const res = await call("id=putin");
    const body = (await res.json()) as Body;
    expect(body.state).toBe("failed");
    expect(body.statements).toEqual([]);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
