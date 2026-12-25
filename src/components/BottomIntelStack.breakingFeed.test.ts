import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  DynamicIntelStack,
  IntelNewsSheet,
  NewsRow,
  NewsStreamProvider,
} from "@/components/BottomIntelStack";
import type { BreakingFeedEntry } from "@/lib/news/breakingFeed";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";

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
    // 출처·요약 보조 줄에는 요약이 함께 붙는다 (번역 전에는 원문을 그대로 안전하게 보인다)
    expect(text).toContain("Tanker traffic halted.");
    // 출처·요약은 보조 톤(흰색 55%)으로 한 단계 낮춘다 — 하단부 통일(2026-12-25)
    expect(html).toContain("text-white/55");
  });

  it("영문 화면(en)은 원문 제목·요약을 그대로 둔다", () => {
    const html = renderToStaticMarkup(
      createElement(
        NewsStreamProvider,
        {
          visible: false,
          theaterFilter: "all",
          onTheaterFilterChange: () => undefined,
          labelLanguage: "en",
          extraFeedEntries: entries,
        },
        createElement(IntelNewsSheet, { open: true, onClose: () => undefined }),
      ),
    );
    const text = visibleText(html);
    expect(text).toContain("Strait of Hormuz closed after tanker seizure");
    expect(text).toContain("Tanker traffic halted.");
  });
});

describe("하단 속보 피드 — 새 소식 상단 적재 모션", () => {
  it("첫 목록은 정적으로 그린다 — 모든 행에 등장 모션 클래스나 fresh 표시가 붙지 않는다", () => {
    const html = sheet();
    expect(html).toContain("data-breaking-feed-list");
    expect(html).not.toContain("breaking-feed-row--new");
    expect(html).not.toContain("data-breaking-feed-fresh");
  });

  it("기존 행은 key={entry.id}로 고정하고, 새 id만 fresh 표시를 받는다", () => {
    const source = readFileSync(join(__dirname, "BottomIntelStack.tsx"), "utf8");
    // 같은 id는 같은 React 키 — 폴링으로 목록이 갱신돼도 기존 DOM 노드를 다시 만들지 않는다
    expect(source).toContain("key={entry.id}");
    expect(source).toContain("fresh={freshRowIds.has(entry.id)}");
    expect(source).toContain("data-breaking-feed-fresh={fresh ? \"1\" : undefined}");
    expect(source).toContain("breaking-feed-row--new");
    // 첫 묶음은 기준선으로만 기억하고, 이후 새로 들어온 id만 fresh로 돌려받는다
    expect(source).toContain("advanceBreakingFeedSeen(");
    // 첫 뉴스 스트림 응답도 기준선으로만 더해 초기 묶음 전체가 새 소식처럼 튀지 않는다
    expect(source).toContain("firstPayloadBaseline");
    // 모션 줄이기·저사양은 정적 렌더
    expect(source).toContain("useReducedMotion()");
    expect(source).toContain("loadPerfPrefs().ultraLite");
    expect(source).toContain("estimateWeakDeviceHint()");
    expect(source).toContain("breakingFeedRowMotionEnabled({ reducedMotion, ultraLite })");
  });
});

describe("하단 속보 피드 한국어 번역 배선", () => {
  const source = readFileSync(join(__dirname, "BottomIntelStack.tsx"), "utf8");

  it("뉴스 스트림·우측에서 내려온 기사·시장·거시 목록의 제목·요약을 모두 클라이언트 번역 맵에 연결한다", () => {
    // 스트림: 제목(localize)과 부연 설명(요약, localizeSummary)을 모두 번역
    expect(source).toContain("localizeSummary: localizedSummary");
    // 스트림 밖(전선·선박·물리·시장) 기사도 같은 번역 맵에 올린다
    expect(source).toContain("breakingFeedTranslationEntries(extraFeedEntries");
    expect(source).toContain("localizeBreakingFeedEntries(merged");
    // 시장·거시 뉴스 패널은 자체 useLocalizedTextMap으로 제목·요약을 채운다
    expect(source).toContain("useLocalizedTextMap(localizeEntries, lang === \"en\" ? \"en\" : \"ko\")");
    expect(source).toContain("displayEntries.map((entry) => (");
    // 오늘 핫한 곳도 번역 제목을 쓴다
    expect(source).toContain("buildTodayBriefing(payload, lang, localizedTitle)");
  });

  it("기존 한국어 텍스트는 번역 대상에서 거른다 — 한국어 titleKo·bodyKo는 클라 번역 맵에 올리지 않는다", () => {
    expect(source).toContain("if (!item.translationHeld && (!koTitle || !isMostlyKorean(koTitle)))");
    expect(source).toContain("if (item.summary?.trim() && !(koBody && isMostlyKorean(koBody)))");
  });
});

const newsItem: NewsStreamItem = {
  id: "news-1",
  title: "Iran closes Strait of Hormuz",
  link: "https://example.com/news-1",
  source: "Reuters",
  pubDate: "2026-12-21T09:00:00Z",
  theater: "middle-east",
  trustTier: 1,
  summary: "Tanker traffic halted.",
};

function sheetWithItems(items: BreakingFeedEntry[], handlers: {
  onOpenNewsDossier?: (item: NewsStreamItem) => void;
  onOpenFeedStackItem?: (item: StackItem) => void;
} = {}): string {
  return renderToStaticMarkup(
    createElement(
      NewsStreamProvider,
      {
        visible: false,
        theaterFilter: "all",
        onTheaterFilterChange: () => undefined,
        extraFeedEntries: items,
      },
      createElement(IntelNewsSheet, {
        open: true,
        onClose: () => undefined,
        ...handlers,
      }),
    ),
  );
}

