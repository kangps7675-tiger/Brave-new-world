import { beforeEach, describe, expect, it } from "vitest";
import {
  MAX_FEED_BODY_CHARS,
  __resetReportCoordFeedCacheForTests,
  buildReportCoordPayload,
  gatherReportCoordPayload,
  loadReportCoordPayload,
  loadResearchSources,
  parseReportFeedXml,
  sourcesFromNewsPayload,
  sourcesFromOfficialDocs,
  type FullFeedItem,
} from "./reportExplicitCoordsFeed";

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
  <item>
    <title>New quay at Sinpo</title>
    <link>https://www.csis.org/analysis/sinpo</link>
    <pubDate>Wed, 31 Dec 2026 09:00:00 +0000</pubDate>
    <description><![CDATA[<p>Short teaser without numbers.</p>]]></description>
    <content:encoded><![CDATA[<p>The new quay appears at 40°02&#8242;12&#8243;N 128°10&#8242;30&#8243;E in imagery reviewed this month.</p>]]></content:encoded>
  </item>
  <item>
    <title>Commentary without numbers</title>
    <link>https://www.csis.org/analysis/commentary</link>
    <pubDate>Wed, 31 Dec 2026 08:00:00 +0000</pubDate>
    <description><![CDATA[<p>Analysis of shipyard trends.</p>]]></description>
    <content:encoded><![CDATA[<p>No coordinate notation appears anywhere in this piece.</p>]]></content:encoded>
  </item>
  <item>
    <title>Bad item without link</title>
    <pubDate>Wed, 31 Dec 2026 08:00:00 +0000</pubDate>
    <description>missing link</description>
  </item>
</channel>
</rss>`;

describe("parseReportFeedXml — 피드가 준 본문까지 읽는다", () => {
  it("요약이 아니라 content:encoded 본문의 명시 좌표를 찾는다", () => {
    const items = parseReportFeedXml(RSS, { id: "csis", label: "CSIS" });
    expect(items).toHaveLength(2);
    expect(items[0]!.title).toBe("New quay at Sinpo");
    expect(items[0]!.text).toContain("40°02′12″N 128°10′30″E");
    expect(items[0]!.at).toBe("2026-12-31T09:00:00.000Z");
  });

  it("본문이 아주 길면 상한에서 자른다", () => {
    const long = "x".repeat(MAX_FEED_BODY_CHARS + 500);
    const xml = `<rss><channel><item><title>T</title><link>https://www.csis.org/a</link><pubDate>Wed, 31 Dec 2026 09:00:00 +0000</pubDate><description>d</description><content:encoded>${long}</content:encoded></item></channel></rss>`;
    const items = parseReportFeedXml(xml, { id: "x", label: "X" });
    expect(items[0]!.text.length).toBe(MAX_FEED_BODY_CHARS);
  });
});

describe("loadResearchSources", () => {
  it("피드 하나가 실패해도 나머지 글을 모은다", async () => {
    const seenFeeds: string[] = [];
    const loader = async (feed: { id: string }): Promise<FullFeedItem[]> => {
      seenFeeds.push(feed.id);
      if (feed.id === "csis") {
        return [
          {
            id: "csis-1",
            sourceId: "csis",
            source: "CSIS",
            title: "Sinpo",
            url: "https://www.csis.org/analysis/sinpo",
            at: "2026-12-31T09:00:00.000Z",
            text: "Quay at 40.02°N 128.18°E.",
          },
          {
            id: "csis-2",
            sourceId: "csis",
            source: "CSIS",
            title: "Commentary",
            url: "https://www.csis.org/analysis/commentary",
            at: "2026-12-31T09:00:00.000Z",
            text: "No coordinates here.",
          },
        ];
      }
      throw new Error("feed down");
    };
    const { sources, state } = await loadResearchSources(loader);
    expect(state).toBe("ok");
    expect(seenFeeds.length).toBeGreaterThan(10);
    expect(sources).toHaveLength(2);
    // 같은 주소가 두 피드에 겹쳐 와도 한 번만 남긴다
    expect(new Set(sources.map((s) => s.url)).size).toBe(sources.length);
  });

  it("모든 피드가 실패하면 unavailable이다", async () => {
    const { sources, state } = await loadResearchSources(async () => {
      throw new Error("down");
    });
    expect(state).toBe("unavailable");
    expect(sources).toEqual([]);
  });
});

describe("sourcesFromOfficialDocs", () => {
  it("공식 문서 제목·요약을 발행처 이름과 함께 글 목록으로 바꾼다", () => {
    const sources = sourcesFromOfficialDocs([
      {
        id: "d1",
        issuerId: "us",
        agency: "",
        title: "Navy announces new berth at 13.45°N 144.65°E",
        summary: "",
        url: "https://www.navy.mil/Press-Office/x",
        publishedAt: "2026-12-30T00:00:00.000Z",
      },
    ]);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ origin: "official", source: expect.stringContaining("Navy") });
    expect(sources[0]!.sourceKo).toBeTruthy();
    expect(sources[0]!.text).toBe("");
  });
});

describe("sourcesFromNewsPayload", () => {
  it("원문 제목·요약만 읽고 번역 요약(bodyKo)은 중복으로 넣지 않는다", () => {
    const sources = sourcesFromNewsPayload({
      hero: { id: "h1", title: "Hero", link: "https://news.example/1", source: "Wire", pubDate: "2026-12-31T10:00:00Z", summary: "At 36.07°N 120.32°E." },
      verified: [{ id: "v1", title: "V", link: "https://news.example/2", source: "Wire", pubDate: "2026-12-31T09:00:00Z", summary: "Text", bodyKo: "번역 36.07°N 120.32°E" }],
      stateMedia: [{ id: "v1", title: "dup", link: "https://news.example/2", source: "Wire", pubDate: "2026-12-31T09:00:00Z" }],
    });
    expect(sources).toHaveLength(2);
    expect(sources[0]!.text).toBe("At 36.07°N 120.32°E.");
    expect(sources[1]!.text).toBe("Text");
    expect(sourcesFromNewsPayload(null)).toEqual([]);
  });
});

