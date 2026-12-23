import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * /api/cross-strait-signal — 상류 셋이 403/실패로 비었을 때 그걸 「0건 정상」으로
 * 캐시하면 훈련·ADIZ 침범 heat·에스컬레이션 사건이 전부 0으로 보인다.
 * 실패는 ok:false·no-store로 내리고, 전 원천 실패는 unavailable:true로 알린다.
 * (예전 503은 브라우저 콘솔에 매 세션 빨간 오류로 찍혀 200 + 본문 표시로 바꾼다.)
 */

function req(): Request {
  return new Request("https://example.test/api/cross-strait-signal", {
    headers: { "x-forwarded-for": "203.0.113.9" },
  });
}

function okJson(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/cross-strait-signal", () => {
  it("전 원천이 실패하면 200 · ok:false · unavailable:true · no-store로 내려 캐시하지 않는다", async () => {
    const fetchMock = vi.fn(async () => new Response("forbidden", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(req());
    const body = (await res.json()) as {
      ok: boolean;
      unavailable?: boolean;
      errors: string[];
      exercises: unknown[];
      incursions: unknown[];
      escalationIncidents: unknown[];
      shipObservations: unknown[];
    };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(false);
    expect(body.unavailable).toBe(true);
    expect(body.errors).toHaveLength(3);
    expect(body.exercises).toEqual([]);
    expect(body.incursions).toEqual([]);
    expect(body.escalationIncidents).toEqual([]);
    expect(body.shipObservations).toEqual([]);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(res.headers.get("Cache-Control")).not.toContain("s-maxage");
  });

  it("일부만 실패하면 ok:false · no-store(공유 캐시 금지)", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/articles")) return new Response("boom", { status: 500 });
      if (url.includes("/api/military/exercises")) return okJson({ rows: [] });
      return okJson({ rows: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(req());
    const body = (await res.json()) as { ok: boolean; errors?: string[] };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(false);
    expect((body as { unavailable?: boolean }).unavailable).toBeUndefined();
    expect(body.errors?.[0]).toContain("articles");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  it("셋 다 성공하면 ok:true와 s-maxage=300 캐시 헤더를 준다", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/articles")) return okJson({ articles: [] });
      return okJson({ rows: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(req());
    const body = (await res.json()) as { ok: boolean; errors?: string[] };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.errors).toBeUndefined();
    expect(res.headers.get("Cache-Control")).toBe(
      "public, s-maxage=300, stale-while-revalidate=900",
    );
  });
});
