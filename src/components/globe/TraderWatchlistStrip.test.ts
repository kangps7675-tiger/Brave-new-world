import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TraderWatchlistStripView } from "@/components/globe/TraderWatchlistStrip";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PreConflictRadarRow } from "@/lib/preConflictConvergence";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";
import type { TraderWatchPin } from "@/lib/traderWatchlist";
import type { TraderWatchData } from "@/lib/traderWatchlistModel";

const NOW = Date.parse("2026-12-21T06:00:00Z");
const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

function ticker(over: Partial<StockTickerItem> & { symbol: string }): StockTickerItem {
  return {
    label: over.symbol,
    price: 100,
    changePercent: 1.2,
    changeBasis: "prev-day",
    asOf: "2026-12-18",
    quoteSource: "yahoo",
    sparkline: [99, 100, 101],
    ...over,
  };
}

const PINS: TraderWatchPin[] = [
  { kind: "ticker", id: "CL=F", label: "WTI 원유", addedAt: NOW },
  { kind: "ticker", id: "NG=F", addedAt: NOW },
  { kind: "flashpoint", id: "fp-cuba-caribbean", label: "쿠바", addedAt: NOW },
  { kind: "polymarket", id: "pm-hormuz", addedAt: NOW },
  { kind: "kalshi", id: "KXHORMUZ-27", addedAt: NOW },
];

const CUBA_ROW: PreConflictRadarRow = {
  id: "fp-cuba-caribbean",
  nameKo: "쿠바·카리브해(관타나모·플로리다 해협)",
  nameEn: "Cuba & Caribbean (Guantánamo · Straits of Florida)",
  placeKo: "관타나모·아바나·플로리다 해협",
  placeEn: "Guantánamo / Havana / Straits of Florida",
  lat: 22,
  lng: -78.5,
  activeCount: 2,
  clearCount: 3,
  unknownCount: 1,
  axes: [
    { id: "military-air", state: "active", detailKo: "", detailEn: "", evidence: [] },
    { id: "gps-jam", state: "active", detailKo: "", detailEn: "", evidence: [] },
    { id: "exercise-navarea", state: "clear", detailKo: "", detailEn: "", evidence: [] },
    { id: "cyber-grid", state: "clear", detailKo: "", detailEn: "", evidence: [] },
    { id: "market-move", state: "unknown", detailKo: "", detailEn: "", evidence: [] },
    { id: "official-alert", state: "clear", detailKo: "", detailEn: "", evidence: [] },
  ] as unknown as PreConflictRadarRow["axes"],
};

const HORMUZ_MARKET = {
  id: "pm-hormuz",
  eventId: "ev-hormuz",
  eventSlug: "hormuz",
  eventTitle: "Hormuz closure",
  question: "Will the Strait of Hormuz close by March?",
  tags: "hormuz,iran",
  topic: "maritime",
  probability: 0.31,
  change24h: 0.12,
  volume24h: 150_000,
  liquidity: 30_000,
  endDate: "2027-03-01T00:00:00Z",
  daysToClose: 70,
  tokenId: "t1",
  noTokenId: null,
  conditionId: null,
  url: "https://polymarket.com/event/hormuz",
  focus: null,
  theater: null,
  keywordIds: [],
  subjects: { ko: ["호르무즈"], en: ["Hormuz"] },
  evidence: null,
  resolution: "Resolves Yes if the strait is officially closed before the deadline.",
} as unknown as PolymarketMarket;

const KALSHI_MARKET = {
  ticker: "KXHORMUZ-27",
  eventTicker: "KXHORMUZ",
  seriesTicker: null,
  eventTitle: "Hormuz transits",
  question: "Will the Strait of Hormuz have zero transits in a week?",
  subtitle: "By March 2027",
  topic: "maritime",
  category: "maritime",
  probability: 0.41,
  priceBasis: "mid",
  yesBid: 0.4,
  yesAsk: 0.42,
  lastPrice: 0.41,
  volume24h: 20_000,
  openInterest: null,
  closeTime: "2027-03-01T00:00:00Z",
  daysToClose: 70,
  url: "https://kalshi.com/markets/KXHORMUZ-27",
} as unknown as KalshiMarket;

