import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  M2LiquidityChart,
  M2LiquidityChartBody,
  formatM2SignedPct,
  formatM2Trillion,
  m2ChartGeometry,
} from "@/components/globe/macro/M2LiquidityChart";
import type { M2LiquidityPayload, M2SeriesPoint } from "@/lib/m2Liquidity";

function buildSeries(): M2SeriesPoint[] {
  const out: M2SeriesPoint[] = [];
  for (let i = 0; i < 24; i += 1) {
    const year = 2024 + Math.floor((10 + i) / 12);
    const month = ((10 + i) % 12) + 1;
    out.push({
      date: `${year}-${String(month).padStart(2, "0")}-01`,
      valueTrillion: Math.round((210 + i * 1.0) * 10) / 100,
    });
  }
  return out;
}

const SERIES = buildSeries();

const PAYLOAD: M2LiquidityPayload = {
  ok: true,
  fetchedAt: "2026-12-19T03:00:00.000Z",
  seriesId: "M2SL",
  source: "fred-csv",
  latest: { valueTrillion: 23.3, valueBn: 23300, date: "2026-10-01" },
  momPct: 0.4,
  yoyPct: 4.42,
  yoyBase: { date: "2025-10-01", valueBn: 22314.2 },
  impulse3mAnnualizedPct: 5.18,
  impulseBase: { date: "2026-07-01", valueBn: 22865.1 },
  series: SERIES,
  sparkline: SERIES.map((point) => point.valueTrillion),
  weekly: {
    ok: true,
    seriesId: "WM2NS",
    latestBn: 23400,
    latestDate: "2026-12-01",
    latestTrillion: 23.4,
    previousBn: 23387.5,
    previousDate: "2026-11-24",
    weeklyChangeBn: 12.5,
    series: [{ date: "2026-12-01", valueTrillion: 23.4 }],
    sparkline: [23.4],
    sourceUrl: "https://fred.stlouisfed.org/series/WM2NS",
  },
  sources: [
    { id: "m2sl", ok: true, via: "fred-csv" },
    { id: "wm2ns", ok: true, via: "fred-csv" },
  ],
  notes: [],
};

function renderBody(over: Partial<Parameters<typeof M2LiquidityChartBody>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(M2LiquidityChartBody, {
      lang: "ko",
      payload: PAYLOAD,
      loading: false,
      open: true,
      onToggle: () => {},
      ...over,
    }),
  );
}

