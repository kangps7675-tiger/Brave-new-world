import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HistoricalReactionView, HistoricalReactionSummary } from "./HistoricalReactionSummary";
import { FLOW_FACT_DISCLAIMER, containsFlowAdviceWording } from "@/lib/flowFacts";
import { buildHistoricalReactionTable, type ReactionAssetClassId } from "@/lib/historicalReaction";
import type { LabelLanguage } from "@/lib/layerPrefs";

const TABLE = buildHistoricalReactionTable();

function render(highlight: ReactionAssetClassId | null, lang: LabelLanguage = "ko"): string {
  return renderToStaticMarkup(
    createElement(HistoricalReactionView, { table: TABLE, highlight, lang }),
  );
}

function visibleText(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe("HistoricalReactionView — SSR 렌더", () => {
  it("자산군별 표(원유·통화·주가지수·해상 운임)와 D+7·D+30 중앙값·범위·상승·하락 횟수를 렌더한다", () => {
    const html = render("oil");
    expect(html).toContain("data-historical-reaction-panel");
    expect(html).toContain('data-historical-reaction-highlight="oil"');
    expect(html).toContain("과거 유사 사건 실측 반응");
    expect(html).toContain("1973–2023");

    for (const id of ["oil", "currency", "equity", "freight"]) {
      expect(html).toContain(`data-historical-reaction-row="${id}"`);
      expect(html).toContain(`data-historical-reaction-cases="${id}"`);
    }
    expect(html).toContain('data-historical-reaction-row="oil" data-historical-reaction-highlighted="1"');
    expect(html).not.toContain('data-historical-reaction-row="currency" data-historical-reaction-highlighted="1"');

    // 원유 D+7: 표본 7건, 중앙값 -2.7%, 범위 -31.0% ~ +16.2%, 상승 3 · 하락 4
    expect(html).toContain("-2.7%");
    expect(html).toContain("(-31.0% ~ +16.2%)");
    expect(html).toContain("표본 7건 · 상승 3 · 하락 4");
    // 원유 D+30: 표본 8건, 중앙값 -5.2%, 범위 -39.4% ~ +301.7%, 상승 3 · 하락 5
    expect(html).toContain("-5.2%");
    expect(html).toContain("(-39.4% ~ +301.7%)");
    expect(html).toContain("표본 8건 · 상승 3 · 하락 5");

    // 표본 부족 자산군은 통계를 지어내지 않는다
    expect(html).toContain("D+7: 실측 1건 — 표본 부족으로 통계 미산출");
    expect(html).toContain("D+30: 단일 변동률 없음 — 해당 자료 없음");

    // 사례·기간·반례
    expect(html).toContain("8건 · 1973–2022");
    expect(html).toContain("확전 6 · 불발·되돌림 2");
    expect(html).toContain("불발·되돌림 반례 2건");
  });

  it("강조한 자산군의 사례별 실측을 펼쳐 보여 주고 D+7 기준·출처를 붙인다", () => {
    const html = render("oil");
    expect(html).toContain('<details data-historical-reaction-cases="oil" open=""');
    expect(html).toContain('data-historical-reaction-case="gulf-war-1991"');
    expect(html).toContain('data-historical-reaction-case="abqaiq-2019"');
    expect(html).toContain("D+7 -31.0%");
    expect(html).toContain("D+30 -39.4%");
    expect(html).toContain("1월 16일 $30.28 → 1월 24일 $20.90");
    expect(html).toContain('data-historical-reaction-outcome="deescalated"');
    expect(html).toContain("https://fred.stlouisfed.org/series/DCOILBRENTEU");
  });

  it("고지가 위아래 두 번 붙고 하단에 표본 기준·예측 아님을 적는다", () => {
    const html = render("oil");
    expect(html).toContain('data-historical-reaction-disclaimer="top"');
    expect(html).toContain('data-historical-reaction-disclaimer="bottom"');
    expect(countOccurrences(html, FLOW_FACT_DISCLAIMER.ko)).toBe(2);
    expect(html).toContain("미래 결과를 예측하지 않습니다");
    expect(html).toContain("표본 2건 미만은 통계를 내지 않고");
    expect(html).toContain("1970년 이후");
  });

  it("자산군 대응이 없으면 「직접 대응하는 실측 자산군이 없습니다」를 덧붙인다", () => {
    const html = render(null);
    expect(html).toContain('data-historical-reaction-highlight="none"');
    expect(html).toContain("data-historical-reaction-no-class");
    expect(html).toContain("이 자산에 직접 대응하는 실측 자산군이 없습니다");
    expect(html).not.toContain('data-historical-reaction-highlighted="1"');
  });

  it("영어 렌더: 표·사례·고지가 영어이고 금지어가 0건이다", () => {
    const html = render("equity", "en");
    expect(html).toContain("HISTORICAL REACTION — MEASURED");
    expect(html).toContain("Equity index");
    expect(html).toContain("D+7: 1 measured case — too few for a statistic");
    expect(html).toContain("D+7 n=7 · median -2.7% · range -31.0% ~ +16.2% · up 3 · down 4");
    expect(countOccurrences(html, FLOW_FACT_DISCLAIMER.en)).toBe(2);
    expect(containsFlowAdviceWording(visibleText(html))).toBe(false);
  });

  it("한국어 렌더의 모든 보이는 문구에 투자 의견 금지어가 0건이다", () => {
    const html = render("oil");
    expect(containsFlowAdviceWording(visibleText(html))).toBe(false);
  });

  it("기본 내보내기 컴포넌트는 심볼로 강조 자산군을 고른다", () => {
    const oilHtml = renderToStaticMarkup(
      createElement(HistoricalReactionSummary, { symbol: "CL=F", lang: "ko" }),
    );
    expect(oilHtml).toContain('data-historical-reaction-highlight="oil"');
    const noneHtml = renderToStaticMarkup(
      createElement(HistoricalReactionSummary, { symbol: "LMT", lang: "ko" }),
    );
    expect(noneHtml).toContain('data-historical-reaction-highlight="none"');
    const equityHtml = renderToStaticMarkup(
      createElement(HistoricalReactionSummary, { symbol: "ES=F", lang: "ko" }),
    );
    expect(equityHtml).toContain('data-historical-reaction-highlight="equity"');
  });
});
