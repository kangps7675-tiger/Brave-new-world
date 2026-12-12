import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileIssueDossierView } from "@/components/mobile/MobileIssueDossier";
import type { IssueMaterial } from "@/lib/issues/materials";
import type { IssueReport } from "@/lib/issues/report";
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
      ...over,
    }),
  );

describe("모바일 장기 사안 보고서", () => {
  it("웹 사이드바와 같은 차례를 휴대폰 폭으로 그린다", () => {
    const html = render();
    expect(html).toContain("러시아-우크라이나 전쟁");
    expect(html).toContain("고정");
    expect(html).toContain("왜 이 사안인가");
    expect(html).toContain("고정 자리: 아래 연례 평가 보고서가 다루는 사안이라");
    expect(html).toContain("data-brief-thesis");
    const order = [
      "지난번 이후",
      "한 문단 요약",
      "무슨 일이 있었나",
      "독립 분석은 무엇이라고 하나",
      "큰 그림에서 기관들이 갈리는 곳",
      "어디까지가 합의이고 어디부터가 쟁점인가",
      "이 보고서를 쓴 쪽의 분석",
      "이 보고서의 한계",
      "출처",
      "보고서에 쓴 숫자",
      "쌓인 자료",
      "이어서 읽기",
    ];
    let at = -1;
    for (const label of order) {
      const next = html.indexOf(label, at + 1);
      expect(next, label).toBeGreaterThan(at);
      at = next;
    }
    expect(html).toContain("다른 사안과 얽힘");
    expect(html).toContain("이란 핵·호르무즈");
  });

  it("본문은 받기 전에도 쌓인 자료로 세운 글을 보이고, 출처에 원문을 단다", () => {
    const html = render();
    expect(html).toContain("data-mobile-brief");
    expect(html).toContain("규칙에 따라 이은 보고서");
    expect(html).toContain('id="issue-src-1"');
    expect(html).toContain("원문 열기");
    // 쌓인 자료에 있는 원문이라 출처 줄에서도 읽음 표시를 할 수 있다
    expect(html).toContain("읽음 표시");
    expect(html).toContain("https://example.org/a");
    // 따로 붙던 AI 짧은 요약은 없다(본문이 그 자리를 맡는다)
    expect(html).not.toContain("AI 요약");
  });

  it("지난번 이후·숫자·쌓인 자료는 줄글 한 문단이 먼저 나온다", () => {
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

  it("수집 전이면 그렇다고 적는다", () => {
    const html = render({ loaded: { state: "missing" } });
    expect(html).toContain("장기 사안 자료 모으기가 아직 시작되지 않았습니다");
    expect(html).not.toContain("data-mobile-brief");
  });

  it("영어 화면은 한국어를 남기지 않는다", () => {
    const html = render({ en: true });
    expect(html).toContain("Russia-Ukraine war");
    expect(html).toContain("Since you last looked");
    expect(html).toContain("Counts behind the report");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
