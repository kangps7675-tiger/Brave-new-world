import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OFFICIAL_LIVE_AUTO_CHANNELS,
  TRADER_LIVE_BATCH_OFFICIAL,
} from "@/lib/traderLiveTv";

/**
 * GET /api/trader-live — 공식 YouTube 채널이 지금 라이브인지, 임베드 가능한지.
 * 라이브 페이지만 읽고, 오프라인이거나 확인에 실패하면 videoId 없이 정직하게 돌려준다.
 */

const BLOOMBERG_ID = "UCIALMKvObZNtJ6AmdCLP7Lg";

function livePageHtml(videoId = "QB5BNdBFujE"): string {
  const id = `"videoId":"${videoId}"`;
  return [
    `"channelId":"${BLOOMBERG_ID}"`,
    `"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"Bloomberg Business News Live"}]},"viewCount":{"videoViewCountRenderer":{"viewCount":{"runs":[{"text":"395"},{"text":" watching now"}]},"isLive":true}}}`,
    Array.from({ length: 10 }).join(id + ","),
    id,
  ].join("");
}

function offlinePageHtml(): string {
  const vid = `"videoId":"lSjVBA8tn2U"`;
  return [
    `"channelId":"${BLOOMBERG_ID}"`,
    `"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"Christmas Saturday Special"}]}}`,
    Array.from({ length: 5 }).join(vid + ","),
    vid,
  ].join("");
}

function htmlResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { "content-type": "text/html" } });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function request(channel: string): Request {
  return new Request(`https://www.crosscheckglobe.com/api/trader-live?channel=${encodeURIComponent(channel)}`);
}

