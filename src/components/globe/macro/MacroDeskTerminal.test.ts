import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  InstitutionalMacroFullView,
  LiquidityCotFullView,
  M2DeskFullView,
  MacroDeskTerminal,
} from "@/components/globe/macro/MacroDeskTerminal";
import {
  COT_SOURCE_URL,
  type CftcCotPayload,
  type CotMarket,
  type CotPosition,
} from "@/lib/cftcCot";
import {
  LIQUIDITY_SOURCE_URLS,
  type DollarLiquidityPayload,
  type LiquiditySeries,
} from "@/lib/dollarLiquidity";
import {
  MACRO_DESK_SOURCE_URLS,
  summarizeMacroSeries,
  type MacroDeskPayload,
  type MacroDeskSeries,
  type MacroDeskSeriesMeta,
} from "@/lib/macroDeskSignals";
import type { M2LiquidityPayload, M2SeriesPoint } from "@/lib/m2Liquidity";
import {
  TREASURY_AUCTIONS_SOURCE_URL,
  type TreasuryAuctionsPayload,
} from "@/lib/treasuryAuctions";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

/* ── M2 고정 자료 ──────────────────────────────────────────── */

function buildM2Series(): M2SeriesPoint[] {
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

const M2_SERIES = buildM2Series();

const M2_PAYLOAD: M2LiquidityPayload = {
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
  series: M2_SERIES,
  sparkline: M2_SERIES.map((point) => point.valueTrillion),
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

/* ── 달러 유동성 · COT 고정 자료 ──────────────────────────── */

function liqSeries(over: Partial<LiquiditySeries>): LiquiditySeries {
  return {
    ok: true,
    value: 100,
    date: "2026-12-16",
    change: 1,
    previousDate: "2026-12-15",
    weeklyChange: 2,
    weekAgoDate: "2026-12-09",
    unit: "usd_bn",
    sourceId: "treasury-tga",
    sourceUrl: LIQUIDITY_SOURCE_URLS.treasuryTga,
    ...over,
  };
}

const LIQUIDITY: DollarLiquidityPayload = {
  ok: true,
  fetchedAt: "2026-12-18T05:00:00.000Z",
  tga: liqSeries({ value: 924.399, change: -11.306, weeklyChange: 101.374 }),
  rrp: liqSeries({
    value: 19.502,
    change: 9.631,
    weeklyChange: 16.857,
    date: "2026-12-17",
    sourceId: "nyfed-rrp",
    sourceUrl: LIQUIDITY_SOURCE_URLS.nyFedRrp,
  }),
  sofr: liqSeries({
    unit: "pct",
    value: 4.17,
    change: -0.01,
    weeklyChange: 0.02,
    date: "2026-12-17",
    sourceId: "nyfed-sofr",
    sourceUrl: LIQUIDITY_SOURCE_URLS.nyFedSofr,
  }),
  net: { ok: true, dailyDrainBn: -1.675, weeklyDrainBn: 118.231, direction: "drain" },
  sources: [
    { id: "treasury-tga", ok: true },
    { id: "nyfed-rrp", ok: true },
    { id: "nyfed-sofr", ok: true },
  ],
  notes: [],
};

function cotPosition(over: Partial<CotPosition>): CotPosition {
  return {
    long: 100_000,
    short: 50_000,
    net: 50_000,
    weeklyChange: 1_000,
    percentile: 50,
    sampleSize: 260,
    zone: "neutral",
    history: [10_000, 20_000, 30_000, 50_000, 60_000],
    reportDate: "2026-12-14",
    ...over,
  };
}

function cotMarket(
  id: CotMarket["id"],
  nameKo: string,
  nameEn: string,
  over: Partial<CotPosition>,
  leveraged: Partial<CotPosition> | null = null,
): CotMarket {
  return {
    id,
    code: "000000",
    nameKo,
    nameEn,
    reportDate: "2026-12-14",
    openInterest: 500_000,
    nonCommercial: cotPosition(over),
    leveraged: leveraged ? cotPosition(leveraged) : null,
  };
}

const COT: CftcCotPayload = {
  ok: true,
  fetchedAt: "2026-12-18T05:00:00.000Z",
  reportDate: "2026-12-14",
  windowWeeks: 260,
  markets: [
    cotMarket(
      "wti",
      "WTI 원유",
      "WTI Crude",
      { net: 32_008, weeklyChange: -9_902, percentile: 0.2, zone: "short-extreme" },
      { net: -7_675, weeklyChange: -1_200, percentile: 0.1, zone: "short-extreme" },
    ),
    cotMarket("ust10y", "미 10년 국채", "UST 10Y Note", {
      net: -698_896,
      weeklyChange: -10_000,
      percentile: 53.7,
      zone: "neutral",
    }),
  ],
  sources: [
    { id: "cftc-legacy", ok: true, count: 2 },
    { id: "cftc-disaggregated", ok: true, count: 1 },
  ],
  notes: [],
};

const AUCTIONS: TreasuryAuctionsPayload = {
  ok: true,
  available: true,
  fetchedAt: "2026-12-19T03:30:00.000Z",
  auctions: [
    {
      termId: "5Y",
      securityType: "Note",
      securityTermRaw: "5-Year",
      auctionDate: "2026-09-23",
      issueDate: "2026-09-30",
      cusip: "91282CRN3",
      reopening: false,
      highYieldPct: 5.033,
      bidToCover: 2.21,
      offeringBn: 70,
      totalAcceptedBn: 80.5,
      indirectPct: 47,
      directPct: 25.9,
      dealerPct: 13.6,
      tailBps: null,
      weakDemand: true,
      weakReasons: ["bid-to-cover"],
      previousAuctionDate: "2026-08-26",
      previousBidToCover: 2.37,
      bidToCoverChange: -0.16,
      sourceUrl: TREASURY_AUCTIONS_SOURCE_URL,
    },
  ],
  missingTerms: ["2Y", "10Y", "30Y"],
  weakCount: 1,
  thresholds: { weakBidToCover: 2.35, weakTailBps: 1.5 },
  notes: [],
};

/* ── 기관 매크로 데스크 고정 자료 ────────────────────────── */

function macroSeries(
  points: Array<[string, number]>,
  meta: MacroDeskSeriesMeta,
): MacroDeskSeries {
  return summarizeMacroSeries(
    points.map(([date, value]) => ({ date, value })),
    meta,
  );
}

const MACRO_PAYLOAD: MacroDeskPayload = {
  ok: true,
  fetchedAt: "2026-12-19T03:30:00.000Z",
  indicators: [
    {
      id: "liquidity",
      ok: true,
      series: [
        macroSeries(
          [
            ["2026-11-27", 5.72],
            ["2026-12-04", 5.55],
            ["2026-12-11", 5.65],
            ["2026-12-18", 5.7],
          ],
          {
            sourceId: "derived-net-liquidity",
            sourceUrl: MACRO_DESK_SOURCE_URLS.walcl,
            unit: "usd_tn",
            digits: 2,
          },
        ),
        macroSeries(
          [
            ["2026-12-02", 6.6],
            ["2026-12-09", 6.58],
            ["2026-12-16", 6.6],
          ],
          { sourceId: "fred-walcl", sourceUrl: MACRO_DESK_SOURCE_URLS.walcl, unit: "usd_tn", digits: 2 },
        ),
      ],
      ladders: [],
      regime: null,
      secondaryRegime: null,
    },
    {
      id: "risk",
      ok: true,
      series: [
        macroSeries(
          [
            ["2026-12-15", 88.3],
            ["2026-12-16", 86.2],
            ["2026-12-17", 87.04],
          ],
          {
            sourceId: "yahoo-move",
            sourceUrl: MACRO_DESK_SOURCE_URLS.move,
            unit: "index",
            digits: 1,
          },
        ),
        macroSeries(
          [
            ["2026-12-15", 3.91],
            ["2026-12-16", 3.89],
            ["2026-12-17", 3.71],
          ],
          { sourceId: "fred-hy-oas", sourceUrl: MACRO_DESK_SOURCE_URLS.hyOas, unit: "pct", digits: 2 },
        ),
      ],
      ladders: [],
      regime: null,
      secondaryRegime: null,
    },
    {
      id: "curve",
      ok: true,
      series: [
        macroSeries(
          [
            ["2026-12-16", 19],
            ["2026-12-17", 18],
            ["2026-12-18", 17],
          ],
          { sourceId: "fred-t10y2y", sourceUrl: MACRO_DESK_SOURCE_URLS.t10y2y, unit: "bps", digits: 0 },
        ),
        macroSeries(
          [
            ["2026-12-15", 2.77],
            ["2026-12-16", 2.81],
            ["2026-12-17", 2.86],
          ],
          { sourceId: "fred-dfii10", sourceUrl: MACRO_DESK_SOURCE_URLS.dfii10, unit: "pct", digits: 2 },
        ),
      ],
      ladders: [],
      regime: null,
      secondaryRegime: null,
    },
    {
      id: "inflation",
      ok: true,
      series: [
        macroSeries(
          [
            ["2026-12-16", 2.09],
            ["2026-12-17", 2.13],
            ["2026-12-18", 2.14],
          ],
          { sourceId: "fred-t10yie", sourceUrl: MACRO_DESK_SOURCE_URLS.t10yie, unit: "pct", digits: 2 },
        ),
        macroSeries(
          [
            ["2026-12-16", 0.001489],
            ["2026-12-17", 0.001487],
            ["2026-12-18", 0.001487],
          ],
          {
            sourceId: "derived-copper-gold",
            sourceUrl: MACRO_DESK_SOURCE_URLS.copper,
            unit: "ratio",
            digits: 6,
          },
        ),
      ],
      ladders: [],
      regime: null,
      secondaryRegime: null,
    },
  ],
  sources: [],
  notes: [],
};

describe("M2 데스크 전체 창", () => {
  const render = (lang: "ko" | "en" = "ko", payload: M2LiquidityPayload | null = M2_PAYLOAD, loading = false) =>
    renderToStaticMarkup(createElement(M2DeskFullView, { lang, payload, loading })).replace(/<!--\s*-->/g, "");

  it("전체 폭 영역 차트와 지표표, 미 연준 출처를 그린다", () => {
    const html = render();
    expect(html).toContain("data-m2-desk-full");
    expect(html).toContain("M2 유동성 데스크");
    expect(html).toContain("미 연준(세인트루이스 연은) 공식 월간 통계");
    expect(html).toContain("data-m2-full-chart");
    expect(html).toContain('viewBox="0 0 760 230"');
    expect(html).toContain("data-m2-full-area");
    expect(html).toContain("data-m2-full-line");
    expect(html).toContain("data-m2-full-table");
    expect(html).toContain('data-m2-full-row="national"');
    expect(html).toContain('data-m2-full-row="yoy"');
    expect(html).toContain('data-m2-full-row="mom"');
    expect(html).toContain('data-m2-full-row="impulse3m"');
    expect(html).toContain('data-m2-full-row="weekly"');
    expect(html).toContain("$23.30T");
    expect(html).toContain("+4.4%");
    expect(html).toContain("+0.4%");
    expect(html).toContain("+5.2%");
    expect(html).toContain("$23.40T");
    expect(html).toContain("전주 +$12.5B");
    expect(html).toContain("data-macro-full-source=\"m2\"");
    expect(html).toContain("미 연준(세인트루이스 연은) 원문 ↗");
    // 생짜 FRED·계열 코드는 화면에 쓰지 않는다
    expect(html).not.toContain("FRED");
    expect(html).not.toContain("M2SL ");
    expect(html).not.toContain("WM2NS");
  });

  it("자료를 못 받으면 값을 지어내지 않고 비워 둔다", () => {
    const missing = render("ko", null, false);
    expect(missing).toContain("data-m2-full-missing");
    expect(missing).toContain("값을 지어내지 않습니다");
    expect(missing).not.toContain("data-m2-full-chart");
    expect(missing).not.toContain("$23.30T");

    const loading = render("ko", null, true);
    expect(loading).toContain("data-m2-full-loading");
    expect(loading).not.toContain("data-m2-full-chart");
  });

  it("M2 전체 창 선도 인접 구간(i−1 → i)마다 오르면 초록·내리면 빨강으로 나뉜다", () => {
    const mixed: M2SeriesPoint[] = [
      { date: "2026-04-01", valueTrillion: 22.0 },
      { date: "2026-05-01", valueTrillion: 22.4 },
      { date: "2026-06-01", valueTrillion: 22.1 },
    ];
    const html = render("ko", {
      ...M2_PAYLOAD,
      series: mixed,
      longSeries: undefined,
      latest: { valueTrillion: 22.1, valueBn: 22100, date: "2026-06-01" },
    } as M2LiquidityPayload);
    const at = html.indexOf("data-m2-full-line");
    expect(at).toBeGreaterThan(-1);
    const lineHtml = html.slice(at, html.indexOf("</g>", at));
    expect(lineHtml).toMatch(/stroke="#34d399"[^>]*data-trend-segment="up"[^>]*data-trend-from="22"[^>]*data-trend-to="22.4"/);
    expect(lineHtml).toMatch(/stroke="#ef4444"[^>]*data-trend-segment="down"[^>]*data-trend-from="22.4"[^>]*data-trend-to="22.1"/);
    expect(lineHtml).not.toContain("<path");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = render("en");
    expect(html).toContain("M2 liquidity desk");
    expect(html).toContain("US Federal Reserve (St. Louis Fed)");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("달러 유동성 · COT 데스크 전체 창", () => {
  const render = (
    lang: "ko" | "en" = "ko",
    over: {
      liquidity?: DollarLiquidityPayload | null;
      cot?: CftcCotPayload | null;
      auctions?: TreasuryAuctionsPayload | null;
      loading?: boolean;
    } = {},
  ) =>
    renderToStaticMarkup(
      createElement(LiquidityCotFullView, {
        lang,
        liquidity: over.liquidity === undefined ? LIQUIDITY : over.liquidity,
        cot: over.cot === undefined ? COT : over.cot,
        auctions: over.auctions === undefined ? AUCTIONS : over.auctions,
        loading: over.loading ?? false,
      }),
    ).replace(/<!--\s*-->/g, "");

  it("TGA·ON RRP·SOFR 카드, 주간 순유동성, 국채 입찰, COT 표를 한 화면에 그린다", () => {
    const html = render();
    expect(html).toContain("data-liquidity-cot-full");
    expect(html).toContain("달러 유동성 · COT 데스크");
    expect(html).toContain('data-liquidity-full-card="tga"');
    expect(html).toContain('data-liquidity-full-card="rrp"');
    expect(html).toContain('data-liquidity-full-card="sofr"');
    expect(html).toContain("$924.4B");
    expect(html).toContain("$19.50B");
    expect(html).toContain("4.17%");
    expect(html).toContain("직전 -$11.3B");
    expect(html).toContain("전주 +$101.4B");
    expect(html).toContain("주간 순유동성 방향");
    expect(html).toContain("흡수 +$118.2B");
    expect(html).toContain("data-direction=\"drain\"");
    expect(html).toContain("data-liquidity-full-auctions");
    expect(html).toContain("data-treasury-auction=\"5Y\"");
    expect(html).toContain("data-cot-full-table");
    expect(html).toContain('data-cot-full-market="wti"');
    expect(html).toContain('data-cot-full-leveraged="wti"');
    expect(html).toContain("관리형 머니");
    expect(html).toContain("-7,675");
    expect(html).toContain('data-cot-full-market="ust10y"');
    expect(html).toContain("-698,896");
    expect(html).toContain("숏 극단 0.2%ile");
    expect(html).toContain("260주 표본");
    // 기관 이름으로 출처를 밝힌다
    expect(html).toContain("미 재무부 Fiscal Data");
    expect(html).toContain("뉴욕 연은");
    expect(html).toContain("CFTC");
    expect(html).toContain(`href="${COT_SOURCE_URL}"`);
    expect(html).toContain(`href="${LIQUIDITY_SOURCE_URLS.treasuryTga}"`);
    expect(html).toContain(`href="${LIQUIDITY_SOURCE_URLS.nyFedRrp}"`);
    expect(html).toContain(`href="${TREASURY_AUCTIONS_SOURCE_URL}"`);
    expect(html).not.toContain("FRED");
    // COT 주간 추이 스파크라인도 구간별 색 선 — 픽스처 이력은 계속 올랐으므로 초록 구간
    expect(html).toContain("data-cot-full-spark");
    expect(html).toMatch(/stroke="#34d399"[^>]*data-trend-segment="up"/);
    expect(html).not.toContain("<polyline");
  });

  it("유동성·COT를 못 받으면 값을 지어내지 않고 비워 둔다", () => {
    const html = render("ko", { liquidity: null, cot: null, auctions: null });
    expect(html).toContain("data-liquidity-missing");
    expect(html).toContain("data-cot-full-missing");
    expect(html).toContain("data-treasury-missing");
    expect(html).not.toContain("$924.4B");
    expect(html).not.toContain("data-cot-full-market");

    const loading = render("ko", { liquidity: null, cot: null, auctions: null, loading: true });
    expect(loading).toContain("data-liquidity-cot-full-loading");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = render("en");
    expect(html).toContain("Dollar liquidity · COT desk");
    expect(html).toContain("US Treasury Fiscal Data");
    expect(html).toContain("Leveraged money");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("기관 매크로 데스크 전체 창", () => {
  const render = (lang: "ko" | "en" = "ko", payload: MacroDeskPayload | null = MACRO_PAYLOAD, loading = false) =>
    renderToStaticMarkup(createElement(InstitutionalMacroFullView, { lang, payload, loading })).replace(/<!--\s*-->/g, "");

  it("네 지표를 넓은 차트와 래더·구성 계열·발표 주기와 함께 모두 펼쳐 그린다", () => {
    const html = render();
    expect(html).toContain("data-macro-desk-full");
    expect(html).toContain("기관 매크로 데스크");
    expect(html).toContain('data-macro-desk-full-indicator="liquidity"');
    expect(html).toContain('data-macro-desk-full-indicator="risk"');
    expect(html).toContain('data-macro-desk-full-indicator="curve"');
    expect(html).toContain('data-macro-desk-full-indicator="inflation"');
    expect(html).toContain("$5.70T");
    expect(html).toContain("MOVE 87.0 · HY 3.71%");
    expect(html).toContain('data-macro-desk-chart="liquidity"');
    expect(html).toContain('viewBox="0 0 760 232"');
    expect(html).toContain("data-macro-desk-timing=\"liquidity\"");
    expect(html).toContain("미 연준(세인트루이스 연은)");
    expect(html).toContain("Yahoo Finance");
    expect(html).not.toMatch(/FRED/);
  });

  it("자료를 못 받으면 비워 둔다", () => {
    expect(render("ko", null)).toContain("data-macro-desk-missing");
    expect(render("ko", null, true)).toContain("data-macro-desk-full-loading");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = render("en");
    expect(html).toContain("Institutional macro desk");
    expect(html).toContain("Fed net liquidity");
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("매크로 데스크 큰 창 본체와 연결", () => {
  it("세 구분 탭(M2 · 달러 유동성·COT · 기관 매크로)을 그리고 고른 구분만 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(MacroDeskTerminal, {
        lang: "ko",
        active: false,
        section: "m2",
        onSectionChange: () => {},
      }),
    ).replace(/<!--\s*-->/g, "");
    expect(html).toContain("data-macro-desk-terminal");
    expect(html).toContain('data-macro-desk-tab="m2"');
    expect(html).toContain('data-macro-desk-tab="liquidity"');
    expect(html).toContain('data-macro-desk-tab="institutional"');
    expect(html).toContain("M2 데스크");
    expect(html).toContain("달러 유동성 · COT");
    expect(html).toContain("기관 매크로 데스크");
    expect(html).toContain('role="tablist"');
    expect(html).toContain("aria-selected=\"true\"");
    expect(html).toContain('data-macro-desk-terminal-panel="m2"');
    expect(html).toContain("data-m2-desk-full");
    expect(html).not.toContain("data-liquidity-cot-full");
    expect(html).not.toContain("data-macro-desk-full");
  });

  it("세 매크로 줄 머리에 「전체 창」 단추가 있다", () => {
    expect(read("./M2LiquidityChart.tsx")).toContain("data-m2-full-open");
    expect(read("./LiquidityCotStrip.tsx")).toContain("data-liquidity-cot-full-open");
    expect(read("./MacroDeskStrip.tsx")).toContain("data-macro-desk-full-open");
    for (const file of ["./M2LiquidityChart.tsx", "./LiquidityCotStrip.tsx", "./MacroDeskStrip.tsx"]) {
      expect(read(file)).toContain('{en ? "Full view ↗" : "전체 창"}');
    }
    const card = read("../MarketMoversCard.tsx");
    expect(card).toContain("onOpenMacroDesk?: (section: MacroDeskSection) => void");
    expect(card).toContain('onOpenMacroDesk("m2")');
    expect(card).toContain('onOpenMacroDesk("liquidity")');
    expect(card).toContain('onOpenMacroDesk("institutional")');
  });

  it("시장 큰 창이 「매크로 데스크」 칸을 갖고, 보드에서 그 칸으로 바로 연다", () => {
    const chip = read("../PolymarketNavChip.tsx");
    expect(chip).toContain('{ id: "macro", labelKo: "매크로 데스크", labelEn: "Macro desk" }');
    expect(chip).toContain("data-market-window-body=\"macro\"");
    expect(chip).toContain("<MacroDeskTerminal");
    expect(chip).toContain("categoryRequest");
    expect(chip).toContain("setCategory(categoryRequest.category)");
    // Escape로 닫히는 동작은 그대로다
    expect(chip).toContain('if (event.key === "Escape") setOpen(false);');

    const dash = (read("../../GlobeDashboard.tsx") + read("../../globe/DashboardWatchers.tsx"));
    expect(dash).toContain("const [marketWindowRequest, setMarketWindowRequest] = useState<{");
    expect(dash).toContain("categoryRequest={marketWindowRequest}");
    expect(dash).toContain("onCategoryRequestConsumed={() => setMarketWindowRequest(null)}");
    expect(dash).toContain('setMarketWindowRequest({ category: "macro", macroSection: section, nonce: Date.now() })');
    expect(dash).toContain("setPolymarketPanelOpen(true);");
  });
});
