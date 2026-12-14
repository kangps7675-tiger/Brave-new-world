import { afterEach, describe, expect, it, vi } from "vitest";
import { NAVAL_NEWS_FEEDS, collectNavalNews } from "@/lib/maritime/navalNewsFeeds";
import { resetUpstreamCooldowns } from "@/lib/upstreamCooldown";

/**
 * 해상 보도 수집은 Vercel 함수 시간(60초) 안에서 끝나야 한다.
 * 시간 예산을 넘기면 남은 피드는 "못 받음"으로 세고 지금까지 받은 것으로 답한다.
 */
describe("해상 보도 수집 시간 예산", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetUpstreamCooldowns();
  });

  it("예산이 0이면 상류를 부르지 않고 전부 못 받음으로 센다", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await collectNavalNews({ deadlineMs: 0 });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.feedsOk).toBe(0);
    expect(result.feedsFailed).toBe(NAVAL_NEWS_FEEDS.length);
    expect(result.candidates).toEqual([]);
  });

  it("피드가 전부 실패해도 던지지 않고 실패 수만 센다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));

    const result = await collectNavalNews({ timeoutMs: 200 });

    expect(result.feedsFailed).toBe(NAVAL_NEWS_FEEDS.length);
    expect(result.feedsOk).toBe(0);
  });

  it("403으로 막힌 호스트는 다음 수집에서 부르지 않는다", async () => {
    const fetchMock = vi.fn(async () => new Response("blocked", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);

    await collectNavalNews({ timeoutMs: 200 });
    const afterFirst = fetchMock.mock.calls.length;
    await collectNavalNews({ timeoutMs: 200 });

    // 같은 호스트(예: Google News 한 곳)는 두 번째에 다시 부르지 않는다
    expect(fetchMock.mock.calls.length).toBeLessThan(afterFirst * 2);
  });
});
