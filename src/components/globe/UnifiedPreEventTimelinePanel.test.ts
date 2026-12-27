import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UnifiedPreEventTimelinePanel } from "./UnifiedPreEventTimelinePanel";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 「조기 징후」 패널 SSR — D-Day 통합 타임라인 카드 · 시장 공포 축 · 국영통신사 동시 논조 변화.
 *  - 서버 렌더에서는 시세 조회(effect)가 돌지 않으므로 시장 공포 축은 「판정 보류」·확인 중으로 선다.
 *  - 국영 피드가 비면 「자료 없음」으로 정직하게 적는다.
 *  - 받아 둔 속보로 타임라인 이벤트가 바로 선다.
 */

const HOUR = 3_600_000;

function newsItem(id: string, hoursAgo: number, extra: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id,
    title: "Strait closure reported",
    link: `https://example.com/${id}`,
    source: "Reuters",
    pubDate: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
    theater: "middle-east",
    trustTier: 2,
    ...extra,
  };
}

function render(over: Partial<Parameters<typeof UnifiedPreEventTimelinePanel>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(UnifiedPreEventTimelinePanel, {
      lang: "ko" as const,
      newsPool: [],
      stateMediaFeed: [],
      ...over,
    }),
  );
}

describe("UnifiedPreEventTimelinePanel — SSR", () => {
  it("세 섹션(통합 타임라인 · 시장 공포 축 · 국영통신사 논조)이 선다", () => {
    const html = render();
    expect(html).toContain("data-unified-pre-event-panel");
    expect(html).toContain("data-unified-timeline");
    expect(html).toContain("data-market-fear-axis");
    expect(html).toContain("data-state-media-tone-sync");
    expect(html).toContain("D-DAY 역순 통합 징후 타임라인");
    expect(html).toContain("시장 공포 축");
    expect(html).toContain("국영통신사 동시 논조 변화");
  });

  it("자료가 없으면 지어내지 않고 빈 상태로 적는다", () => {
    const html = render();
    expect(html).toContain('data-unified-timeline-state="empty"');
    expect(html).toContain("data-market-fear-state=\"unavailable\"");
    expect(html).toContain("시세를 불러오는 중…");
    expect(html).toContain('data-state-media-sync-status="insufficient_data"');
    expect(html).toContain("국영 창구 성명 자료가 없다");
  });

  it("받아 둔 속보는 타임라인 관측 이벤트로 들어간다", () => {
    const html = render({
      newsPool: [newsItem("a", 2), newsItem("b", 30, { titleKo: "호르무즈 봉쇄 보도" })],
    });
    expect(html).toContain('data-unified-timeline-state="live"');
    expect(html).toContain('data-timeline-event');
    expect(html).toContain("Strait closure reported");
    expect(html).toContain("호르무즈 봉쇄 보도");
    expect(html).toContain("속보");
  });

  it("영어 모드에서는 한글 문구가 나오지 않는다", () => {
    const html = render({
      lang: "en",
      newsPool: [newsItem("a", 2)],
      stateMediaFeed: [newsItem("sm", 1, { source: "TASS", publisher: "TASS", title: "Statement" })],
    });
    expect(html).toContain("D-DAY UNIFIED PRE-EVENT TIMELINE");
    expect(html).toContain("MARKET FEAR AXIS");
    expect(html).toContain("STATE MEDIA SYNCHRONIZED TONE SHIFT");
    const visible = html.replace(/<[^>]*>/g, " ");
    expect(visible).not.toMatch(/[가-힣]/);
  });
});
