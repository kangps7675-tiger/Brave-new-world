import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import type { ArticleCitation } from "@/lib/citations/extractArticleCitations";
import {
  CITED_REFS_BLOCKED_MESSAGE,
  CITED_REFS_EMPTY_MESSAGE,
  CITED_REFS_UNAVAILABLE_MESSAGE,
  CitedReferencesList,
} from "./CitedReferencesList";

const ARTICLE_URL = "https://www.reuters.com/world/europe/russia-says-ukraine-drone-attack-2026-12-26/";

const reportFirst: ArticleCitation[] = [
  {
    url: "https://apnews.com/article/russia-ukraine-war-sanctions-2026",
    host: "apnews.com",
    kind: "reporting",
    title: "AP report",
    snippet: "Wire coverage of the sanctions.",
    isPdf: false,
  },
  {
    url: "https://www.foreignaffairs.com/united-states/america-china-competition-2026",
    host: "foreignaffairs.com",
    kind: "analysis",
    title: "Foreign Affairs analysis",
    isPdf: false,
  },
  {
    url: "https://www.state.gov/briefings/department-press-briefing-december-26-2026",
    host: "state.gov",
    kind: "primary",
    title: "State Department briefing",
    snippet: "The Treasury announced the measure.",
    isPdf: false,
  },
  {
    url: "https://www.eia.gov/outlooks/steo/pdf/steo_full.pdf",
    host: "eia.gov",
    kind: "primary",
    title: "EIA outlook",
    isPdf: true,
  },
];

function render(props: Parameters<typeof CitedReferencesList>[0]): string {
  return renderToString(createElement(CitedReferencesList, props));
}

describe("CitedReferencesList — SSR 렌더", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("1차 원문 → 기관지·싱크탱크 → 인용 보도 순서로 꼬리표를 달고 새 탭 링크를 만든다", () => {
    const html = render({ articleUrl: ARTICLE_URL, status: "ready", citations: reportFirst });
    expect(html).toContain("[1차 원문]");
    expect(html).toContain("[기관지·싱크탱크]");
    expect(html).toContain("[인용 보도]");
    expect(html.indexOf("[1차 원문]")).toBeLessThan(html.indexOf("[기관지·싱크탱크]"));
    expect(html.indexOf("[기관지·싱크탱크]")).toBeLessThan(html.indexOf("[인용 보도]"));
    expect(html).toContain("State Department briefing");
    expect(html).toContain("Foreign Affairs analysis");
    expect(html).toContain("AP report");
    expect(html).toContain("The Treasury announced the measure.");
    const links = html.match(/<a [^>]*>/g) ?? [];
    const citationLinks = links.filter((l) => l.includes("href=\"https://"));
    expect(citationLinks.length).toBe(4);
    for (const link of citationLinks) {
      expect(link).toContain('target="_blank"');
      expect(link).toContain('rel="noopener noreferrer"');
    }
    expect(html).toContain("PDF");
    expect(html).toContain('data-cited-ref-status="ready"');
  });

  it("blocked 상태는 유료벽·차단 문구와 원문 링크를 보여 준다", () => {
    const html = render({ articleUrl: ARTICLE_URL, status: "blocked" });
    expect(html).toContain(CITED_REFS_BLOCKED_MESSAGE);
    expect(html).toContain("유료벽·차단으로 본문 인용을 못 가져왔어요 — 원문에서 확인");
    expect(html).toContain("원문에서 확인");
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('data-cited-ref-status="blocked"');
  });

  it("empty 상태는 인용 링크를 찾지 못했다고 밝힌다", () => {
    const html = render({ articleUrl: ARTICLE_URL, status: "ready", citations: [] });
    expect(html).toContain(CITED_REFS_EMPTY_MESSAGE);
    expect(html).toContain("본문에서 외부 인용 링크를 찾지 못했어요");
    expect(html).toContain('data-cited-ref-status="empty"');
  });

  it("unavailable 상태는 일시 장애 문구를 보여 준다", () => {
    const html = render({ articleUrl: ARTICLE_URL, status: "unavailable" });
    expect(html).toContain(CITED_REFS_UNAVAILABLE_MESSAGE);
    expect(html).toContain("본문을 불러오지 못했어요");
    expect(html).toContain("원문에서 확인");
  });

  it("기본 상태(idle)에서는 마운트만으로 fetch 하지 않는다 — 단추가 있어야만 조회", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const html = render({ articleUrl: ARTICLE_URL });
    expect(html).toContain('data-cited-ref-status="idle"');
    expect(html).toContain("본문 인용 보기");
    expect(html).not.toContain("[인용 보도]");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("autoLoad 를 켜지 않은 한 목록을 그려도 fetch 가 없다", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const html = render({ articleUrl: ARTICLE_URL, status: "loading" });
    expect(html).toContain("본문에서 인용 자료를 찾는 중…");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
