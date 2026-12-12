import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileBriefBody } from "@/components/mobile/MobileBriefBody";
import type { WebBriefView } from "@/hooks/useWebBrief";

const brief: WebBriefView = {
  body: {
    thesis: "핵심 한 줄입니다.",
    summary: "요약 첫 문단입니다[1].",
    sections: [
      { id: "what", paragraphs: ["미국이 문서를 냈습니다[1]."] },
      { id: "independent", paragraphs: ["CSIS는 이렇게 썼습니다[2]."] },
      { id: "divide", paragraphs: ["갈리는 곳입니다."] },
      { id: "consensus", paragraphs: ["합의와 쟁점입니다."] },
      { id: "analysis", paragraphs: ["분석입니다."] },
    ],
    watch: ["첫 신호", "둘째 신호", "셋째 신호"],
    limits: ["한계 한 줄"],
  },
  sources: [
    { n: 1, kind: "official", org: "미국", title: "Readout", date: "2026년 10월 2일", url: "https://example.org/r", quote: null },
    { n: 2, kind: "research", org: "CSIS", title: "Outlook", date: "2026년 12월 9일", url: "https://example.org/o", quote: "The front is static." },
  ] as WebBriefView["sources"],
  loading: false,
  hasRemote: true,
  remoteSource: "claude",
  aiWritten: true,
};

const render = (over: Record<string, unknown> = {}) =>
  renderToString(createElement(MobileBriefBody, { en: false, brief, idPrefix: "t-src", ...over }));

describe("모바일 심층 본문", () => {
  it("웹과 같은 장 이름을 같은 순서로 그린다", () => {
    const html = render();
    const order = ["한 문단 요약", "무슨 일이 있었나", "독립 분석은 무엇이라고 하나", "큰 그림에서 기관들이 갈리는 곳", "어디까지가 합의이고 어디부터가 쟁점인가", "이 보고서를 쓴 쪽의 분석", "앞으로 확인할 신호", "이 보고서의 한계", "출처"];
    let at = -1;
    for (const label of order) {
      const next = html.indexOf(label, at + 1);
      expect(next, label).toBeGreaterThan(at);
      at = next;
    }
    expect(html).toContain("AI가 받아 둔 자료를 읽고 쓴 보고서입니다");
  });

  it("각주 [n]은 버튼이고, 출처 줄은 같은 번호의 id를 갖는다", () => {
    const html = render();
    expect(html).toContain('aria-label="source 1"');
    expect(html).toContain('id="t-src-1"');
    expect(html).toContain('id="t-src-2"');
    expect(html).toContain("The front is static.");
  });

  it("읽음을 모르는 원문이면 읽음 칸을 숨긴다", () => {
    expect(render()).not.toContain("읽음 표시");
    const html = render({ isSourceRead: (url: string) => (url.endsWith("/o") ? true : null), onSourceRead: () => {} });
    expect(html).toContain("읽음 ✓");
    expect(html).not.toContain("읽음 표시");
  });

  it("영어 화면은 한국어 틀 말을 남기지 않는다", () => {
    const html = render({ en: true, brief: { ...brief, body: { ...brief.body!, thesis: "x", summary: "Summary text[1].", sections: brief.body!.sections.map((s) => ({ ...s, paragraphs: ["Para."] })), watch: ["a", "b", "c"], limits: ["l"] }, sources: brief.sources.map((s) => ({ ...s, org: "US", date: "Dec 9, 2026" })) } });
    expect(html).toContain("What happened");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
