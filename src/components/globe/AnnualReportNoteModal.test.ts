import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, beforeEach } from "vitest";
import { AnnualReportNoteSheet, HighlightedQuote } from "./AnnualReportNoteModal";
import { LiveFlashDesk } from "./LiveFlashDesk";
import { SignalDrawerSections } from "./desk/SignalDrawerSections";
import { CFR_PPS_2027 } from "@/data/annualReports/cfrPps2027";
import { ANNUAL_REPORTS } from "@/data/annualReports";
import {
  closeAnnualReport,
  getAnnualReportState,
  openAnnualReport,
  resetAnnualReport,
} from "@/lib/annualReportStore";

function render(core = false): string {
  return renderToStaticMarkup(
    createElement(AnnualReportNoteSheet, { lang: "ko", report: CFR_PPS_2027, onClose: () => {}, initialCoreOnly: core }),
  );
}

describe("연례 보고서 노트 창", () => {
  beforeEach(() => resetAnnualReport());

  it("조사 개요·3×3 격자·노트 묶음·한계가 나온다", () => {
    const html = render();
    expect(html).toContain("data-annual-method");
    expect(html).toContain("약 650명");
    expect((html.match(/data-annual-grid-cell=/g) ?? []).length).toBe(9);
    expect(html).toContain("보고서가 내다본 내년");
    expect(html).toContain('data-annual-section="limits"');
    expect(html).toContain("#page=15");
  });

  it("지난해판과 맞댄 표와 칸 안 이동 표시가 나온다", () => {
    const html = render();
    expect(html).toContain("data-annual-moves");
    expect(html).toContain("2026년판과 맞대 보면");
    expect(html).toContain('data-annual-move="yemen"');
    expect(html).toContain("II→I등급");
    expect(html).toContain("신규");
    expect(render(true)).not.toContain("data-annual-moves");
  });

  it("지도에서 보기: onFlyTo가 있을 때만 이름이 단추가 되고, 장소 없는 건은 글자로 둔다", () => {
    const withFly = renderToStaticMarkup(
      createElement(AnnualReportNoteSheet, { lang: "ko", report: CFR_PPS_2027, onClose: () => {}, onFlyTo: () => {} }),
    );
    expect(withFly).toContain('data-annual-fly="ru-ua"');
    expect(withFly).not.toContain('data-annual-fly="ai-cyber"');
    expect(withFly).not.toContain('data-annual-fly="terror"');
    expect(render()).not.toContain("data-annual-fly");
  });

  it("30초 핵심만 켜면 핵심 줄과 한계만 남는다", () => {
    const html = render(true);
    expect(html).not.toContain("data-annual-method");
    expect(html).toContain('data-annual-note="ukraine-top"');
    expect(html).not.toContain('data-annual-note="tier-one"');
    expect(html).toContain('data-annual-section="limits"');
  });

  it("형광펜은 별표로 감싼 인용 대목에만 칠한다", () => {
    const html = renderToStaticMarkup(createElement(HighlightedQuote, { text: "a **b** c" }));
    expect(html).toContain("<mark");
    expect(html.match(/<mark/g)).toHaveLength(1);
    expect(render()).not.toContain("**");
  });

  it("스토어는 노트가 있는 id만 연다", () => {
    expect(openAnnualReport("없는-id")).toBe(false);
    expect(getAnnualReportState()).toBeNull();
    expect(openAnnualReport("cfr-pps-2027", 5)).toBe(true);
    expect(getAnnualReportState()).toEqual({ id: "cfr-pps-2027", at: 5 });
    closeAnnualReport();
    expect(getAnnualReportState()).toBeNull();
  });
});

describe("보고서함 · 연례 보고서 노트 선반", () => {
  const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
  // 2026-12-26: 보고서함 선반은 우측에서 하단 서랍 「자료·보고서」 → 「보고서함」 알약으로 옮겼다
  const renderDesk = (lang: "ko" | "en") =>
    renderToStaticMarkup(
      createElement(SignalDrawerSections, {
        lang,
        items: [],
        shipIds: new Set<string>(),
        onSelect: () => undefined,
        pill: "shelf",
        showCategoryTabs: false,
      }),
    );

  it("하단 서랍 「보고서함」 알약 맨 위에 선반이 서고 카드를 누르면 연다", () => {
    const html = renderDesk("ko");
    expect(html).toContain("data-annual-report-shelf");
    expect(html).toContain("연례 보고서 노트");
    expect(html).toContain('data-annual-report-open="cfr-pps-2027"');
    expect(html).toContain("2027년 주시할 충돌 30건 설문");
    // 선반이 보고서함 패널 안에 있고, 공식 원문 줄보다 먼저다
    const shelf = html.indexOf("data-annual-report-shelf");
    expect(shelf).toBeGreaterThan(0);
    const strip = html.indexOf("data-official-records-strip");
    if (strip > 0) expect(shelf).toBeLessThan(strip);
    // 아카이브는 넣지 않는다
    expect(html).not.toContain("data-archive");
  });

  it("영문 화면에서도 선반이 서고 보고서 제목은 영문으로 쓴다", () => {
    const html = renderDesk("en");
    expect(html).toContain("data-annual-report-shelf");
    expect(html).toContain("Annual report notes");
    expect(html).toContain("Preventive Priorities Survey 2027");
  });

  it("첫 진입에 저절로 열지 않는다 — 자동 열기 감시자가 없다", () => {
    const dashboard = read("../GlobeDashboard.tsx");
    expect(dashboard).not.toContain("AnnualReportReleaseWatcher");
    expect(dashboard).not.toContain("annualReportRelease");
    // 도크 싱크탱크 패널에는 선반을 두지 않는다(보고서함 하나)
    expect(read("./ThinkTankFeedPanel.tsx")).not.toContain("data-annual-report-shelf");
    expect(read("./ThinkTankFeedPanel.tsx")).not.toContain("openAnnualReport");
  });
});

describe("격자 없는 보고서", () => {
  it("격자·지난해판 표 없이 조사 개요와 노트 묶음이 나오고 저자 한 줄이 붙는다", () => {
    for (const report of ANNUAL_REPORTS.filter((r) => r.contingencies.length === 0)) {
      const html = renderToStaticMarkup(createElement(AnnualReportNoteSheet, { lang: "ko", report, onClose: () => {} }));
      expect(html).not.toContain("data-annual-grid-cell");
      expect(html).not.toContain("data-annual-moves");
      expect(html).toContain("data-annual-method");
      expect(html).toContain("data-annual-author-note");
      expect(html).toContain('data-annual-section="results"');
      expect(html).toContain('data-annual-section="limits"');
      expect(html).not.toContain("설문 결과는 전문가 의견");
    }
  });
});

