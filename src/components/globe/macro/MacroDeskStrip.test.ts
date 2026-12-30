import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  buildMacroChartGeometry,
  indicatorHeadline,
  MacroDeskBody,
  MACRO_CHART_HEIGHT,
  MACRO_CHART_WIDTH,
  macroChartSeriesFor,
  type MacroDeskBodyProps,
} from "@/components/globe/macro/MacroDeskStrip";
import {
  buildMacroDeskLadder,
  copperGoldMomentum,
  curveRegime,
  inflationRegime,
  liquidityRegime,
  MACRO_DESK_SOURCE_URLS,
  MACRO_DESK_THRESHOLDS,
  realRateRegime,
  riskRegime,
  summarizeMacroSeries,
  type MacroDeskIndicator,
  type MacroDeskPayload,
  type MacroDeskSeries,
  type MacroDeskSeriesMeta,
} from "@/lib/macroDeskSignals";

function series(
  points: Array<[string, number]>,
  meta: MacroDeskSeriesMeta,
): MacroDeskSeries {
  return summarizeMacroSeries(
    points.map(([date, value]) => ({ date, value })),
    meta,
  );
}

function buildFixture(): MacroDeskPayload {
  const net = series(
    [
      ["2026-11-20", 5.5],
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
  );
  const walcl = series(
    [
      ["2026-12-02", 6.6],
      ["2026-12-09", 6.58],
      ["2026-12-16", 6.6],
    ],
    { sourceId: "fred-walcl", sourceUrl: MACRO_DESK_SOURCE_URLS.walcl, unit: "usd_tn", digits: 2 },
  );
  const tga = series(
    [
      ["2026-12-16", 0.91],
      ["2026-12-17", 0.9],
    ],
    { sourceId: "treasury-tga", sourceUrl: MACRO_DESK_SOURCE_URLS.tga, unit: "usd_tn", digits: 3 },
  );
  const rrp = series(
    [
      ["2026-12-17", 0.6],
      ["2026-12-18", 0.5],
    ],
    { sourceId: "nyfed-rrp", sourceUrl: MACRO_DESK_SOURCE_URLS.rrp, unit: "usd_bn", digits: 1 },
  );

  const move = series(
    [
      ["2026-12-08", 74.2],
      ["2026-12-09", 76.8],
      ["2026-12-10", 79.4],
      ["2026-12-11", 82.1],
      ["2026-12-14", 84.6],
      ["2026-12-15", 88.3],
      ["2026-12-16", 86.2],
      ["2026-12-17", 87.04],
    ],
    { sourceId: "yahoo-move", sourceUrl: MACRO_DESK_SOURCE_URLS.move, unit: "index", digits: 1 },
  );
  const hy = series(
    [
      ["2026-12-08", 3.55],
      ["2026-12-09", 3.6],
      ["2026-12-10", 3.58],
      ["2026-12-11", 3.62],
      ["2026-12-14", 3.65],
      ["2026-12-15", 3.91],
      ["2026-12-16", 3.89],
      ["2026-12-17", 3.71],
    ],
    { sourceId: "fred-hy-oas", sourceUrl: MACRO_DESK_SOURCE_URLS.hyOas, unit: "pct", digits: 2 },
  );

  const t10y2y = series(
    [
      ["2026-12-14", 21],
      ["2026-12-15", 20],
      ["2026-12-16", 19],
      ["2026-12-17", 18],
      ["2026-12-18", 17],
    ],
    { sourceId: "fred-t10y2y", sourceUrl: MACRO_DESK_SOURCE_URLS.t10y2y, unit: "bps", digits: 0 },
  );
  const dfii10 = series(
    [
      ["2026-12-09", 2.71],
      ["2026-12-14", 2.76],
      ["2026-12-15", 2.77],
      ["2026-12-16", 2.81],
      ["2026-12-17", 2.86],
    ],
    { sourceId: "fred-dfii10", sourceUrl: MACRO_DESK_SOURCE_URLS.dfii10, unit: "pct", digits: 2 },
  );

  const t10yie = series(
    [
      ["2026-12-09", 2.05],
      ["2026-12-11", 2.1],
      ["2026-12-15", 2.09],
      ["2026-12-16", 2.09],
      ["2026-12-17", 2.13],
      ["2026-12-18", 2.14],
    ],
    { sourceId: "fred-t10yie", sourceUrl: MACRO_DESK_SOURCE_URLS.t10yie, unit: "pct", digits: 2 },
  );
  const copperGold = series(
    [
      ["2026-11-10", 0.001464],
      ["2026-11-20", 0.001476],
      ["2026-12-10", 0.001485],
      ["2026-12-16", 0.001489],
      ["2026-12-17", 0.001487],
    ],
    {
      sourceId: "derived-copper-gold",
      sourceUrl: MACRO_DESK_SOURCE_URLS.copper,
      unit: "ratio",
      digits: 6,
    },
  );
  const copper = series(
    [
      ["2026-11-10", 5.3],
      ["2026-12-16", 5.47],
      ["2026-12-17", 5.466],
    ],
    { sourceId: "yahoo-copper", sourceUrl: MACRO_DESK_SOURCE_URLS.copper, unit: "usd", digits: 3 },
  );
  const gold = series(
    [
      ["2026-11-10", 3620.0],
      ["2026-12-16", 3672.9],
      ["2026-12-17", 3675.1],
    ],
    { sourceId: "yahoo-gold", sourceUrl: MACRO_DESK_SOURCE_URLS.gold, unit: "usd", digits: 1 },
  );

  const liquidityLadder = buildMacroDeskLadder(net, {
    labelKo: "연준 순유동성",
    labelEn: "Fed net liquidity",
    thresholds: [],
  });
  const moveLadder = buildMacroDeskLadder(move, {
    labelKo: "^MOVE 채권 변동성",
    labelEn: "^MOVE bond volatility",
    thresholds: [
      { value: MACRO_DESK_THRESHOLDS.moveStress, labelKo: "스트레스 경계", labelEn: "Stress line", tone: "danger" },
    ],
  });
  const hyLadder = buildMacroDeskLadder(hy, {
    labelKo: "하이일드 OAS",
    labelEn: "High-yield OAS",
    thresholds: [
      { value: MACRO_DESK_THRESHOLDS.hyOasStressPct, labelKo: "스트레스 경계", labelEn: "Stress line", tone: "danger" },
    ],
  });
  const t10y2yLadder = buildMacroDeskLadder(t10y2y, {
    labelKo: "10Y–2Y 금리차",
    labelEn: "10Y–2Y spread",
    thresholds: [{ value: 0, labelKo: "역전 경계", labelEn: "Inversion line", tone: "warn" }],
  });
  const dfii10Ladder = buildMacroDeskLadder(dfii10, {
    labelKo: "10Y 실질금리 (TIPS)",
    labelEn: "10Y real yield (TIPS)",
    thresholds: [
      { value: 2.0, labelKo: "긴축 2%", labelEn: "Restrictive 2%", tone: "warn" },
      { value: 0, labelKo: "0% 경계", labelEn: "Zero line", tone: "info" },
    ],
  });
  const t10yieLadder = buildMacroDeskLadder(t10yie, {
    labelKo: "10Y 기대인플레",
    labelEn: "10Y breakeven",
    thresholds: [
      { value: 2.5, labelKo: "인플레 경계", labelEn: "Elevated line", tone: "warn" },
      { value: 2.0, labelKo: "2% 목표선", labelEn: "2% target", tone: "info" },
    ],
  });
  const copperGoldLadder = buildMacroDeskLadder(copperGold, {
    labelKo: "구리/금 비율",
    labelEn: "Copper/gold ratio",
    thresholds: [],
  });

  const indicators: MacroDeskIndicator[] = [
    {
      id: "liquidity",
      ok: true,
      series: [net, walcl, tga, rrp],
      ladders: liquidityLadder ? [liquidityLadder] : [],
      regime: liquidityRegime(net),
      secondaryRegime: null,
    },
    {
      id: "risk",
      ok: true,
      series: [move, hy],
      ladders: [moveLadder, hyLadder].filter((l) => l != null) as NonNullable<typeof moveLadder>[],
      regime: riskRegime(move, hy),
      secondaryRegime: null,
    },
    {
      id: "curve",
      ok: true,
      series: [t10y2y, dfii10],
      ladders: [t10y2yLadder, dfii10Ladder].filter((l) => l != null) as NonNullable<typeof t10y2yLadder>[],
      regime: curveRegime(t10y2y),
      secondaryRegime: realRateRegime(dfii10),
    },
    {
      id: "inflation",
      ok: true,
      series: [t10yie, copperGold, copper, gold],
      ladders: [t10yieLadder, copperGoldLadder].filter((l) => l != null) as NonNullable<typeof t10yieLadder>[],
      regime: inflationRegime(t10yie),
      secondaryRegime: copperGoldMomentum(copperGold),
    },
  ];

  return {
    ok: true,
    fetchedAt: "2026-12-19T03:30:00.000Z",
    indicators,
    sources: [
      { id: "fred-walcl", ok: true },
      { id: "fred-hy-oas", ok: true },
      { id: "fred-t10y2y", ok: true },
      { id: "fred-dfii10", ok: true },
      { id: "fred-t10yie", ok: true },
      { id: "yahoo-move", ok: true },
      { id: "yahoo-copper", ok: true },
      { id: "yahoo-gold", ok: true },
      { id: "treasury-tga", ok: true },
      { id: "nyfed-rrp", ok: true },
    ],
    notes: [],
  };
}

const PAYLOAD = buildFixture();

function render(over: Partial<MacroDeskBodyProps> = {}): string {
  return renderToStaticMarkup(
    createElement(MacroDeskBody, {
      lang: "ko",
      payload: PAYLOAD,
      open: true,
      onToggle: () => {},
      expanded: [],
      onToggleIndicator: () => {},
      tasteLock: false,
      ...over,
    }),
  );
}

describe("기관 매크로 데스크 — 접힌 줄과 지표 줄", () => {
  it("접힌 줄에는 이름과 네 레짐만 적고 본문은 감춘다", () => {
    const html = render({ open: false });
    expect(html).toContain("data-macro-desk");
    expect(html).toContain("기관 매크로 데스크");
    expect(html).toContain("aria-expanded=\"false\"");
    expect(html).toContain("확장");
    expect(html).toContain("안정");
    expect(html).toContain("정상");
    expect(html).toContain("인플레 안정");
    expect(html).not.toContain("data-macro-desk-body");
    expect(html).not.toContain("data-macro-desk-row");
  });

  it("펼치면 네 지표가 값·레짐 배지·미니 추세선과 함께 한 줄씩 선다", () => {
    const html = render();
    expect(html).toContain("data-macro-desk-body");
    expect(html).toContain("data-macro-desk-row=\"liquidity\"");
    expect(html).toContain("data-macro-desk-row=\"risk\"");
    expect(html).toContain("data-macro-desk-row=\"curve\"");
    expect(html).toContain("data-macro-desk-row=\"inflation\"");
    expect(html).toContain("연준 순유동성");
    expect(html).toContain("$5.70T");
    expect(html).toContain("전주 +$0.05T");
    expect(html).toContain("MOVE 87.0");
    expect(html).toContain("HY 3.71%");
    expect(html).toContain("+17bp");
    expect(html).toContain("실질 2.86%");
    expect(html).toContain("2.14%");
    expect(html).toContain("구리/금 0.001487");
    expect(html).toContain("data-macro-desk-regime=\"expansion\"");
    expect(html).toContain("data-macro-desk-regime=\"calm\"");
    expect(html).toContain("data-macro-desk-regime=\"normal\"");
    expect(html).toContain("data-macro-desk-regime=\"restrictive\"");
    expect(html).toContain("data-macro-desk-regime=\"contained\"");
    expect(html).toContain("data-macro-desk-regime=\"copper-gold-up\"");
    expect((html.match(/data-macro-desk-spark/g) ?? []).length).toBe(4);
    // 데이터 주기·지연을 지표 줄마다 적는다
    expect(html).toContain("data-macro-desk-row-cadence=\"liquidity\"");
    expect(html).toContain("주간 발표(목) + 일간");
    expect(html).toContain("약 15분 지연 · 일간 종가");
    expect(html).toContain("일간 종가 (하루~이틀 지연)");
    expect(html).toContain("일간 종가 · 약 15분 지연");
    // 줄을 누르기 전에는 상세가 열리지 않는다
    expect(html).not.toContain("data-macro-desk-detail");
    expect(html).not.toContain("data-macro-desk-chart");
  });

  it("지표 줄을 펼치면 호가창형 레짐 래더와 다중 시계열 차트가 함께 나온다", () => {
    const html = render({ expanded: ["liquidity"] });
    expect(html).toContain("data-macro-desk-detail=\"liquidity\"");
    expect(html).toContain("data-macro-desk-ladder=\"derived-net-liquidity\"");
    expect(html).toContain("data-macro-desk-rung=\"observed-extreme\"");
    expect(html).toContain("data-side=\"above\"");
    expect(html).toContain("data-side=\"below\"");
    expect(html).toContain("data-macro-desk-ladder-current=\"5.7\"");
    expect(html).toContain("현재 $5.70T");
    expect(html).toContain("백분위");
    // 차트: 순유동성·WALCL·TGA 세 계열
    expect(html).toContain("data-macro-desk-chart=\"liquidity\"");
    expect(html).toContain("data-macro-desk-chart-line=\"derived-net-liquidity\"");
    expect(html).toContain("data-macro-desk-chart-line=\"fred-walcl\"");
    expect(html).toContain("data-macro-desk-chart-line=\"treasury-tga\"");
    // 공용 기간 10단 — 일간 계열이라 6시간·1일은 잠그고 1주부터 연다
    expect(html).toContain('data-chart-timeframe-selector="daily"');
    expect(html).toMatch(/data-chart-timeframe="6H" data-enabled="0"[^>]*disabled=""/);
    expect(html).toMatch(/data-chart-timeframe="1D" data-enabled="0"[^>]*disabled=""/);
    expect(html).toMatch(/data-chart-timeframe="1W" data-enabled="1"/);
    expect(html).toContain('data-macro-desk-chart-tf="1Y"');
    // 구성 계열 값 줄과 원문 링크
    expect(html).toContain("data-macro-desk-series=\"fred-walcl\"");
    expect(html).toContain("data-macro-desk-series=\"treasury-tga\"");
    expect(html).toContain("data-macro-desk-series=\"nyfed-rrp\"");
    expect(html).toContain("$6.60T");
    expect(html).toContain("$0.900T");
    expect(html).toContain("$0.5B");
    expect(html).toContain(`href="${MACRO_DESK_SOURCE_URLS.walcl}"`);
    expect(html).toContain(`href="${MACRO_DESK_SOURCE_URLS.tga}"`);
    expect(html).toContain(`href="${MACRO_DESK_SOURCE_URLS.rrp}"`);
    expect(html).toContain("rel=\"noopener noreferrer\"");
    expect(html).toContain("원문");
    // 호가창 잔량이 아니라는 단서
    expect(html).toContain("data-macro-desk-ladder-note");
    expect(html).toContain("실시간 호가 잔량이 아닙니다");
    // 발표 주기·지연과 알아보기 쉬운 출처 표기
    expect(html).toContain("data-macro-desk-timing=\"liquidity\"");
    expect(html).toContain("발표 주기 · 지연");
    expect(html).toContain("미 연준(세인트루이스 연은) 주간 발표(매주 목요일)");
    expect(html).toContain("WALCL 주간 발표(매주 목요일)에 TGA·ON RRP 일간 값을 반영");
    expect(html).toContain("미 재무부 일간 공시(Daily Treasury Statement)");
    expect(html).toContain("data-macro-desk-cadence=\"fed-weekly-thursday\"");
    expect(html).toContain("data-macro-desk-cadence=\"mixed-weekly-daily\"");
    expect(html).toContain("title=\"미 연준(세인트루이스 연은) 공식 발표 — WALCL 연준 총자산 (주간 발표, 매주 목요일)\"");
    // 생짜 FRED 라벨은 쓰지 않는다
    expect(html).not.toMatch(/FRED/);
  });

  it("차트 선은 인접 구간(i−1 → i)마다 오르면 초록·내리면 빨강 — 기관 매크로 차트와 미니 추세선", () => {
    const html = render({ expanded: ["liquidity"] });
    // 지표 줄 미니 추세선 4개 — 하나하나 구간별 색 선으로 그린다
    expect((html.match(/data-macro-desk-spark/g) ?? []).length).toBe(4);
    expect(html).toMatch(/stroke="#34d399"[^>]*data-trend-segment="up"/);
    expect(html).toMatch(/stroke="#ef4444"[^>]*data-trend-segment="down"/);
    // 순유동성 차트: 5.5 → 5.72(오름·초록) → 5.55(내림·빨강) → 5.65 → 5.70
    const at = html.indexOf('data-macro-desk-chart-line="derived-net-liquidity"');
    expect(at).toBeGreaterThan(-1);
    const lineHtml = html.slice(at, html.indexOf("</g>", at));
    expect(lineHtml).toMatch(
      /stroke="#34d399"[^>]*data-trend-segment="up"[^>]*data-trend-from="5.5"[^>]*data-trend-to="5.72"/,
    );
    expect(lineHtml).toMatch(
      /stroke="#ef4444"[^>]*data-trend-segment="down"[^>]*data-trend-from="5.72"[^>]*data-trend-to="5.55"/,
    );
    // 같은 계열의 단색 <path> 선은 더 이상 그리지 않는다(구간 <line> 만)
    expect(lineHtml).not.toMatch(/<path[^>]*stroke=/);
    // 호버 십자선·툴팁은 상호작용 중에만 나온다 — 서버 렌더에는 없음
    expect(html).not.toContain("data-trend-tooltip");
  });

  it("위험 지표를 펼치면 임계선(110 · 4.0%)이 래더와 차트에 들어간다", () => {
    const html = render({ expanded: ["risk"] });
    expect(html).toContain("data-macro-desk-ladder=\"yahoo-move\"");
    expect(html).toContain("data-macro-desk-ladder=\"fred-hy-oas\"");
    expect(html).toContain("data-macro-desk-rung=\"threshold\"");
    expect(html).toContain("스트레스 경계");
    expect(html).toContain("110.0");
    expect(html).toContain("4.00%");
    expect(html).toContain("data-macro-desk-chart=\"risk\"");
    expect(html).toContain("data-macro-desk-chart-line=\"yahoo-move\"");
    expect(html).toContain("data-macro-desk-chart-line=\"fred-hy-oas\"");
    expect(html).toContain("data-macro-desk-chart-threshold=\"110\"");
    expect(html).toContain("data-macro-desk-chart-threshold=\"4\"");
    expect(html).toContain("data-macro-desk-legend");
    // 야후는 약 15분 지연, 미 연준 일간은 영업일 종가
    expect(html).toContain("data-macro-desk-cadence=\"yahoo-delayed-15m\"");
    expect(html).toContain("data-macro-desk-cadence=\"fed-daily-close\"");
    expect(html).toContain("약 15분 지연");
    expect(html).toContain("Yahoo Finance 장중 시세(약 15분 지연)");
    expect(html).toContain("미 연준(세인트루이스 연은) 공식 일간(영업일 종가, 하루~이틀 지연)");
    expect(html).not.toMatch(/FRED/);
  });

  it("금리차·인플레 지표를 펼치면 각각 두 래더와 두 축 차트가 나온다", () => {
    const curveHtml = render({ expanded: ["curve"] });
    expect(curveHtml).toContain("data-macro-desk-ladder=\"fred-t10y2y\"");
    expect(curveHtml).toContain("data-macro-desk-ladder=\"fred-dfii10\"");
    expect(curveHtml).toContain("역전 경계");
    expect(curveHtml).toContain("긴축 2%");
    expect(curveHtml).toContain("data-macro-desk-chart=\"curve\"");
    expect(curveHtml).toContain("data-macro-desk-chart-line=\"fred-t10y2y\"");
    expect(curveHtml).toContain("data-macro-desk-chart-line=\"fred-dfii10\"");

    const inflationHtml = render({ expanded: ["inflation"] });
    expect(inflationHtml).toContain("data-macro-desk-ladder=\"fred-t10yie\"");
    expect(inflationHtml).toContain("data-macro-desk-ladder=\"derived-copper-gold\"");
    expect(inflationHtml).toContain("2% 목표선");
    expect(inflationHtml).toContain("data-macro-desk-chart=\"inflation\"");
    expect(inflationHtml).toContain("data-macro-desk-chart-line=\"fred-t10yie\"");
    expect(inflationHtml).toContain("data-macro-desk-chart-line=\"derived-copper-gold\"");
    // 비율에 들어가지 않은 원 계열
    expect(inflationHtml).toContain("data-macro-desk-series=\"yahoo-copper\"");
    expect(inflationHtml).toContain("data-macro-desk-series=\"yahoo-gold\"");
    expect(inflationHtml).toContain("$5.466");
    expect(inflationHtml).toContain("$3,675.1");
  });

  it("여러 지표를 동시에 펼칠 수 있다", () => {
    const html = render({ expanded: ["liquidity", "curve"] });
    expect(html).toContain("data-macro-desk-detail=\"liquidity\"");
    expect(html).toContain("data-macro-desk-detail=\"curve\"");
    expect(html).not.toContain("data-macro-desk-detail=\"risk\"");
  });
});

describe("자료 없음 · 불러오는 중 · 영어", () => {
  it("받기 전에는 불러오는 중으로 적는다", () => {
    const html = render({ payload: null, loading: true, open: true });
    expect(html).toContain("불러오는 중…");
    expect(html).toContain("data-macro-desk-loading");
    expect(html).not.toContain("data-macro-desk-row");
  });

  it("응답이 없으면 값을 지어내지 않고 비워 둔다", () => {
    const html = render({ payload: null, open: true });
    expect(html).toContain("자료 없음");
    expect(html).toContain("data-macro-desk-missing");
    expect(html).toContain("자료를 받지 못했습니다 — 비워 둡니다.");
    expect(html).not.toContain("data-macro-desk-row");
  });

  it("지표가 실패했으면 펼쳐도 자료 없음으로 둔다", () => {
    const failed = buildFixture();
    failed.indicators[0] = {
      ...failed.indicators[0]!,
      ok: false,
      series: failed.indicators[0]!.series.map((s) => ({ ...s, ok: false, value: null, history: [], stats: null, error: "down" })),
      ladders: [],
      regime: null,
    };
    const html = render({ payload: failed, expanded: ["liquidity"] });
    expect(html).toContain("자료 없음");
    expect(html).toContain("data-macro-desk-missing");
    expect(html).not.toContain("data-macro-desk-chart=\"liquidity\"");
  });

  it("영어 화면에는 영어 이름과 문구를 쓴다", () => {
    const html = render({ lang: "en", expanded: ["risk"] });
    expect(html).toContain("Institutional macro desk");
    expect(html).toContain("Fed net liquidity");
    expect(html).toContain("MOVE · High yield");
    expect(html).toContain("Curve · Real yield");
    expect(html).toContain("Breakeven · Copper/gold");
    expect(html).toContain("Expanding");
    expect(html).toContain("Calm");
    expect(html).toContain("Normal");
    expect(html).toContain("Restrictive real yield");
    expect(html).toContain("Contained");
    expect(html).toContain("Copper/gold rising");
    expect(html).toContain("Stress line");
    expect(html).toContain("Not live order-book depth".replace("Not", "not"));
    expect(html).toContain("source");
    // 영어 모드의 주기·출처 표기
    expect(html).toContain("Release cadence · delay");
    expect(html).toContain("US Federal Reserve (St. Louis Fed)");
    expect(html).toContain("~15m delayed");
    expect(html).toContain("Weekly (Thu)");
    expect(html).toContain("Daily close");
    expect(html).not.toContain("기관 매크로 데스크");
    expect(html).not.toContain("연준 순유동성");
  });
});

describe("차트 기하와 머리글 문구", () => {
  it("위험 지표 차트는 왼쪽(^MOVE)·오른쪽(HY OAS) 두 축과 임계선을 만든다", () => {
    const chartSeries = macroChartSeriesFor(PAYLOAD.indicators[1]!);
    expect(chartSeries.map((s) => s.id)).toEqual(["yahoo-move", "fred-hy-oas"]);
    expect(chartSeries.map((s) => s.axis)).toEqual(["left", "right"]);

    const geo = buildMacroChartGeometry(chartSeries);
    expect(geo).not.toBeNull();
    expect(geo!.width).toBe(MACRO_CHART_WIDTH);
    expect(geo!.height).toBe(MACRO_CHART_HEIGHT);
    expect(geo!.lines).toHaveLength(2);
    expect(geo!.lines[0]!.path.startsWith("M")).toBe(true);
    expect(geo!.lines[0]!.areaPath).not.toBeNull();
    expect(geo!.lines[0]!.last?.value).toBe(87.04);
    expect(geo!.lines[1]!.last?.value).toBe(3.71);
    expect(geo!.axes.left).not.toBeNull();
    expect(geo!.axes.right).not.toBeNull();
    expect(geo!.thresholds.map((t) => t.value).sort((a, b) => a - b)).toEqual([4, 110]);
    expect(geo!.thresholds.every((t) => t.y >= geo!.plot.y && t.y <= geo!.plot.y + geo!.plot.h)).toBe(true);
    expect(geo!.grid).toHaveLength(3);
    expect(geo!.dateTicks).toHaveLength(3);
    expect(geo!.dateTicks[0]!.label).toMatch(/^\d{2}-\d{2}$/);
    // 축 눈금은 범위 안에 들어온다
    for (const line of geo!.lines) {
      expect(line.last!.x).toBeGreaterThanOrEqual(geo!.plot.x);
      expect(line.last!.x).toBeLessThanOrEqual(geo!.plot.x + geo!.plot.w);
      expect(line.last!.y).toBeGreaterThanOrEqual(geo!.plot.y);
      expect(line.last!.y).toBeLessThanOrEqual(geo!.plot.y + geo!.plot.h);
    }
  });

  it("한 계열만 남아도 차트를 그리고, 계열이 없으면 null이다", () => {
    const onlyMove = macroChartSeriesFor(PAYLOAD.indicators[1]!).slice(0, 1);
    const geo = buildMacroChartGeometry(onlyMove);
    expect(geo).not.toBeNull();
    expect(geo!.lines).toHaveLength(1);
    expect(geo!.axes.left).not.toBeNull();
    expect(geo!.axes.right).toBeNull();
    expect(buildMacroChartGeometry([])).toBeNull();
  });

  it("지표 머리글은 받은 값만 적는다", () => {
    expect(indicatorHeadline(PAYLOAD.indicators[0]!, false)).toEqual({
      primary: "$5.70T",
      secondary: "전주 +$0.05T",
    });
    expect(indicatorHeadline(PAYLOAD.indicators[1]!, false)).toEqual({
      primary: "MOVE 87.0 · HY 3.71%",
      secondary: "",
    });
    expect(indicatorHeadline(PAYLOAD.indicators[2]!, false)).toEqual({
      primary: "+17bp · 실질 2.86%",
      secondary: "",
    });
    expect(indicatorHeadline(PAYLOAD.indicators[3]!, false)).toEqual({
      primary: "2.14% · 구리/금 0.001487",
      secondary: "",
    });
  });
});

describe("베타 퍼널 3단 · 매크로 데스크 맛보기 잠금(tasteLock)", () => {
  it("지표 줄은 그대로이고, 펼친 상세의 래더·1년 추이는 잠금 줄 뒤로 간다", () => {
    const html = render({ expanded: ["liquidity"], tasteLock: true });
    // 실제 상단 지표(무료) — 지표 줄 값·레짐·미니 추세선
    expect(html).toContain('data-macro-desk-row="liquidity"');
    expect(html).toContain("$5.70T");
    expect(html).toContain("data-macro-desk-value");
    // 잠금 미리보기 — 래더 머리글(지표 이름·기준일·발행 주기·원문·전주 변화)
    expect(html).toContain('data-macro-desk-preview="liquidity"');
    expect(html).toContain('data-macro-desk-ladder-head="derived-net-liquidity"');
    expect(html).toContain("2026-12-18");
    // 잠금 줄
    expect(html).toContain('data-pro-gate="macro-desk-liquidity"');
    expect(html).toContain('data-pro-gate-state="locked"');
    expect(html).toContain('data-pro-lock-footer="macro-desk-liquidity"');
    // 잠긴 쪽(래더 줄·차트·구성 계열)은 그리지 않는다
    expect(html).not.toContain("data-macro-desk-chart-block");
    expect(html).not.toContain('data-macro-desk-components="liquidity"');
    expect(html).not.toContain("data-macro-desk-ladder-block");
    // 발표 주기·지연과 래더 설명은 사실 정보라 잠그지 않는다
    expect(html).toContain('data-macro-desk-timing="liquidity"');
    expect(html).toContain("data-macro-desk-ladder-note");
  });

  it("펼치지 않은 지표에는 잠금 줄이 없다", () => {
    const html = render({ expanded: ["liquidity"], tasteLock: true });
    expect(html).toContain('data-pro-gate="macro-desk-liquidity"');
    expect(html).not.toContain('data-pro-gate="macro-desk-risk"');
  });

  it("tasteLock 이 없으면 예전처럼 래더와 차트를 전부 그린다", () => {
    const html = render({ expanded: ["liquidity"] });
    expect(html).toContain("data-macro-desk-chart-block");
    expect(html).toContain("data-macro-desk-ladder-block");
    expect(html).not.toContain("data-pro-gate");
  });

  it("홈 줄(접힌 줄) 요약·레짐은 잠금과 무관하게 그대로다", () => {
    const html = render({ open: false, tasteLock: true });
    expect(html).toContain("data-macro-desk-summary");
    expect(html).not.toContain("data-pro-gate");
  });
});
