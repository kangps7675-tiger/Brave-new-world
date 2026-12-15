import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { ThinkTankBriefStrip } from "@/components/globe/ThinkTankBriefStrip";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";

const now = new Date().toISOString();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

function news(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "n1",
    title: "North Korea's Conventional Weapons Modernization: Implications for Its Nuclear Posture",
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

const related = news({
  id: "r1",
  title: "North Korea fires ballistic missile toward East Sea",
  titleKo: "북한, 동해로 탄도미사일 발사",
  link: "https://www.reuters.com/world/asia/nk-missile",
  source: "Reuters",
  publisher: "Reuters",
  pubDate: hoursAgo(3),
  trustTier: 1,
});

const unrelated = news({
  id: "r2",
  title: "Oil prices slip as demand worries persist",
  titleKo: "유가, 수요 우려로 하락",
  link: "https://www.reuters.com/markets/oil",
  source: "Reuters",
  publisher: "Reuters",
  pubDate: hoursAgo(2),
  trustTier: 1,
});

const signal: StackItem = {
  id: "sig-1",
  source: "liveua",
  at: Date.now() - 5 * 3_600_000,
  title: "North Korea missile launch detected near Wonsan",
  place: "Wonsan",
  lat: 39.1,
  lng: 127.4,
  sea: null,
};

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

describe("브리핑에 붙는 근거", () => {
  it("연관 보도·현장 신호를 세어 딱지에 적는다", () => {
    const html = renderToString(
      createElement(ThinkTankBriefStrip, {
        items: [news(), related, unrelated],
        signals: [signal],
        en: false,
      }),
    );
    expect(html).toContain("data-intel-brief-evidence");
    expect(html).toContain("연관 보도 1건");
    expect(html).toContain("현장 신호 1건");
    // 근거 제목과 출처가 눌러서 열 수 있게 들어간다
    expect(html).toContain("북한, 동해로 탄도미사일 발사");
    expect(html).toContain("https://www.reuters.com/world/asia/nk-missile");
    expect(html).toContain("Wonsan");
  });

  it("상관없는 기사는 근거로 세지 않는다", () => {
    const html = renderToString(
      createElement(ThinkTankBriefStrip, { items: [news(), unrelated], en: false }),
    );
    expect(html).not.toContain("유가, 수요 우려로 하락");
  });

  it("근거가 없으면 0건이라고 적는다", () => {
    const html = renderToString(
      createElement(ThinkTankBriefStrip, { items: [news(), unrelated], en: false }),
    );
    expect(html).toContain("연관 근거 0건");
    expect(html).toContain('data-intel-brief-evidence="0"');
  });

  it("영문 근거 문구에도 한국어가 없다", () => {
    const html = renderToString(
      createElement(ThinkTankBriefStrip, {
        items: [news(), related, unrelated],
        signals: [signal],
        en: true,
      }),
    );
    expect(html).toContain("1 related reports");
    expect(html).toContain("1 field signals");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
