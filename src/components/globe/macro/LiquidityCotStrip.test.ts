import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  formatContracts,
  formatPercentile,
  formatSignedUsdBn,
  formatSofrChangeBp,
  formatUsdBn,
  LiquidityCotBody,
} from "@/components/globe/macro/LiquidityCotStrip";
import {
  COT_SOURCE_URL,
  type CftcCotPayload,
  type CotMarket,
  type CotPosition,
  type CotZone,
} from "@/lib/cftcCot";
import {
  LIQUIDITY_SOURCE_URLS,
  type DollarLiquidityPayload,
  type LiquiditySeries,
} from "@/lib/dollarLiquidity";
import {
  TREASURY_AUCTIONS_SOURCE_URL,
  type TreasuryAuctionsPayload,
} from "@/lib/treasuryAuctions";

/** React SSR은 이웃한 텍스트 노드 사이에 <!-- --> 를 넣는다 — 문구를 찾을 땐 걷어 낸다 */
function text(html: string): string {
  return html.replace(/<!-- -->/g, "");
}

function series(over: Partial<LiquiditySeries>): LiquiditySeries {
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
  tga: series({
    value: 924.399,
    change: -11.306,
    weeklyChange: 101.374,
    sourceUrl: LIQUIDITY_SOURCE_URLS.treasuryTga,
  }),
  rrp: series({
    value: 19.502,
    change: 9.631,
    weeklyChange: 16.857,
    date: "2026-12-17",
    sourceId: "nyfed-rrp",
    sourceUrl: LIQUIDITY_SOURCE_URLS.nyFedRrp,
  }),
  sofr: series({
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

function position(over: Partial<CotPosition>): CotPosition {
  return {
    long: 100_000,
    short: 50_000,
    net: 50_000,
    weeklyChange: 1_000,
    percentile: 50,
    sampleSize: 260,
    zone: "neutral",
    history: [10_000, 20_000, 30_000, 50_000],
    reportDate: "2026-12-14",
    ...over,
  };
}

function market(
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
    nonCommercial: position(over),
    leveraged: leveraged
      ? position({ reportDate: "2026-12-14", ...leveraged })
      : null,
  };
}

const COT: CftcCotPayload = {
  ok: true,
  fetchedAt: "2026-12-18T05:00:00.000Z",
  reportDate: "2026-12-14",
  windowWeeks: 260,
  markets: [
    market(
      "wti",
      "WTI 원유",
      "WTI Crude",
      { net: 32_008, weeklyChange: -9_902, percentile: 0.2, zone: "short-extreme" },
      { long: 140_312, short: 147_987, net: -7_675, weeklyChange: -1_200, percentile: 0.1, zone: "short-extreme" },
    ),
    market(
      "gold",
      "금",
      "Gold",
      { net: 167_713, weeklyChange: 7_453, percentile: 34.4, zone: "neutral" },
      { net: 45_000, weeklyChange: 900, percentile: 88, zone: "long-stretch" },
    ),
    market("copper", "구리", "Copper", { net: 13_443, weeklyChange: 1_692, percentile: 44.4, zone: "neutral" }),
    market("ust10y", "미 10년 국채", "UST 10Y Note", {
      net: -698_896,
      weeklyChange: 127_294,
      percentile: 28.6,
      zone: "neutral",
    }),
    market("jpy", "일본 엔", "Japanese Yen", {
      net: 14_778,
      weeklyChange: -25_779,
      percentile: 75,
      zone: "long-stretch",
    }),
    market("spx", "S&P 500 E-mini", "S&P 500 E-mini", {
      net: -37_585,
      weeklyChange: 30_910,
      percentile: 46.6,
      zone: "neutral",
    }),
  ],
  sources: [
    { id: "cftc-legacy", ok: true, count: 1560 },
    { id: "cftc-disaggregated", ok: true, count: 780 },
  ],
  notes: [],
};

function render(over: {
  lang?: "ko" | "en";
  liquidity?: DollarLiquidityPayload | null;
  cot?: CftcCotPayload | null;
  open?: boolean;
  loading?: boolean;
  tasteLock?: boolean;
} = {}): string {
  return renderToStaticMarkup(
    createElement(LiquidityCotBody, {
      lang: over.lang ?? "ko",
      liquidity: over.liquidity === undefined ? LIQUIDITY : over.liquidity,
      cot: over.cot === undefined ? COT : over.cot,
      open: over.open ?? false,
      loading: over.loading ?? false,
      onToggle: () => {},
      tasteLock: over.tasteLock ?? false,
    }),
  );
}

describe("숫자 표기", () => {
  it("십억 달러와 계약 수, 백분위, bp를 약속한 꼴로 적는다", () => {
    expect(formatUsdBn(924.399)).toBe("$924.4B");
    expect(formatUsdBn(19.502, 2)).toBe("$19.50B");
    expect(formatUsdBn(-3.4)).toBe("-$3.4B");
    expect(formatSignedUsdBn(118.231)).toBe("+$118.2B");
    expect(formatSignedUsdBn(-11.306)).toBe("-$11.3B");
    expect(formatSignedUsdBn(0)).toBe("$0.0B");
    expect(formatContracts(32_008)).toBe("+32,008");
    expect(formatContracts(-698_896)).toBe("-698,896");
    expect(formatPercentile(0.2)).toBe("0.2%ile");
    expect(formatPercentile(null)).toBe("—");
    expect(formatSofrChangeBp(-0.01)).toBe("-1bp");
    expect(formatSofrChangeBp(0.02)).toBe("+2bp");
    expect(formatSofrChangeBp(null)).toBeNull();
  });
});

describe("달러 유동성 · COT 극단치 줄", () => {
  it("접힌 줄에는 주간 순유동성 방향과 COT 극단 수만 적는다", () => {
    const html = render();
    expect(html).toContain("data-liquidity-cot");
    expect(html).toContain("달러 유동성 · COT 극단치");
    expect(html).toContain("흡수 +$118.2B");
    expect(html).toContain("COT 극단 1");
    expect(html).toContain("aria-expanded=\"false\"");
    expect(html).not.toContain("data-liquidity-cot-body");
  });

  it("펼치면 TGA·ON RRP·SOFR 값과 변화, 순유동성 방향, 원문 링크를 적는다", () => {
    const html = render({ open: true });
    expect(html).toContain("data-liquidity-cot-body");
    expect(html).toContain("$924.4B");
    expect(html).toContain("직전 -$11.3B");
    expect(html).toContain("전주 +$101.4B");
    expect(html).toContain("$19.50B");
    expect(html).toContain("4.17%");
    expect(html).toContain("직전 -1bp");
    expect(html).toContain("전주 +2bp");
    expect(html).toContain("주간 순유동성 방향");
    expect(html).toContain("흡수 +$118.2B");
    expect(html).toContain("연준 자산(WALCL)은 넣지 않았습니다");
    expect(html).toContain("data-liquidity-net");
    expect(html).toContain("data-direction=\"drain\"");
    expect(html).toContain(`href="${LIQUIDITY_SOURCE_URLS.treasuryTga}"`);
    expect(html).toContain(`href="${LIQUIDITY_SOURCE_URLS.nyFedRrp}"`);
    expect(html).toContain(`href="${LIQUIDITY_SOURCE_URLS.nyFedSofr}"`);
    expect(html).toContain(`href="${COT_SOURCE_URL}"`);
    expect(html).toContain("rel=\"noopener noreferrer\"");
    expect(html).toContain("원문");
  });

  it("COT 여섯 계약의 순포지션·주간 변화·백분위와 관리형 머니를 적는다", () => {
    const html = render({ open: true });
    expect(html).toContain("data-cot-market=\"wti\"");
    expect(html).toContain("data-cot-market=\"spx\"");
    // 공용 기간 10단 — 주간 보고(COT)라 6시간·1일·1주는 잠그고 1개월부터 연다
    expect(html).toContain('data-chart-timeframe-selector="weekly"');
    expect(html).toMatch(/data-chart-timeframe="1W" data-enabled="0"[^>]*disabled=""/);
    expect(html).toContain("주 1회 발표 지표: 6시간·1일·1주 비활성");
    // 표본이 4주뿐인 고정 자료 — 1개월 이상은 「자료 범위 밖」으로 잠긴다(지어내지 않는다)
    expect(html).toMatch(/data-chart-timeframe="1M" data-enabled="0"[^>]*disabled=""/);
    expect(html).toContain("자료 범위 밖: 1개월");
    expect(html).toContain('data-cot-timeframe="1Y"');
    expect(html).toContain("2026-12-14 기준");
    expect(html).toContain("+32,008");
    expect(html).toContain("주간 -9,902");
    expect(html).toContain("숏 극단");
    expect(html).toContain("0.2%ile");
    expect(html).toContain("-7,675");
    expect(html).toContain("관리형 머니");
    expect(html).toContain("-698,896");
    expect(html).toContain("롱 편중");
    expect(html).toContain("260주 표본");
    expect(html).toContain("90%ile 이상 롱 극단");

    const ustRow = html.split("data-cot-market=\"ust10y\"")[1]!.split("</li>")[0]!;
    expect(ustRow).toContain("-698,896");
    expect(ustRow).not.toContain("관리형 머니");

    const wtiRow = html.split("data-cot-market=\"wti\"")[1]!.split("</li>")[0]!;
    expect(wtiRow).toContain("data-cot-zone=\"short-extreme\"");
    expect(wtiRow).toContain("data-cot-meter");
    expect(wtiRow).toContain("data-cot-position");
  });

  it("유동성을 못 받으면 값을 지어내지 않고 자료 없음으로 둔다", () => {
    const html = render({ open: true, liquidity: null });
    expect(html).toContain("유동성 자료 없음");
    expect(html).toContain("data-liquidity-missing");
    expect(html).toContain("자료를 받지 못했습니다 — 비워 둡니다.");
    expect(html).not.toContain("$924.4B");

    const failed = render({
      open: true,
      liquidity: {
        ...LIQUIDITY,
        ok: true,
        tga: { ...LIQUIDITY.tga, ok: false, value: null, change: null, weeklyChange: null },
        net: { ok: false, dailyDrainBn: null, weeklyDrainBn: null, direction: null },
      },
    });
    expect(failed).toContain("TGA·ON RRP 둘 다 있어야 계산");
    expect(failed).not.toContain("$924.4B");
    expect(failed).toContain("$19.50B");
  });

  it("COT를 못 받으면 빈 목록으로 적는다", () => {
    const html = render({ open: true, cot: null });
    expect(html).toContain("COT 자료 없음");
    expect(html).toContain("data-cot-missing");
    expect(html).toContain("CFTC 자료를 받지 못했습니다 — 비워 둡니다.");
    expect(html).not.toContain("data-cot-market");
  });

  it("영어 화면에는 영어 이름과 문구를 쓴다", () => {
    const html = render({ lang: "en", open: true });
    expect(html).toContain("Liquidity · COT extremes");
    expect(html).toContain("Dollar liquidity");
    expect(html).toContain("Net liquidity · weekly");
    expect(html).toContain("Drain +$118.2B");
    expect(html).toContain("COT speculative extremes");
    expect(html).toContain("Short extreme");
    expect(html).toContain("Leveraged");
    expect(html).toContain("source");
    expect(html).toContain("WTI Crude");
    expect(html).toContain("COT extremes 1");
    expect(html).not.toContain("달러 유동성");
  });

  it("받기 전에는 불러오는 중으로 적는다", () => {
    const html = render({ loading: true, liquidity: null, cot: null });
    expect(html).toContain("불러오는 중…");
    const openHtml = render({ loading: true, liquidity: null, cot: null, open: true });
    expect(openHtml).toContain("data-liquidity-cot-loading");
  });
});

// CotZone 타입 확인
const _zones: CotZone[] = ["long-extreme", "short-extreme", "long-stretch", "short-stretch", "neutral"];
void _zones;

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

function renderWithAuctions(over: {
  lang?: "ko" | "en";
  auctions?: TreasuryAuctionsPayload | null;
  open?: boolean;
} = {}): string {
  return text(
    renderToStaticMarkup(
      createElement(LiquidityCotBody, {
        lang: over.lang ?? "ko",
        liquidity: LIQUIDITY,
        cot: COT,
        auctions: over.auctions === undefined ? AUCTIONS : over.auctions,
        open: over.open ?? true,
        loading: false,
        onToggle: () => {},
      }),
    ),
  );
}

describe("달러 유동성 줄 안 미 국채 입찰", () => {
  it("접힌 줄 요약에 국채 입찰 약세 수를 넣는다", () => {
    const html = renderWithAuctions({ open: false });
    expect(html).toContain("흡수 +$118.2B");
    expect(html).toContain("국채 입찰 약세 1");
    expect(html).toContain("COT 극단 1");
    expect(html).not.toContain("data-treasury-block");
  });

  it("펼치면 달러 유동성 아래, COT 위에 미 국채 입찰 블록이 붙는다", () => {
    const html = renderWithAuctions();
    expect(html).toContain("data-treasury-block");
    expect(html).toContain("미 국채 입찰 · 최근");
    expect(html).toContain('data-treasury-auction="5Y"');
    expect(html).toContain("B/C 2.21x");
    expect(html).toContain("5.033%");
    expect(html).toContain("약세");
    expect(html).toContain(`href="${TREASURY_AUCTIONS_SOURCE_URL}"`);
    expect(html.indexOf("data-liquidity-block")).toBeLessThan(html.indexOf("data-treasury-block"));
    expect(html.indexOf("data-treasury-block")).toBeLessThan(html.indexOf("data-cot-block"));
  });

  it("국채 입찰을 못 받으면 요약과 몸통에 자료 없음으로 적는다", () => {
    const closed = renderWithAuctions({ open: false, auctions: null });
    expect(closed).toContain("국채 입찰 자료 없음");
    const openHtml = renderWithAuctions({ open: true, auctions: null });
    expect(openHtml).toContain("data-treasury-missing");
    expect(openHtml).toContain("미 국채 입찰 자료를 받지 못했습니다 — 비워 둡니다.");
    expect(openHtml).not.toContain('data-treasury-auction="5Y"');
  });
});

describe("베타 퍼널 3단 · 맛보기 잠금(tasteLock)", () => {
  it("잠겨 있으면 달러 유동성 값은 그대로 보이고 국채 입찰·COT 목록은 잠금 줄 뒤로 간다", () => {
    const html = render({ open: true, tasteLock: true });
    // 실제 상단 지표(무료) — TGA·ON RRP·SOFR 값과 순유동성 방향
    expect(html).toContain("data-liquidity-block");
    expect(html).toContain("$924.4B");
    expect(html).toContain("주간 순유동성 방향");
    // 잠금 줄
    expect(html).toContain('data-pro-gate="liquidity-cot"');
    expect(html).toContain('data-pro-gate-state="locked"');
    expect(html).toContain("data-pro-lock-footer=\"liquidity-cot\"");
    expect(html).toContain("전체 이력 · 상세 보기 잠금");
    // 잠긴 쪽은 그리지 않는다
    expect(html).not.toContain("data-cot-block");
    expect(html).not.toContain("data-treasury-block");
    // 접힌 줄 요약은 그대로 보인다
    expect(html).toContain("흡수 +$118.2B");
    expect(html).toContain("COT 극단 1");
  });

  it("체크아웃 주소가 없으면 베타 테스터 무료 열기와 얼리버드 예약을 함께 보여 준다", () => {
    const prev = process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    try {
      const html = render({ open: true, tasteLock: true });
      expect(html).toContain("베타 테스터 무료 열기");
      expect(html).toContain("얼리버드 $29 예약");
      expect(html).toContain('data-pro-beta-unlock="liquidity-cot"');
      expect(html).toContain('data-pro-earlybird-open="liquidity-cot"');
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
      else process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL = prev;
    }
  });

  it("체크아웃 주소가 있으면 EARLY BIRD $29/mo 단추만 연다", () => {
    const prev = process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
    process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL = "https://buy.polar.sh/polar_cl_beta";
    try {
      const html = render({ open: true, tasteLock: true });
      expect(html).toContain("얼리버드 $29/월");
      expect(html).not.toContain("베타 테스터 무료 열기");
      expect(html).not.toContain("data-pro-beta-unlock");
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL;
      else process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL = prev;
    }
  });

  it("영어 화면에는 영어 잠금 문구를 쓴다", () => {
    const html = render({ open: true, tasteLock: true, lang: "en" });
    expect(html).toContain("Full history · drill-down locked");
    expect(html).toContain("Open free as a beta tester");
    expect(html).not.toContain("전체 이력 · 상세 보기 잠금");
  });

  it("tasteLock 이 없으면 예전처럼 전부 펼쳐 보인다", () => {
    const html = render({ open: true });
    expect(html).toContain("data-cot-block");
    expect(html).not.toContain("data-pro-gate");
  });
});
