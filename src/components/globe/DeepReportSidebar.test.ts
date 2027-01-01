import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString, renderToStaticMarkup } from "react-dom/server";
import type { TraderIntelRaw } from "@/lib/insight/traderBrief";
import { ANNUAL_REPORTS } from "@/data/annualReports";
import {
  closeAnnualReport,
  getAnnualReportState,
  openAnnualReport,
  resetAnnualReport,
} from "@/lib/annualReportStore";

/** 실시간 로더를 시험 안에서 바꿔 끼운다 — SSR에서는 fetch 효과가 돌지 않는다 */
const live = vi.hoisted(() => ({
  value: { raw: null as TraderIntelRaw | null, now: Date.parse("2026-12-19T07:20:00Z"), state: "loading" as "loading" | "ready" | "failed" },
}));
vi.mock("@/hooks/useLiveBriefIntel", () => ({ useLiveBriefIntel: () => live.value }));

import { DeepAnnualReportList, DeepReportSidebar } from "@/components/globe/DeepReportSidebar";

const rawLive = (): TraderIntelRaw => ({
  polymarket: {
    markets: [
      {
        id: "m1",
        eventId: "e1",
        eventSlug: "s1",
        eventTitle: "Strait of Hormuz",
        question: "Will Iran close the Strait of Hormuz by January 31?",
        tags: "Geopolitics",
        topic: "conflict",
        probability: 0.34,
        change24h: 0.124,
        volume24h: 1_200_000,
        liquidity: 50_000,
        endDate: "2027-01-31T00:00:00.000Z",
        daysToClose: 43,
        tokenId: "1",
        noTokenId: "2",
        conditionId: "0xm1",
        url: "https://polymarket.com/event/m1",
        focus: null,
        theater: null,
        keywordIds: [],
        subjects: { ko: [], en: [] },
        evidence: null,
        resolution: null,
      },
    ],
  },
  kalshi: { matches: [{ polymarketId: "m1", spreadPp: 7.0, kalshiProbability: 0.27, url: "https://kalshi.com/markets/hormuz" }] },
  evidence: {},
  portwatch: { transits: { "choke-hormuz": { changePct: 41.0, recentAvg: 21.0, baselineAvg: 15.0, latestDate: "2026-12-17" } } },
  euGas: { ok: true, eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2026-12-17" } },
  powerGrid: { ok: true, markets: [] },
  treasury: { ok: true, auctions: [] },
  dollarLiquidity: { ok: true, net: { ok: true, weeklyDrainBn: 97.5, direction: "drain" }, tga: { ok: true, value: 902.9 }, rrp: { ok: true, value: 0.47 } },
  macroDesk: { ok: true, indicators: [] },
  officialRecords: { ok: true, records: [] },
});

const render = (props: Record<string, unknown> = {}) =>
  renderToString(
    createElement(DeepReportSidebar, {
      en: false,
      onClose: () => {},
      ...props,
    }),
  );

describe("웹 심층 보고서 사이드바 — 실시간 논문 · 연례보고서 (아카이브 제거)", () => {
  it("기본 지면은 실시간 논문 탭이고, 연례보고서 탭이 함께 선다 — 아카이브 탭·사안 선택은 없다", () => {
    live.value = { raw: null, now: Date.parse("2026-12-19T07:20:00Z"), state: "loading" };
    const html = render();
    expect(html).toContain("data-deep-report-sidebar");
    expect(html).toContain("PDF 저장 · 인쇄");
    expect(html).toContain("실시간 논문");
    expect(html).toContain("연·월례보고서");
    expect(html).not.toContain("아카이브");
    expect(html).not.toContain("deep-report-pick");
    expect(html).not.toContain("사안 고르기");
    // 실시간 탭이 눌린 상태로 시작한다
    expect(html).toMatch(/aria-pressed="true"[^>]*>실시간 논문</);
    expect(html).toContain("실시간 시장·실물·거시 스냅샷을 불러오는 중입니다");
    // 장기 사안 보고서가 첫 화면을 차지하지 않는다
    expect(html).not.toContain("1. 무슨 일이 있었나");
  });

  it("실시간 자료를 받지 못하면 연례보고서 탭을 안내한다", () => {
    live.value = { raw: null, now: Date.parse("2026-12-19T07:20:00Z"), state: "failed" };
    const html = render();
    expect(html).toContain("지금은 실시간 급변·지표 자료를 받지 못했습니다");
    expect(html).toContain("연·월례보고서 열기");
    expect(html).not.toContain("아카이브");
  });

  it("실시간 자료가 오면 논문형 6단(초록·1~5장·참고문헌)으로 첫 화면을 그린다", () => {
    live.value = { raw: rawLive(), now: Date.parse("2026-12-19T07:20:00Z"), state: "ready" };
    const html = render();
    expect(html).toContain("Will Iran close the Strait of Hormuz by January 31?");
    expect(html).toContain("실시간 논문형 심층 보고서");
    expect(html).toContain("2026-12-19 16:20 KST");
    expect(html).toContain("Polymarket");
    expect(html).toContain("34.0%");
    expect(html).toContain("+12.4%p");
    expect(html).toContain("초록 (Abstract)");
    expect(html).toContain("1. 문제 제기와 시장 가격 반영");
    expect(html).toContain("2. 실물·거시 실증 근거");
    expect(html).toContain("3. 1차 공식 문서와 연구기관 대조");
    expect(html).toContain("4. 반론 및 대안 가설");
    expect(html).toContain("5. 결론·검증 기준 및 참고문헌");
    expect(html).toContain("참고문헌");
    expect(html).toContain("이 보고서의 한계");
    // 실시간 수치는 번호 근거와 함께 본문에 선다
    expect(html).toContain("deep-src-1");
    expect(html).toContain('aria-label="source 1"');
    expect(html).toContain("https://polymarket.com/event/m1");
    expect(html).toContain("IMF PortWatch");
    expect(html).toContain("+41.0%");
  });

  it("영어 화면은 한국어 머리 문구를 남기지 않는다", () => {
    live.value = { raw: rawLive(), now: Date.parse("2026-12-19T07:20:00Z"), state: "ready" };
    const html = render({ en: true });
    expect(html).toContain("Print / PDF");
    expect(html).toContain("Contents");
    expect(html).toContain("Live paper");
    expect(html).toContain("Annual &amp; monthly");
    expect(html).toContain("Abstract");
    expect(html).toContain("Thesis and market pricing");
    expect(html).toContain("Counter-thesis and falsification");
    expect(html).toContain("References");
    expect(html).toContain("Limits of this report");
    expect(html).not.toContain("PDF 저장 · 인쇄");
    expect(html).not.toContain("연례보고서");
  });

  it("소스: 아카이브·장기 사안·사건 심층 보고 잔재가 없다", () => {
    const src = readFileSync(new URL("./DeepReportSidebar.tsx", import.meta.url), "utf8");
    expect(src).not.toContain('"아카이브"');
    expect(src).not.toContain("IssueArchive");
    expect(src).not.toContain("IssueDossier");
    expect(src).not.toContain("initialIssueId");
    expect(src).not.toContain("initialAnchor");
    expect(src).not.toContain("buildCaseSheet");
    // 연례보고서 탭은 기존 데이터·기존 노트 창을 그대로 쓴다
    expect(src).toContain("ANNUAL_REPORTS");
    expect(src).toContain("openAnnualReport");
    expect(src).toContain("setTab(\"annual\")");
  });
});

describe("연·월례보고서 지면 — 카드 목록 (가짜 데이터 0건)", () => {
  it("src/data/annualReports 연례 5종과 월례 노트를 그대로 카드로 보여 준다", () => {
    expect(ANNUAL_REPORTS.map((r) => r.id)).toEqual(expect.arrayContaining([
      "cfr-pps-2027",
      "odni-ata-2026",
      "uscc-annual-2026",
      "sipri-yearbook-2026",
      "usgs-mcs-2026",
      "csis-first-battle-2023",
    ]));
    const html = renderToStaticMarkup(createElement(DeepAnnualReportList, { en: false }));
    // 연례 보고서와 월례 기획보고서 두 갈래로 나뉜다
    expect(html).toContain('data-deep-cadence="annual"');
    expect(html).toContain('data-deep-cadence="monthly"');
    expect(html).toContain("월례 기획보고서");
    expect(html).toContain("data-deep-annual");
    for (const report of ANNUAL_REPORTS) {
      expect(html).toContain(`data-deep-annual-open="${report.id}"`);
      expect(html).toContain(report.titleKo);
      expect(html).toContain(report.cardLine);
      expect(html).toContain(report.publishedOn);
    }
    expect(html).toContain("CFR");
    expect(html).toContain("ODNI");
    expect(html).toContain("USCC");
    expect(html).toContain("SIPRI");
    expect(html).toContain("USGS");
  });

  it("영어 화면은 영문 제목과 조직 약칭만 적는다", () => {
    const html = renderToStaticMarkup(createElement(DeepAnnualReportList, { en: true }));
    for (const report of ANNUAL_REPORTS) {
      expect(html).toContain(report.titleEn.replace(/'/g, "&#x27;"));
      expect(html).toContain(`data-deep-annual-open="${report.id}"`);
    }
    expect(html).toContain("Note in Korean");
    expect(html).not.toContain("싱크탱크");
    expect(html).not.toContain("보고서 노트 열기");
  });

  it("카드를 누르면 기존 AnnualReportNoteModal 노트 창 상태가 열린다", () => {
    resetAnnualReport();
    expect(openAnnualReport("sipri-yearbook-2026", 1234)).toBe(true);
    expect(getAnnualReportState()).toEqual({ id: "sipri-yearbook-2026", at: 1234 });
    closeAnnualReport();
    expect(getAnnualReportState()).toBeNull();
    // 없는 id는 열지 않는다
    expect(openAnnualReport("nope")).toBe(false);
  });
});
