import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EvidenceBreakdown } from "@/components/globe/EvidenceBreakdown";
import { buildEvidenceBreakdown } from "@/lib/crossCheck/evidenceBreakdown";
import type { RelatedArticle } from "@/lib/officialDocs/match";

const AT = Date.parse("2027-01-02T06:00:00Z");

const articles: RelatedArticle[] = [
  {
    title: "Al Udeid air base struck by missiles",
    url: "https://example.com/reuters-1",
    source: "Reuters",
    at: AT,
    tier: 1,
    label: null,
    labelEn: null,
    summary: "",
    outletVetted: true,
  },
  {
    title: "Al Udeid air base struck by missiles (Reuters)",
    url: "https://example.com/local-1",
    source: "Local Daily",
    at: AT + 600_000,
    tier: 2,
    label: null,
    labelEn: null,
    summary: "",
    outletVetted: true,
  },
  {
    title: "Officials deny Al Udeid air base was struck by missiles",
    url: "https://example.com/ap-1",
    source: "Associated Press",
    at: AT + 900_000,
    tier: 1,
    label: null,
    labelEn: null,
    summary: "",
    outletVetted: true,
  },
];

function render(en: boolean, list: RelatedArticle[] = articles): string {
  const breakdown = buildEvidenceBreakdown({
    anchorTitle: "Missile attack on Al Udeid air base",
    info: { verdict: "confirmed", independentCount: 2, wireMerged: 1, unvettedCount: 0, partyOnly: false },
    articles: list,
    en,
  });
  return renderToStaticMarkup(createElement(EvidenceBreakdown, { en, breakdown }));
}

describe("EvidenceBreakdown — 교차근거 뜯어보기 컴포넌트", () => {
  it("출처별 줄과 상태 배지·원문 링크·판정 규칙을 그린다", () => {
    const html = render(false);
    expect(html).toContain('data-evidence-breakdown="3"');
    expect(html).toContain('data-evidence-verdict="confirmed"');
    expect(html).toContain("교차근거 뜯어보기");
    expect(html).toContain("왜 이 판정인가");
    expect(html).toContain("독립 매체 2곳 이상");
    expect(html).toContain("일치");
    expect(html).toContain("차이·충돌");
    expect(html).toContain("통신사 전재");
    expect(html).toContain('href="https://example.com/reuters-1"');
    expect(html).toContain('href="https://example.com/ap-1"');
    expect(html).toContain("2027-01-02 06:00 UTC");
    expect(html).toContain("원문 열기");
    // 부인 표현이 있는 AP 기사는 충돌로 표시
    expect(html).toContain('data-evidence-status="conflict"');
  });

  it("기사가 없으면 «대조할 다른 출처가 아직 없습니다 — 미확인»을 보여 준다", () => {
    const html = render(false, []);
    expect(html).toContain('data-evidence-breakdown="0"');
    expect(html).toContain("data-evidence-breakdown-empty");
    expect(html).toContain("미확인");
    expect(html).not.toContain("data-evidence-rows");
  });

  it("영어 화면은 영어 라벨로 선다", () => {
    const html = render(true);
    expect(html).toContain("Cross-check breakdown");
    expect(html).toContain("Why this verdict");
    expect(html).toContain("Open source");
    expect(html).toContain("Differs");
  });

  it("모달 두 곳(노트 보고서·사건 파일)에 배선돼 있다", () => {
    const note = readFileSync(join(__dirname, "./FlashNoteReportModal.tsx"), "utf8");
    expect(note).toContain("<EvidenceBreakdown");
    expect(note).toContain("buildEvidenceBreakdown(");
    expect(note).toContain("verdict.articles");
    const dossier = readFileSync(join(__dirname, "./ParchmentDossier.tsx"), "utf8");
    expect(dossier).toContain("<EvidenceBreakdown");
    expect(dossier).toContain("verdict.articles");
    // 새 번역·AI 호출 없음
    expect(note).not.toMatch(/fetch\s*\(/);
    expect(dossier).not.toMatch(/translate-text/);
  });
});