const RECORDS: OfficialRecord[] = [
  {
    id: "rec-hormuz",
    docNumber: "OFAC-2026-120",
    agency: "U.S. Treasury OFAC",
    source: "U.S. Treasury OFAC",
    sourceId: "ofac",
    publishedAt: "2026-12-20T05:00:00Z",
    tier: 1,
    importanceTier: 1,
    title: "OFAC sanctions tanker network tied to Strait of Hormuz",
    summary: "Designations cover vessels transporting oil through Hormuz.",
    excerpt: "",
    sourceUrl: "https://example.gov/ofac-hormuz",
    countries: ["IR"],
    matchedKeywords: [],
  } as unknown as OfficialRecord,
  {
    id: "rec-cuba",
    docNumber: "OFAC-2026-121",
    agency: "U.S. Treasury OFAC",
    source: "U.S. Treasury OFAC",
    sourceId: "ofac",
    publishedAt: "2026-12-19T05:00:00Z",
    tier: 1,
    importanceTier: 1,
    title: "Treasury sanctions Cuban defense officials",
    summary: "Cuba sanctions package announced in Washington.",
    excerpt: "",
    sourceUrl: "https://example.gov/ofac-cuba",
    countries: ["CU"],
    matchedKeywords: [],
  } as unknown as OfficialRecord,
];

const DATA: TraderWatchData = {
  tickers: [
    ticker({ symbol: "CL=F", price: 81.32, changePercent: 2.4 }),
    ticker({ symbol: "BZ=F", price: 83.1, changePercent: 1.8 }),
    ticker({ symbol: "NG=F", price: 3.1, changePercent: null, stale: true, quoteSource: "fred" }),
    ticker({ symbol: "^VIX", price: 18.98, changePercent: 5.1 }),
  ],
  flashpoints: [CUBA_ROW],
  flashpointWindowHours: 48,
  polymarkets: [HORMUZ_MARKET],
  kalshiMarkets: [KALSHI_MARKET],
  records: RECORDS,
  news: [
    {
      id: "n1",
      title: "Naval drills begin near Cuba, Havana says",
      text: "Naval drills begin near Cuba, Havana says",
      source: "Reuters",
      at: Date.parse("2026-12-20T20:00:00Z"),
      url: "https://www.reuters.com/world/cuba-drills",
    },
  ],
};

function renderView(
  over: {
    lang?: LabelLanguage;
    pins?: TraderWatchPin[];
    data?: TraderWatchData;
    openKey?: string | null;
  } = {},
): string {
  return renderToStaticMarkup(
    createElement(TraderWatchlistStripView, {
      lang: over.lang ?? "ko",
      pins: over.pins ?? PINS,
      data: over.data ?? DATA,
      openKey: over.openKey ?? null,
      onSelect: () => {},
      onUnpin: () => {},
      now: NOW,
    }),
  );
}

const BANNED =
  /(매수|매도|추천|수혜주|유망주|목표주가|투자의견|\bbuy\b|\bsell\b|recommend|beneficiar|price target|outperform|overweight)/i;

