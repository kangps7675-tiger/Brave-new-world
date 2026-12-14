import { afterEach, describe, expect, it, vi } from "vitest";
import { UpstreamCooldownError, UpstreamHttpError, fetchText } from "./http";
import { resetUpstreamCooldowns } from "@/lib/upstreamCooldown";

/**
 * 403·429로 막힌 사이트는 잠시 다시 부르지 않는다 — 그동안은 "쉬는 중"으로 알린다.
 * 5xx·연결 실패는 다음 요청이 다시 시도한다(쿨다운을 걸지 않는다).
 */
describe("연구기관 피드 가져오기", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetUpstreamCooldowns();
  });

  it("403이면 쿨다운을 걸고, 다음 호출은 상류를 부르지 않는다", async () => {
    const fetchMock = vi.fn(async () => new Response("blocked", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchText("https://en.asaninst.org/")).rejects.toBeInstanceOf(UpstreamHttpError);
    await expect(fetchText("https://en.asaninst.org/contents/x/")).rejects.toBeInstanceOf(UpstreamCooldownError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("429도 쿨다운에 들어간다", async () => {
    const fetchMock = vi.fn(async () => new Response("slow down", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchText("https://example.org/feed")).rejects.toBeInstanceOf(UpstreamHttpError);
    await expect(fetchText("https://example.org/feed")).rejects.toBeInstanceOf(UpstreamCooldownError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("500은 쿨다운을 걸지 않는다 — 다음 요청이 다시 시도한다", async () => {
    const fetchMock = vi.fn(async () => new Response("boom", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchText("https://example.org/feed")).rejects.toBeInstanceOf(UpstreamHttpError);
    await expect(fetchText("https://example.org/feed")).rejects.toBeInstanceOf(UpstreamHttpError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("성공하면 기억을 지워 다음에도 부른다", async () => {
    const fetchMock = vi.fn(async () => new Response("<rss/>", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchText("https://example.org/feed")).resolves.toBe("<rss/>");
    await expect(fetchText("https://example.org/feed")).resolves.toBe("<rss/>");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
