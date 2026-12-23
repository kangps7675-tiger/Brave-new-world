import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AlliedNuclearWatchPanel } from "@/components/globe/AlliedNuclearWatchPanel";
import { ALLIED_NUCLEAR_COUNTRIES, ALLIED_NUCLEAR_SOURCES } from "@/lib/alliedNuclear";
import type { NewsStreamItem } from "@/lib/news/types";

function news(patch: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "n1",
    title: "Poland seeks NATO nuclear sharing as Warsaw weighs French nuclear umbrella",
    link: "https://example.org/news/poland-nuclear",
    source: "Reuters",
    pubDate: "2026-12-19T10:00:00Z",
    theater: "global",
    trustTier: 1,
    ...patch,
  };
}

describe("동맹국 핵 임계 감시 패널 렌더", () => {
  it("6개국 항목과 모든 검증 원문 링크를 그리고 추구 확정이 아니라고 밝힌다", () => {
    const html = renderToStaticMarkup(createElement(AlliedNuclearWatchPanel, { en: false }));
    expect(html).toContain("data-allied-nuclear-panel");
    expect(html).toContain("동맹국 핵 임계 감시");
    expect(html).toContain("직접 인과는 미확인");
    expect(html).toContain("확정한 것으로 적지 않습니다");
    expect(html).toContain("정책 논의·시그널·임계점");
    for (const country of ALLIED_NUCLEAR_COUNTRIES) {
      expect(html).toContain(`data-allied-country="${country.id}"`);
      expect(html).toContain(country.nameKo);
      for (const item of country.items) {
        expect(html).toContain(`data-allied-item="${item.id}"`);
        expect(html).toContain(item.titleKo.replace(/'/g, "&#x27;"));
        for (const source of item.sources) {
          expect(html).toContain(`href="${source.url.replace(/&/g, "&amp;")}"`);
          expect(html).toContain(`data-allied-source="${source.id}"`);
        }
      }
    }
    // 모든 고유 원문이 한 번 이상 링크로 나온다
    const uniqueUrls = ALLIED_NUCLEAR_SOURCES.map((source) => source.url);
    expect(uniqueUrls.length).toBeGreaterThanOrEqual(20);
    for (const url of uniqueUrls) expect(html).toContain(`href="${url.replace(/&/g, "&amp;")}"`);
  });

  it("최신 보도는 제목 낱말이 맞는 것만 원문 링크로 붙인다", () => {
    const html = renderToStaticMarkup(
      createElement(AlliedNuclearWatchPanel, {
        en: false,
        items: [
          news(),
          news({ id: "n2", title: "South Korea wins football friendly", link: "https://example.org/news/football" }),
        ],
      }),
    );
    expect(html).toContain("data-allied-live-news");
    expect(html).toContain("https://example.org/news/poland-nuclear");
    expect(html).not.toContain("https://example.org/news/football");
    expect(html).toContain("인과가 확인된 것은 아닙니다");
  });

  it("영어 화면에는 한글이 새지 않는다", () => {
    const html = renderToStaticMarkup(createElement(AlliedNuclearWatchPanel, { en: true }));
    expect(html).toContain("Allied nuclear threshold");
    expect(html).toContain("no direct causal link is confirmed");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
