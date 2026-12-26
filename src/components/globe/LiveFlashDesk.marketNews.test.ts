import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 우측 속보 창에서 «예측 시장과 붙은 속보»가 실제로 위로 올라가고 딱지가 붙는지.
 *
 * 2026-12-26 대개편: 예측시장 탭이 없어지고 연동 묶음이 속보 목록 맨 위 한 묶음으로 들어왔다.
 * 같은 카드가 위 묶음과 제 분류 자리에 두 번 나오면 방향키 순서와 목록이 어긋난다 —
 * 제목이 한 번만 나오는 것까지 본다.
 */

const now = Date.now();
const base = { source: "rss" as const, place: "이란", lat: 35.4, lng: 51.2, sea: null };
const items: StackItem[] = [
  { ...base, id: "a", at: now - 60_000, title: "Iran closes airspace to all flights" },
  { ...base, id: "b", at: now - 120_000, title: "Tankers rerouted near Hormuz" },
];

const link: NewsMarketLink = {
  itemId: "a",
  marketId: "iran-airspace",
  question: "Iran full airspace closure by December 31?",
  url: "https://polymarket.com/event/iran-airspace",
  probability: 0.0415,
  change24h: -0.01,
  topic: "maritime",
  matched: ["iran", "airspace"],
  entity: "subject",
};

function render(lang: "ko" | "en", links?: ReadonlyMap<string, NewsMarketLink>): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang,
      items,
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
      marketLinks: links,
      onOpenMarket: () => undefined,
    }),
  );
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

const linked = new Map<string, NewsMarketLink>([["a", link]]);

describe("LiveFlashDesk · 예측 시장 연동", () => {
  it("연동 묶음을 속보 목록 맨 위에 세우고 그 카드에 딱지를 단다", () => {
    const html = render("ko", linked);
    expect(html).toContain("예측시장 연동");
    expect(html).toContain("data-polymarket-news-badge");
    expect(html).toContain("Polymarket");
    expect(html).toContain("4.2%");
    expect(html).toContain("data-polymarket-news-link");
  });

  it("연동 묶음이 맨 위에 오고 같은 카드는 한 번만 나온다", () => {
    const html = render("ko", linked);
    expect(count(html, "Iran closes airspace to all flights")).toBe(1);
    expect(count(html, "Tankers rerouted near Hormuz")).toBe(1);
    // 연동 묶음 머리글이 다른 분류 묶음보다 먼저다
    expect(html.indexOf("예측시장 연동")).toBeLessThan(html.indexOf("Tankers rerouted near Hormuz"));
    // 목록 카드가 선다
    expect(html).toContain("data-flash-card");
  });

  it("연결이 없으면 딱지도 연동 묶음도 없다", () => {
    const html = render("ko", new Map());
    expect(html).not.toContain("data-polymarket-news-badge");
    expect(html).not.toContain("예측시장 연동");
    // 카드 목록은 그대로 선다
    expect(html).toContain("Iran closes airspace to all flights");
  });

  it("영문 화면에는 한글이 섞이지 않는다", () => {
    const html = render("en", linked);
    expect(html).toContain("Market-linked");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("우측 속보 창에는 매크로 일정 그래프가 없다 — 예측시장 탭과 함께 하단으로 옮겼다", () => {
    const html = render("ko", linked);
    expect(html).not.toContain("data-macro-countdown");
  });
});
