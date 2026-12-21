import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DynamicIntelStack, IntelNewsSheet, NewsStreamProvider } from "@/components/BottomIntelStack";
import type { BreakingFeedEntry } from "@/lib/news/breakingFeed";

/**
 * 하단 「속보 피드」 — 접힌 바는 옆으로 흐르는 티커가 아니라 정지한 1줄 헤드라인이다.
 * 새 속보가 오면 안읽음 배지(`+N` / `99+`)가 붙고, 펼친 목록은 `[시각] · [카테고리] · [굵은 제목]`으로 줄 맞춤된다.
 */

const entries: BreakingFeedEntry[] = [
  {
    id: "verified-1",
    title: "Strait of Hormuz closed after tanker seizure",
    kind: "verified",
    theater: "middle-east",
    source: "Reuters",
    summary: "Tanker traffic halted.",
    at: Date.parse("2026-12-21T09:00:00Z"),
    url: "https://example.com/1",
    priority: 60,
  },
  {
    id: "breaking-1",
    title: "NATO invokes Article 4 after drone incursion",
    kind: "breaking",
    theater: "global",
    source: "Reuters",
    at: Date.parse("2026-12-21T08:50:00Z"),
    url: "https://example.com/2",
    priority: 90,
  },
];

function stack(): string {
  return renderToStaticMarkup(
    createElement(
      NewsStreamProvider,
      {
        visible: false,
        theaterFilter: "all",
        onTheaterFilterChange: () => undefined,
        extraFeedEntries: entries,
      },
      createElement(DynamicIntelStack, { onOpenSheet: () => undefined }),
    ),
  );
}

function sheet(): string {
  return renderToStaticMarkup(
    createElement(
      NewsStreamProvider,
      {
        visible: false,
        theaterFilter: "all",
        onTheaterFilterChange: () => undefined,
        extraFeedEntries: entries,
      },
      createElement(IntelNewsSheet, { open: true, onClose: () => undefined }),
    ),
  );
}

function visibleText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

describe("하단 속보 피드 — 접힌 바", () => {
  it("정지한 1줄 헤드라인에 [카테고리 칩] + 굵은 제목 + 경과 시간을 두고, 옆으로 흐르는 티커가 없다", () => {
    const html = stack();
    expect(html).toContain("data-breaking-feed-bar");
    expect(html).toContain("data-breaking-feed-kind=\"breaking\"");
    expect(html).toContain("속보");
    // 가장 중요한 속보(breaking)가 헤드라인으로 선다
    expect(visibleText(html)).toContain("NATO invokes Article 4 after drone incursion");
    expect(html).toContain("font-news-headline");
    expect(html).not.toContain("marquee");
    expect(html).not.toContain("animate-marquee");
  });

  it("처음에는 안읽음 배지가 없다 — 새 속보가 도착해야 쌓인다", () => {
    expect(stack()).not.toContain("data-breaking-feed-unread");
  });

  it("접힌 바는 불투명 다크 바탕(bg-slate-950/95) + 선명한 윗선(border-slate-700/80)으로 지구본과 분리된다", () => {
    const html = stack();
    expect(html).toContain("bg-slate-950/95");
    expect(html).toContain("border-slate-700/80");
  });
});

describe("하단 속보 피드 — 펼친 목록", () => {
  it("시트 머리말은 BREAKING FEED / 속보 피드다", () => {
    const html = sheet();
    expect(html).toContain("BREAKING FEED");
    expect(html).toContain("속보 피드");
  });

  it("줄 맞춤 스캔 목록 — [시각] · [카테고리] · [굵은 제목] + 보조 톤 출처 한 줄", () => {
    const html = sheet();
    expect(html).toContain("data-breaking-feed-list");
    expect(html).toContain("data-breaking-feed-row=\"breaking\"");
    expect(html).toContain("data-breaking-feed-row=\"verified\"");
    expect(html).toContain("grid-cols-[3.1rem_4.4rem_minmax(0,1fr)]");
    // 시각은 24시간제 HH:MM (한국 시간)
    expect(html).toContain("18:00");
    expect(html).toContain("17:50");
    const text = visibleText(html);
    expect(text).toContain("NATO invokes Article 4 after drone incursion");
    expect(text).toContain("Strait of Hormuz closed after tanker seizure");
    expect(text).toContain("확인");
    expect(text).toContain("속보");
    // 출처·요약은 보조 톤(text-slate-500)으로 한 단계 낮춘다
    expect(html).toContain("text-slate-500");
  });
});