describe("TraderWatchlistStrip — 내 포지션 워치리스트 스트립", () => {
  it("핀이 없으면 가벼운 온보딩 힌트만 두고 칩을 그리지 않는다 — 한영", () => {
    const ko = renderView({ pins: [] });
    expect(ko).toContain("data-trader-watchlist-strip");
    expect(ko).toContain("data-trader-watchlist-empty");
    expect(ko).toContain("관심 화약고·티커·폴리마켓을 ☆로 핀 고정해 두세요");
    expect(ko).not.toContain("data-trader-watch-chip=");
    expect(ko).not.toContain("data-trader-watch-drilldown=");

    const en = renderView({ pins: [], lang: "en" });
    expect(en).toContain("Pin flashpoints · tickers · prediction markets with ☆");
    expect(en).not.toMatch(/[가-힣]/);
  });

  it("핀 고정한 티커·화약고·예측시장 숫자를 한 줄 칩으로 색깔과 함께 그린다", () => {
    const html = renderView();
    expect(html).toContain('data-trader-watch-chip="ticker:CL=F"');
    expect(html).toContain('data-chip-tone="up"');
    expect(html).toContain("WTI 원유");
    expect(html).toContain("+2.4%");

    // 묵은 값은 등락률을 지어내지 않고 —·지연으로 둔다
    const ng = html.slice(html.indexOf('data-trader-watch-chip="ticker:NG=F"'));
    expect(ng.slice(0, ng.indexOf("</button>"))).toContain("—");
    expect(ng.slice(0, ng.indexOf("</button>"))).toContain("지연");

    expect(html).toContain('data-trader-watch-chip="flashpoint:fp-cuba-caribbean"');
    expect(html).toContain('data-chip-tone="alert"');
    expect(html).toContain("2/6");

    expect(html).toContain('data-trader-watch-chip="polymarket:pm-hormuz"');
    expect(html).toContain("31%");
    expect(html).toContain("+12%p");

    expect(html).toContain('data-trader-watch-chip="kalshi:KXHORMUZ-27"');
    expect(html).toContain("41%");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderView({ lang: "en", openKey: "ticker:CL=F" });
    expect(html).not.toMatch(/[가-힣]/);
    expect(html).toContain("My position watchlist");
    expect(html).toContain("PRIMARY RECORD");
    expect(html).toMatch(/not investment advice/i);
  });

  it("티커 칩을 누르면 그 자리에서 현재가·기준일·장상태·1차 원문·연관 심볼이 열린다", () => {
    const html = renderView({ openKey: "ticker:CL=F" });
    expect(html).toContain('data-trader-watch-drilldown="ticker:CL=F"');
    expect(html).toContain('role="region"');
    expect(html).toContain("81.32");
    expect(html).toContain("+2.4%");
    // 2026-12-21 06:00 UTC = 뉴욕 일요일 밤 → 정규장 시간 밖
    expect(html).toContain("미국 정규장 시간 밖");
    expect(html).toContain("12/18 기준 · 전일 대비");
    expect(html).toContain("출처: Yahoo Finance");
    // 1차 원문이 FIFO 후보에 있다
    expect(html).toContain("PRIMARY RECORD");
    expect(html).toContain("href=\"https://example.gov/ofac-hormuz\"");
    expect(html).toContain('data-watch-dd-evidence-item="primary"');
    // 같은 선물 묶음의 연관 참고 심볼
    expect(html).toContain('data-watch-dd-symbol="BZ=F"');
    expect(html).toContain("연관 참고 심볼 · 투자 권유 아님");
    expect(html).toContain("투자 권유 아님 · 매매를 권하지 않습니다");
  });

  it("묵은 시세는 지연으로 적고 등락률을 비운다", () => {
    const html = renderView({ openKey: "ticker:NG=F" });
    expect(html).toContain('data-trader-watch-drilldown="ticker:NG=F"');
    expect(html).toContain("3.10");
    expect(html).toContain("지연");
    expect(html).toContain("값이 묵어 등락률을 비웠습니다 · 미확인");
  });

  it("화약고 칩을 누르면 활성 축·확인 불가 수와 걸린 급보·1차 원문을 보여 준다", () => {
    const html = renderView({ openKey: "flashpoint:fp-cuba-caribbean" });
    expect(html).toContain('data-trader-watch-drilldown="flashpoint:fp-cuba-caribbean"');
    expect(html).toContain("2/6");
    expect(html).toContain("축 관측 활성");
    expect(html).toContain("최근 48시간 관측 · 예측 점수 아님");
    expect(html).toContain("활성 축: 군용기·비상 스쿽 · GPS 재밍");
    expect(html).toContain("확인 불가 축: 1");
    expect(html).toContain("Treasury sanctions Cuban defense officials");
    expect(html).toContain("Naval drills begin near Cuba, Havana says");
    // 남미 전장 참고 심볼 + 지경학 심볼
    expect(html).toContain('data-watch-dd-symbol="ITA"');
    expect(html).toContain('data-watch-dd-symbol="CL=F"');
  });

  it("예측시장 칩을 누르면 확률·24시간 변동·마감·걸린 근거·선물 심볼을 보여 준다", () => {
    const html = renderView({ openKey: "polymarket:pm-hormuz" });
    expect(html).toContain('data-trader-watch-drilldown="polymarket:pm-hormuz"');
    expect(html).toContain("31%");
    expect(html).toContain("+12%p");
    expect(html).toContain("D-70 · 최근 목록 기준 · 지연 가능");
    expect(html).toContain("24시간 거래대금 $150k");
    expect(html).toContain("OFAC sanctions tanker network tied to Strait of Hormuz");
    expect(html).toContain('data-watch-dd-symbol="CL=F"');
  });

  it("걸린 근거가 없으면 지어내지 않고 없다고 적는다", () => {
    const html = renderView({
      data: { ...DATA, records: [], news: [] },
      openKey: "polymarket:pm-hormuz",
    });
    expect(html).toContain("data-watch-dd-evidence-empty");
    expect(html).toContain("이 항목에 걸린 급보·1차 원문이 없습니다");
    expect(html).not.toContain("data-watch-dd-evidence-item");
  });

  it("매수·매도·추천 등 금지 문구가 한영 화면 어디에도 없다", () => {
    const targets: Array<{ lang: LabelLanguage; openKey: string | null }> = [
      { lang: "ko", openKey: null },
      { lang: "ko", openKey: "ticker:CL=F" },
      { lang: "ko", openKey: "flashpoint:fp-cuba-caribbean" },
      { lang: "ko", openKey: "polymarket:pm-hormuz" },
      { lang: "ko", openKey: "kalshi:KXHORMUZ-27" },
      { lang: "en", openKey: null },
      { lang: "en", openKey: "ticker:CL=F" },
      { lang: "en", openKey: "flashpoint:fp-cuba-caribbean" },
      { lang: "en", openKey: "polymarket:pm-hormuz" },
      { lang: "en", openKey: "kalshi:KXHORMUZ-27" },
    ];
    for (const target of targets) {
      const html = renderView(target);
      expect(BANNED.test(html), `${target.lang} ${target.openKey}`).toBe(false);
    }
  });

  it("자료를 못 받으면 숫자를 지어내지 않고 —·미확인으로 둔다", () => {
    const html = renderView({
      data: { tickers: [], flashpoints: [], polymarkets: [], kalshiMarkets: [], records: [], news: [] },
      openKey: "flashpoint:fp-cuba-caribbean",
    });
    expect(html).not.toContain("data-watch-dd-headline>2");
    expect(html).toContain("신호 레이더 미확인");
    expect(html).toContain("—");
  });
});

