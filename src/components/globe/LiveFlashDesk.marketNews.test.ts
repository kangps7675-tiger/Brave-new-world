import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 수신함에서 «예측 시장과 붙은 속보»가 실제로 위로 올라가고 딱지가 붙는지.
 *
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

function render(lang: "ko" | "en", links?: ReadonlyMap<string, NewsMarketLink>, initialTab?: "flash" | "market"): string {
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
      initialTab,
    }),
  );
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

const linked = new Map<string, NewsMarketLink>([["a", link]]);

describe("LiveFlashDesk · 예측 시장 연동", () => {
  it("예측시장 탭에 연동 묶음을 세우고 그 카드에 딱지를 단다", () => {
    const html = render("ko", linked, "market");
    expect(html).toContain("예측시장 연동");
    expect(html).toContain("data-polymarket-news-badge");
    expect(html).toContain("Polymarket");
    expect(html).toContain("4.2%");
    expect(html).toContain("data-polymarket-news-link");
  });

  it("시그널 탭에는 연동 묶음도 기사 목록도 없고, 붙은 카드는 예측시장 탭으로 간다", () => {
    const flash = render("ko", linked, "flash");
    expect(flash).not.toContain("예측시장 연동");
    // 일반 기사 목록은 하단 속보 피드로 옮겼다 — 시그널 탭에는 시그널 보드만 선다
    expect(count(flash, "Iran closes airspace to all flights")).toBe(0);
    expect(count(flash, "Tankers rerouted near Hormuz")).toBe(0);
    expect(flash).toContain("data-flash-signal-board");
    const market = render("ko", linked, "market");
    expect(count(market, "Iran closes airspace to all flights")).toBe(1);
    expect(count(market, "Tankers rerouted near Hormuz")).toBe(0);
  });

  it("예측시장 탭 이름 옆에 붙은 속보 수가 나온다", () => {
    const html = render("ko", linked);
    expect(html).toMatch(/data-desk-tab="market"[^>]*>.*?<span>예측시장<\/span><span[^>]*>1<\/span>/);
  });

  it("연결이 없으면 딱지도 연동 묶음도 없다", () => {
    const html = render("ko", new Map());
    expect(html).not.toContain("data-polymarket-news-badge");
    expect(html).not.toContain("예측시장 연동");
    const market = render("ko", new Map(), "market");
    expect(market).not.toContain("data-polymarket-news-badge");
    expect(market).not.toContain("예측시장 연동");
    expect(market).toContain("지금 열린 마켓과 같은 사안의 속보가 없습니다");
  });

  it("영문 화면에는 한글이 섞이지 않는다", () => {
    const html = render("en", linked, "market");
    expect(html).toContain("Market-linked");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("예측시장 탭 맨 위에 매크로 일정 그래프가 서고, 속보 탭에는 없다", () => {
    const market = render("ko", linked, "market");
    expect(market).toContain("data-macro-countdown");
    const flash = render("ko", linked, "flash");
    expect(flash).not.toContain("data-macro-countdown");
  });
});
