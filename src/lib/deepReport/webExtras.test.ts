import { describe, expect, it } from "vitest";
import {
  photoCaption,
  photoUrlAllowed,
  pickTrendSeries,
  rssPhotosFor,
  signalBars,
  trendChartPoints,
  trendNote,
  trendTargetFor,
} from "@/lib/deepReport/webExtras";
import type { TrendPayload, TrendSeries } from "@/lib/conflictTrends";
import type { NewsStreamItem } from "@/lib/news/types";

function news(patch: Partial<NewsStreamItem> & { id: string; link: string }): NewsStreamItem {
  return {
    title: "Houthi missile hits shipping in the Red Sea",
    source: "reuters",
    publisher: "Reuters",
    pubDate: "2026-12-09T03:00:00Z",
    theater: "middle-east",
    trustTier: 1,
    ...patch,
  };
}

function series(patch: Partial<TrendSeries> = {}): TrendSeries {
  return {
    id: "front-ru",
    labelKo: "우크라이나·러시아",
    labelEn: "Ukraine / Russia",
    days: [
      { day: "2026-12-01", count: 40, total: 1000, sharePct: 4 },
      { day: "2026-12-02", count: 50, total: 1000, sharePct: 5 },
      { day: "2026-12-03", count: null, total: null, sharePct: null },
      { day: "2026-12-04", count: 60, total: 1000, sharePct: 6 },
    ],
    windowEnd: "2026-12-04",
    totalCount: 150,
    avgSharePct: 5,
    change7dPct: 12,
    peak: null,
    observedDays: 3,
    ...patch,
  };
}

describe("사진 — 막힌 호스트는 싣지 않는다", () => {
  it("CSIS·ISW·38North와 http(s)가 아닌 주소를 막는다", () => {
    expect(photoUrlAllowed("https://www.38north.org/img/a.jpg")).toBe(false);
    expect(photoUrlAllowed("https://amti.csis.org/a.jpg")).toBe(false);
    expect(photoUrlAllowed("https://understandingwar.org/a.jpg")).toBe(false);
    expect(photoUrlAllowed("https://www.reuters.com/a.jpg")).toBe(true);
    expect(photoUrlAllowed("data:image/png;base64,aaa")).toBe(false);
    expect(photoUrlAllowed("not a url")).toBe(false);
    expect(photoUrlAllowed("https://www.reuters.com/logo.svg")).toBe(false);
  });

  it("로고·기본 배너·워터마크 스톡 미리보기는 사진이 아니다", () => {
    for (const url of [
      "https://www.reuters.com/assets/logo.png",
      "https://cdn.example.org/og-default.jpg",
      "https://cdn.example.org/static/banner.svg",
      "https://media.gettyimages.com/id/123/photo/odesa.jpg?s=612x612",
      "https://image.shutterstock.com/image-photo/odesa-260nw-1234.jpg",
      "https://cdn.example.org/odesa.jpg?watermark=1",
      "https://cdn.example.org/preview-wm/odesa.jpg",
      "https://placehold.co/1200x630.png",
    ]) {
      expect(photoUrlAllowed(url), url).toBe(false);
    }
  });

  it("판정에 쓴 기사 주소로 RSS 사진을 찾고, 중복·빈 사진은 뺀다", () => {
    const pool = [
      news({ id: "a", link: "https://example.org/a", imageUrl: "https://cdn.example.org/a.jpg" }),
      news({ id: "b", link: "https://example.org/b", imageUrl: "https://cdn.example.org/a.jpg" }),
      news({ id: "c", link: "https://example.org/c", imageUrl: "" }),
      news({ id: "d", link: "https://example.org/d", imageUrl: "https://amti.csis.org/d.jpg" }),
      news({ id: "e", link: "https://example.org/e", imageUrl: "https://cdn.example.org/e.jpg" }),
    ];
    const photos = rssPhotosFor(
      ["https://example.org/a", "https://example.org/b", "https://example.org/c", "https://example.org/d", "https://example.org/e"],
      pool,
      3,
    );
    expect(photos.map((p) => p.url)).toEqual(["https://cdn.example.org/a.jpg", "https://cdn.example.org/e.jpg"]);
    expect(photos[0]!.org).toBe("Reuters");
    expect(photos[0]!.articleUrl).toBe("https://example.org/a");
    expect(photoCaption(photos[0]!)).toContain("2026-12-09");
  });

  it("사진이 없으면 빈 배열 — 빈 자리를 지어내지 않는다", () => {
    expect(rssPhotosFor(["https://example.org/x"], [], 3)).toEqual([]);
  });

  it("판정 기사 중 사안과 다른 기사의 사진은 뺀다", () => {
    const pool = [
      news({
        id: "a",
        link: "https://example.org/a",
        title: "Houthi missile hits container ship in the Red Sea",
        imageUrl: "https://cdn.example.org/a.jpg",
      }),
      news({
        id: "b",
        link: "https://example.org/b",
        title: "Odesa grain export terminal reopens after drone raid",
        imageUrl: "https://cdn.example.org/b.jpg",
      }),
      news({
        id: "c",
        link: "https://example.org/c",
        title: "Houthi missile hits container ship in the Red Sea",
        imageUrl: "https://cdn.example.org/logo.png",
      }),
    ];
    const photos = rssPhotosFor(
      ["https://example.org/a", "https://example.org/b", "https://example.org/c"],
      pool,
      3,
      { text: "Houthi missile hit container ship in the Red Sea off Hodeidah" },
    );
    expect(photos.map((p) => p.url)).toEqual(["https://cdn.example.org/a.jpg"]);
  });
});

