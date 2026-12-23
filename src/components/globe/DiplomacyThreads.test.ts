import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  DIPLOMACY_PANEL_LIMIT,
  DiplomacyThreadDetail,
  DiplomacyThreadsPanel,
  DiplomacyThreadView,
  ThreadDocRow,
  threadTitle,
} from "./DiplomacyThreads";
import { MyIndexPanel } from "@/components/index/MyIndexPanel";
import { buildDiplomacyThreads, type DiplomacyThread } from "@/lib/officialDocs/threads";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { OfficialRecord } from "@/lib/officialRecords";

const NOW = Date.parse("2026-11-12T12:00:00Z");

function doc(issuerId: string, title: string, publishedAt: string, extra: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: `${issuerId}-${publishedAt}`,
    issuerId,
    kind: "press-release",
    weight: "unilateral",
    title,
    url: `https://example.test/${issuerId}/${publishedAt}`,
    publishedAt,
    summary: "",
    tags: "",
    feed: "f",
    agency: "",
    ...extra,
  };
}

function record(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: "ofac:1",
    docNumber: "OFAC-2026-1",
    agency: "Office of Foreign Assets Control",
    source: "U.S. Treasury OFAC",
    sourceId: "ofac",
    publishedAt: "2026-11-10T00:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "Iran sanctions designation",
    summary: "",
    excerpt: "",
    sourceUrl: "https://ofac.treasury.gov/recent-actions/20261110",
    countries: ["IR"],
    matchedKeywords: [],
    ...over,
  };
}

function fixtureThread(): DiplomacyThread {
  const a = doc("us", "United States and Iran hold talks on sanctions relief", "2026-11-09", {
    url: "https://ofac.treasury.gov/recent-actions/20261110",
    summary: "Washington and Tehran resume talks in Muscat.",
    summaryKo: "미국과 이란, 무스카트에서 제한 해제 협상 재개",
  });
  const b = doc("ir", "Iran welcomes Oman mediation in talks with United States", "2026-11-10", {
    summary: "Tehran says the next round depends on sanctions relief.",
    summaryKo: "테헤란, 다음 회차는 제한 해제에 달렸다고 밝혀",
  });
  const threads = buildDiplomacyThreads([a, b], NOW);
  expect(threads).toHaveLength(1);
  return threads[0];
}

