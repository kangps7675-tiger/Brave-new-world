import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { ThinkTankBriefStrip } from "@/components/globe/ThinkTankBriefStrip";
import type { NewsStreamItem } from "@/lib/news/types";

const now = new Date().toISOString();

function news(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "n1",
    title: "North Korea's Conventional Weapons Modernization: Implications for Its Posture",
    titleKo: "북한 재래식 무기 현대화: 핵 태세에 주는 의미",
    link: "https://www.38north.org/2026/12/nk-posture/",
    source: "38 North",
    publisher: "38 North",
    pubDate: now,
    theater: "korea",
    trustTier: 2,
    ...over,
  };
}

const hearing = news({
  id: "h1",
  title: "Open Hearing: How China-linked Transnational Criminal Organizations Threaten the American People",
  titleKo: "공개 청문: 중국 연계 초국가 범죄조직이 미국인을 위협하는 방식",
  link: "https://news.google.com/rss/articles/CBMiabc",
  source: "Senate Intelligence",
  publisher: "Senate Select Committee on Intelligence | (.gov)",
  theater: "global",
});

describe("싱크탱크·정보 브리핑 줄", () => {
  it("국문 화면은 기관 이름과 성격을 국문으로 적는다", () => {
    const html = renderToString(createElement(ThinkTankBriefStrip, { items: [news(), hearing], en: false }));
    expect(html).toContain("data-intel-brief-strip");
    expect(html).toContain("싱크탱크·정보 브리핑");
    expect(html).toContain("38노스");
    expect(html).toContain("미 상원 정보위");
    expect(html).toContain("의회 청문");
    expect(html).toContain("싱크탱크");
    expect(html).toContain("새 탭에서 열기");
  });

  it("영문 화면에는 한국어가 섞이지 않는다", () => {
    const html = renderToString(createElement(ThinkTankBriefStrip, { items: [news(), hearing], en: true }));
    expect(html).toContain("Think tank &amp; intel briefs");
    expect(html).toContain("38 North");
    expect(html).toContain("Senate Intelligence");
    expect(html).toContain("Congressional hearing");
    expect(html).toContain("opens in a new tab");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("확인된 안보 브리핑이 없으면 아무것도 그리지 않는다", () => {
    expect(renderToString(createElement(ThinkTankBriefStrip, { items: [], en: false }))).toBe("");
    expect(
      renderToString(
        createElement(ThinkTankBriefStrip, {
          items: [
            news({
              link: "https://www.brookings.edu/articles/global-economic-debates",
              title: "The 11 global economic debates",
              titleKo: "세계 경제의 11가지 논쟁",
            }),
          ],
          en: false,
        }),
      ),
    ).toBe("");
  });

  it("원문은 새 탭으로 열고, 기관을 붙인다", () => {
    const html = renderToString(createElement(ThinkTankBriefStrip, { items: [news()], en: false }));
    expect(html).toContain('href="https://www.38north.org/2026/12/nk-posture/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("data-intel-brief-row=\"38-north\"");
  });
});