describe("하단 뉴스 행 클릭 — 원문 기사 접속과 사건 파일 분리", () => {
  const entryWithNews: BreakingFeedEntry = {
    id: "news-1",
    title: "Iran closes Strait of Hormuz",
    kind: "verified",
    theater: "middle-east",
    source: "Reuters",
    summary: "Tanker traffic halted.",
    at: Date.parse("2026-12-21T09:00:00Z"),
    url: "https://example.com/news-1",
    priority: 60,
    newsItem,
  };

  it("행 본체와 「원문 열기 ↗」는 원문 기사를 새 탭으로 연다 — 사건 파일은 별도 버튼이다", () => {
    const html = sheetWithItems([entryWithNews], {
      onOpenNewsDossier: () => undefined,
      onOpenFeedStackItem: () => undefined,
    });
    // 행 본체가 실제 원문 앵커다 (예전에는 행 전체가 사건 파일 button이었다)
    expect(html).toContain("data-breaking-feed-original-link");
    expect(html).toMatch(/<a[^>]*data-breaking-feed-original-link[^>]*href="https:\/\/example\.com\/news-1"|<a[^>]*href="https:\/\/example\.com\/news-1"[^>]*data-breaking-feed-original-link/);
    expect(html).toContain('href="https://example.com/news-1"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    // 별도 「원문 열기 ↗」 링크
    expect(html).toContain("data-breaking-feed-open-original");
    expect(visibleText(html)).toContain("원문 열기 ↗");
    // 사건 파일은 행 전체가 아니라 별도 버튼
    expect(html).toContain("data-breaking-feed-open-dossier");
    expect(html).toMatch(/<button[^>]*data-breaking-feed-open-dossier[^>]*>사건 파일<\/button>/);
  });

  it("스크립트 스킴·빈 주소는 링크를 만들지 않는다 — 원문이 없으면 행이 사건 파일 버튼으로 대신한다", () => {
    const unsafe = sheetWithItems(
      [{ ...entryWithNews, url: "javascript:alert(1)" }],
      { onOpenNewsDossier: () => undefined },
    );
    expect(unsafe).not.toContain("javascript:");
    expect(unsafe).not.toContain("data-breaking-feed-original-link");
    expect(unsafe).not.toContain("data-breaking-feed-open-original");
    expect(unsafe).toContain("data-breaking-feed-open-dossier");
    expect(visibleText(unsafe)).toContain("Iran closes Strait of Hormuz");

    const noUrl = sheetWithItems(
      [{ ...entryWithNews, url: undefined }],
      { onOpenNewsDossier: () => undefined },
    );
    expect(noUrl).not.toContain("data-breaking-feed-original-link");
    expect(noUrl).toContain("data-breaking-feed-open-dossier");
  });

  it("우측에서 내려온 StackItem 행도 원문 링크와 사건 파일 버튼을 함께 둔다", () => {
    const stackItem: StackItem = {
      id: "stack-1",
      source: "liveua",
      at: Date.parse("2026-12-21T08:50:00Z"),
      title: "Explosions in Kharkiv",
      place: "Kharkiv",
      lat: 49.99,
      lng: 36.23,
      sea: null,
      url: "https://example.com/liveua-1",
    };
    const html = sheetWithItems(
      [
        {
          id: "stack-1",
          title: "Explosions in Kharkiv",
          kind: "field",
          source: "LiveUA",
          at: stackItem.at,
          url: stackItem.url,
          priority: 70,
          stackItem,
        },
      ],
      { onOpenFeedStackItem: () => undefined },
    );
    expect(html).toContain('href="https://example.com/liveua-1"');
    expect(html).toContain("data-breaking-feed-original-link");
    expect(html).toContain("data-breaking-feed-open-dossier");
  });
});

describe("시장·거시 뉴스 행(NewsRow) 클릭", () => {
  function renderRow(item: Partial<NewsStreamItem>, opts: { onOpenNewsDossier?: (item: NewsStreamItem) => void } = {}): string {
    const full: NewsStreamItem = {
      id: "macro-1",
      title: "Fed holds rates steady",
      link: "https://example.com/macro-1",
      source: "Reuters",
      pubDate: "2026-12-21T08:30:00Z",
      theater: "global",
      trustTier: 1,
      summary: "Policy rate unchanged.",
      ...item,
    };
    return renderToStaticMarkup(
      createElement(
        NewsStreamProvider,
        {
          visible: false,
          theaterFilter: "all",
          onTheaterFilterChange: () => undefined,
        },
        createElement(NewsRow, {
          item: full,
          showOriginal: true,
          onOpenNewsDossier: opts.onOpenNewsDossier ?? (() => undefined),
        }),
      ),
    );
  }

  it("행 본체·「원문 열기 ↗」는 원문 링크로 새 탭 이동하고, 사건 파일은 별도 버튼이다", () => {
    const html = renderRow({});
    expect(html).toContain('href="https://example.com/macro-1"');
    expect(html).toContain("data-news-row-original-link");
    expect(html).toContain("data-news-row-open-original");
    expect(visibleText(html)).toContain("원문 열기 ↗");
    expect(html).toContain("data-news-row-open-dossier");
    expect(html).toMatch(/<button[^>]*data-news-row-open-dossier[^>]*>사건 파일<\/button>/);
  });

  it("위험한 스킴 주소는 원문 링크로 그리지 않는다", () => {
    const html = renderRow({ link: "javascript:alert(1)" });
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data-news-row-original-link");
    expect(html).not.toContain("data-news-row-open-original");
    expect(html).toContain("data-news-row-open-dossier");
  });
});
