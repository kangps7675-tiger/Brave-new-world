import { beforeEach, describe, expect, it, vi } from "vitest";

const storeState = {
  events: [] as Array<Record<string, unknown>>,
  lastIngestAt: "2026-12-21T01:00:00.000Z" as string | null,
  lastError: null as string | null,
  budget: { dayUtc: "2026-12-21", used: 3, cap: 100 },
};

vi.mock("@/lib/liveuamap/persistState", () => ({
  hydrateLiveuamapStateFromD1: vi.fn(async () => undefined),
}));
vi.mock("@/lib/liveuamap/runIngest", () => ({
  maybeWarmLiveuamapIngest: vi.fn(),
}));
vi.mock("@/lib/liveuamap/store", () => ({
  getLiveuamapStore: vi.fn(() => storeState),
}));
vi.mock("@/lib/liveuamap/frontlineSources", () => ({
  loadTelegramFrontlineAlerts: vi.fn(async () => []),
  loadMapaNights: vi.fn(async () => []),
}));

import { GET } from "@/app/api/liveuamap/route";
import { contentEtag } from "@/lib/pollingEtag";

function event(id: string) {
  return {
    id,
    lat: 50.1,
    lng: 36.2,
    title: `event ${id}`,
    publishedAt: "2026-12-21T00:50:00.000Z",
  };
}

describe("GET /api/liveuamap — 변경 없음은 304·정상 피드는 엣지 10초", () => {
  beforeEach(() => {
    storeState.events = [event("a")];
    storeState.lastIngestAt = "2026-12-21T01:00:00.000Z";
    storeState.lastError = null;
    storeState.budget = { dayUtc: "2026-12-21", used: 3, cap: 100 };
  });

  it("정상 피드는 ETag와 엣지 캐시 헤더를 싣는다", async () => {
    const res = await GET(new Request("https://example.test/api/liveuamap"));
    expect(res.status).toBe(200);
    const etag = res.headers.get("etag");
    expect(etag).toBeTruthy();
    expect(res.headers.get("cache-control")).toContain("s-maxage=10");
    const body = (await res.json()) as { events: Array<{ id: string }>; status: string };
    expect(body.status).toBe("ok");
    expect(body.events.map((e) => e.id)).toEqual(["a"]);
  });

  it("같은 내용이면 If-None-Match에 304로 답하고 본문이 없다", async () => {
    const first = await GET(new Request("https://example.test/api/liveuamap"));
    const etag = first.headers.get("etag")!;
    const second = await GET(
      new Request("https://example.test/api/liveuamap", {
        headers: { "If-None-Match": etag },
      }),
    );
    expect(second.status).toBe(304);
    expect(second.headers.get("etag")).toBe(etag);
    expect(second.headers.get("cache-control")).toContain("s-maxage=10");
    expect(await second.text()).toBe("");
  });

  it("fetchedAt·budget이 달라져도 내용이 같으면 같은 ETag다", async () => {
    const first = await GET(new Request("https://example.test/api/liveuamap"));
    const etag = first.headers.get("etag")!;

    storeState.budget = { dayUtc: "2026-12-21", used: 9, cap: 100 };
    const second = await GET(
      new Request("https://example.test/api/liveuamap", { headers: { "If-None-Match": etag } }),
    );
    expect(second.status).toBe(304);

    // fetchedAt만 새로 붙는 경우(응답 껍데기)도 지문이 같다
    expect(etag).toBe(
      contentEtag(
        {
          fetchedAt: "2026-12-21T01:03:00.000Z",
          events: storeState.events,
          status: "ok",
          error: undefined,
          source: "liveuamap",
          fallback: undefined,
          budget: { dayUtc: "2026-12-21", used: 1, cap: 100 },
        },
        ["fetchedAt", "budget"],
      ),
    );
  });

  it("이벤트가 바뀌면 새 ETag로 200 본문을 준다", async () => {
    const first = await GET(new Request("https://example.test/api/liveuamap"));
    const etag = first.headers.get("etag")!;

    storeState.events = [event("a"), event("b")];
    const second = await GET(
      new Request("https://example.test/api/liveuamap", { headers: { "If-None-Match": etag } }),
    );
    expect(second.status).toBe(200);
    expect(second.headers.get("etag")).not.toBe(etag);
    const body = (await second.json()) as { events: Array<{ id: string }> };
    expect(body.events.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("피드가 비었고 오류가 있으면 엣지에 두지 않는다(no-store)", async () => {
    storeState.events = [];
    storeState.lastIngestAt = null;
    storeState.lastError = "upstream 503";
    const res = await GET(new Request("https://example.test/api/liveuamap"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
});
