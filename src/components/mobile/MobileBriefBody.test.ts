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
      { id: "market", paragraphs: ["질문이 시장에서 움직였습니다[1]."] },
      { id: "empirical", paragraphs: ["실물 지표입니다."] },
      { id: "official", paragraphs: ["CSIS는 이렇게 썼습니다[2]."] },
      { id: "counter", paragraphs: ["반증 조건입니다."] },
      { id: "conclusion", paragraphs: ["결론입니다."] },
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
  insufficientEvidence: false,
  minSources: 3,
};

const render = (over: Record<string, unknown> = {}) =>
  renderToString(createElement(MobileBriefBody, { en: false, brief, idPrefix: "t-src", ...over }));

describe("모바일 심층 본문", () => {
  it("웹과 같은 논문형 6단 장 이름을 같은 순서로 그린다", () => {
    const html = render();
    const order = [
      "초록 (Abstract)",
      "문제 제기와 시장 가격 반영",
      "실물·거시 실증 근거",
      "1차 공식 문서와 연구기관 대조",
      "반론 및 대안 가설",
      "결론·검증 기준 및 참고문헌",
      "앞으로 확인할 신호",
      "이 보고서의 한계",
      "참고문헌",
    ];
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

  it("검증 근거가 부족하면 요약·장을 숨기고 부족하다고 밝히며 확인된 원문만 싣는다", () => {
    const html = render({
      brief: {
        ...brief,
        body: null,
        insufficientEvidence: true,
        aiWritten: false,
        hasRemote: false,
        remoteSource: null,
        sources: [
          { n: 1, kind: "research", org: "CSIS", title: "Outlook", date: "2026년 12월 9일", url: "https://example.org/o", quote: "The front is static.", bodySeen: false },
        ],
      },
    });
    expect(html).toContain("data-brief-insufficient");
    expect(html).toContain("요약을 생성하지 않았습니다");
    expect(html).toContain("검증된 본문·인용문이 있는 자료가 부족해 요약을 생성하지 않았습니다");
    expect(html).not.toContain("초록 (Abstract)");
    expect(html).toContain("The front is static.");
    expect(html).toContain("https://example.org/o");
  });

  it("영어 화면은 한국어 틀 말을 남기지 않는다", () => {
    const html = render({ en: true, brief: { ...brief, body: { ...brief.body!, thesis: "x", summary: "Summary text[1].", sections: brief.body!.sections.map((s) => ({ ...s, paragraphs: ["Para."] })), watch: ["a", "b", "c"], limits: ["l"] }, sources: brief.sources.map((s) => ({ ...s, org: "US", date: "Dec 9, 2026" })) } });
    expect(html).toContain("Thesis and market pricing");
    expect(html).toContain("Abstract");
    expect(html).toContain("References");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