describe("M2 유동성 그래프", () => {
  it("최신 조 달러·YoY·3개월 연환산과 24개월 영역 그래프를 그린다", () => {
    const html = renderBody();
    expect(html).toContain("data-m2-liquidity");
    expect(html).toContain("M2 유동성");
    expect(html).toContain("$23.30T");
    expect(html).toContain("YoY +4.4%");
    expect(html).toContain("3개월 연환산 +5.2%");
    expect(html).toContain("2026-10");
    // 공용 기간 10단 — 월간 계열이라 6시간~1개월은 잠그고 3개월부터 연다
    expect(html).toContain('data-chart-timeframe-selector="monthly"');
    expect(html).toMatch(/data-chart-timeframe="1M" data-enabled="0"[^>]*disabled=""/);
    expect(html).toMatch(/data-chart-timeframe="3M" data-enabled="1"/);
    expect(html).toContain('data-m2-timeframe="1Y"');
    expect(html).toContain("data-m2-chart");
    expect(html).toContain("data-m2-area");
    expect(html).toContain("data-m2-line");
    expect(html).toContain("<path");
    expect(html).toContain("#34d399");
    expect(html).toContain("data-m2-yoy-spark");
    expect(html).toContain("기준 2025-10");
    expect(html).toContain("data-m2-weekly");
    expect(html).toContain("$23.40T");
    expect(html).toContain("https://fred.stlouisfed.org/series/M2SL");
    expect(html).toContain("미 연준 공식 통계 (M2 통화량)");
    expect(html).toContain("미 연준(세인트루이스 연은) 원문 ↗");
    expect(html).toContain("주간 M2");
    expect(html).not.toContain("FRED");
    expect(html).not.toContain("M2SL ");
    expect(html).not.toContain("WM2NS");
  });

  it("M2 선은 인접 구간(i−1 → i)마다 오르면 초록·내리면 빨강·보합 중립 — 한 그래프 안에 섞인다", () => {
    const mixed: M2SeriesPoint[] = [
      { date: "2026-04-01", valueTrillion: 22.0 },
      { date: "2026-05-01", valueTrillion: 22.4 },
      { date: "2026-06-01", valueTrillion: 22.1 },
      { date: "2026-07-01", valueTrillion: 22.1 },
    ];
    const html = renderBody({
      payload: {
        ...PAYLOAD,
        series: mixed,
        longSeries: undefined,
        latest: { valueTrillion: 22.1, valueBn: 22100, date: "2026-07-01" },
      } as M2LiquidityPayload,
    });
    const at = html.indexOf("data-m2-line");
    expect(at).toBeGreaterThan(-1);
    const lineHtml = html.slice(at, html.indexOf("</g>", at));
    expect(lineHtml).toMatch(/stroke="#34d399"[^>]*data-trend-segment="up"[^>]*data-trend-from="22"[^>]*data-trend-to="22.4"/);
    expect(lineHtml).toMatch(/stroke="#ef4444"[^>]*data-trend-segment="down"[^>]*data-trend-from="22.4"[^>]*data-trend-to="22.1"/);
    expect(lineHtml).toMatch(/stroke="#64748b"[^>]*data-trend-segment="flat"[^>]*data-trend-from="22.1"[^>]*data-trend-to="22.1"/);
    expect(lineHtml).not.toContain("<path");
    // YoY 보조 스파크라인도 구간별 색 선 — 단색 polyline 은 사라졌다
    expect(html).not.toContain("<polyline");
    expect(html).not.toContain("Math.random");
  });

  it("YoY가 마이너스면 빨강으로 칠한다", () => {
    const html = renderBody({
      payload: { ...PAYLOAD, yoyPct: -1.2, impulse3mAnnualizedPct: -3.4 },
    });
    expect(html).toContain("YoY -1.2%");
    expect(html).toContain("#ef4444");
    expect(html).toContain("text-cv-down");
  });

  it("접힌 한 줄에도 요약은 남고 본문 그래프는 접힌다", () => {
    const html = renderBody({ open: false });
    expect(html).toContain("data-m2-summary");
    expect(html).toContain("$23.30T · YoY +4.4%");
    expect(html).not.toContain("data-m2-body");
    expect(html).not.toContain("data-m2-chart");
  });

  it("자료를 못 받으면 값을 지어내지 않고 비워 둔다", () => {
    const html = renderBody({ payload: null, loading: false });
    expect(html).toContain("data-m2-missing");
    expect(html).toContain("자료 없음");
    expect(html).not.toContain("data-m2-chart");
    expect(html).not.toContain("<path");
  });

  it("ok:false인 응답도 미확인으로 비워 둔다", () => {
    const failed: M2LiquidityPayload = {
      ...PAYLOAD,
      ok: false,
      latest: null,
      yoyPct: null,
      series: [],
      sparkline: [],
      error: "FRED CSV M2SL HTTP 403",
    };
    const html = renderBody({ payload: failed });
    expect(html).toContain("data-m2-missing");
    expect(html).not.toContain("data-m2-chart");
    expect(html).not.toContain("$23.30T");
  });

  it("읽는 중에는 불러오는 중 문구만 둔다", () => {
    const html = renderBody({ payload: null, loading: true });
    expect(html).toContain("data-m2-loading");
    expect(html).toContain("불러오는 중");
    expect(html).not.toContain("data-m2-chart");
  });

  it("전체 컴포넌트의 첫 렌더(서버)는 접힌 한 줄이다 — 펼칠 때만 자료를 받는다", () => {
    const html = renderToStaticMarkup(createElement(M2LiquidityChart, { lang: "ko" }));
    expect(html).toContain("data-m2-liquidity");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("data-m2-loading");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = renderBody({ lang: "en" });
    expect(html).toContain("M2 liquidity");
    expect(html).toContain("3M ann.");
    expect(html).toContain("base 2025-10");
    expect(html).toContain("US Federal Reserve (M2 Money Supply)");
    expect(html).toContain("US Federal Reserve Source ↗");
    expect(html).not.toContain("FRED");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("영역 그래프 좌표는 오래된 점 → 최신 점 순서로 증가하고 평평한 계열도 그린다", () => {
    const geo = m2ChartGeometry(SERIES)!;
    expect(geo.points).toHaveLength(24);
    expect(geo.points[0]!.x).toBeCloseTo(4, 1);
    expect(geo.points[23]!.x).toBeCloseTo(258, 1);
    expect(geo.linePath.startsWith("M")).toBe(true);
    expect(geo.areaPath.endsWith("Z")).toBe(true);
    expect(geo.dataMin).toBeCloseTo(21, 2);
    expect(geo.dataMax).toBeCloseTo(23.3, 2);

    const flat = m2ChartGeometry([
      { date: "2026-01-01", valueTrillion: 21 },
      { date: "2026-02-01", valueTrillion: 21 },
    ])!;
    expect(flat.max).toBeGreaterThan(flat.min);
    expect(m2ChartGeometry([])).toBeNull();
    expect(m2ChartGeometry([{ date: "2026-01-01", valueTrillion: 21 }])).toBeNull();
  });

  it("수치 표기 도우미", () => {
    expect(formatM2Trillion(23.3)).toBe("$23.30T");
    expect(formatM2SignedPct(4.42)).toBe("+4.4%");
    expect(formatM2SignedPct(-1.2)).toBe("-1.2%");
    expect(formatM2SignedPct(0)).toBe("0.0%");
    expect(formatM2SignedPct(null)).toBe("—");
  });
});
