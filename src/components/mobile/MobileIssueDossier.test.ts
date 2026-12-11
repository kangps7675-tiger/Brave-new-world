import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileIssueDossierView } from "@/components/mobile/MobileIssueDossier";
import type { IssueMaterial } from "@/lib/issues/materials";
import type { IssueReport } from "@/lib/issues/report";
import type { IssueSummary } from "@/lib/issues/summary";
import type { Lineup } from "@/lib/issues/lineup";
import { issueById } from "@/lib/issues/registry";

const mat = (over: Partial<IssueMaterial> & Pick<IssueMaterial, "id">): IssueMaterial => ({
  issueId: "russia-ukraine",
  kind: "research",
  sourceId: "csis",
  source: "CSIS",
  title: "Winter front outlook",
  titleKo: "겨울 전선 전망",
  url: `https://example.org/${over.id}`,
  publishedAt: "2026-12-09T10:00:00Z",
  firstSeenAt: "2026-12-09T12:00:00Z",
  quote: "The front is static.",
  docKind: "",
  ...over,
});

const fresh = mat({ id: "a" });
const older = mat({ id: "b", kind: "official", sourceId: "us", source: "", title: "Readout", titleKo: "", publishedAt: "2026-10-02T00:00:00Z" });

const report: IssueReport = {
  id: "russia-ukraine",
  timeline: [{ ...fresh, threadIds: [] }, { ...older, threadIds: [] }],
  months: [
    { month: "2026-12", official: 0, research: 1 },
    { month: "2026-10", official: 1, research: 0 },
  ],
  fresh: { since: "2026-12-04T00:00:00Z", rows: [fresh] },
  freshThreads: [],
  momentum: { recent: { official: 0, research: 1 }, prior: { official: 1, research: 0 }, recentSources: 1, newSources: [], topSources: [{ source: "CSIS", count: 1 }] },
  emerging: { state: "thin", baseline: 2, threads: [] },
  links: [{ issueId: "iran-hormuz", shared: 1, examples: [{ title: "Drones", titleKo: "", url: "https://example.org/d", source: "CSIS", sourceId: "csis", kind: "research", publishedAt: "2026-12-01" }] }],
  recent90: 1,
  total: 2,
};

const summary: IssueSummary = {
  issueId: "russia-ukraine",
  lang: "ko",
  sentences: [{ text: "전선은 크게 움직이지 않았다.", refs: [1] }],
  sources: [{ n: 1, materialId: "a", title: "Winter front outlook", url: "https://example.org/a", source: "CSIS", publishedAt: "2026-12-09T10:00:00Z", kind: "research", quote: "" }],
  from: "2026-12-09T10:00:00Z",
  to: "2026-12-09T10:00:00Z",
  generatedAt: "2026-12-10T00:00:00Z",
  model: "test",
};

const lineup: Lineup = {
  month: "2026-12",
  basisMonth: "2026-11",
  complete: true,
  entries: [{ id: "russia-ukraine", slot: "fixed", how: null, sources: 0, items: 0, orgs: [] }],
};

const render = (over: Record<string, unknown> = {}) =>
  renderToString(
    createElement(MobileIssueDossierView, {
      en: false,
      issueId: "russia-ukraine",
      lineup,
      nextIssue: issueById("iran-hormuz"),
      onOpenIssue: () => {},
      onBackToList: () => {},
      isRead: () => false,
      markRead: () => {},
      loaded: { state: "ok", report, seenBefore: null },
      summary,
      ...over,
    }),
  );

describe("모바일 장기 사안 보고서", () => {
  it("웹과 같은 차례를 휴대폰 폭으로 그린다", () => {
    const html = render();
    expect(html).toContain("러시아-우크라이나 전쟁");
    expect(html).toContain("고정");
    expect(html).toContain("왜 이 사안인가");
    expect(html).toContain("고정 자리: 아래 연례 평가 보고서가 다루는 사안이라");
    expect(html).toContain("짧은 요약");
    expect(html).toContain("AI 요약");
    expect(html).toContain("전선은 크게 움직이지 않았다.");
    expect(html).toContain("지난번 이후 바뀐 점");
    expect(html).toContain("향후 파장: 판단 재료");
    expect(html).toContain("다른 사안과 얽힘");
    expect(html).toContain("쌓인 자료");
    expect(html).toContain("이어서 읽기");
    expect(html).toContain("이란 핵·호르무즈");
  });

  it("섹션마다 줄글 한 문단이 먼저 나온다", () => {
    const html = render();
    expect(html.match(/data-issue-prose/g)?.length).toBe(4);
    expect(html).toContain("가장 최근 자료는 CSIS가 2026년 12월 9일 낸 「겨울 전선 전망」입니다.");
    expect(html).toContain("이 사안에는 2026년 10월 2일 자료부터 모두 2건이 쌓였습니다.");
  });

  it("최근 달만 펼치고 이전 달은 접는다", () => {
    const html = render();
    expect(html).toMatch(/<div[^>]*data-issue-month="2026-12"/);
    expect(html).toMatch(/<details[^>]*data-issue-month="2026-10"/);
  });

  it("자료 줄은 날짜 칸을 앞에 두고 번역 제목을 쓴다", () => {
    const html = render();
    expect(html).toContain("12.09");
    expect(html).toContain("겨울 전선 전망");
    expect(html).toContain("새 자료");
  });

  it("요약이 없으면 칸을 숨긴다", () => {
    const html = render({ summary: null });
    expect(html).not.toContain("AI 요약");
    expect(html).toContain("짧은 요약만 AI가 썼고");
  });

  it("수집 전이면 그렇다고 적는다", () => {
    const html = render({ loaded: { state: "missing" } });
    expect(html).toContain("장기 사안 자료 모으기가 아직 시작되지 않았습니다");
    expect(html).not.toContain("향후 파장");
  });

  it("영어 화면은 한국어를 남기지 않는다", () => {
    const html = render({ en: true, summary: null });
    expect(html).toContain("Russia-Ukraine war");
    expect(html).toContain("What changed since last time");
    expect(html).not.toContain("지난번 이후");
    expect(html).not.toContain("쌓인 자료");
  });
});
