import { describe, expect, it } from "vitest";
import { buildPressAxis, PRESS_LIST_LIMIT } from "@/lib/polymarket/evidence";
import { resolveMarketKeywords } from "@/lib/polymarket/keywords";
import type { EvidenceContext, EvidenceNewsItem } from "@/lib/polymarket/types";

/**
 * 보고서 창은 건수가 아니라 기사를 읽는다 — 보도 축이 실제로 걸린 기사를 여러 건 싣는지.
 * 전에는 `samples` 두 건뿐이라 보고서가 «협상 6건 · 격화 3건» 같은 숫자만 말할 수 있었다.
 */

const NOW = Date.parse("2026-12-15T03:00:00Z");
const kw = resolveMarketKeywords(["Iran full airspace closure by December 31?"]);

const market = {
  id: "1",
  question: "Iran full airspace closure by December 31?",
  keywordIds: kw.ids,
  subjectIds: kw.subjectIds,
  entityIds: kw.questionSubjectIds,
  actionIds: kw.actionIds,
  topic: kw.topic,
  theater: kw.theater,
  endDate: "2027-01-01T00:00:00Z",
  probability: 0.04,
  change24h: -0.01,
};

function news(hoursAgo: number, title: string, titleKo: string | null = null): EvidenceNewsItem {
  return {
    title,
    titleKo,
    summary: "",
    source: "Reuters",
    url: `https://example.com/${encodeURIComponent(title)}`,
    at: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
    theater: "middle-east",
  };
}

const ctx: EvidenceContext = {
  news: [
    news(1, "Iran closes airspace to all flights", "이란, 전 공역 폐쇄"),
    news(2, "Iran shuts airspace as missiles fly"),
    news(3, "Iran reopens airspace after drill"),
    news(10, "Iraq denies airspace closure report"),
    news(20, "Iran denies airspace closure"),
  ],
  docs: [],
  signals: [],
  firmsByTheater: {},
  whalePosts: [],
  newsFailed: false,
  docsFailed: false,
  signalsFailed: false,
  whalePostsFailed: false,
  newsAsOf: new Date(NOW - 3_600_000).toISOString(),
  docsAsOf: null,
};

describe("보도 축의 기사 목록", () => {
  it("걸린 기사를 제목·출처·시각과 함께 싣는다", () => {
    const press = buildPressAxis(market, ctx, NOW);
    expect(press.items?.length).toBeGreaterThan(1);
    const first = press.items?.[0];
    expect(first?.title).toBe("Iran closes airspace to all flights");
    expect(first?.titleKo).toBe("이란, 전 공역 폐쇄");
    expect(first?.source).toBe("Reuters");
    expect(first?.url).toContain("example.com");
    expect(Number.isFinite(Date.parse(first?.at ?? ""))).toBe(true);
  });

  it("최신순으로 싣고 상한을 넘지 않는다", () => {
    const press = buildPressAxis(market, ctx, NOW);
    const times = (press.items ?? []).map((item) => Date.parse(item.at));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(times.length).toBeLessThanOrEqual(PRESS_LIST_LIMIT);
  });

  it("걸린 기사가 없으면 빈 목록이다 — 지어내지 않는다", () => {
    const press = buildPressAxis(market, { ...ctx, news: [news(2, "Brazil wins the World Cup qualifier")] }, NOW);
    expect(press.items).toEqual([]);
    expect(press.total).toBe(0);
    expect(press.samples).toEqual([]);
  });

  it("목록은 두 건짜리 samples와 같은 기사로 시작한다", () => {
    const press = buildPressAxis(market, ctx, NOW);
    expect(press.samples[0]?.url).toBe(press.items?.[0]?.url);
  });
});
