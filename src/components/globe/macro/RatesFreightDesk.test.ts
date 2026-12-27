import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  buildChokeTransitRows,
  formatRatePct,
  formatSpreadBp,
  FreightSupplyFullView,
  monthsBehind,
  rateRowAsOf,
  SovereignRatesFullView,
} from "@/components/globe/macro/RatesFreightDesk";
import type { FreightIndex } from "@/lib/freightIndicesFetch";
import type { GscpiPoint } from "@/lib/gscpi";
import type { SovereignRateRow } from "@/lib/sovereignRates";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const clean = (html: string) => html.replace(/<!--\s*-->/g, "");

function rateRow(partial: Partial<SovereignRateRow> & Pick<SovereignRateRow, "id">): SovereignRateRow {
  return {
    nameKo: partial.id,
    nameEn: partial.id,
    policyRate: null,
    policyAsOf: null,
    shortYield: null,
    shortAsOf: null,
    longYield: null,
    longAsOf: null,
    spread: null,
    spreadAsOf: null,
    spreadLabelKo: "10년−2년",
    spreadLabelEn: "10Y−2Y",
    spreadSparkline: [],
    ...partial,
  };
}

const ROWS: SovereignRateRow[] = [
  rateRow({
    id: "US",
    nameKo: "미국",
    nameEn: "United States",
    policyRate: 3.75,
    policyAsOf: "2026-11-01",
    shortYield: 3.52,
    shortAsOf: "2026-12-18",
    longYield: 4.04,
    longAsOf: "2026-12-18",
    spread: 0.52,
    spreadAsOf: "2026-12-18",
    spreadSparkline: [0.4, 0.45, 0.5, 0.52],
  }),
  rateRow({
    id: "JP",
    nameKo: "일본",
    nameEn: "Japan",
    spreadLabelKo: "10년−3개월",
    spreadLabelEn: "10Y−3M",
    longYield: 0.2,
    longAsOf: "2026-10-01",
    shortYield: 0.35,
    shortAsOf: "2026-10-01",
    spread: -0.15,
    spreadSparkline: [0.1, 0.0, -0.1, -0.15],
  }),
  // 값이 하나도 없는 나라는 줄을 만들지 않는다
  rateRow({ id: "AU", nameKo: "호주", nameEn: "Australia" }),
];