describe("GET /api/trader-live", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("지금 라이브이고 oEmbed가 공식 채널 이름과 임베드를 확인하면 live · videoId를 돌려준다", async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("/oembed")) {
        return jsonResponse({
          title: "Bloomberg Business News Live",
          author_name: "Bloomberg Television",
          type: "video",
          html: '<iframe src="https://www.youtube.com/embed/QB5BNdBFujE?feature=oembed"></iframe>',
        });
      }
      return htmlResponse(livePageHtml());
    });
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const res = await GET(request("bloomberg"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      channel: string;
      state: string;
      videoId: string | null;
      title: string | null;
      author: string | null;
      watchUrl: string | null;
      sourceUrl: string;
    };
    expect(body.ok).toBe(true);
    expect(body.channel).toBe("bloomberg");
    expect(body.state).toBe("live");
    expect(body.videoId).toBe("QB5BNdBFujE");
    expect(body.author).toBe("Bloomberg Television");
    expect(body.watchUrl).toBe("https://www.youtube.com/watch?v=QB5BNdBFujE");
    expect(body.sourceUrl).toContain(BLOOMBERG_ID);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // 2026-12-27 — 중앙은행 공식 라이브 5채널 5분 폴링을 CDN 캐시(300초)로 묶는다(요청 폭탄 방지)
    expect(res.headers.get("cache-control")).toContain("public");
    expect(res.headers.get("cache-control")).toContain("s-maxage=300");
    expect(res.headers.get("cache-control")).not.toContain("no-store");
  });

  it("중앙은행 공식 라이브 채널(fed-live)도 허용 목록에 있다 — 모르는 채널은 400", async () => {
    const FED_ID = "UCAzhpt9DmG6PnHXjmJTvRGQ";
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("/oembed")) {
        return jsonResponse({
          title: "Federal Reserve Live",
          author_name: "Federal Reserve",
          type: "video",
          html: '<iframe src="https://www.youtube.com/embed/ABCDEFGHIJK?feature=oembed"></iframe>',
        });
      }
      const vid = '"videoId":"ABCDEFGHIJK"';
      return htmlResponse(
        [
          `"channelId":"${FED_ID}"`,
          '"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"FOMC press conference"}]},"viewCount":{"videoViewCountRenderer":{"viewCount":{"runs":[{"text":"120"},{"text":" watching now"}]},"isLive":true}}}',
          Array.from({ length: 10 }).join(vid + ","),
          vid,
        ].join(""),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(request("fed-live"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { state: string; videoId: string | null };
    expect(body.state).toBe("live");
    expect(body.videoId).toBe("ABCDEFGHIJK");
    const bad = await GET(request("not-a-channel"));
    expect(bad.status).toBe(400);
  });

  it("오프라인이면 offline · videoId null이고 oEmbed는 부르지 않는다", async () => {
    const fetchMock = vi.fn(async () => htmlResponse(offlinePageHtml()));
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(request("bloomberg"));
    const body = (await res.json()) as { state: string; videoId: string | null; ok: boolean };
    expect(body.ok).toBe(true);
    expect(body.state).toBe("offline");
    expect(body.videoId).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("페이지 요청이 실패하거나 oEmbed 채널이 다르면 unknown — iframe을 붙이지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => htmlResponse("blocked", 503)));
    let mod = await import("./route");
    let res = await mod.GET(request("bloomberg"));
    let body = (await res.json()) as { state: string; videoId: string | null };
    expect(body.state).toBe("unknown");
    expect(body.videoId).toBeNull();

    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const url = String(input);
        if (url.includes("/oembed")) {
          return jsonResponse({
            title: "Other stream",
            author_name: "Some Other Channel",
            type: "video",
            html: '<iframe src="https://www.youtube.com/embed/QB5BNdBFujE?feature=oembed"></iframe>',
          });
        }
        return htmlResponse(livePageHtml());
      }),
    );
    mod = await import("./route");
    res = await mod.GET(request("bloomberg"));
    body = (await res.json()) as { state: string; videoId: string | null };
    expect(body.state).toBe("unknown");
    expect(body.videoId).toBeNull();
  });

  it("같은 채널은 캐시로 답해 YouTube를 다시 부르지 않는다", async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input).includes("/oembed")) {
        return jsonResponse({
          title: "Bloomberg Business News Live",
          author_name: "Bloomberg Television",
          type: "video",
          html: '<iframe src="https://www.youtube.com/embed/QB5BNdBFujE?feature=oembed"></iframe>',
        });
      }
      return htmlResponse(livePageHtml());
    });
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    await (await GET(request("bloomberg"))).json();
    const second = await GET(request("bloomberg"));
    expect(((await second.json()) as { state: string }).state).toBe("live");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("허용 목록 밖 채널은 400으로 거절한다 — 임의 URL 프록시 방지", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(request("https://evil.example/live"));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("unknown_channel");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("GET /api/trader-live?batch=official-live — 공식 라이브 21곳 묶음 확인", () => {
  const KTV_ID = "UCIMOytYIzaUpoAM2bpT4JZQ";
  const WH_ID = "UCYxRlFDqcWM4y7FfpiAN3KQ";

  /** 요청 URL의 채널 ID를 읽어, 지정한 채널만 LIVE 페이지로 답한다 */
  function liveMockFetch(liveChannelIds: string[]) {
    return vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("/oembed")) {
        const videoId = new URL(url).searchParams.get("url")?.split("v=")[1] ?? "";
        const author = videoId === "KTVVIDEO001" ? "KTV 국민방송" : "The White House";
        return jsonResponse({
          title: "공식 생중계",
          author_name: author,
          type: "video",
          html: `<iframe src="https://www.youtube.com/embed/${videoId}?feature=oembed"></iframe>`,
        });
      }
      const channelId = /\/channel\/([A-Za-z0-9_-]+)\/live/.exec(url)?.[1] ?? "";
      if (liveChannelIds.includes(channelId)) {
        const videoId = channelId === KTV_ID ? "KTVVIDEO001" : "WHVIDEO0001";
        const vid = `"videoId":"${videoId}"`;
        return htmlResponse(
          [
            `"channelId":"${channelId}"`,
            '"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"공식 생중계"}]},"viewCount":{"videoViewCountRenderer":{"viewCount":{"runs":[{"text":"12"},{"text":" watching now"}]},"isLive":true}}}',
            Array.from({ length: 10 }).join(vid + ","),
            vid,
          ].join(""),
        );
      }
      // 오프라인 — 채널 ID만 있고 라이브 표식은 없다
      return htmlResponse(`"channelId":"${channelId}"` + '"videoId":"OFFLINE0001",'.repeat(5));
    });
  }

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("공식 채널 21곳을 한 번에 확인해 LIVE인 채널만 live로 돌려주고 CDN 300초 캐시 헤더를 준다", async () => {
    const fetchMock = liveMockFetch([KTV_ID, WH_ID]);
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(
      new Request(`https://www.crosscheckglobe.com/api/trader-live?batch=${TRADER_LIVE_BATCH_OFFICIAL}`),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("public");
    expect(res.headers.get("cache-control")).toContain("s-maxage=300");
    expect(res.headers.get("cache-control")).toContain("stale-while-revalidate=120");
    const body = (await res.json()) as {
      ok: boolean;
      batch: string;
      results: Array<{ channel: string; state: string; videoId: string | null; author: string | null }>;
    };
    expect(body.ok).toBe(true);
    expect(body.batch).toBe("official-live");
    expect(body.results).toHaveLength(21);
    expect(body.results.map((r) => r.channel)).toEqual(OFFICIAL_LIVE_AUTO_CHANNELS.map((c) => c.id));
    const live = body.results.filter((r) => r.state === "live");
    expect(live.map((r) => [r.channel, r.videoId, r.author])).toEqual([
      ["kr-ktv", "KTVVIDEO001", "KTV 국민방송"],
      ["us-whitehouse", "WHVIDEO0001", "The White House"],
    ]);
    // 오프라인 19곳은 oEmbed를 부르지 않는다 — 페이지 21번 + 라이브 2곳의 oEmbed 2번
    expect(fetchMock).toHaveBeenCalledTimes(23);
    // 24/7 상시 라이브(CGTN·UN)와 검증 보류 채널은 확인 대상에 없다
    const ids = body.results.map((r) => r.channel);
    expect(ids).not.toContain("cn-cgtn");
    expect(ids).not.toContain("un");
    expect(ids).not.toContain("ru-mod");
    expect(ids).toContain("nato");
    expect(ids).toContain("jp-kantei");
    expect(ids).toContain("eu-council");
  });

  it("동시 요청은 6곳을 넘지 않고, 두 번째 배치는 캐시로 답해 YouTube를 다시 부르지 않는다", async () => {
    let inFlight = 0;
    let peak = 0;
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      const channelId = /\/channel\/([A-Za-z0-9_-]+)\/live/.exec(url)?.[1] ?? "";
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 4));
      inFlight -= 1;
      return htmlResponse(`"channelId":"${channelId}"` + '"videoId":"OFFLINE0001",'.repeat(3));
    });
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const url = `https://www.crosscheckglobe.com/api/trader-live?batch=${TRADER_LIVE_BATCH_OFFICIAL}`;

    const first = await GET(new Request(url));
    const firstBody = (await first.json()) as { results: Array<{ state: string }> };
    expect(firstBody.results).toHaveLength(21);
    expect(firstBody.results.every((r) => r.state === "offline")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(21);
    expect(peak).toBeLessThanOrEqual(6);
    expect(peak).toBeGreaterThan(1);

    // 20초 캐시 안의 두 번째 배치 — 페이지를 다시 부르지 않는다
    const second = await GET(new Request(url));
    const secondBody = (await second.json()) as { results: Array<{ state: string }> };
    expect(secondBody.results).toHaveLength(21);
    expect(fetchMock).toHaveBeenCalledTimes(21);
  });

  it("모르는 배치 값은 400 — YouTube를 부르지 않는다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(new Request("https://www.crosscheckglobe.com/api/trader-live?batch=everything"));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("unknown_batch");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("정부기관 채널도 단건 조회가 허용되고, oEmbed 이름은 youtubeTitle로 대조한다", async () => {
    const fetchMock = liveMockFetch([KTV_ID]);
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("./route");
    const res = await GET(request("kr-ktv"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { channel: string; state: string; videoId: string | null };
    expect(body.channel).toBe("kr-ktv");
    expect(body.state).toBe("live");
    expect(body.videoId).toBe("KTVVIDEO001");
    // oEmbed author_name이 youtubeTitle과 다르면(다른 채널 이름) 붙이지 않는다
    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const url = String(input);
        if (url.includes("/oembed")) {
          return jsonResponse({
            title: "공식 생중계",
            author_name: "Some Other Channel",
            type: "video",
            html: '<iframe src="https://www.youtube.com/embed/KTVVIDEO001?feature=oembed"></iframe>',
          });
        }
        const channelId = /\/channel\/([A-Za-z0-9_-]+)\/live/.exec(url)?.[1] ?? "";
        const vid = '"videoId":"KTVVIDEO001"';
        return htmlResponse(
          [
            `"channelId":"${channelId}"`,
            '"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"공식 생중계"}]},"viewCount":{"videoViewCountRenderer":{"viewCount":{"runs":[{"text":"12"},{"text":" watching now"}]},"isLive":true}}}',
            Array.from({ length: 10 }).join(vid + ","),
            vid,
          ].join(""),
        );
      }),
    );
    const mod = await import("./route");
    const mismatch = await mod.GET(request("kr-ktv"));
    expect(((await mismatch.json()) as { state: string }).state).toBe("unknown");
  });
});
