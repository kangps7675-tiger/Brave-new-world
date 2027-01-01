import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NewsSpotItem } from "@/lib/newsSpotCluster";
import { NewsSpotSidebarView, type NewsSpotSidebarViewProps } from "@/components/globe/NewsSpotSidebar";

function item(id: string, extra: Partial<NewsSpotItem> = {}): NewsSpotItem {
  return {
    id,
    title: `Strike ${id}`,
    at: Date.now() - 3_600_000,
    place: "Kharkiv",
    source: "Reuters",
    verdict: null,
    verdictKey: null,
    independentCount: null,
    vetted: false,
    tier: null,
    url: null,
    hasCoords: true,
    ...extra,
  };
}

function props(overrides: Partial<NewsSpotSidebarViewProps> = {}): NewsSpotSidebarViewProps {
  return {
    en: false,
    items: [item("a"), item("b"), item("c")],
    placeLabel: "Kharkiv",
    selectedId: null,
    onSelect: () => undefined,
    onClose: () => undefined,
    ...overrides,
  };
}

function html(overrides: Partial<NewsSpotSidebarViewProps> = {}): string {
  return renderToStaticMarkup(createElement(NewsSpotSidebarView, props(overrides)));
}

describe("NewsSpotSidebar — 겹친 속보 목록", () => {
  it("정확한 건수 배지(N건)와 모든 속보 행, 닫기 단추를 그린다", () => {
    const out = html();
    expect(out).toContain("data-news-spot-sidebar");
    expect(out).toMatch(/data-news-spot-count[^>]*>3건</);
    expect(out).toContain('data-news-spot-item="a"');
    expect(out).toContain('data-news-spot-item="b"');
    expect(out).toContain('data-news-spot-item="c"');
    expect(out).toContain("data-news-spot-close");
    expect(out).toContain('aria-label="속보 목록 닫기"');
    expect(out).toContain("Strike a");
  });

  it("영어 모드는 N items", () => {
    const out = html({ en: true });
    expect(out).toMatch(/data-news-spot-count[^>]*>3 items</);
    expect(out).toContain('aria-label="Close news list"');
  });

  it("실제 판정 필드가 있을 때만 검증 칩을 보여 준다", () => {
    const out = html({
      items: [
        item("a", { verdict: "확인", verdictKey: "confirmed", independentCount: 3, vetted: true, tier: 1 }),
        item("b"),
      ],
    });
    expect(out).toContain('data-news-spot-verdict="confirmed"');
    expect(out).toContain("확인");
    expect(out).toContain("독립 매체 3곳");
    expect(out).toContain("편집 데스크 확인");
    expect(out).toContain("출처 등급 1");
    // 필드가 없는 행에는 칩이 없다
    expect(out.match(/data-news-spot-verdict=/g)).toHaveLength(1);
  });

  it("고른 행은 selected=1 로 표시된다", () => {
    const out = html({ selectedId: "b" });
    expect(out).toMatch(/data-news-spot-item="b"[^>]*data-news-spot-selected="1"/);
    expect(out).toMatch(/data-news-spot-item="a"[^>]*data-news-spot-selected="0"/);
  });

  it("목록이 비면 아무것도 그리지 않는다", () => {
    expect(html({ items: [] })).toBe("");
  });
});