describe("외교·협상 가닥 — 색인함 공식 기록 탭", () => {
  it("가닥 목록은 접힌 채로 서고, 제목·주제·문서 수를 보여 준다", () => {
    const threads = [fixtureThread()];
    const html = renderToStaticMarkup(createElement(DiplomacyThreadsPanel, { threads, records: [], en: false }));
    expect(html).toContain("data-diplomacy-panel");
    expect(html).toContain("외교·협상 가닥");
    expect(html).toContain('data-diplomacy-count="true">1');
    expect(html).toContain(threadTitle(threads[0], false));
    expect(html).toContain("성명·발표 2건");
    expect(html).toContain("aria-expanded=\"false\"");
    // 접힌 가닥의 본문(타임라인)은 아직 그리지 않는다
    expect(html).not.toContain("data-diplomacy-timeline");
    // 처음부터 A4 창을 자동으로 열지 않는다
    expect(html).not.toContain("data-official-record-a4");
  });

  it("가닥이 없으면 빈 안내만 남긴다", () => {
    const html = renderToStaticMarkup(createElement(DiplomacyThreadsPanel, { threads: [], records: [], en: false }));
    expect(html).toContain("data-diplomacy-empty");
    expect(html).toContain("최근 14일 공식 성명");
    expect(html).not.toContain("data-diplomacy-thread-toggle");
  });

  it("펼친 가닥은 당사자 역할·중재국 단서·문서 타임라인을 터미널 팔레트로 그린다", () => {
    const thread = fixtureThread();
    const html = renderToStaticMarkup(
      createElement(DiplomacyThreadDetail, {
        thread,
        en: false,
        records: [record()],
        onOpenA4: () => undefined,
      }),
    );
    expect(html).toContain("data-diplomacy-thread");
    expect(html).toContain("data-diplomacy-roles");
    expect(html).toContain("data-diplomacy-timeline");
    expect(html).toContain("직접 발표 1건");
    expect(html).toContain("중재·주선 표현 가까이에 이름이 나온 나라: 오만(1건)");
    // 터미널 팔레트 토큰(2px 모서리·1px 헤어라인·올린 표면) — 양피지 색은 남기지 않는다
    expect(html).toContain("border-cv-termLine");
    expect(html).toContain("bg-cv-termBg");
    expect(html).toContain("bg-cv-termPanel");
    expect(html).toContain("rounded-[2px]");
    expect(html).not.toContain("#f7edd4");
    expect(html).not.toContain("text-[#2a1c0a]");
  });

  it("문서는 접힌 details로 서고, 펼치면 요약·원문 링크·A4 단추가 있다", () => {
    const thread = fixtureThread();
    const matched = record({ sourceUrl: "https://ofac.treasury.gov/recent-actions/20261110", title: "Iran sanctions designation" });
    const html = renderToStaticMarkup(
      createElement(DiplomacyThreadDetail, {
        thread,
        en: false,
        records: [matched],
        onOpenA4: () => undefined,
      }),
    );
    expect(html.match(/<details/g)?.length).toBe(2);
    expect(html).not.toContain("<details open");
    expect(html).toContain("눌러서 성명 펼치기");
    expect(html).toContain("미국과 이란, 무스카트에서 제한 해제 협상 재개");
    expect(html).toContain("data-diplomacy-doc-link");
    expect(html).toContain("https://ofac.treasury.gov/recent-actions/20261110");
    // 1등급 원문과 이어진 문서에만 A4 단추가 붙는다
    expect(html.match(/data-diplomacy-doc-a4/g)?.length).toBe(1);
    expect(html).toContain("data-a4=\"true\"");
  });

  it("원문 주소가 http(s)가 아니면 링크를 그리지 않고, A4 단추는 넘겨줄 때만 단다", () => {
    const hostile = doc("ir", "Iran statement on talks", "2026-11-10", {
      url: "javascript:alert(1)",
      pdfUrl: "data:text/html,<script>",
      summary: "Text only.",
    });
    const html = renderToStaticMarkup(
      createElement(ThreadDocRow, { doc: hostile, en: false, record: record(), onOpenA4: undefined }),
    );
    expect(html).not.toContain("javascript:alert");
    expect(html).not.toContain("data:text/html");
    expect(html).not.toContain("data-diplomacy-doc-a4");
    expect(html).toContain("원문 링크가 없습니다");
  });

  it("색인함(내 색인함)에 「내 색인」·「공식 기록」 두 탭이 있고 공식 기록 탭이 가닥 패널을 단다", () => {
    const panel = readFileSync(new URL("./DiplomacyThreads.tsx", import.meta.url), "utf8");
    const index = readFileSync(new URL("../index/MyIndexPanel.tsx", import.meta.url), "utf8");
    expect(panel).toContain("export function DiplomacyThreadsPanel");
    expect(panel).toContain("export function DiplomacyThreadsLive");
    expect(panel).toContain("OfficialRecordA4Modal");
    expect(panel).toContain("useOfficialRecords");
    expect(index).toContain("<DiplomacyThreadsLive en={en} />");
    expect(index).toContain("공식 기록");
    expect(index).toContain('data-index-tab={row.id}');
    // 색인함도 Figma 터미널 토큰·2px 모서리로 맞춘다(옛 하늘색·둥근 모서리 제거)
    expect(index).not.toMatch(/\bsky-/);
    expect(index).not.toContain("rounded-xl");
    expect(index).not.toContain("rounded-lg");
    expect(index).toContain("border-cv-termLine");
    expect(index).toContain("bg-cv-termPanel");
  });

  it("색인함 첫 화면은 「내 색인」이고, 탭 단추가 브라우저에 그려진다", () => {
    const html = renderToStaticMarkup(createElement(MyIndexPanel, { en: false, onClose: () => undefined, onOpen: () => undefined }));
    expect(html).toContain("data-my-index-panel");
    expect(html).toContain("data-index-tabs");
    expect(html).toContain("data-index-tab=\"index\"");
    expect(html).toContain("data-index-tab=\"records\"");
    expect(html).toContain("내 색인");
    expect(html).toContain("공식 기록");
    expect(html).toContain("data-index-search");
    expect(html).not.toContain("data-diplomacy-panel");
    expect(html).toContain("rounded-[2px]");
    expect(html).not.toMatch(/\bsky-/);
  });

  it("가닥 수 상한은 12개다", () => {
    expect(DIPLOMACY_PANEL_LIMIT).toBe(12);
  });

  it("전체 화면 양피지 시트 안의 옛 가닥 본문은 양피지 색을 그대로 둔다", () => {
    const html = renderToStaticMarkup(
      createElement(DiplomacyThreadView, { thread: fixtureThread(), en: false, onBack: () => undefined, embedded: true }),
    );
    expect(html).toContain("data-diplomacy-thread");
    expect(html).toContain("#f7edd4");
  });
});
