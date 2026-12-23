import { beforeEach, describe, expect, it, vi } from "vitest";

const loadMacroMarketEvents = vi.fn();

vi.mock("@/lib/polymarket/macroGamma", () => ({
  loadMacroMarketEvents: (...args: unknown[]) => loadMacroMarketEvents(...args),
}));

/**
 * GET /api/polymarket/macro — 매크로 일정에 붙는 Polymarket 시장 목록.
 *
 * 받은 것을 그대로 내보내고, 비었거나 실패했을 때 빈 목록으로 답한다. 숫자를 만들지 않는다.
 */
const sampleEvent = {
  id: "fed-jan",
  slug: "fed-decision-in-january",
  title: "Fed Decision in January?",
  url: "https://polymarket.com/event/fed-decision-in-january",
  endDate: "2027-01-28T04:59:00Z",
  volume24h: 1_762_625,
  outcomes: [
    {
      label: "25 bps increase",
      probability: 0.775,
      tokenId: "45053521911672808043600263178798111402897730682087979734684574823004307023433",
      question: "Will the Fed increase interest rates by 25 bps after the January 2027 meeting?",
    },
  ],
};

beforeEach(() => {
  loadMacroMarketEvents.mockReset();
});

describe("GET /api/polymarket/macro", () => {
  it("받은 시장 목록을 그대로 돌려주고 CDN 캐시를 허용한다", async () => {
    const { GET } = await import("./route");
    loadMacroMarketEvents.mockResolvedValue({ events: [sampleEvent], source: "gamma", notes: [] });

    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; source: string; events: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.source).toBe("gamma");
    expect(body.events).toEqual([sampleEvent]);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
  });

  it("받은 시장이 없으면 ok:false와 빈 목록을 주고 캐시하지 않는다", async () => {
    const { GET } = await import("./route");
    loadMacroMarketEvents.mockResolvedValue({ events: [], source: "stale", notes: ["매크로 예측 시장을 받지 못했습니다."] });

    const res = await GET();
    const body = (await res.json()) as { ok: boolean; events: unknown[]; notes: string[] };
    expect(body.ok).toBe(false);
    expect(body.events).toEqual([]);
    expect(body.notes).toHaveLength(1);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("불러오다 터져도 200·빈 목록·오류 문구로 답한다", async () => {
    const { GET } = await import("./route");
    loadMacroMarketEvents.mockRejectedValue(new Error("gamma down"));

    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; source: string; events: unknown[]; error?: string };
    expect(body.ok).toBe(false);
    expect(body.source).toBe("error");
    expect(body.events).toEqual([]);
    expect(typeof body.error).toBe("string");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
