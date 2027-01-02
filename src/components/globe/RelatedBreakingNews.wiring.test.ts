import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FlashNoteReportModal } from "@/components/globe/FlashNoteReportModal";
import { ReportExplicitCoordCard } from "@/components/globe/ReportExplicitCoordPins";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import type { ReportCoordPin } from "@/lib/reportExplicitCoords";

const AT = Date.parse("2027-01-02T09:00:00Z");

const flashItem: StackItem = {
  id: "flash-related-1",
  source: "rss",
  at: AT,
  title: "알우데이드 공군기지 미사일 피격",
  titleEn: "Missile attack on Al Udeid air base",
  place: "Al Udeid",
  lat: 25.1173,
  lng: 51.315,
  sea: null,
  detail: "미사일이 알우데이드 공군기지를 때렸다고 보도됐다.",
  detailEn: "Reports say missiles struck the Al Udeid air base.",
  sourceLabel: "Reuters",
  url: "https://example.com/flash-related-1",
  feedTopic: "defense",
};

const relatedPool: NewsStreamItem[] = [
  {
    id: "related-news-1",
    title: "Al Udeid air base struck by missile barrage",
    titleKo: "알우데이드 공군기지 미사일 세례",
    link: "https://example.com/related-news-1",
    source: "AP",
    pubDate: new Date(AT + 30 * 60_000).toUTCString(),
    theater: "middle-east",
    trustTier: 1,
  },
  {
    id: "unrelated-news-1",
    title: "Central bank holds policy rate steady",
    link: "https://example.com/unrelated-news-1",
    source: "Wire",
    pubDate: new Date(AT + 10 * 60_000).toUTCString(),
    theater: "global",
    trustTier: 2,
  },
];

function renderFlash(pool: readonly NewsStreamItem[]): string {
  const verdict = flashVerdictFor(flashItem, []);
  return renderToStaticMarkup(
    createElement(FlashNoteReportModal, {
      item: flashItem,
      lang: "ko" as const,
      verdict,
      polledDocs: [],
      newsPool: pool,
      onClose: () => undefined,
    }),
  );
}

describe("관련 속보 — 모달·위치 카드 배선", () => {
  it("속보 노트 모달 안에 관련 속보만 뜨고, 관계없는 기사는 빠진다", () => {
    const html = renderFlash(relatedPool);
    expect(html).toContain('data-related-breaking-news="1"');
    expect(html).toContain('data-related-news-item="related-news-1"');
    expect(html).toContain("알우데이드 공군기지 미사일 세례");
    expect(html).not.toContain("Central bank holds policy rate steady");
    expect(html).not.toContain("관련 속보 없음");
  });

  it("풀이 비면 «관련 속보 없음»을 그대로 보여 준다", () => {
    const html = renderFlash([]);
    expect(html).toContain('data-related-breaking-news="0"');
    expect(html).toContain("관련 속보 없음");
  });

  it("명시 좌표 카드(위치 카드) 안에도 같은 규칙의 관련 속보가 붙는다", () => {
    const pin: ReportCoordPin = {
      id: "pin-1",
      lat: 25.1173,
      lon: 51.315,
      coordText: "25.1173N 51.3150E",
      precision: "explicit-decimal",
      contextKind: "general-coord",
      contextKeywords: [],
      count: 1,
      reports: [
        {
          id: "rep-1",
          lat: 25.1173,
          lon: 51.315,
          coordText: "25.1173N 51.3150E",
          precision: "explicit-decimal",
          quote: "Missile struck the Al Udeid air base at the stated coordinate.",
          contextKind: "general-coord",
          contextKeywords: [],
          title: "Missile attack on Al Udeid air base",
          source: "Reuters",
          domain: "example.com",
          whitelist: { tier: "other", whitelisted: false, domain: "example.com" },
          url: "https://example.com/rep-1",
          at: new Date(AT).toISOString(),
          origin: "news",
        },
      ],
    };
    const html = renderToStaticMarkup(
      createElement(ReportExplicitCoordCard, {
        pin,
        en: false,
        newsPool: relatedPool,
      }),
    );
    expect(html).toContain('data-related-breaking-tone="dark"');
    expect(html).toContain('data-related-news-item="related-news-1"');
    expect(html).not.toContain("Central bank holds policy rate steady");
  });

  it("사건 파일·위치 핀에도 관련 속보 컴포넌트가 배선돼 있다", () => {
    const dossier = readFileSync(join(__dirname, "./ParchmentDossier.tsx"), "utf8");
    expect(dossier).toContain("<RelatedBreakingNews");
    expect(dossier).toContain("anchor={relatedAnchor}");
    expect(dossier).toContain("pool={newsPool}");
    const pinCard = readFileSync(join(__dirname, "./ReportExplicitCoordPins.tsx"), "utf8");
    expect(pinCard).toContain("<RelatedBreakingNews");
    expect(pinCard).toContain("newsPool={newsPool}");
    const globePin = readFileSync(join(__dirname, "./GlobePinOverlay.tsx"), "utf8");
    expect(globePin).toContain("<RelatedBreakingNews");
    expect(globePin).toContain("pool={newsPool}");
    const watchers = readFileSync(join(__dirname, "./DashboardWatchers.tsx"), "utf8");
    expect(watchers).toContain("newsPool={deskNewsPool}");
    const liveDesk = readFileSync(join(__dirname, "./LiveFlashDesk.tsx"), "utf8");
    expect(liveDesk).toContain("newsPool={newsPool}");
    // 새 조회 없음 — 관련 속보는 이미 받아 둔 풀만 쓴다
    const comp = readFileSync(join(__dirname, "./RelatedBreakingNews.tsx"), "utf8");
    expect(comp).not.toMatch(/fetch\s*\(/);
    expect(comp).not.toMatch(/translate-text|claude/i);
  });
});