describe("추세 — 사건과 이어진 시리즈만 고른다", () => {
  it("좌표가 전선 안이면 그 전선, 밖이면 전 세계", () => {
    expect(trendTargetFor(47.5, 35.0).seriesId).toBe("front-ru");
    expect(trendTargetFor(31.5, 34.8).seriesId).toBe("front-me");
    expect(trendTargetFor(0, -150).seriesId).toBe("world");
  });

  it("값이 있는 날이 3일 미만이면 그래프를 그리지 않는다", () => {
    const target = trendTargetFor(47.5, 35);
    const payload: TrendPayload = {
      scope: "fronts",
      days: 30,
      series: [series()],
      unavailable: [],
      fetchedAt: "2026-12-11T00:00:00Z",
      attribution: "GDELT",
    };
    expect(pickTrendSeries(payload, target)).not.toBeNull();
    const thin = { ...payload, series: [series({ observedDays: 2, days: [series().days[0]!, { ...series().days[1]!, sharePct: null }] })] };
    expect(pickTrendSeries(thin, target)).toBeNull();
    expect(pickTrendSeries(null, target)).toBeNull();
  });

  it("값이 없는 날은 0이 아니라 null로 남긴다", () => {
    const points = trendChartPoints(series());
    expect(points).toHaveLength(4);
    expect(points[2]).toBeNull();
    expect(points[0]!.value).toBe(4);
  });

  it("그래프 설명은 비중 기준임을 밝힌다", () => {
    expect(trendNote(series(), false)).toContain("비중");
    expect(trendNote(series(), true)).toContain("Share, not raw article count");
  });
});

describe("교차 확인 막대", () => {
  it("표의 행을 그대로 옮기고 없는 행은 만들지 않는다", () => {
    const bars = signalBars([
      { n: "01", claim: "여러 매체가 같은 사건을 말했는가", sourceType: "", status: "confirmed", summary: "s" },
      { n: "02", claim: "정부·기관 문서", sourceType: "", status: "no_data", summary: "s" },
    ]);
    expect(bars).toHaveLength(2);
    expect(bars[1]!.status).toBe("no_data");
  });
});
