import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LineageArticleInput } from "@/lib/news/sourceLineage";
import { SourceLineageBlock } from "./SourceLineageBlock";

const T0 = Date.parse("2026-12-20T08:00:00Z");
const MIN = 60_000;

function article(over: Partial<LineageArticleInput> = {}): LineageArticleInput {
  return {
    title: "Missile strike hits power plant in Kyiv",
    url: "https://reuters.example/kyiv-1",
    source: "Reuters",
    at: T0,
    tier: 1,
    label: null,
    ...over,
  };
}

function html(articles: readonly LineageArticleInput[], en = false): string {
  return renderToStaticMarkup(createElement(SourceLineageBlock, { articles, en })).replace(/<!--\s*-->/g, "");
}

describe("SourceLineageBlock — 사건 파일·속보·공식 문서 묶음의 보도 선후 관측", () => {
  it("최초 관측·경과·관계·시각 미확인을 그리고 원문 링크를 건다", () => {
    const out = html([
      article(),
      article({
        title: "Kyiv power plant hit by missiles, officials say",
        url: "https://reuters.example/kyiv-follow",
        at: T0 + 12 * MIN,
      }),
      article({
        title: "Strike reported at power plant",
        url: "https://ap.example/kyiv-1",
        source: "AP",
        at: T0 + 40 * MIN,
      }),
      article({
        title: "No timestamp report",
        url: "https://afp.example/unknown",
        source: "AFP",
        at: Number.NaN,
      }),
    ]);

    expect(out).toContain("data-source-lineage");
    expect(out).toContain("보도 선후 관측 · 공개 발행 시각 기준");
    expect(out).toContain("최초 관측");
    expect(out).toContain("12-20 08:00 UTC");
    expect(out).toContain("+12분");
    expect(out).toContain("같은 출처 후속");
    expect(out).toContain("+40분");
    expect(out).toContain("유사 제목");
    expect(out).toContain("겹친 제목 낱말");
    expect(out).toContain("시각 미확인");
    expect(out).toContain("No timestamp report");
    expect(out).toContain('href="https://reuters.example/kyiv-1"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain("data-source-lineage-earliest");
    expect(out).toContain('data-source-lineage-relation="same-outlet"');
    expect(out).toContain("data-source-lineage-unknown-item");
    // 단정·매매 문구는 화면 출력에도 없다
    for (const banned of ["베꼈다", "복붙", "표절", "매수", "매도", "목표가", "투자의견"]) {
      expect(out).not.toContain(banned);
    }
  });

  it("시각이 확인된 기사가 없으면 최초 관측 없이 시각 미확인만 그린다", () => {
    const out = html([article({ title: "Undated report", url: "https://a.example/1", at: null })]);
    expect(out).toContain("data-source-lineage-unknown");
    expect(out).toContain("시각 미확인");
    expect(out).not.toContain("data-source-lineage-earliest");
    expect(out).not.toContain("data-source-lineage-follow");
  });

  it("기사가 없으면 아무것도 그리지 않는다", () => {
    expect(html([])).toBe("");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const out = html(
      [
        article(),
        article({
          title: "Strike reported at power plant",
          url: "https://ap.example/kyiv-1",
          source: "AP",
          at: T0 + 40 * MIN,
        }),
        article({ title: "Undated report", url: "https://afp.example/1", source: "AFP", at: null }),
      ],
      true,
    );
    expect(out).toContain("Report order · public publication times");
    expect(out).toContain("Earliest observed");
    expect(out).toContain("+40m");
    expect(out).toContain("Time not confirmed");
    expect(out).not.toMatch(/[가-힣]/);
  });

  it("http(s)가 아닌 주소는 링크로 그리지 않는다", () => {
    const out = html([article({ url: "javascript:alert(1)" })]);
    expect(out).not.toContain("javascript:");
    expect(out).not.toContain("<a ");
  });
});