describe("buildReportCoordPayload", () => {
  it("좌표가 있는 글만 핀이 되고, 좌표가 없는 글 수는 checked에 남는다", () => {
    const payload = buildReportCoordPayload(
      {
        research: [
          {
            id: "csis-1",
            title: "Sinpo",
            url: "https://www.csis.org/analysis/sinpo",
            at: "2026-12-31T09:00:00.000Z",
            source: "CSIS",
            origin: "research",
            text: "Quay at 40.02°N 128.18°E.",
          },
          {
            id: "csis-2",
            title: "Commentary",
            url: "https://www.csis.org/analysis/commentary",
            at: "2026-12-31T09:00:00.000Z",
            source: "CSIS",
            origin: "research",
            text: "No coordinates here.",
          },
        ],
        official: [],
        news: [],
        sources: { research: "ok", official: "unavailable", news: "unavailable" },
      },
      1767225600000,
    );
    expect(payload.state).toBe("ok");
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0]!.reports[0]).toMatchObject({ source: "CSIS", whitelist: { tier: "research" } });
    expect(payload.checked).toEqual({ research: 2, official: 0, news: 0 });
    expect(payload.sources).toEqual({ research: "ok", official: "unavailable", news: "unavailable" });
  });

  it("신규·건설 문맥이 확인된 좌표 핀을 응답 앞에 놓는다", () => {
    const payload = buildReportCoordPayload(
      {
        research: [
          {
            id: "g",
            title: "Shelling report",
            url: "https://www.csis.org/analysis/shelling",
            at: "2026-12-31T09:00:00.000Z",
            source: "CSIS",
            origin: "research",
            text: "Shelling was reported near 38.50°N 127.10°E on Monday.",
          },
          {
            id: "n",
            title: "China builds new submarine base",
            url: "https://www.csis.org/analysis/new-base",
            at: "2026-12-30T09:00:00.000Z",
            source: "CSIS",
            origin: "research",
            text: "Imagery shows construction at 40.02°N 128.18°E.",
          },
        ],
        official: [],
        news: [],
        sources: { research: "ok", official: "unavailable", news: "unavailable" },
      },
      1767225600000,
    );
    expect(payload.items).toHaveLength(2);
    expect(payload.items[0]!.contextKind).toBe("new-facility");
    expect(payload.items[0]!.contextKeywords.length).toBeGreaterThan(0);
    expect(payload.items[1]!.contextKind).toBe("general-coord");
    expect(payload.items[1]!.contextKeywords).toEqual([]);
  });

  it("원천을 하나도 못 읽으면 unavailable이고 핀은 비어 있다", () => {
    const payload = buildReportCoordPayload({
      research: [],
      official: [],
      news: [],
      sources: { research: "unavailable", official: "unavailable", news: "unavailable" },
    });
    expect(payload.state).toBe("unavailable");
    expect(payload.items).toEqual([]);
  });
});

describe("gatherReportCoordPayload / loadReportCoordPayload", () => {
  beforeEach(() => __resetReportCoordFeedCacheForTests());

  const researchSource = {
    id: "r1",
    title: "Sinpo",
    url: "https://www.38north.org/2027/01/sinpo/",
    at: "2026-12-31T09:00:00.000Z",
    source: "38 North (Stimson Center)",
    origin: "research" as const,
    text: "Quay at 40.02°N 128.18°E.",
  };

  it("한 원천이 던져도 나머지 원천으로 응답을 만든다", async () => {
    const payload = await gatherReportCoordPayload({
      research: async () => ({ sources: [researchSource], state: "ok" }),
      official: async () => {
        throw new Error("d1 down");
      },
      news: async () => ({ sources: [], state: "unavailable" }),
      now: () => 1767225600000,
    });
    expect(payload.state).toBe("ok");
    expect(payload.items).toHaveLength(1);
    expect(payload.sources).toEqual({ research: "ok", official: "unavailable", news: "unavailable" });
  });

  it("ok 응답은 기억하고, unavailable은 기억하지 않는다", async () => {
    let calls = 0;
    const loaders = {
      research: async () => {
        calls += 1;
        return { sources: [researchSource], state: "ok" as const };
      },
      official: async () => ({ sources: [], state: "unavailable" as const }),
      news: async () => ({ sources: [], state: "unavailable" as const }),
    };
    const now = 1767225600000;
    const first = await loadReportCoordPayload(loaders, now);
    const second = await loadReportCoordPayload(loaders, now + 60_000);
    expect(first.items).toHaveLength(1);
    expect(second.items).toHaveLength(1);
    expect(calls).toBe(1);

    __resetReportCoordFeedCacheForTests();
    let failCalls = 0;
    const failing = {
      research: async () => {
        failCalls += 1;
        return { sources: [], state: "unavailable" as const };
      },
      official: async () => ({ sources: [], state: "unavailable" as const }),
      news: async () => ({ sources: [], state: "unavailable" as const }),
    };
    expect((await loadReportCoordPayload(failing, now)).state).toBe("unavailable");
    expect((await loadReportCoordPayload(failing, now + 1)).state).toBe("unavailable");
    expect(failCalls).toBe(2);
  });
});
