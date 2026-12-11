import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { DeepReportSidebar } from "@/components/globe/DeepReportSidebar";
import type { StackItem } from "@/lib/incidentStack/build";

const item: StackItem = {
  id: "flash-deep-1",
  source: "liveua",
  at: Date.parse("2026-12-09T10:00:00Z"),
  title: "자포리자 오리히우 점령 주장과 반박",
  place: "우크라이나 자포리자",
  lat: 47.56,
  lng: 35.78,
  sea: null,
  detail: "러시아 측이 오리히우 점령을 주장했고 우크라이나 측이 반박했다.",
};

const newsPool = [
  {
    id: "news-kp",
    title: item.title,
    link: "https://example.org/kp",
    source: "kyivpost",
    publisher: "Kyiv Post",
    pubDate: "2026-12-09T09:00:00Z",
    theater: "russia-ukraine" as const,
    trustTier: 1 as const,
    summary: "러시아 측이 오리히우 점령을 주장했고 우크라이나 측이 반박했다.",
  },
];

const render = (props: Record<string, unknown> = {}) =>
  renderToString(
    createElement(DeepReportSidebar, {
      en: false,
      items: [item],
      newsPool,
      initialAnchor: { kind: "case", id: item.id },
      onClose: () => {},
      ...props,
    }),
  );

describe("웹 심층 보고서 사이드바 렌더 스모크", () => {
  it("안내 상자·목차·줄글 다섯 장·출처가 한 화면에 선다", () => {
    const html = render();
    expect(html).toContain("data-deep-report-sidebar");
    expect(html).toContain("PDF 저장 · 인쇄");
    expect(html).toContain("받아 둔 자료를 규칙에 따라 이어 붙인 보고서입니다");
    expect(html).toContain("목차");
    expect(html).toContain("한 문단 요약");
    expect(html).toContain("1. 무슨 일이 있었나");
    expect(html).toContain("2. 독립 분석은 무엇이라고 하나");
    expect(html).toContain("5. 이 보고서를 쓴 쪽의 분석");
    expect(html).toContain("이 보고서의 한계");
    expect(html).toContain("출처");
    expect(html).toContain("자포리자 오리히우 점령 주장과 반박");
  });

  it("각주 번호와 출처 목록이 이어지고 근거 URL을 단다", () => {
    const html = render();
    // 폴백 첫 문장은 첫 보도 제목에 [1]을 붙인다
    expect(html).toContain("deep-src-1");
    expect(html).toContain('aria-label="source 1"');
    expect(html).toContain("근거 URL");
    expect(html).toContain("https://example.org/kp");
    expect(html).toContain("Kyiv Post");
  });

  it("근거가 하나도 없으면 출처 칸에 없다고 적는다", () => {
    const html = render({ newsPool: [] });
    expect(html).toContain("이 사안에 붙은 근거가 없습니다");
  });

  it("좌표가 있으면 위성 전/후 사진을 싣고, 없으면 사진 칸을 열지 않는다", () => {
    expect(render()).toContain("위성 관측 · 전 / 후");
    const withoutCoords = render({
      items: [{ ...item, lat: Number.NaN, lng: Number.NaN }],
    });
    expect(withoutCoords).not.toContain("위성 관측 · 전 / 후");
  });

  it("영어 화면은 한국어 머리 문구를 남기지 않는다", () => {
    const html = render({ en: true });
    expect(html).toContain("Print / PDF");
    expect(html).toContain("Contents");
    expect(html).toContain("What happened");
    expect(html).toContain("Limits of this report");
    expect(html).not.toContain("PDF 저장 · 인쇄");
  });
});
