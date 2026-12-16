import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MacroBriefingParchment } from "@/components/globe/polymarket/MacroBriefingParchment";
import { upcomingAnnouncements } from "@/lib/announcementCalendar";
import type { MacroCountdownRow, MacroMarketEvent } from "@/lib/polymarket/macroMarkets";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 매크로 양피지 리포트 — 일정·확률·관련 소식을 받은 값 그대로 싣는다.
 * 맞는 시장이나 기사가 없으면 «없음»·«0건»이라고 적고, 숫자를 지어내지 않는다.
 */

const NOW = new Date("2026-12-16T04:00:00Z");
const upcoming = upcomingAnnouncements(NOW, 3); // ECB D-1, BOJ D-2, 미 PCE D-7

const ecbMarket: MacroMarketEvent = {
  id: "ecb-dec",
  slug: "ecb-dec",
  title: "ECB Interest Rates: December 2026",
  url: "https://polymarket.com/event/ecb-dec",
  endDate: "2026-12-17T11:59:00Z",
  volume24h: 78371,
  outcomes: [
    {
      label: "25 bps increase",
      probability: 0.775,
      tokenId: "tok-ecb-25-up",
      question: "Will the ECB announce a 25 bps increase at the December 2026 meeting?",
    },
  ],
};

function news(over: Partial<NewsStreamItem> & { id: string; title: string }): NewsStreamItem {
  return {
    link: `https://example.com/${over.id}`,
    source: "Reuters",
    pubDate: "2026-12-16T03:00:00Z",
    theater: "global",
    trustTier: 1,
    ...over,
  };
}

const pool: NewsStreamItem[] = [
  news({ id: "ecb-1", title: "ECB set to raise rates", pubDate: "2026-12-16T04:00:00Z" }),
  news({ id: "ecb-2", title: "Lagarde faces pressure", titleKo: "라가르드, 압박에 직면", pubDate: "2026-12-16T02:00:00Z" }),
  news({ id: "hormuz", title: "Tankers rerouted near Hormuz" }),
];

const matchedRow: MacroCountdownRow = {
  event: upcoming[0]!,
  match: { event: ecbMarket, outcome: ecbMarket.outcomes[0]! },
  liveProbability: null,
};

const unmatchedRow: MacroCountdownRow = {
  event: upcoming[1]!,
  match: null,
  liveProbability: null,
};

function render(
  lang: "ko" | "en",
  row: MacroCountdownRow,
  newsPool?: readonly NewsStreamItem[] | null,
): string {
  return renderToStaticMarkup(
    createElement(MacroBriefingParchment, {
      lang,
      row,
      newsPool,
      onClose: () => undefined,
    }),
  );
}

describe("MacroBriefingParchment · 열었을 때", () => {
  it("일정 이름·공식 날짜·D-day·Polymarket 확률·관련 소식을 한 장에 싣는다", () => {
    const html = render("ko", matchedRow, pool);
    expect(html).toContain('role="dialog"');
    expect(html).toContain("data-macro-report");
    expect(html).toContain("ECB 금리");
    expect(html).toContain("2026년 12월 17일");
    expect(html).toContain("2026-12-17");
    expect(html).toContain("D-1");
    expect(html).toContain("ECB Interest Rates: December 2026");
    expect(html).toContain("25bp 인상");
    expect(html).toContain(">77.5%<");
    expect(html).toContain('data-macro-report-bar="77.5"');
    expect(html).toContain("https://polymarket.com/event/ecb-dec");
    // 소식 창에서 ECB에 맞는 두 건만 — 호르무즈 기사는 빠진다
    expect(html).toContain("ECB set to raise rates");
    expect(html).toContain("라가르드, 압박에 직면");
    expect(html).not.toContain("Tankers rerouted");
    expect(html).toContain("관련 소식 · 2건");
    expect(html).toContain('data-macro-news-count="2"');
    expect(html.match(/data-macro-news-item/g)?.length).toBe(2);
  });

  it("시장이 없는 일정은 확률 막대 없이 «없음»이라고 적는다", () => {
    const html = render("ko", unmatchedRow, pool);
    expect(html).toContain("BOJ 금리");
    expect(html).toContain("data-macro-report-no-market");
    expect(html).toContain("붙은 Polymarket 시장이 아직 없습니다");
    expect(html).not.toContain("data-macro-report-bar");
    expect(html).not.toContain("data-macro-report-prob");
  });

  it("맞는 소식이 없으면 «0건»이라고 적는다 — 빈 목록을 지어내지 않는다", () => {
    const html = render("ko", matchedRow, [pool[2]!]);
    expect(html).toContain("관련 소식 · 0건");
    expect(html).toContain("data-macro-news-empty");
    expect(html).toContain("0건");
    expect(html).toContain('data-macro-news-count="0"');
    expect(html).not.toContain("data-macro-news-item");
  });

  it("실시간 호가가 있으면 그 값으로 덮고 live 표시를 단다", () => {
    const html = render("ko", { ...matchedRow, liveProbability: 0.9 }, pool);
    expect(html).toContain(">90%<");
    expect(html).toContain('data-macro-report-bar="90"');
    expect(html).toContain("실시간");
    expect(html).not.toContain("77.5%");
  });

  it("소식 창을 아직 못 받았으면 0건이라 하지 않고 불러오는 중이라고 적는다", () => {
    const html = render("ko", matchedRow); // newsPool 없음
    expect(html).toContain("소식 창을 불러오는 중");
    expect(html).toContain('data-macro-news-count="-1"');
    expect(html).not.toContain("0건");
  });

  it("영어 화면에는 한글이 섞이지 않는다", () => {
    const html = render("en", matchedRow, [
      news({ id: "ecb-en", title: "ECB set to raise rates" }),
    ]);
    expect(html).not.toMatch(/[가-힣]/);
    expect(html).toContain("ECB rate");
    expect(html).toContain("Dec 17, 2026");
    expect(html).toContain("Polymarket odds");
    expect(html).toContain("25 bps increase");
    expect(html).toContain("Related news · 1");
  });
});
