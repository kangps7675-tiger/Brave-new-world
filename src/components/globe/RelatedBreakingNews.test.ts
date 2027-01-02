import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RelatedBreakingNews } from "@/components/globe/RelatedBreakingNews";
import type { NewsStreamItem } from "@/lib/news/types";

const AT = Date.parse("2027-01-02T09:00:00Z");

const pool: NewsStreamItem[] = [
  {
    id: "rel-1",
    title: "Al Udeid air base struck by missile barrage",
    titleKo: "알우데이드 공군기지 미사일 피격",
    link: "https://example.com/rel-1",
    source: "Reuters",
    pubDate: new Date(AT + 30 * 60_000).toUTCString(),
    theater: "middle-east",
    trustTier: 1,
  },
  {
    id: "unrelated",
    title: "Central bank holds rates steady",
    link: "https://example.com/unrelated",
    source: "Wire",
    pubDate: new Date(AT + 10 * 60_000).toUTCString(),
    theater: "global",
    trustTier: 2,
  },
];

describe("RelatedBreakingNews — 모달 안 관련 속보 카드", () => {
  it("겹치는 기사만 카드로 띄우고 새 탭 원문 링크를 단다", () => {
    const html = renderToStaticMarkup(
      createElement(RelatedBreakingNews, {
        anchor: { id: "a", title: "Missile attack on Al Udeid air base", at: AT },
        pool,
        en: false,
      }),
    );
    expect(html).toContain('data-related-breaking-news="1"');
    expect(html).toContain('data-related-news-item="rel-1"');
    expect(html).toContain("알우데이드 공군기지 미사일 피격");
    expect(html).toContain('href="https://example.com/rel-1"');
    expect(html).toContain("같은 낱말");
    expect(html).not.toContain("Central bank holds rates steady");
    expect(html).not.toContain("관련 속보 없음");
  });

  it("맞는 기사가 없으면 «관련 속보 없음»을 솔직하게 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(RelatedBreakingNews, {
        anchor: { title: "Totally different harbor closure", at: AT },
        pool,
        en: false,
      }),
    );
    expect(html).toContain('data-related-breaking-news="0"');
    expect(html).toContain("data-related-breaking-empty");
    expect(html).toContain("관련 속보 없음");
    expect(html).not.toContain("data-related-news-item");
  });

  it("영어 화면은 영어 빈 상태와 원문 제목을 쓴다", () => {
    const empty = renderToStaticMarkup(
      createElement(RelatedBreakingNews, {
        anchor: { title: "Totally different harbor closure", at: AT },
        pool,
        en: true,
      }),
    );
    expect(empty).toContain("No related breaking news");
    const hit = renderToStaticMarkup(
      createElement(RelatedBreakingNews, {
        anchor: { id: "a", title: "Missile attack on Al Udeid air base", at: AT },
        pool,
        en: true,
        tone: "dark",
        compact: true,
      }),
    );
    expect(hit).toContain("Al Udeid air base struck by missile barrage");
    expect(hit).toContain("shared:");
    expect(hit).toContain('data-related-breaking-tone="dark"');
  });

  it("http(s)가 아닌 주소는 링크로 만들지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(RelatedBreakingNews, {
        anchor: { title: "Al Udeid air base struck", at: AT },
        pool: [
          {
            ...pool[0]!,
            id: "bad-url",
            link: "javascript:alert(1)",
          },
        ],
        en: false,
      }),
    );
    expect(html).toContain('data-related-news-item="bad-url"');
    expect(html).not.toContain("javascript:alert");
    expect(html).toContain("data-related-news-title");
  });
});