describe("주요국 금리 표", () => {
  it("숫자 형식 — 금리는 %, 장단기차는 bp, 값이 없으면 대시", () => {
    expect(formatRatePct(4.041)).toBe("4.04%");
    expect(formatRatePct(null)).toBe("—");
    expect(formatSpreadBp(0.52)).toBe("+52bp");
    expect(formatSpreadBp(-0.15)).toBe("-15bp");
    expect(formatSpreadBp(Number.NaN)).toBe("—");
  });

  it("기준일은 그 줄 계열 가운데 가장 늦은 날짜다", () => {
    expect(rateRowAsOf(ROWS[0]!)).toBe("2026-12-18");
    expect(rateRowAsOf(ROWS[2]!)).toBeNull();
  });

  it("나라마다 한 줄, 역전은 표시하고, 빈 나라는 뺀다", () => {
    const html = clean(
      renderToStaticMarkup(createElement(SovereignRatesFullView, { lang: "ko", rows: ROWS, loading: false })),
    );
    expect(html).toContain('data-sovereign-rate-row="US"');
    expect(html).toContain('data-sovereign-rate-row="JP"');
    expect(html).not.toContain('data-sovereign-rate-row="AU"');
    expect(html).toContain("+52bp");
    expect(html).toContain("-15bp");
    expect(html).toMatch(/data-sovereign-rate-row="JP" data-inverted="1"/);
    expect(html).toContain("역전");
    expect(html).toContain("2개국 · 역전 1곳");
    // 서버 설정 안내 같은 개발자 문구가 화면에 나오지 않는다
    expect(html).not.toContain("FRED_API_KEY");
    // 2026-12-27 지시: 장단기차 추이선도 인접 구간(i−1 → i)을 따라간다
    //  - 미국 0.4 → 0.45 → 0.5 → 0.52: 모두 오른 구간 = 초록
    //  - 일본 0.1 → 0.0 → -0.1 → -0.15: 모두 내린 구간 = 빨강
    const usAt = html.indexOf('data-desk-spark="rate-US"');
    expect(usAt).toBeGreaterThan(-1);
    const usSpark = html.slice(usAt, html.indexOf("</svg>", usAt));
    expect(usSpark).toMatch(/stroke="#34d399"[^>]*data-trend-segment="up"/);
    expect(usSpark).not.toContain('data-trend-segment="down"');
    const jpAt = html.indexOf('data-desk-spark="rate-JP"');
    expect(jpAt).toBeGreaterThan(-1);
    const jpSpark = html.slice(jpAt, html.indexOf("</svg>", jpAt));
    expect(jpSpark).toMatch(/stroke="#ef4444"[^>]*data-trend-segment="down"/);
    expect(jpSpark).not.toContain('data-trend-segment="up"');
  });

  it("자료를 못 받으면 비워 두고, 받는 중이면 그렇다고 쓴다", () => {
    const missing = renderToStaticMarkup(
      createElement(SovereignRatesFullView, { lang: "ko", rows: [], loading: false }),
    );
    expect(missing).toContain('data-desk-missing="rates"');
    expect(missing).not.toContain("data-sovereign-rates-table");
    const loading = renderToStaticMarkup(
      createElement(SovereignRatesFullView, { lang: "ko", rows: null, loading: true }),
    );
    expect(loading).toContain('data-desk-loading="rates"');
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(SovereignRatesFullView, { lang: "en", rows: ROWS, loading: false }),
    );
    expect(html).toContain("Sovereign rates");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

const FREIGHT: FreightIndex[] = [
  { symbol: "BDRY", name: "건화물 운임 ETF", value: 8.12, change: 0.21, changePercent: 2.65, unit: "USD", updatedAt: "2026-12-18T21:00:00Z" },
  { symbol: "ZIM", name: "ZIM 컨테이너 해운", value: 15.4, change: -0.3, changePercent: -1.91, unit: "USD", updatedAt: "2026-12-18T21:00:00Z" },
];

const GSCPI: GscpiPoint[] = [
  { date: "2026-04-01", value: 1.836888 },
  { date: "2026-05-01", value: 1.810151 },
  { date: "2026-06-01", value: 1.249402 },
];

const PORTWATCH = {
  byChokeId: {},
  transits: {
    "choke-hormuz": { recentAvg: 61.4, baselineAvg: 80.2, changePct: -23.4, latestDate: "2026-12-14" },
  },
  latestDate: "2026-12-14",
  loaded: true,
};

describe("운임 · 공급망", () => {
  it("해협 아홉 곳을 정해 둔 순서로 만들고, 통과량이 없는 곳은 미확인이다", () => {
    const rows = buildChokeTransitRows(PORTWATCH);
    expect(rows).toHaveLength(9);
    expect(rows[0]!.id).toBe("choke-hormuz");
    expect(rows[0]!.nameEn).toBe("Strait of Hormuz");
    expect(rows[0]!.transit?.changePct).toBe(-23.4);
    expect(rows.find((r) => r.id === "choke-suez")!.transit).toBeNull();
  });

  it("기준월이 몇 달 앞인지 센다", () => {
    expect(monthsBehind("2026-06-01", new Date("2026-12-19T00:00:00Z"))).toBe(6);
    expect(monthsBehind("2026-12-01", new Date("2026-12-19T00:00:00Z"))).toBe(0);
    expect(monthsBehind("bad", new Date())).toBeNull();
  });

  it("운임 대리 종목 · 해협 통과량 · GSCPI를 한 화면에 그리고, 묵은 GSCPI는 밝힌다", () => {
    const html = clean(
      renderToStaticMarkup(
        createElement(FreightSupplyFullView, {
          lang: "ko",
          indices: FREIGHT,
          gscpi: GSCPI,
          portwatch: PORTWATCH,
          loading: false,
          now: new Date("2026-12-19T00:00:00Z"),
        }),
      ),
    );
    expect(html).toContain('data-freight-row="BDRY"');
    expect(html).toContain("+2.65%");
    expect(html).toContain("-1.91%");
    expect(html).toContain("운임 지수 자체가 아닙니다");
    expect(html).toContain('data-portwatch-row="choke-hormuz"');
    expect(html).toContain("61.4");
    expect(html).toContain("-23.4%");
    expect(html).toContain('data-gscpi-date="2026-06-01"');
    expect(html).toContain("+1.25σ");
    expect(html).toContain("data-gscpi-stale");
    expect(html).toContain("6개월 전");
    // GSCPI 1.84 → 1.81 → 1.25: 내린 구간만 있어 빨강 선 + 관측일(시각은 원본에 없어 툴팁은 「시각 미확인」)
    const gAt = html.indexOf('data-desk-spark="gscpi"');
    expect(gAt).toBeGreaterThan(-1);
    const gSpark = html.slice(gAt, html.indexOf("</svg>", gAt));
    expect(gSpark).toMatch(/stroke="#ef4444"[^>]*data-trend-segment="down"/);
    expect(gSpark).not.toContain('data-trend-segment="up"');
    expect(html).not.toContain("<polyline");
  });

  it("못 받은 블록은 0으로 채우지 않고 비워 둔다", () => {
    const html = renderToStaticMarkup(
      createElement(FreightSupplyFullView, {
        lang: "ko",
        indices: [],
        gscpi: [],
        portwatch: { byChokeId: {}, transits: {}, latestDate: null, loaded: true },
        loading: false,
      }),
    );
    expect(html).toContain('data-desk-missing="freight"');
    expect(html).toContain('data-desk-missing="portwatch"');
    expect(html).toContain('data-desk-missing="gscpi"');
    expect(html).not.toContain("data-freight-table");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(FreightSupplyFullView, {
        lang: "en",
        indices: FREIGHT,
        gscpi: GSCPI,
        portwatch: PORTWATCH,
        loading: false,
        now: new Date("2026-12-19T00:00:00Z"),
      }),
    );
    expect(html).toContain("Breakwave Dry Bulk Shipping ETF");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("시장 큰 창 연결", () => {
  it("매크로 데스크에 주요국 금리 · 운임 · 공급망 구분이 있고, 왼쪽 보드에서 바로 연다", () => {
    const terminal = read("./MacroDeskTerminal.tsx");
    expect(terminal).toContain('{ id: "rates", labelKo: "주요국 금리", labelEn: "Sovereign rates" }');
    expect(terminal).toContain('{ id: "freight", labelKo: "운임 · 공급망", labelEn: "Freight · supply chain" }');
    expect(terminal).toContain("<SovereignRatesDesk lang={lang} active={active} />");
    expect(terminal).toContain("<FreightSupplyDesk lang={lang} active={active} />");
    const card = read("../MarketMoversCard.tsx");
    expect(card).toContain("data-macro-desk-launchers");
    expect(card).toContain("onClick={() => onOpenMacroDesk(item.id)}");
  });
});
