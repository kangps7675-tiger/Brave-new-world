import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketNewsBadge, PolymarketNewsLinkRow } from "@/components/globe/polymarket/PolymarketLinkedNews";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 수신함 카드에 붙는 딱지 — 확률은 목록에서 받은 값 그대로, 영문 화면에는 한글이 없어야 한다.
 */

const link: NewsMarketLink = {
  itemId: "n1",
  marketId: "iran-airspace",
  question: "Iran full airspace closure by December 31?",
  url: "https://polymarket.com/event/iran-airspace",
  probability: 0.0415,
  change24h: -0.012,
  topic: "maritime",
  matched: ["iran", "airspace"],
  entity: "subject",
};

const HANGUL = /[가-힣]/;

function render(node: Parameters<typeof renderToStaticMarkup>[0]): string {
  return renderToStaticMarkup(node);
}

describe("PolymarketNewsBadge", () => {
  it("마켓 이름과 지금 확률을 함께 적는다", () => {
    const html = render(createElement(PolymarketNewsBadge, { lang: "ko", link }));
    expect(html).toContain("Polymarket");
    expect(html).toContain("4.2%");
    expect(html).toContain("data-polymarket-news-badge");
  });

  it("영문 화면에 한글이 섞이지 않는다", () => {
    const html = render(createElement(PolymarketNewsBadge, { lang: "en", link }));
    expect(HANGUL.test(html)).toBe(false);
    expect(html).toContain("4.2%");
  });

  it("확률을 읽지 못하면 숫자 대신 —를 쓴다", () => {
    const html = render(
      createElement(PolymarketNewsBadge, { lang: "ko", link: { ...link, probability: Number.NaN } }),
    );
    expect(html).toContain("—");
  });
});

describe("PolymarketNewsLinkRow", () => {
  it("어느 마켓인지 질문을 그대로 보여 준다", () => {
    const html = render(createElement(PolymarketNewsLinkRow, { lang: "ko", link, onOpen: () => undefined }));
    expect(html).toContain("예측시장");
    expect(html).toContain("Iran full airspace closure by December 31?");
    expect(html).toContain("data-polymarket-news-link");
  });

  it("영문 화면에는 영문 표기만 쓴다", () => {
    const html = render(createElement(PolymarketNewsLinkRow, { lang: "en", link, onOpen: () => undefined }));
    expect(html).toContain("Prediction market");
    expect(HANGUL.test(html)).toBe(false);
  });
});