describe("TraderWatchlistStrip — 핀 버튼·스트립 배선", () => {
  it("시장 격자·폰 시장·자산 카드·화약고 레이더·예측시장 줄에 핀 토글이 붙는다", () => {
    const files = [
      "./markets/MarketGridDesk.tsx",
      "../mobile/MobileMarketDesk.tsx",
      "./markets/AssetDetailCard.tsx",
      "./PreConflictRadar.tsx",
      "./polymarket/PolymarketListRow.tsx",
      "./kalshi/KalshiListRow.tsx",
    ];
    for (const file of files) {
      const src = read(file);
      expect(src, file).toContain("TraderWatchlistPinButton");
      expect(src, file).toMatch(/<TraderWatchlistPinButton[\s\S]*?kind="(ticker|flashpoint|polymarket|kalshi)"/);
    }
  });

  it("데스크톱 대시보드와 폰 첫 화면·폰 시장 화면 상단에 스트립을 단다", () => {
    const dashboard = read("../GlobeDashboard.tsx");
    expect(dashboard).toContain("TraderWatchlistStrip");
    expect(dashboard).toContain("belowNav={");
    expect(dashboard).toMatch(/<TraderWatchlistStrip[\s\S]*?variant="desktop"/);
    const mobile = read("../MobileHomeView.tsx");
    expect(mobile).toContain("TraderWatchlistStrip");
    expect(mobile).toMatch(/<TraderWatchlistStrip[\s\S]*?variant="mobile"/);
    const mobileDesk = read("../mobile/MobileMarketDesk.tsx");
    expect(mobileDesk).toMatch(/<TraderWatchlistStrip[\s\S]*?variant="mobile"/);
  });

  it("핀 종류가 있을 때만 자료를 요청한다(추가 유료 API 없음)", () => {
    const src = read("./TraderWatchlistStrip.tsx");
    expect(src).toContain("if (!hasTickers) return undefined;");
    expect(src).toContain("useBannerMarkets({ enabled: hasPolymarket })");
    expect(src).toContain("useKalshiFeed({ active: hasKalshi, limit: 20 })");
    expect(src).toContain("enabled: hasFlashpoints && loaded");
    expect(src).toContain("radarOnly: true");
    expect(src).not.toMatch(/https?:\/\/(?!.*example)/);
  });
});
