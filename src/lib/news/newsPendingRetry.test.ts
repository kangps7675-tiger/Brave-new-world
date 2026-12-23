import { describe, expect, it } from "vitest";
import {
  NEWS_PENDING_LIVE_AFTER,
  fetchSettledNewsStream,
  shouldFetchNewsLive,
} from "@/lib/news/newsPendingRetry";

describe("shouldFetchNewsLive", () => {
  it("첫 「모으는 중」 뒤에는 평소처럼 다시 묻는다", () => {
    expect(shouldFetchNewsLive(0)).toBe(false);
    expect(shouldFetchNewsLive(1)).toBe(false);
  });

  it("두 번 연달아 「모으는 중」이면 live로 받는다", () => {
    expect(NEWS_PENDING_LIVE_AFTER).toBe(2);
    expect(shouldFetchNewsLive(2)).toBe(true);
    expect(shouldFetchNewsLive(5)).toBe(true);
  });
});

describe("fetchSettledNewsStream", () => {
  function fakeFetch(responses: Array<{ pending?: boolean; total?: number } | number>) {
    const urls: string[] = [];
    const impl = (async (url: string) => {
      urls.push(url);
      const next = responses.shift();
      if (typeof next === "number") return { ok: false, status: next, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => next };
    }) as unknown as typeof fetch;
    return { impl, urls };
  }

  it("바로 사본이 오면 한 번만 묻는다", async () => {
    const { impl, urls } = fakeFetch([{ total: 3 }]);
    const out = await fetchSettledNewsStream<{ total?: number; pending?: boolean }>("/api/news-stream?lang=ko", {
      fetchImpl: impl,
      retryMs: 1,
    });
    expect(out.total).toBe(3);
    expect(urls).toEqual(["/api/news-stream?lang=ko"]);
  });

  it("「모으는 중」이 두 번 이어지면 세 번째는 live로 받는다", async () => {
    const { impl, urls } = fakeFetch([{ pending: true }, { pending: true }, { total: 5 }]);
    const out = await fetchSettledNewsStream<{ total?: number; pending?: boolean }>("/api/news-stream?lang=en", {
      fetchImpl: impl,
      retryMs: 1,
    });
    expect(out.total).toBe(5);
    expect(urls).toEqual([
      "/api/news-stream?lang=en",
      "/api/news-stream?lang=en",
      "/api/news-stream?lang=en&live=1",
    ]);
  });

  it("한 번 「모으는 중」 뒤 사본이 오면 live까지 가지 않는다", async () => {
    const { impl, urls } = fakeFetch([{ pending: true }, { total: 1 }]);
    await fetchSettledNewsStream("/api/news-stream", { fetchImpl: impl, retryMs: 1 });
    expect(urls).toEqual(["/api/news-stream", "/api/news-stream"]);
  });

  it("실패 응답은 상태 코드를 담아 던진다", async () => {
    const { impl } = fakeFetch([502]);
    await expect(fetchSettledNewsStream("/api/news-stream", { fetchImpl: impl, retryMs: 1 })).rejects.toThrow("502");
  });

  it("기다리는 중에 취소되면 더 묻지 않는다", async () => {
    const { impl, urls } = fakeFetch([{ pending: true }, { total: 1 }]);
    const ctrl = new AbortController();
    const run = fetchSettledNewsStream("/api/news-stream", { fetchImpl: impl, retryMs: 1_000, signal: ctrl.signal });
    await Promise.resolve();
    await Promise.resolve();
    ctrl.abort();
    await expect(run).rejects.toBeTruthy();
    expect(urls).toHaveLength(1);
  });
});
