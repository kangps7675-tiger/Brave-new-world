import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChartTimeframeSelector } from "@/components/globe/charts/ChartTimeframeSelector";
import { CHART_TIMEFRAME_KEYS, CHART_DAY_MS } from "@/lib/chartRanges";

function render(over: Partial<Parameters<typeof ChartTimeframeSelector>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(ChartTimeframeSelector, {
      cadence: "intraday",
      value: "1M",
      onChange: () => {},
      lang: "ko",
      ...over,
    }),
  );
}

describe("ChartTimeframeSelector — 공용 10단 기간 단추", () => {
  it("10단 단추를 사용자 확정 순서대로 그리고, 고른 기간만 눌린 상태로 둔다", () => {
    const html = render({ cadence: "intraday", value: "1M" });
    expect(html).toContain('data-chart-timeframe-selector="intraday"');
    const found = [...html.matchAll(/data-chart-timeframe="([^"]+)" data-enabled="([01])" aria-pressed="(true|false)"/g)].map(
      (m) => ({ key: m[1], enabled: m[2], pressed: m[3] }),
    );
    expect(found.map((f) => f.key)).toEqual([...CHART_TIMEFRAME_KEYS]);
    expect(found.every((f) => f.enabled === "1")).toBe(true);
    expect(found.filter((f) => f.pressed === "true").map((f) => f.key)).toEqual(["1M"]);
    for (const label of ["6시간", "1일", "1주", "1개월", "3개월", "6개월", "1년", "3년", "5년", "10년"]) {
      expect(html).toContain(`>${label}</button>`);
    }
  });

  it("일간 계열은 6시간·1일을 비활성으로 두고 이유를 툴팁과 한 줄에 적는다", () => {
    const html = render({ cadence: "daily", value: "1Y" });
    expect(html).toMatch(/data-chart-timeframe="6H" data-enabled="0"[^>]*disabled=""/);
    expect(html).toMatch(/data-chart-timeframe="1D" data-enabled="0"[^>]*disabled=""/);
    expect(html).toMatch(/data-chart-timeframe="1W" data-enabled="1"/);
    expect(html).toContain('title="6시간 · 일 1회 발표 지표"');
    expect(html).toContain("일 1회 발표 지표: 6시간·1일 비활성");
  });

  it("주간(COT) 계열은 6시간·1일·1주를 비활성으로 둔다 — 「주 1회 발표 지표」", () => {
    const html = render({ cadence: "weekly", value: "3M" });
    expect(html).toContain('title="1주 · 주 1회 발표 지표"');
    expect(html).toContain("주 1회 발표 지표: 6시간·1일·1주 비활성");
    expect(html).toMatch(/data-chart-timeframe="1M" data-enabled="1"/);
  });

  it("보유 시계열보다 긴 구간은 「자료 범위 밖」으로 잠근다", () => {
    const html = render({ cadence: "weekly", value: "1Y", dataSpanMs: 259 * 7 * CHART_DAY_MS });
    expect(html).toMatch(/data-chart-timeframe="10Y" data-enabled="0"[^>]*disabled=""/);
    expect(html).toContain("자료 범위 밖: 10년 비활성");
    expect(html).toMatch(/data-chart-timeframe="5Y" data-enabled="1"/);
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = render({ cadence: "monthly", value: "1Y", lang: "en" });
    expect(html).toContain('aria-label="Chart timeframe"');
    expect(html).toContain("Monthly series: 6H·1D·1W·1M off");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
