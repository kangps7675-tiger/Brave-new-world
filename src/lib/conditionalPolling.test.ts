import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJsonIfChanged } from "@/lib/conditionalPolling";

function jsonResponse(body: unknown, init: { status?: number; etag?: string } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (init.etag) headers.ETag = init.etag;
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers });
}

describe("fetchJsonIfChanged — 변경 없음이면 본문을 읽지 않는다", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("첫 응답은 파싱해서 data로 돌려주고 ETag를 남긴다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return jsonResponse({ events: [1] }, { etag: 'W/"v1"' });
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = await fetchJsonIfChanged<{ events: number[] }>("/api/liveuamap");
    expect(first).toEqual({ changed: true, data: { events: [1] }, etag: 'W/"v1"' });
    const url = String(fetchMock.mock.calls[0][0]);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(url).toBe("/api/liveuamap");
    expect(init.cache).toBe("no-store");
    expect((init.headers as Record<string, string>)["If-None-Match"]).toBeUndefined();
  });

  it("지난 ETag를 If-None-Match로 보내고 304면 changed:false — json을 부르지 않는다", async () => {
    const fetchMock = vi.fn(
      async (_url: string, init?: RequestInit) => {
        const headers = init?.headers as Record<string, string>;
        if (headers["If-None-Match"] === 'W/"v1"') {
          return new Response(null, { status: 304, headers: { ETag: 'W/"v1"' } });
        }
        return jsonResponse({ events: [1] }, { etag: 'W/"v1"' });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const second = await fetchJsonIfChanged<{ events: number[] }>("/api/liveuamap", { etag: 'W/"v1"' });
    expect(second).toEqual({ changed: false, etag: 'W/"v1"' });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)["If-None-Match"]).toBe('W/"v1"');
  });

  it("304 대신 같은 ETag의 200이 와도 본문을 파싱하지 않는다", async () => {
    let jsonCalls = 0;
    const res = new Response(
      JSON.stringify({ events: [1] }),
      { status: 200, headers: { ETag: 'W/"v1"', "Content-Type": "application/json" } },
    );
    const originalJson = res.json.bind(res);
    res.json = () => {
      jsonCalls += 1;
      return originalJson();
    };
    vi.stubGlobal("fetch", vi.fn(async () => res));

    const outcome = await fetchJsonIfChanged<{ events: number[] }>("/api/liveuamap", { etag: 'W/"v1"' });
    expect(outcome).toEqual({ changed: false, etag: 'W/"v1"' });
    expect(jsonCalls).toBe(0);
  });

  it("ETag가 바뀌면 새 본문을 파싱해 돌려준다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ events: [1, 2] }, { etag: 'W/"v2"' })));
    const outcome = await fetchJsonIfChanged<{ events: number[] }>("/api/liveuamap", { etag: 'W/"v1"' });
    expect(outcome).toEqual({ changed: true, data: { events: [1, 2] }, etag: 'W/"v2"' });
  });

  it("ETag가 없는 응답이면 매번 파싱한다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ n: 1 })));
    const outcome = await fetchJsonIfChanged<{ n: number }>("/api/x", { etag: 'W/"v1"' });
    expect(outcome).toEqual({ changed: true, data: { n: 1 }, etag: null });
  });

  it("오류 응답은 던진다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 502 })));
    await expect(fetchJsonIfChanged("/api/x")).rejects.toThrow("HTTP 502");
  });
});
