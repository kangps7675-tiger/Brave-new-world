import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import {
  TraderSituationBoard,
  type TraderSituationBoardProps,
} from "@/components/globe/TraderSituationBoard";
import { TraderWallCharts } from "@/components/globe/traderWall/TraderWallCharts";
import { TraderHeatmap, TraderHeatmapTileView } from "@/components/globe/traderWall/TraderHeatmap";
import { Sp500Heatmap } from "@/components/globe/traderWall/Sp500Heatmap";
import { TraderCompanyNews, TraderCorporateFlash } from "@/components/globe/traderWall/TraderCorporateColumns";
import { TraderBottomStrip } from "@/components/globe/traderWall/TraderBottomStrip";
import { TraderLiveTvDock, TraderLiveTvSwitch } from "@/components/globe/traderWall/TraderLiveTvSwitch";
import { TraderFlashBanner } from "@/components/globe/traderWall/TraderFlashBanner";
import { TraderBottomDetail } from "@/components/globe/traderWall/TraderBottomDetail";
import { TraderGlobalIndexTable } from "@/components/globe/traderWall/TraderGlobalIndexTable";
import { TraderMarketWall } from "@/components/globe/traderWall/TraderMarketWall";
import {
  TraderMiniTickers,
  TraderNewsBullets,
  TraderPolymarketTop,
  TraderTopNews,
  TraderWallClock,
  TraderWatchlistSection,
} from "@/components/globe/traderWall/TraderNewsColumns";
import type { TraderWallHistoryEntry } from "@/components/globe/traderWall/useTraderWallQuotes";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { HeroBreakingItem, NewsStreamItem } from "@/lib/news/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { OFFICIAL_LIVE_EVENT_CHANNELS, TRADER_LIVE_TV_CHANNELS } from "@/lib/traderLiveTv";
import {
  TRADER_WALL_HEATMAP_SYMBOLS,
  __resetDismissedTraderFlashForTests,
  buildTraderWallNewsModel,
  buildHeatmapModel,
  rememberDismissedTraderFlashId,
  toTraderWallNewsItem,
  traderWallPanels,
  type TraderWallNewsModel,
} from "@/lib/traderWall";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const MEMO = Symbol.for("react.memo");

function ticker(symbol: string, price: number | null, changePercent: number | null, over: Partial<StockTickerItem> = {}): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-24",
    quoteSource: "yahoo",
    marketState: "CLOSED",
    exchangeDataDelayedBy: 15,
    quoteTime: "2026-12-24T18:15:00.000Z",
    sparkline: [1, 2, 3],
    ...over,
  };
}

function historyEntry(points: Array<{ t: number; c: number; o?: number; h?: number; l?: number }>): TraderWallHistoryEntry {
  return {
    status: "ready",
    at: 1,
    payload: {
      ok: true,
      symbol: "NQ=F",
      timeframe: "1D",
      granularity: "15m",
      points,
      from: points[0]?.t ?? null,
      to: points[points.length - 1]?.t ?? null,
      source: "yahoo",
    },
  };
}

function news(partial: Partial<NewsStreamItem> & Pick<NewsStreamItem, "id" | "title">): NewsStreamItem {
  return {
    link: `https://example.com/${partial.id}`,
    source: "Reuters",
    pubDate: "2026-12-27T07:00:00.000Z",
    theater: "global",
    trustTier: 1,
    ...partial,
  };
}

function hero(partial: Partial<HeroBreakingItem> & Pick<HeroBreakingItem, "id" | "title">): HeroBreakingItem {
  return {
    link: `https://example.com/${partial.id}`,
    source: "Reuters",
    pubDate: "2026-12-27T07:30:00.000Z",
    theater: "russia-ukraine",
    trustTier: 1,
    heroStatus: "breaking",
    urgencyScore: 90,
    breakingGrade: 9,
    breakingRank: "S",
    ageMinutes: 10,
    ...partial,
  };
}

function market(id: string, volume24h: number | null, probability: number, change24h: number | null): PolymarketMarket {
  return {
    id,
    eventId: `e-${id}`,
    eventSlug: `s-${id}`,
    eventTitle: "event",
    question: `Will event ${id} happen?`,
    tags: "",
    topic: "conflict",
    probability,
    change24h,
    volume24h,
    liquidity: null,
    endDate: null,
    daysToClose: null,
    tokenId: "t",
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
  };
}

function props(over: Partial<TraderSituationBoardProps> = {}): TraderSituationBoardProps {
  return {
    lang: "ko",
    hidden: false,
    active: true,
    onClose: () => {},
    onSelectMode: () => {},
    onViewOnGlobe: () => {},
    newsPool: [],
    marketMacroItems: [],
    markets: [],
    breakingHeroes: [],
    onOpenMarket: () => {},
    onOpenSignal: () => {},
    onOpenMarketWindow: () => {},
    compact: false,
    ...over,
  };
}

function render(over: Partial<TraderSituationBoardProps> = {}) {
  return renderToStaticMarkup(createElement(TraderSituationBoard, props(over)));
}

afterEach(() => {
  __resetDismissedTraderFlashForTests();
});

describe("트레이더 월 — 첫 화면(3단 풀스크린) 정적 렌더", () => {
  it("풀스크린 블랙 월로 서고, 좌·중앙·우 3단과 머리·하단을 갖는다", () => {
    const html = render();
    expect(html).toContain("data-trader-situation-board");
    expect(html).toContain("data-trader-wall");
    expect(html).toContain('role="region"');
    expect(html).toContain(">시장</h1>");
    expect(html).toContain("fixed inset-0");
    expect(html).toContain("z-[700]");
    expect(html).toContain("bg-cv-termBg");
    expect(html).not.toContain("backdrop-blur");
    expect(html).toContain('data-trader-wall-col="left"');
    expect(html).toContain('data-trader-wall-col="center"');
    expect(html).toContain('data-trader-wall-col="right"');
    expect(html).toContain("grid-cols-[minmax(13rem,16rem)_minmax(0,1fr)_minmax(15rem,19rem)]");
    expect(html).toContain("data-trader-board-close");
    expect(html).toContain('data-trader-board-mode="observe"');
    expect(html).toContain('data-trader-board-mode="tactical"');
    expect(html).toContain('data-trader-board-mode="trader"');
    expect(html).toContain("투자 권유 아님");
  });

  it("좌측: 기준 시각(KST/ET)·[속 보] 배지·카테고리 3종 1줄 불릿·핵심 종목 미니 카드", () => {
    const pool: NewsStreamItem[] = [
      news({ id: "w1", title: "Russian missile strike on Kyiv kills 5" }),
      news({ id: "e1", title: "OPEC+ agrees to cut crude output" }),
      news({ id: "c1", title: "Bitcoin rally lifts crypto stocks" }),
    ];
    const html = render({ newsPool: pool });
    expect(html).toContain("data-trader-wall-clock");
    expect(html).toContain("data-wall-clock-kst");
    expect(html).toContain("data-wall-clock-et");
    expect(html).toContain("KST");
    expect(html).toContain("ET");
    expect(html).toContain("data-trader-breaking-badge");
    expect(html).toContain("속 보");
    expect(html).toContain('data-news-group="international"');
    expect(html).toContain('data-news-group="energy"');
    expect(html).toContain('data-news-group="crypto"');
    expect(html).toContain("[국제 뉴스]");
    expect(html).toContain("[에너지]");
    expect(html).toContain("[암호화폐]");
    expect(html).toContain('data-news-bullet="w1"');
    expect(html).toContain('data-news-bullet="e1"');
    expect(html).toContain('data-news-bullet="c1"');
    expect(html).toContain("data-trader-mini-tickers");
    expect(html).toContain('data-mini-ticker="005930.KS"');
  });

  it("중앙: 15분 봉 차트 격자(12칸) + 묶음 전환 칩 + S&P 500 503종목 히트맵. 자료가 없으면 전부 미확인·— (가짜 숫자 0)", () => {
    const html = render();
    expect(html).toContain("data-trader-wall-charts");
    expect(html).toContain('data-wall-group="core"');
    expect(html).toContain("data-wall-candle-grid");
    expect(html).toContain("grid-cols-6");
    expect(html).toContain('data-wall-group-chip="core"');
    expect(html).toContain('data-wall-group-chip="global"');
    expect(html).toContain("글로벌 지수");
    for (const id of ["nasdaq100", "sox", "vix", "dxy", "gold", "wti", "brent", "us10y", "us2y", "us5y", "btc", "eth"]) {
      expect(html).toContain(`data-wall-row="${id}"`);
    }
    expect(html).toContain('data-wall-symbol="^SOX"');
    expect(html).toContain('data-wall-symbol="2YY=F"');
    expect(html).toContain("미확인");
    // S&P 500 히트맵 — 시세 전에는 받는 중 문구만, 금·은·원달러 띠
    expect(html).toContain("data-trader-heatmap");
    expect(html).toContain("data-sp500-heatmap");
    expect(html).toContain("503종목 시세 받는 중");
    expect(html).toContain("data-sp500-legend");
    // 기업 검색칸 — 히트맵 머리에 붙는다
    expect(html).toContain("data-sp500-search-input");
    expect(html).toContain("기업 검색 · 종목코드");
    expect(html).toContain("data-trader-bottom-strip");
    expect(html).toContain('data-bottom-strip-symbol="KRW=X"');
    // 좌측 기업 속보 · 우측 관련 기업 소식
    expect(html).toContain("data-trader-corporate-flash");
    expect(html).toContain("data-trader-company-news");
    // 시세가 없을 때는 부호 있는 등락률이 하나도 그려지지 않는다
    expect(html).not.toMatch(/[+-]\d+\.\d+%/);
    expect(html).not.toContain("Math.random");
  });

  it("우측: #주요 뉴스 TOP 3 · Polymarket TOP · 내 관심종목 요약", () => {
    const html = render({
      marketMacroItems: [
        { item: news({ id: "m1", title: "Fed cuts rates by 25 basis points" }), category: "central_bank", categories: ["central_bank"] },
        { item: news({ id: "m2", title: "OPEC+ agrees to cut crude output" }), category: "commodities", categories: ["commodities"] },
        { item: news({ id: "m3", title: "US imposes new export controls on chips" }), category: "trade_policy", categories: ["trade_policy"] },
      ],
      markets: [market("mk1", 900_000, 0.42, 0.14), market("mk2", 500_000, 0.31, -0.02)],
    });
    expect(html).toContain("data-trader-top-news");
    expect(html).toContain("# 주요 뉴스");
    expect(html).toContain('data-top-news="1"');
    expect(html).toContain('data-top-news="3"');
    expect(html).toContain("Fed cuts rates by 25 basis points");
    expect(html).toContain("data-trader-polymarket");
    expect(html).toContain('data-trader-polymarket-row="mk1"');
    expect(html).toContain("42%");
    expect(html).toContain("+14%p");
    expect(html).toContain("data-trader-watchlist-section");
    expect(html).toContain("data-trader-watchlist-strip");
  });

  it("머리: 시세 자동 갱신 상태를 방송 스위치와 따로 표시한다", () => {
    const html = render();
    expect(html).toContain("data-trader-wall-update");
    expect(html).toContain("data-trader-wall-auto-refresh");
    expect(html).toContain("시세 자동 갱신");
    expect(html).toContain("30초");
    expect(html).toContain("시세 확인 중");
    // 방송 라벨에 LIVE ON/OFF를 쓰지 않는다
    expect(html).not.toContain("LIVE ON");
    expect(html).not.toContain("LIVE OFF");
  });

  it("하단 상세 패널은 기본 접힘이고 원문·종목 상세·심층·지수 세 탭이 있다. 첫 화면 머리에 심층 보드 단추는 없다", () => {
    const html = render();
    expect(html).toContain("data-trader-bottom-detail");
    expect(html).toContain('data-bottom-detail-open="0"');
    expect(html).toContain('data-bottom-tab="original"');
    expect(html).toContain('data-bottom-tab="symbol"');
    expect(html).toContain('data-bottom-tab="overview"');
    expect(html).toContain("하단 상세");
    expect(html).not.toContain("data-bottom-detail-body");
    // 심층 보드는 머리나 하단 탭 안이 아니라 첫 화면 아래 스크롤 영역에 바로 있다
    expect(html).not.toContain("data-bottom-deep-open");
    expect(html.indexOf("data-trader-bottom-dock")).toBeLessThan(html.indexOf("data-trader-deep-board"));
  });

  it("방송 스위치는 기본 OFF(음소거 아이콘) — 채널 단추·구석 플레이어·iframe이 없다", () => {
    const html = render();
    expect(html).toContain("data-trader-live-tv");
    expect(html).toContain('data-live-tv-on="0"');
    expect(html).toContain("data-live-tv-toggle");
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("방송");
    expect(html).toContain('data-live-tv-icon="mute"');
    expect(html).not.toContain('data-live-tv-icon="volume"');
    expect(html).not.toContain("data-live-tv-channels");
    expect(html).not.toContain("data-live-tv-dock");
    expect(html).not.toContain("<iframe");
  });

  it("방송 ON이면 머리에 채널 단추 8개(연합인포맥스·日テレNEWS 포함)가 보이고, 공식 중앙은행 LIVE 단추는 LIVE일 때만 나타난다", () => {
    const onHtml = renderToStaticMarkup(
      createElement(TraderLiveTvSwitch, {
        lang: "ko",
        compact: false,
        live: { on: true, selectedId: "yahoo-finance" },
        onToggle: () => {},
        onSelect: () => {},
      }),
    );
    expect(onHtml).toContain('data-live-tv-on="1"');
    expect(onHtml).toContain("방송");
    expect(onHtml).toContain('data-live-tv-icon="volume"');
    expect(onHtml.split("data-live-tv-channel=").length - 1).toBe(8);
    expect(onHtml).toContain("연합인포맥스 (연합뉴스경제TV)");
    expect(onHtml).toContain("日テレNEWS (닛폰TV)");
    expect(onHtml).toContain("Yahoo Finance");
    expect(onHtml).toMatch(/data-live-tv-channel="yahoo-finance"[^>]*aria-pressed="true"/);
    expect(onHtml).toContain("LIVE 전용 · 1채널 · 구석 미니 플레이어");
    // 중앙은행 공식 LIVE 채널을 안 주면(미방송·오프라인) 0개 — 100% 숨김
    expect(onHtml).not.toContain("data-live-tv-official-live");
    expect(onHtml).not.toContain("BOK LIVE");
    expect(onHtml).not.toContain("Fed LIVE");
    // OFF 상태에서는 상시 채널 단추가 없다
    const offHtml = renderToStaticMarkup(
      createElement(TraderLiveTvSwitch, {
        lang: "ko",
        compact: false,
        live: { on: false, selectedId: "yahoo-finance" },
        onToggle: () => {},
        onSelect: () => {},
      }),
    );
    expect(offHtml).not.toContain("data-live-tv-channel=");
    expect(offHtml).toContain('data-live-tv-icon="mute"');
    // 실제 LIVE로 확인된 중앙은행 공식 채널만 `● BOK LIVE` 같은 단추로 자동 등장한다(방송 OFF여도 누를 수 있다)
    const bokLive = OFFICIAL_LIVE_EVENT_CHANNELS.find((c) => c.id === "bok-live")!;
    const fedLive = OFFICIAL_LIVE_EVENT_CHANNELS.find((c) => c.id === "fed-live")!;
    const liveHtml = renderToStaticMarkup(
      createElement(TraderLiveTvSwitch, {
        lang: "ko",
        compact: false,
        live: { on: false, selectedId: "yahoo-finance" },
        liveOfficialChannels: [bokLive, fedLive],
        onToggle: () => {},
        onSelect: () => {},
      }),
    );
    expect(liveHtml).toContain("data-live-tv-official-live-channels");
    expect(liveHtml.split("data-live-tv-official-live=").length - 1).toBe(2);
    expect(liveHtml).toContain("BOK LIVE");
    expect(liveHtml).toContain("Fed LIVE");
    expect(liveHtml).toContain('data-live-tv-channel="bok-live"');
    expect(liveHtml).toContain('data-live-tv-channel="fed-live"');
    // compact·hidden이면 방송 바 자체를 그리지 않는다
    expect(
      renderToStaticMarkup(
        createElement(TraderLiveTvSwitch, {
          lang: "ko",
          compact: true,
          live: { on: true, selectedId: "yahoo-finance" },
          liveOfficialChannels: [bokLive],
          onToggle: () => {},
          onSelect: () => {},
        }),
      ),
    ).toBe("");
  });

  it("방송 미니 플레이어는 200×113 자리·공식 LIVE 링크·× 단추·확대 토글 — 라이브 확인 전에는 iframe을 붙이지 않는다", () => {
    const dock = renderToStaticMarkup(
      createElement(TraderLiveTvDock, { lang: "ko", channelId: "bloomberg", onOff: () => {} }),
    );
    expect(dock).toContain("data-live-tv-dock");
    expect(dock).toContain('data-live-tv-active="bloomberg"');
    expect(dock).toContain('data-live-tv-stage="loading"');
    expect(dock).toContain("data-live-tv-message");
    expect(dock).toContain("w-[200px]");
    expect(dock).toContain("h-[113px]");
    expect(dock).toContain('data-live-tv-expanded="0"');
    expect(dock).not.toContain("<iframe");
    expect(dock).toContain('href="https://www.youtube.com/channel/UCIALMKvObZNtJ6AmdCLP7Lg/live"');
    expect(dock).toContain("data-live-tv-official");
    expect(dock).toContain("data-live-tv-off");
    expect(dock).toContain("Bloomberg Television");
    // 확대 토글 — 200×113 ↔ 최대 480×270(뷰포트 clamp · 히어로·S&P를 덮지 않는 하단 높이 제한)
    const expandable = renderToStaticMarkup(
      createElement(TraderLiveTvDock, {
        lang: "ko",
        channelId: "bloomberg",
        onOff: () => {},
        expanded: true,
        onToggleExpanded: () => {},
      }),
    );
    expect(expandable).toContain('data-live-tv-expanded="1"');
    expect(expandable).toContain("data-live-tv-expand=");
    expect(expandable).toContain("축소 ▾");
    expect(expandable).toContain("w-[min(480px,calc(100vw-1rem))]");
    expect(dock).not.toContain("data-live-tv-expand=");
    const yonhap = renderToStaticMarkup(
      createElement(TraderLiveTvDock, { lang: "ko", channelId: "yonhap-infomax", onOff: () => {} }),
    );
    expect(yonhap).toContain('data-live-tv-active="yonhap-infomax"');
    expect(yonhap).toContain("연합인포맥스 (연합뉴스경제TV)");
    expect(yonhap).toContain('href="https://www.youtube.com/channel/UC6kZpTl39-_SqfBrF1-N2oQ/live"');
    const ntv = renderToStaticMarkup(
      createElement(TraderLiveTvDock, { lang: "ko", channelId: "ntv-news", onOff: () => {} }),
    );
    expect(ntv).toContain("日テレNEWS (닛폰TV)");
    expect(ntv).toContain('href="https://www.youtube.com/channel/UCuTAXTexrhetbOe3zgskJBQ/live"');
  });

  it("모바일(compact)은 세로 스택·내부 스크롤이고 방송 바를 아예 그리지 않는다", () => {
    const html = render({ compact: true });
    expect(html).toContain("overflow-y-auto");
    expect(html).toContain("flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-1.5");
    expect(html).not.toContain("data-trader-live-tv");
    expect(html).not.toContain("<iframe");
  });

  it("시장 큰 창에 가려지면 hidden + aria-hidden + 비활성으로 그린다", () => {
    const hiddenHtml = render({ hidden: true, active: false });
    expect(hiddenHtml).toContain('data-trader-board-hidden="true"');
    expect(hiddenHtml).toContain('aria-hidden="true"');
    expect(hiddenHtml).not.toContain('data-trader-board-active="true"');
    expect(hiddenHtml).not.toContain("data-trader-live-tv");
    const shown = render({ hidden: false, active: true });
    expect(shown).toContain('data-trader-board-active="true"');
    expect(shown).not.toContain('data-trader-board-hidden="true"');
  });

  it("영어 화면 문구", () => {
    const html = render({ lang: "en" });
    expect(html).toContain(">Markets</h1>");
    expect(html).toContain("Market auto-refresh · 30s");
    expect(html).toContain("Details");
    expect(html).toContain("Core 12");
    expect(html).toContain("Global indices");
    expect(html).toContain("not investment advice");
  });
});

describe("트레이더 월 — 첫 화면 아래 스크롤(선물·옵션·중국주식 호가창 + 글로벌 지수 전체 표 + 11카드 심층 보드)", () => {
  it("기본 렌더(클릭 없음)에서 히어로 바로 아래에 선물·옵션·중국주식 봉 타일 호가창이 있고, 이어서 지수 전체 표와 심층 보드가 있다", () => {
    const html = render();
    expect(html).toContain("data-trader-wall-scroll");
    // 2026-12-28 — 히어로 차트 월 바로 아래 첫 칸이 선물·옵션·중국주식 호가창(히어로와 같은 봉 타일)이다
    expect(html).toContain("data-trader-scroll-markets");
    expect(html).toContain("data-trader-market-wall");
    expect(html).toContain("선물 · 옵션 · 중국주식 — 호가창");
    expect(html).toContain("히어로 차트 월과 같은 15분 봉 카드");
    expect(html).toContain("data-trader-scroll-markets-window");
    // 세 묶음: 선물 19 · 옵션·변동성 6 · 중국주식 9 — 같은 봉 타일(`data-wall-row`)로 그린다
    for (const [id, count] of [["futures", "19"], ["options", "6"], ["china", "9"]] as const) {
      expect(html).toContain(`data-trader-market-group="${id}"`);
      expect(html).toContain(`data-trader-market-grid="${id}"`);
      expect(html).toContain(`data-trader-market-count="${id}"`);
      expect(html).toContain(`>${count}개<`);
    }
    for (const [rowId, symbol] of [
      ["fut-es", "ES=F"],
      ["fut-cl", "CL=F"],
      ["fut-zb", "ZB=F"],
      ["opt-vix", "^VIX"],
      ["opt-skew", "^SKEW"],
      ["cn-sse", "000001.SS"],
      ["cn-baba", "BABA"],
      ["cn-tencent", "0700.HK"],
    ] as const) {
      expect(html).toContain(`data-wall-row="${rowId}"`);
      expect(html).toContain(`data-wall-symbol="${symbol}"`);
    }
    // 타일은 히어로 차트 월과 같은 큰 가격·등락 배지·봉 차트 칸을 가진다
    expect(html).toContain("data-wall-price");
    expect(html).toContain("data-wall-change");
    expect(html).toContain("data-wall-tone");
    expect(html).toContain("data-wall-chart");
    expect(html).toContain("투자 권유 아님");
    // 히어로 아래 호가창은 예전 호가창 격자(MarketGridDesk)가 아니라 봉 타일 호가창이다
    const scrollStart = html.indexOf("data-trader-scroll-markets");
    const scrollMarkets = html.slice(scrollStart, html.indexOf("data-trader-scroll-indices"));
    expect(scrollMarkets).not.toContain("data-market-grid");
    expect(html).toContain("data-trader-scroll-indices");
    expect(html).toContain("글로벌 지수 전체 표");
    expect(html).toContain("data-trader-index-table");
    for (const id of ["gspc", "ixic", "dji", "ks11", "n225", "twii", "sse", "stoxx50", "dax", "ftse", "es", "nq", "ym", "rty"]) {
      expect(html).toContain(`data-trader-index-row="${id}"`);
    }
    // 심층 보드는 누를 때만이 아니라 처음부터 스크롤 영역에 붙어 있다(embedded) — 11카드 그대로
    expect(html).toContain("data-trader-deep-board");
    expect(html).toContain('data-trader-deep-embedded="1"');
    expect(html).toContain("data-trader-deep-head");
    expect(html).toContain("심층 보드 — 11개 카드");
    // 예전 호가창 격자(MarketGridDesk)는 심층 보드 카드 07 한 곳에만 산다(두 번 0건)
    expect(html).toContain("원자재 · 국채 · 환율");
    expect(html.match(/data-market-grid(?=[\s=>])/g)?.length ?? 0).toBe(1);
    for (const title of [
      "5대 해협 · 물류 스트레스",
      "에너지 · 지진",
      "시장 · 거시",
      "예측시장 급변",
      "D-Day 통합 징후 타임라인 · 시장 공포",
    ]) {
      expect(html).toContain(title);
    }
    // 순서: 첫 화면(머리 → 3단 본문 → 하단 도크) → 스크롤: 선물·옵션·중국주식 호가창 → 글로벌 지수 표 → 심층 보드
    const order = [
      "data-trader-wall-screen",
      "data-trader-wall-header",
      "data-trader-wall-main",
      "data-trader-bottom-dock",
      "data-trader-wall-scroll",
      "data-trader-scroll-markets",
      "data-trader-market-group=\"futures\"",
      "data-trader-market-group=\"options\"",
      "data-trader-market-group=\"china\"",
      "data-trader-scroll-indices",
      "data-trader-index-table",
      "data-trader-deep-board",
    ].map((needle) => html.indexOf(needle));
    for (let i = 0; i < order.length; i += 1) expect(order[i], String(i)).toBeGreaterThanOrEqual(0);
    for (let i = 1; i < order.length; i += 1) expect(order[i], String(i)).toBeGreaterThan(order[i - 1]);
  });

  it("첫 화면 3단 월은 종전 100vh(h-full) 그대로, 루트가 스크롤 컨테이너다", () => {
    const html = render();
    // 루트가 스크롤 컨테이너 (overflow-y-auto) — overflow-hidden으로 스크롤을 막지 않는다
    expect(html).toMatch(/data-trader-situation-board[^>]*class="fixed inset-0 z-\[700\][^"]*overflow-x-hidden overflow-y-auto/);
    expect(html).toContain("data-trader-wall-screen");
    expect(html).toContain('class="flex h-full min-h-0 shrink-0 flex-col overflow-hidden"');
    expect(html).toContain("grid-cols-[minmax(13rem,16rem)_minmax(0,1fr)_minmax(15rem,19rem)]");
    // embedded 심층 보드는 fixed 전체 화면이 아니다 — 아래로 흐르는 인라인 조각
    const deep = html.slice(html.indexOf("data-trader-deep-board"));
    const deepTag = deep.slice(0, deep.indexOf(">"));
    expect(deepTag).not.toContain("fixed inset-0");
    expect(deepTag).not.toContain("data-trader-situation-board");
    expect(deepTag).toContain('data-trader-deep-embedded="1"');
    // 심층 보드 자체의 전체 화면 머리(모드 단추·지구본으로 돌아가기·트레이딩 상황판)는 반복되지 않는다
    expect(deep).not.toContain("data-trader-board-close");
    expect(deep).not.toContain("시장 심층 보드");
  });

  it("모바일(compact)에서도 스크롤 영역 아래에 지수 표·심층 보드가 있다", () => {
    const html = render({ compact: true });
    expect(html).toContain("overflow-x-hidden overflow-y-auto");
    expect(html).toContain("data-trader-wall-scroll");
    expect(html).toContain("data-trader-index-table");
    expect(html).toContain('data-trader-deep-embedded="1"');
    expect(html).toContain("flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-1.5");
  });

  it("스크롤 영역의 글로벌 지수 전체 표는 기존 시세를 그대로 쓰고, 없는 값은 미확인·—로 둔다", () => {
    const tickers = new Map<string, StockTickerItem>([
      ["^GSPC", ticker("^GSPC", 7430.93, 0.7114)],
      ["^KS11", ticker("^KS11", 5246.43, 0.4401)],
      ["NQ=F", ticker("NQ=F", 28246.5, -0.0919, { marketState: "REGULAR" })],
    ]);
    const html = renderToStaticMarkup(
      createElement(TraderGlobalIndexTable, { lang: "ko", tickers, variant: "scroll" }),
    );
    expect(html).toContain("data-trader-index-table");
    expect(html).not.toContain("data-bottom-index-table");
    expect(html).toContain('data-trader-index-row="gspc"');
    expect(html).toContain("7430.93");
    expect(html).toContain("+0.71%");
    expect(html).toContain("28,246.50");
    expect(html).toContain("-0.09%");
    const n225 = html.slice(html.indexOf('data-trader-index-row="n225"'));
    expect(n225.slice(0, n225.indexOf("</div>"))).toContain("미확인");
  });

  it("영어 스크롤 영역 문구", () => {
    const html = render({ lang: "en" });
    expect(html).toContain("Futures · options · China stocks — quote wall");
    expect(html).toContain("Futures");
    expect(html).toContain("Options · volatility");
    expect(html).toContain("China stocks");
    expect(html).toContain("Global indices — full table");
    expect(html).toContain("Deep board — 11 cards");
    expect(html).toContain("Not live quotes · not investment advice");
  });
});

describe("트레이더 월 — FLASH 배너(금융·거시·시장만)", () => {
  it("큰 속보가 없거나 중요도가 낮으면 배너를 그리지 않는다", () => {
    expect(render()).not.toContain("data-trader-flash-banner");
    const minor = hero({ id: "minor", title: "Foreign ministers meet in Geneva for ceasefire talks", breakingGrade: 5, breakingRank: "B", ageMinutes: 5 });
    expect(render({ breakingHeroes: [minor] })).not.toContain("data-trader-flash-banner");
    const stale = hero({ id: "old", title: "Oil surges 8% after tanker attack in Strait of Hormuz", ageMinutes: 90 });
    expect(render({ breakingHeroes: [stale] })).not.toContain("data-trader-flash-banner");
  });

  it("금융 큰 속보가 있으면 최상단에 [속보 FLASH] 1줄 배너와 [원문]·[지도 ▸]·× 단추를 그린다", () => {
    const major = hero({
      id: "major",
      title: "Oil surges 8% after tanker attack in Strait of Hormuz",
      titleKo: "호르무즈서 유조선 피격…유가 8% 급등",
    });
    const html = render({ breakingHeroes: [major] });
    expect(html).toContain("data-trader-flash-banner");
    expect(html).toContain('data-trader-flash-id="major"');
    expect(html).toContain("속보 FLASH");
    expect(html).toContain("호르무즈서 유조선 피격…유가 8% 급등");
    expect(html).toContain('data-trader-flash-severity="4"');
    expect(html).toContain('data-trader-flash-action="original"');
    expect(html).toContain('data-trader-flash-action="tactical"');
    expect(html).toContain('data-trader-flash-action="dismiss"');
    expect(html).toContain("원문");
    expect(html).toContain("지도 ▸");
    // 배너는 맨 처음(머리보다 위)에 선다
    expect(html.indexOf("data-trader-flash-banner")).toBeLessThan(html.indexOf("data-trader-wall-header"));
  });

  it("순수 전선 교전·도시 함락은 3 시장 Flash 배너에 뜨지 않는다", () => {
    const strike = hero({ id: "kyiv", title: "Russian missile strike on Kyiv kills 5", titleKo: "키이우 미사일 공습으로 5명 사망" });
    const cityFall = hero({ id: "pokrovsk", title: "Pokrovsk falls to Russian forces", titleKo: "러시아군 포크로우스크 함락" });
    const nuclear = hero({ id: "dprk-nuke", title: "North Korea conducts nuclear test" });
    const ship = hero({ id: "redsea-ship", title: "Houthi drone hits ship in Red Sea" });
    const html = render({ breakingHeroes: [strike, cityFall, nuclear, ship] });
    expect(html).not.toContain("data-trader-flash-banner");
  });

  it("호르무즈 유조선 피격 + 유가 급등 같은 복합 금융 속보는 뜨고, 전선 속보보다 금융 속보를 먼저 고른다", () => {
    const strike = hero({ id: "kyiv", title: "Russian missile strike on Kyiv kills 5", breakingGrade: 10 });
    const compound = hero({ id: "hormuz-oil", title: "Oil surges 8% after tanker attack in Strait of Hormuz", breakingGrade: 8 });
    const html = render({ breakingHeroes: [strike, compound] });
    expect(html).toContain('data-trader-flash-id="hormuz-oil"');
    expect(html).not.toContain('data-trader-flash-id="kyiv"');
  });

  it("예측시장(Polymarket)에 직접 연결된 속보는 금융 낱말이 없어도 통과한다(polymarketLinked)", () => {
    const linked = hero({
      id: "israel-iran",
      title: "Israel launches missile strikes on Iran, killing 5",
      pubDate: new Date(Date.now() - 30 * 60_000).toISOString(),
    });
    const m = market("israel-iran-strike", 50_000, 0.3, 0.05);
    m.question = "Will Israel strike Iran by December 31, 2026?";
    m.eventTitle = "Israel Iran strike";
    m.tags = "Iran Israel Middle East";
    expect(render({ breakingHeroes: [linked], markets: [m] })).toContain('data-trader-flash-id="israel-iran"');
    // 마켓이 없으면 금융 속보가 아니라 뜨지 않는다
    expect(render({ breakingHeroes: [linked], markets: [] })).not.toContain("data-trader-flash-banner");
  });

  it("순수 거시·경제 속보가 3 시장 배너에 뜬다 — Fed 금리 인하·CPI 서프라이즈·한국어 기준금리 인하", () => {
    const fresh = new Date(Date.now() - 5 * 60_000).toISOString();
    // 1) 국방 피드 hero로 들어온 순수 거시 속보 — feedTopic 없음(기존 shouldOpenBreakingFlash가 unknown으로 막던 글)
    const fedHero = hero({
      id: "fed-hero",
      title: "Fed cuts interest rates by 50 basis points",
      titleKo: "연준, 기준금리 0.5%p 인하",
      pubDate: fresh,
      ageMinutes: 5,
    });
    const htmlHero = render({ breakingHeroes: [fedHero] });
    expect(htmlHero).toContain('data-trader-flash-id="fed-hero"');
    expect(htmlHero).toContain("연준, 기준금리 0.5%p 인하");

    // 2) marketMacroItems(「시장·거시 뉴스」 목록)의 CPI 서프라이즈
    const cpiItem = news({
      id: "cpi-hot",
      title: "US CPI comes in hotter than expected",
      pubDate: fresh,
      feedTopic: "economy",
      outletVetted: true,
    });
    const htmlCpi = render({
      marketMacroItems: [{ item: cpiItem, category: "central_bank", categories: ["central_bank"] }],
    });
    expect(htmlCpi).toContain('data-trader-flash-id="cpi-hot"');
    expect(htmlCpi).toContain("US CPI comes in hotter than expected");

    // 3) macroFlashItems(/api/market-macro-news의 3키 전용 후보)로 내려온 한국어 기준금리 인하
    const koItem = news({
      id: "bok-rate",
      title: "연준, 기준금리 0.25%p 인하",
      titleKo: "연준, 기준금리 0.25%p 인하",
      pubDate: fresh,
      feedTopic: "economy",
      outletVetted: true,
    });
    const htmlKo = render({ macroFlashItems: [koItem] });
    expect(htmlKo).toContain('data-trader-flash-id="bok-rate"');
    expect(htmlKo).toContain("연준, 기준금리 0.25%p 인하");
  });

  it("순수 거시 경로에서도 일반 시황 잡담·오래된 기사·전선 단독 속보는 뜨지 않는다", () => {
    const fresh = new Date(Date.now() - 5 * 60_000).toISOString();
    const old = new Date(Date.now() - 90 * 60_000).toISOString();
    const chatter = news({
      id: "chatter",
      title: "Stocks edge higher as traders await Fed decision",
      pubDate: fresh,
      feedTopic: "economy",
      outletVetted: true,
    });
    const oldFed = news({
      id: "old-fed",
      title: "Fed cuts interest rates by 50 basis points",
      pubDate: old,
      feedTopic: "economy",
      outletVetted: true,
    });
    const city = hero({ id: "pokrovsk2", title: "Pokrovsk falls to Russian forces", pubDate: fresh, ageMinutes: 5 });
    const html = render({
      breakingHeroes: [city],
      macroFlashItems: [chatter, oldFed],
      marketMacroItems: [{ item: chatter, category: "central_bank", categories: ["central_bank"] }],
    });
    expect(html).not.toContain("data-trader-flash-banner");
  });

  it("순수 거시 Flash도 닫으면 세션 동안 다시 뜨지 않는다", () => {
    const fresh = new Date(Date.now() - 5 * 60_000).toISOString();
    const cpiItem = news({
      id: "cpi-close",
      title: "US CPI comes in hotter than expected",
      pubDate: fresh,
      feedTopic: "economy",
      outletVetted: true,
    });
    const entry = { item: cpiItem, category: "central_bank" as const, categories: ["central_bank" as const] };
    expect(render({ marketMacroItems: [entry] })).toContain('data-trader-flash-id="cpi-close"');
    rememberDismissedTraderFlashId("cpi-close");
    expect(render({ marketMacroItems: [entry] })).not.toContain("data-trader-flash-banner");
  });

  it("닫은 속보 id는 세션 동안 다시 띄우지 않는다", () => {
    const major = hero({ id: "major-close", title: "Oil surges 8% after tanker attack in Strait of Hormuz" });
    expect(render({ breakingHeroes: [major] })).toContain("data-trader-flash-id=\"major-close\"");
    rememberDismissedTraderFlashId("major-close");
    expect(render({ breakingHeroes: [major] })).not.toContain("data-trader-flash-banner");
  });

  it("영어 배너 문구", () => {
    const major = hero({ id: "major-en", title: "Oil surges 8% after tanker attack in Strait of Hormuz" });
    const html = render({ breakingHeroes: [major], lang: "en" });
    expect(html).toContain("FLASH");
    expect(html).toContain("Original");
    expect(html).toContain("Map ▸");
  });

  it("영향 자산 칩은 실제 시세(등락률·스파크라인)가 있는 심볼만 붙는다", () => {
    const major = hero({ id: "major-oil", title: "Iran threatens Strait of Hormuz as oil tankers halt" });
    const tickers = new Map<string, StockTickerItem>([
      ["CL=F", ticker("CL=F", 80.63, -0.37)],
      ["BZ=F", ticker("BZ=F", 87.94, -0.32, { sparkline: [] })],
    ]);
    const withChips = renderToStaticMarkup(
      createElement(TraderFlashBanner, {
        hero: major,
        tickers,
        lang: "ko",
        onOpenOriginal: () => {},
        onGoTactical: () => {},
        onDismiss: () => {},
      }),
    );
    expect(withChips).toContain('data-trader-flash-chip="CL=F"');
    expect(withChips).toContain("-0.37%");
    // 스파크라인이 없는 BZ=F는 칩을 만들지 않는다
    expect(withChips).not.toContain('data-trader-flash-chip="BZ=F"');
    const noTickers = renderToStaticMarkup(
      createElement(TraderFlashBanner, {
        hero: major,
        tickers: new Map(),
        lang: "ko",
        onOpenOriginal: () => {},
        onGoTactical: () => {},
        onDismiss: () => {},
      }),
    );
    expect(noTickers).not.toContain("data-trader-flash-chips");
  });
});

describe("트레이더 월 — 차트월·히트맵·하단 상세 데이터 바인딩", () => {
  const sampleTickers = new Map<string, StockTickerItem>([
    ["NQ=F", ticker("NQ=F", 28246.5, -0.0919, { marketState: "REGULAR", exchangeDataDelayedBy: 10 })],
    ["SMH", ticker("SMH", 448.65, -0.6708)],
    ["^SOX", ticker("^SOX", 7410.5, -0.6708)],
    ["2YY=F", ticker("2YY=F", 4.4, 0.0)],
    ["^VIX", ticker("^VIX", 14.82, 0)],
    ["^TNX", ticker("^TNX", 5.028, 0)],
    ["^FVX", ticker("^FVX", 4.862, -0.1438)],
    ["BTC-USD", ticker("BTC-USD", 49507.86, 0.4268, { marketState: "REGULAR", exchangeDataDelayedBy: 0 })],
    ["AAPL", ticker("AAPL", 250.1, 1.2, { marketState: "REGULAR", exchangeDataDelayedBy: 0 })],
    ["MSFT", ticker("MSFT", 480.2, -0.6, { marketState: "REGULAR", exchangeDataDelayedBy: 0 })],
    ["^GSPC", ticker("^GSPC", 7430.93, 0.7114)],
    ["^KS11", ticker("^KS11", 5246.43, 0.4401)],
  ]);

  it("차트월: 실제 시세로 가격·등락률·색과 15분 봉을 그리고, 시세가 없으면 미확인으로 둔다", () => {
    const history = new Map<string, TraderWallHistoryEntry>([
      // NQ: 종가만 있는 응답 — 종가 막대(직전 종가 → 종가)로 그리고 그 사실을 적는다
      ["NQ=F", historyEntry([{ t: 1, c: 28000 }, { t: 2, c: 28100 }, { t: 3, c: 28246.5 }])],
      // SOX: 실제 시가·고가·저가·종가 봉 — 오른 봉(초록)과 내린 봉(빨강)이 섞인다
      [
        "^SOX",
        historyEntry([
          { t: 10, o: 7400, h: 7460, l: 7390, c: 7450 },
          { t: 20, o: 7450, h: 7470, l: 7400, c: 7420 },
          { t: 30, o: 7420, h: 7430, l: 7405, c: 7415 },
        ]),
      ],
    ]);
    const html = renderToStaticMarkup(
      createElement(TraderWallCharts, {
        lang: "ko",
        group: "core",
        panels: traderWallPanels("core"),
        onGroupChange: () => {},
        tickers: sampleTickers,
        history,
      }),
    );
    expect(html).toContain("28,246.50");
    expect(html).toContain("-0.09%");
    expect(html).toContain('data-wall-tone="down"');
    expect(html).toMatch(/data-wall-chart-svg/);
    // 금리는 % 단위로 표시, 10년 칸에 장단기차(5.028 − 4.40 = +63bp)
    expect(html).toContain("5.028%");
    expect(html).toContain("data-wall-spread");
    expect(html).toContain("+63 bp");
    expect(html).toContain("0.00%");
    expect(html).toContain('data-wall-tone="flat"');
    // 시세를 못 받은 심볼은 미확인
    const gold = html.slice(html.indexOf('data-wall-row="gold"'));
    expect(gold.slice(0, gold.indexOf("</li>"))).toContain("미확인");
    // 휴장·지연은 기존 배지로 표시
    expect(html).toContain("data-quote-status");
    // 하락 행은 가격·배지가 빨강
    const nq = html.slice(html.indexOf('data-wall-row="nasdaq100"'));
    const nqRow = nq.slice(0, nq.indexOf("</li>"));
    expect(nqRow).toContain('data-wall-tint="down"');
    expect(nqRow).toMatch(/data-wall-price[^>]*text-cv-down/);
    expect(nqRow).toMatch(/data-wall-change[^>]*bg-cv-down\/10[^>]*text-cv-down/);
    // NQ는 종가만 받아 종가 막대 3개(첫 봉은 보합, 나머지는 오른 봉)
    expect(nqRow).toContain('data-wall-candles="3"');
    expect(nqRow).toContain('data-wall-candle-derived="3"');
    expect(nqRow).toContain("종가 막대");
    expect(nqRow).toContain('data-wall-candle="up"');
    // SOX는 실제 봉 — 첫 봉 오름(7400→7450), 둘째 봉 내림(7450→7420), 마지막 봉 종가는 현재가 7410.5로 덮는다
    const sox = html.slice(html.indexOf('data-wall-row="sox"'));
    const soxRow = sox.slice(0, sox.indexOf("</li>"));
    expect(soxRow).toContain('data-wall-candles="3"');
    expect(soxRow).not.toContain("data-wall-candle-derived");
    expect(soxRow).toContain('data-wall-candle="up"');
    expect(soxRow).toContain('data-wall-candle="down"');
    expect(soxRow).toContain("종 7410.50");
    // 전일 종가 점선은 범위 안일 때만(7410.5 / (1 − 0.6708%) ≈ 7460.5 — 범위 안)
    expect(soxRow).toContain("data-wall-prev-close");
    expect(html).not.toContain("Math.random");
  });

  it("글로벌 지수 묶음은 한국·일본·중국·대만·유럽·미국 지수를 한 화면에 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(TraderWallCharts, {
        lang: "ko",
        group: "global",
        panels: traderWallPanels("global"),
        onGroupChange: () => {},
        tickers: sampleTickers,
        history: new Map(),
      }),
    );
    expect(html).toContain('data-wall-group="global"');
    for (const id of ["gspc", "ixic", "dji", "ks11", "n225", "twii", "sse", "stoxx50", "dax", "ftse", "es", "nq", "ym", "rty"]) {
      expect(html).toContain(`data-wall-row="${id}"`);
    }
    expect(html).toContain("7430.93");
    expect(html).toContain("+0.71%");
    expect(html).toContain("5246.43");
    expect(html).toContain("+0.44%");
    expect(html).toContain("코스피");
    expect(html).toContain("닛케이 225");
    expect(html).toContain("상하이종합");
    // 글로벌 지수 묶음: 상승(초록)·하락(빨강) — 선·가격·배지·배경 틴트가 실제 등락률을 따라간다
    const gspc = html.slice(html.indexOf('data-wall-row="gspc"'));
    const gspcRow = gspc.slice(0, gspc.indexOf("</li>"));
    expect(gspcRow).toContain('data-wall-tint="up"');
    expect(gspcRow).toContain("bg-cv-up/5");
    expect(gspcRow).toMatch(/data-wall-price[^>]*text-cv-up/);
    expect(gspcRow).toMatch(/data-wall-change[^>]*bg-cv-up\/10[^>]*text-cv-up/);
    // 15분 봉이 없으면 일봉 스파크라인을 종가 막대로 그린다(없으면 「—」)
    expect(gspcRow).toMatch(/data-wall-chart-svg|data-wall-chart-none/);
    const nqRow = html.slice(html.indexOf('data-wall-row="nq"'));
    const nqLi = nqRow.slice(0, nqRow.indexOf("</li>"));
    expect(nqLi).toContain('data-wall-tint="down"');
    expect(nqLi).toMatch(/data-wall-price[^>]*text-cv-down/);
    expect(nqLi).toMatch(/data-wall-change[^>]*bg-cv-down\/10/);
    // 없는 값(닛케이·상하이)은 중립 — 초록/빨강 틴트가 없다
    const n225 = html.slice(html.indexOf('data-wall-row="n225"'));
    const n225Li = n225.slice(0, n225.indexOf("</li>"));
    expect(n225Li).toContain('data-wall-tint="none"');
    expect(n225Li).not.toContain("bg-cv-up/5");
    expect(n225Li).not.toContain("bg-cv-down/5");
  });

  it("히트맵: 오르면 초록·내리면 빨강, 값 없는 종목은 회색 —과 평균에서 빠진다", () => {
    const html = renderToStaticMarkup(
      createElement(TraderHeatmap, {
        lang: "ko",
        tickers: sampleTickers,
        selectedSymbol: null,
        onSelectSymbol: () => {},
      }),
    );
    expect(html).toContain("data-trader-heatmap");
    expect(html).toContain("data-heatmap-count");
    expect(html).toContain(`2/${TRADER_WALL_HEATMAP_SYMBOLS.length}`);
    const aapl = html.slice(html.indexOf('data-heatmap-tile="AAPL"'));
    expect(aapl.slice(0, aapl.indexOf("</button>"))).toContain('data-heatmap-tone="up"');
    expect(aapl).toContain("+1.20%");
    const msft = html.slice(html.indexOf('data-heatmap-tile="MSFT"'));
    expect(msft.slice(0, msft.indexOf("</button>"))).toContain('data-heatmap-tone="down"');
    expect(msft).toContain("-0.60%");
    const missing = html.slice(html.indexOf('data-heatmap-tile="NVDA"'));
    expect(missing.slice(0, missing.indexOf("</div>"))).toContain('data-heatmap-missing="1"');
    expect(missing).toContain("—");
    // 같은 비중 평균 (+1.20 - 0.60) / 2 = +0.30%
    expect(html).toContain("+0.30%");
    // 상승 초록 / 하락 빨강의 실제 배경색이 다르다
    const upBg = /data-heatmap-tile="AAPL"[^>]*data-heatmap-bg="([^"]+)"/.exec(html)?.[1] ?? "";
    const downBg = /data-heatmap-tile="MSFT"[^>]*data-heatmap-bg="([^"]+)"/.exec(html)?.[1] ?? "";
    expect(upBg).not.toBe(downBg);
  });

  it("히트맵 타일 — 값이 없으면 누를 수 없고, 값이 있으면 상세 콜백을 가진 단추다", () => {
    const up = buildHeatmapModel(sampleTickers, "ko").rows.flat().flatMap((s) => s.tiles).find((t) => t.symbol === "AAPL")!;
    const none = buildHeatmapModel(sampleTickers, "ko").rows.flat().flatMap((s) => s.tiles).find((t) => t.symbol === "NVDA")!;
    const upHtml = renderToStaticMarkup(
      createElement(TraderHeatmapTileView, { lang: "ko", tile: up, selected: false, onSelectSymbol: () => {} }),
    );
    expect(upHtml).toContain("<button");
    expect(upHtml).toContain("data-heatmap-tile=\"AAPL\"");
    const noneHtml = renderToStaticMarkup(
      createElement(TraderHeatmapTileView, { lang: "ko", tile: none, selected: false, onSelectSymbol: () => {} }),
    );
    expect(noneHtml).not.toContain("<button");
    expect(noneHtml).toContain("data-heatmap-missing=\"1\"");
    expect(noneHtml).toContain("—");
  });

  it("하단 상세 — 원문 탭은 제목·출처·요약·원문 링크(새 탭·noopener)를 보여 준다", () => {
    const item = toTraderWallNewsItem(
      news({ id: "orig1", title: "Oil jumps", titleKo: "유가 급등", summary: "Crude rose after supply cuts.", publisher: "Reuters" }),
      "ko",
    );
    const html = renderToStaticMarkup(
      createElement(TraderBottomDetail, {
        lang: "ko",
        open: true,
        tab: "original",
        item,
        ticker: null,
        tickers: sampleTickers,
        onSelectTab: () => {},
        onToggle: () => {},
        onClose: () => {},
        onOpenSignal: () => {},
        onOpenDeepBoard: () => {},
      }),
    );
    expect(html).toContain('data-bottom-detail-open="1"');
    expect(html).toContain('data-bottom-detail-tab="original"');
    expect(html).toContain("유가 급등");
    expect(html).toContain("Reuters");
    expect(html).toContain("Crude rose after supply cuts.");
    expect(html).toContain('data-bottom-detail-link');
    expect(html).toContain('href="https://example.com/orig1"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("data-bottom-detail-dossier");
    expect(html).toContain("원문 열기");
  });

  it("하단 상세 — 종목 상세 탭은 기존 호가창 차트와 전체 창 단추를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(TraderBottomDetail, {
        lang: "ko",
        open: true,
        tab: "symbol",
        item: null,
        ticker: sampleTickers.get("AAPL")!,
        tickers: sampleTickers,
        onSelectTab: () => {},
        onToggle: () => {},
        onClose: () => {},
        onOpenSignal: () => {},
        onOpenDeepBoard: () => {},
        onOpenFullWindow: () => {},
      }),
    );
    expect(html).toContain('data-bottom-detail-tab="symbol"');
    expect(html).toContain('data-bottom-detail-symbol="AAPL"');
    expect(html).toContain("data-bottom-symbol-price");
    expect(html).toContain("250.10");
    expect(html).toContain("+1.20%");
    expect(html).toContain("data-bottom-symbol-full-window");
    expect(html).toContain("전체 호가창 창");
    // 기존 호가창 차트 부품이 실제로 붙는다
    expect(html).toContain("data-ob-chart-svg");
    expect(html).toContain("실시간 호가 잔량 아님");
  });

  it("하단 상세 — 미국 개별주는 「재무제표」 단추가 있고, 누르기 전에는 SEC 재무 판을 그리지 않는다", () => {
    const base = {
      lang: "ko" as const,
      open: true,
      tab: "symbol" as const,
      item: null,
      tickers: sampleTickers,
      onSelectTab: () => {},
      onToggle: () => {},
      onClose: () => {},
      onOpenDeepBoard: () => {},
      onOpenFullWindow: () => {},
    };
    const stock = renderToStaticMarkup(createElement(TraderBottomDetail, { ...base, ticker: sampleTickers.get("MSFT")! }));
    expect(stock).toContain("data-bottom-symbol-financials-toggle");
    expect(stock).toContain('aria-expanded="false"');
    expect(stock).toContain("재무제표 ▾");
    // 펼치기 전에는 SEC 호출을 하는 재무 판이 없다
    expect(stock).not.toContain("data-bottom-symbol-financials=");
    // 지수·선물·코인은 재무제표가 없으니 단추도 없다
    for (const symbol of ["^SOX", "NQ=F", "BTC-USD", "2YY=F"]) {
      const html = renderToStaticMarkup(createElement(TraderBottomDetail, { ...base, ticker: sampleTickers.get(symbol)! }));
      expect(html).not.toContain("data-bottom-symbol-financials-toggle");
    }
    const source = read("./traderWall/TraderBottomDetail.tsx");
    expect(source).toContain("<SecFinancialsSection key={ticker.symbol} ticker={ticker.symbol} lang={lang} defaultExpanded />");
  });

  it("하단 상세 — 심층·지수 탭은 글로벌 지수 전체 표와 심층 보드 여는 단추를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(TraderBottomDetail, {
        lang: "ko",
        open: true,
        tab: "overview",
        item: null,
        ticker: null,
        tickers: sampleTickers,
        onSelectTab: () => {},
        onToggle: () => {},
        onClose: () => {},
        onOpenSignal: () => {},
        onOpenDeepBoard: () => {},
      }),
    );
    expect(html).toContain('data-bottom-detail-tab="overview"');
    expect(html).toContain("data-bottom-index-table");
    expect(html).toContain('data-bottom-index-row="gspc"');
    expect(html).toContain('data-bottom-index-row="ks11"');
    expect(html).toContain('data-bottom-index-row="ftse"');
    expect(html).toContain("7430.93");
    expect(html).toContain("+0.71%");
    expect(html).toContain("data-bottom-deep-open");
    expect(html).toContain("심층 보드로 내려가기");
    expect(html).toContain("스크롤하면 바로 보입니다");
    // 시세를 못 받은 지수는 미확인
    const n225 = html.slice(html.indexOf('data-bottom-index-row="n225"'));
    expect(n225.slice(0, n225.indexOf("</div>"))).toContain("미확인");
  });

  it("좌측 불릿은 카테고리별 여러 건(최대 국제 6·에너지 5·암호화폐 5)을 1줄로 보여 준다", () => {
    const pool: NewsStreamItem[] = [
      ...Array.from({ length: 8 }, (_, i) => news({ id: `w${i}`, title: `World headline number ${i}`, pubDate: `2026-12-27T06:${String(50 - i).padStart(2, "0")}:00Z` })),
      ...Array.from({ length: 7 }, (_, i) => news({ id: `e${i}`, title: `OPEC+ oil crude output headline ${i}`, pubDate: `2026-12-27T05:${String(50 - i).padStart(2, "0")}:00Z` })),
      ...Array.from({ length: 7 }, (_, i) => news({ id: `c${i}`, title: `Bitcoin crypto headline ${i}`, pubDate: `2026-12-27T04:${String(50 - i).padStart(2, "0")}:00Z` })),
    ];
    const model: TraderWallNewsModel = buildTraderWallNewsModel(pool, [], "ko");
    expect(model.international).toHaveLength(6);
    expect(model.energy).toHaveLength(5);
    expect(model.crypto).toHaveLength(5);
    const html = renderToStaticMarkup(
      createElement(TraderNewsBullets, { lang: "ko", model, onOpenDetail: () => {} }),
    );
    expect(html.split("data-news-bullet=").length - 1).toBe(16);
    expect(html).toContain("data-news-kind=\"international\"");
    expect(html).toContain("data-news-kind=\"energy\"");
    expect(html).toContain("data-news-kind=\"crypto\"");
    expect(html).toContain("truncate");
    expect(html).toContain("받은 기사 22건");
  });

  it("주요 뉴스 1·2·3 번호와 폴리마켓 확률·변동, 핵심 종목 미니 카드", () => {
    const model = buildTraderWallNewsModel(
      [news({ id: "n1", title: "World headline one" }), news({ id: "n2", title: "World headline two" }), news({ id: "n3", title: "World headline three" })],
      [],
      "ko",
    );
    const top = renderToStaticMarkup(createElement(TraderTopNews, { lang: "ko", items: model.top, onOpenDetail: () => {} }));
    expect(top).toContain('data-top-news="1"');
    expect(top).toContain('data-top-news="2"');
    expect(top).toContain('data-top-news="3"');
    const poly = renderToStaticMarkup(
      createElement(TraderPolymarketTop, {
        lang: "ko",
        bets: [{ id: "m1", question: "Ceasefire by March?", probability: 0.42, change24h: 0.14, volume24h: 900_000 }],
        onOpenMarket: () => {},
      }),
    );
    expect(poly).toContain("42%");
    expect(poly).toContain("+14%p");
    expect(poly).toContain("투자 권유 아님");
    const mini = renderToStaticMarkup(createElement(TraderMiniTickers, { lang: "ko", tickers: sampleTickers }));
    expect(mini).toContain("data-mini-ticker=\"005930.KS\"");
    expect(mini).toContain("미확인");
  });

  it("기준 시각 컴포넌트는 KST/ET 두 줄을 그린다", () => {
    const html = renderToStaticMarkup(createElement(TraderWallClock, { lang: "ko", running: false }));
    expect(html).toMatch(/\d+월 \d+일 \([일월화수목금토]\) \d{2}:\d{2}:\d{2} KST/);
    expect(html).toMatch(/\d+월 \d+일 \d{2}:\d{2}:\d{2} ET/);
    expect(html).toContain("data-trader-breaking-badge");
  });

  it("관심종목 섹션은 기존 TraderWatchlistStrip을 그대로 재사용한다", () => {
    const html = renderToStaticMarkup(createElement(TraderWatchlistSection, { lang: "ko" }));
    expect(html).toContain("data-trader-watchlist-section");
    expect(html).toContain("data-trader-watchlist-strip");
  });
});

describe("트레이더 월 — 방송 스위치·메모·폴링 안전(소스 검사)", () => {
  const board = read("./TraderSituationBoard.tsx");
  const hook = read("./traderWall/useTraderWallQuotes.ts");
  const live = read("./traderWall/TraderLiveTvSwitch.tsx");
  const charts = read("./traderWall/TraderWallCharts.tsx");
  const heat = read("./traderWall/TraderHeatmap.tsx");
  const bottom = read("./traderWall/TraderBottomDetail.tsx");
  const globalTable = read("./traderWall/TraderGlobalIndexTable.tsx");
  const marketWall = read("./traderWall/TraderMarketWall.tsx");
  const marketHistoryHook = read("./traderWall/useTraderMarketHistory.ts");
  const deepBoard = read("./TraderSituationBoardDeep.tsx");
  const flash = read("./traderWall/TraderFlashBanner.tsx");
  const cols = read("./traderWall/TraderNewsColumns.tsx");
  const lib = read("../../lib/traderWall.ts");
  const liveLib = read("../../lib/traderLiveTv.ts");
  const liveHost = read("./traderWall/TraderLiveTvHost.tsx");
  const liveHook = read("./traderWall/useTraderLiveTv.ts");
  const allSource = [
    board,
    hook,
    live,
    liveHost,
    liveHook,
    charts,
    heat,
    bottom,
    globalTable,
    marketWall,
    marketHistoryHook,
    flash,
    cols,
    lib,
    liveLib,
  ].join("\n");
  const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("LIVE 방송: 기본 OFF, 채널을 누를 때만 iframe, 1채널, 소리 켬(mute=0), referrer 정책, 모바일 차단", () => {
    expect(live).toContain("data-live-tv-iframe");
    expect(live).toContain("liveTvEmbedUrl(stage.videoId, embedOrigin)");
    expect(live).toContain('allow="autoplay; encrypted-media; picture-in-picture; fullscreen"');
    expect(live).toContain('referrerPolicy="strict-origin-when-cross-origin"');
    expect(live).toContain("isMobileAudioBlocked");
    expect(live).toContain("if (compact || blocked || hidden) return null;");
    expect(liveLib).toContain('autoplay: "1"');
    expect(liveLib).toContain('mute: "0"');
    expect(liveLib).not.toContain('mute: "1"');
    expect(liveLib).toContain("enablejsapi: \"1\"");
    expect(live).toContain("/api/trader-live?channel=");
    expect(live).toContain("AbortController");
    expect(live).not.toContain("&mute=1");
    expect(live).not.toContain("LIVE ON");
    expect(live).not.toContain("LIVE OFF");
    // iframe은 상태가 live일 때만 그린다(오프라인이면 지난 영상으로 대체하지 않는다)
    expect(live).toContain('stage.state === "live" && stage.videoId');
    // 한 번에 한 채널 — 채널은 상태값 하나로만 고른다
    expect(live).toContain("activeLiveTvChannelId(live)");
    expect(TRADER_LIVE_TV_CHANNELS).toHaveLength(8);
  });

  it("방송 플레이어는 GlobeDashboard의 영구 호스트가 들고 — 200×113 축소 ↔ 최대 480×270 확대, iframe 유지", () => {
    // iframe을 숨기지 않는다: 200×113으로 보이게 두고, 확대해도 iframe을 언마운트하지 않고 CSS 크기만 바꾼다
    expect(live).toContain("w-[200px]");
    expect(live).toContain("h-[113px]");
    expect(live).toContain("data-live-tv-dock");
    expect(live).toContain("data-live-tv-expand");
    expect(live).toContain("w-[min(480px,calc(100vw-1rem))]");
    expect(live).toContain("h-[min(270px,calc(42dvh-4rem))]");
    expect(live).toContain("transition-[width,height] duration-200");
    expect(live).not.toContain("data-live-tv-panel");
    expect(live).not.toContain("display: none");
    expect(board).toContain("data-trader-bottom-dock");
    // 미니 플레이어는 보드가 아니라 호스트가 들고 있다 — 1·2·3 모드 전환에도 언마운트되지 않는다
    expect(liveHost).toContain("data-trader-live-tv-host");
    expect(liveHost).toContain("<TraderLiveTvDock");
    expect(liveHost).toContain("activeLiveTvChannelId(state)");
    expect(liveHost).toContain("pointer-events-none fixed flex flex-col items-end gap-1");
    expect(board).not.toContain("<TraderLiveTvDock");
    // 모드별 위치: 트레이더 월은 우측 하단(0,0) 고정, 1·2는 우측 하단 0.75rem — 상단 히어로·우측 범례 아님
    expect(liveHost).toContain('mode === "trader" ? { right: 0, bottom: 0 } : { right: "0.75rem", bottom: "0.75rem" }');
    // 모드 3에서 확대돼도 월이 아래를 비워 히어로·S&P 히트맵을 덮지 않는다
    expect(board).toContain('style={liveTvExpanded ? { paddingBottom: "min(21rem, 42dvh)" } : undefined}');
    // 확대 자동 조건은 일반 FLASH가 아니라 공식 생중계 시간 창·중앙은행 공식 LIVE만
    expect(liveHook).toContain("shouldAutoExpandBroadcast(");
    expect(liveHook).toContain("OFFICIAL_LIVE_BRIEFINGS");
    expect(liveHook).toContain("liveBroadcasts");
    expect(liveHook).not.toContain("flashHero");
  });

  it("iframe은 시세 폴링과 격리 — 방송 스위치에 시세·갱신 props를 넘기지 않고 memo 조각이다", () => {
    expect(board).toContain("live={liveTv}");
    expect(board).toContain("onToggle={toggleLiveTv}");
    expect(board).toContain("onSelect={selectLiveChannel}");
    expect(board).not.toMatch(/<TraderLiveTvSwitch[^>]*(tickers|history|updatedAt|key=)/);
    expect(liveHost).not.toMatch(/<TraderLiveTvDock[^>]*(tickers|history|updatedAt|key=)/);
    expect(liveHost).not.toMatch(/<TraderLiveTvDock(?:(?!\/>)[\s\S])*key=/);
    expect(live).toContain("export const TraderLiveTvSwitch = memo(function TraderLiveTvSwitch");
    expect(live).toContain("export const TraderLiveTvDock = memo(function TraderLiveTvDock");
    expect(liveHost).toContain("export const TraderLiveTvHost = memo(function TraderLiveTvHost");
    expect(bottom).toContain("export const TraderBottomDetail = memo(function TraderBottomDetail");
    expect(read("./traderWall/Sp500SearchBox.tsx")).toContain("export const Sp500SearchBox = memo(function Sp500SearchBox");
    expect(globalTable).toContain("export const TraderGlobalIndexTable = memo(function TraderGlobalIndexTable");
    // 심층 보드도 memo로 격리 — 상단 30초 시세 폴링이 다시 그려도 아래 보드는 그대로다
    expect(deepBoard).toContain("export const TraderSituationBoardDeep = memo(function TraderSituationBoardDeep");
    expect(board).toContain("<TraderSituationBoardDeep");
    expect(board).not.toContain("setDeepOpen");
    expect(board).not.toContain("deepOpen");
    // 시세·이력·갱신 시각은 심층 보드에 넘기지 않는다(폴링과 격리)
    expect(board).toMatch(/<TraderSituationBoardDeep(?:(?!\/>)[\s\S])*embedded/);
    expect(board).not.toMatch(/<TraderSituationBoardDeep[^>]*(tickers|history|updatedAt|quotes|key=)/);
    // 스크롤 중에도 폴링 중단·재마운트를 트리거하지 않는다
    expect(board).toContain("const quotes = useTraderWallQuotes(active, Boolean(hidden), historySymbols);");
    // 폴링 값은 방송 상태 effect의 의존성에 들어가지 않는다(채널 id만 본다)
    expect(live).toContain("}, [channelId]);");
    // 방송 상태는 GlobeDashboard의 훅 하나가 들고 있다 — 보드는 받아서 그리기만 한다
    expect(liveHook).toContain("dispatch({ type: \"toggle\" })");
    expect(liveHook).toContain("dispatch({ type: \"select\", id: channelId })");
    expect(liveHook).toContain("dispatch({ type: \"off\" })");
    expect(board).not.toContain("useReducer(liveTvSwitchReducer");
    // 시세 폴링 props가 방송 호스트·훅으로 새지 않는다
    expect(liveHost).not.toContain("useTraderWallQuotes");
    expect(liveHook).not.toContain("useTraderWallQuotes");
    expect(liveHook).not.toContain("tickers");
  });

  it("폴링 훅: 30초 · AbortController · visibilitychange · cleanup · 언마운트 뒤 setState 방지", () => {
    expect(hook).toContain("/api/stock-tickers");
    expect(hook).toContain("/api/stock-tickers/history?symbol=");
    expect(hook).toContain("TRADER_WALL_POLL_MS");
    expect(hook).toContain("cache: \"no-store\"");
    expect(hook).toContain("signal: ac.signal");
    expect(hook).toContain("new AbortController()");
    expect(hook).toContain("inflight?.abort()");
    expect(hook).toContain("visibilitychange");
    expect(hook).toContain("shouldPollTraderWall(active, hidden, visibilityNow())");
    expect(hook).toContain("window.setInterval(() => void run(), TRADER_WALL_POLL_MS)");
    expect(hook).toContain("window.clearInterval(timer)");
    expect(hook).toContain("cancelled = true");
    expect(hook).toContain("if (cancelled");
    expect(hook).toContain("mergeTickerSnapshot");
    expect(hook).toContain("sameHistoryPayload");
    expect(hook).not.toContain("futures-live");
    expect(hook).not.toContain("Math.random");
    expect(lib).toContain("export const TRADER_WALL_POLL_MS = 30_000");
  });

  it("값이 바뀐 조각만 — memo 조각과 안정적 key를 쓴다", () => {
    const memoParts = [
      TraderWallCharts,
      TraderHeatmap,
      TraderHeatmapTileView,
      TraderLiveTvSwitch,
      TraderLiveTvDock,
      TraderFlashBanner,
      TraderBottomDetail,
      TraderGlobalIndexTable,
      TraderNewsBullets,
      TraderMiniTickers,
      TraderTopNews,
      TraderPolymarketTop,
      TraderWatchlistSection,
      TraderWallClock,
      Sp500Heatmap,
      TraderCorporateFlash,
      TraderCompanyNews,
      TraderBottomStrip,
      TraderMarketWall,
    ];
    for (const comp of memoParts) {
      expect((comp as unknown as { $$typeof?: symbol }).$$typeof).toBe(MEMO);
    }
    expect(charts).toContain("memo(function TraderWallChartTile");
    expect(heat).toContain("export const TraderHeatmapTileView = memo(function TraderHeatmapTileView");
    expect(heat).toContain("const TraderHeatmapSectorView = memo(function TraderHeatmapSectorView");
    expect(heat).toContain("key={tile.symbol}");
    expect(charts).toContain("key={row.id}");
    expect(board).not.toMatch(/<TraderBottomDetail[^>]*key=/);
    // 하단 상세 상태는 폴링 effect가 건드리지 않는다
    expect(board).toContain("const [detailItem, setDetailItem] = useState<TraderWallNewsItem | null>(null);");
    expect(board).toContain("const [bottomOpen, setBottomOpen] = useState(false);");
    expect(board).toContain("const [bottomTab, setBottomTab] = useState<TraderBottomTab>(\"original\");");
    expect(board).toContain("const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);");
    // 히트맵 타일은 실제 값이 바뀐 경우에만 강조하고, 모션 줄이기면 끈다
    expect(heat).toContain("prev.pct === tile.changePercent && prev.price === tile.price");
    expect(heat).toContain("prefers-reduced-motion: reduce");
    expect(heat).toContain("motion-reduce:hidden");
    expect(heat).toContain("transition-colors duration-300");
    expect(heat).not.toContain("Math.random");
  });

  it("키보드: 1·2 모드 전환과 ESC 지구본 복귀 · 3키는 그대로", () => {
    expect(board).toContain("globeModeHotkeyFromEvent(event, event.target, document.activeElement)");
    expect(board).toContain("onSelectMode(mode)");
    expect(board).toContain('event.key === "Escape"');
    expect(board).toContain("onClose();");
    expect(board).toContain('if (mode === "trader") return;');
    expect(board).toContain('claimNonUrgentNotice("traderSituationBoard")');
  });

  it("과금·가짜 숫자·매매 권유 0건: 새 유료 API·AI·번역·랜덤 없음", () => {
    const code = stripComments(allSource);
    for (const needle of ["Math.random", "translate", "claude", "anthropic", "openai", "databento", "futures-live"]) {
      expect(code.toLowerCase(), needle).not.toContain(needle.toLowerCase());
    }
    // 새로 부르는 주소는 기존 무료 라우트 두 곳과 라이브 확인 하나뿐
    const fetches = [...code.matchAll(/fetch\(\s*(?:`|")([^`"]+)/g)].map((m) => m[1]);
    for (const url of fetches) {
      expect(
        url.startsWith("/api/stock-tickers") || url.startsWith("/api/trader-live"),
        url,
      ).toBe(true);
    }
    for (const word of ["매수", "매도", "추천", "목표주가", "수혜주"]) {
      expect(code, word).not.toContain(word);
    }
    expect(code).not.toMatch(/\b(?:buy|sell|target price)\b/i);
    // 참조 캡처(@futuresnow)의 숫자를 하드코딩하지 않았다
    for (const fake of ["48,293", "28,221.75", "106.231", "3,675.0", "5.032%"]) {
      expect(code, fake).not.toContain(fake);
    }
  });

  it("불투명 터미널 토큰만 쓰고 임의 px·z를 쓰지 않는다", () => {
    expect(allSource).not.toMatch(/text-\[\d+px\]/);
    expect(allSource).not.toMatch(/z-\[\d+\]/);
    expect(allSource).not.toMatch(/bg-cv-termBg\/\d/);
    expect(allSource).not.toContain("backdrop-blur");
  });
});

describe("3 시장 개별 주식 클릭 → SEC 재무제표 드로어 배선", () => {
  const board = read("./TraderSituationBoard.tsx");
  const cols = read("./traderWall/TraderNewsColumns.tsx");
  const drawer = read("./traderWall/StockFinancialsDrawer.tsx");

  it("핵심 종목 미니 카드: 주식만 버튼으로 열리고 BTC·S&P 지수는 버튼이 아니다", () => {
    const miniTickers = new Map<string, StockTickerItem>();
    const mini = renderToStaticMarkup(
      createElement(TraderMiniTickers, {
        lang: "ko",
        tickers: miniTickers,
        onSelectSymbol: () => {},
      }),
    );
    for (const symbol of ["005930.KS", "000660.KS", "TSM", "NVDA", "LMT", "XOM"]) {
      expect(mini, symbol).toContain(`data-mini-ticker-open="${symbol}"`);
    }
    for (const symbol of ["BTC-USD", "^GSPC"]) {
      expect(mini, symbol).not.toContain(`data-mini-ticker-open="${symbol}"`);
    }
    expect(mini).toContain('data-mini-ticker-target="foreign-equity"');
    expect(mini).toContain('data-mini-ticker-target="sec"');
    expect(mini).toContain("SEC 지원 안내 열기");
    expect(mini).toContain("SEC EDGAR 재무제표 열기");
  });

  it("S&P 히트맵·검색·중국주식 타일은 기존 상세를 열면서 주식일 때만 재무제표 드로어를 연다", () => {
    expect(board).toContain("import { StockFinancialsDrawer }");
    expect(board).toContain("const [financialsSymbol, setFinancialsSymbol] = useState<string | null>(null);");
    expect(board).toContain("const target = resolveTraderFinancialsTarget(symbol);");
    expect(board).toContain('if (target.kind === "excluded") return;');
    expect(board).toContain("onSelectSymbol={selectStockAsset}");
    expect(board).toContain("onSelectSymbol={selectMarketAsset}");
    expect(board).toContain("onSelectSymbol={openFinancialsForStock}");
    expect(board).toContain("<StockFinancialsDrawer");
    expect(board).toContain("onClose={closeFinancials}");
    // 히어로 차트 월·하단 띠(금·은·환율)는 기존 selectSymbol 그대로 — 재무제표를 열지 않는다
    expect(board).toContain("<TraderWallCharts");
    expect(board).toContain("onSelectSymbol={selectSymbol}");
    expect(board).toContain("<TraderBottomStrip lang={lang} tickers={quotes.tickers} onSelectSymbol={selectSymbol} />");
    // 기존 S&P 500 모바일 섹터 드릴다운 클릭은 그대로(섹터 타일은 onSelectSymbol을 부르지 않는다)
    expect(drawer).toContain("const dialogRef = useDialog<HTMLDivElement>");
    expect(drawer).toContain('initialFocus: "[data-stock-financials-close]"');
    expect(drawer).toContain("data-stock-financials-close");
    expect(cols).toContain("resolveTraderFinancialsTarget(symbol)");
    expect(cols).toContain('target.kind !== "excluded"');
  });
});

describe("GlobeDashboard · 모드 3 배선(무변경 유지)", () => {
  const dashboard = ((read("../GlobeDashboard.tsx") + read("../globe/DashboardMapOverlays.tsx")) + read("../globe/DashboardWatchers.tsx"));

  it("globeMode 상태와 트레이더 월 마운트, breakingHeroes 전달이 있다", () => {
    expect(dashboard).toContain("const [globeMode, setGlobeMode] = useState<GlobeModeId>(() =>");
    expect(dashboard).toContain('const traderBoardOpen = globeMode === "trader"');
    expect(dashboard).toContain("<TraderSituationBoard");
    expect(dashboard).toContain("onSelectMode={applyGlobeModePreset}");
    expect(dashboard).toContain("hidden={polymarketPanelOpen}");
    expect(dashboard).toContain("selectedMode={traderBoardOpen ? \"trader\" : predictionBoardOpen ? \"prediction\" : null}");
    expect(dashboard).toContain("breakingHeroes={traderBreakingHeroes}");
    expect(dashboard).toContain("const traderBreakingHeroes = useMemo<HeroBreakingItem[]>");
  });

  it("첫 화면은 무조건 1번 시장 — ?mode= 링크만 예외, 그 모드 프리셋을 한 번 맞춘다", () => {
    expect(dashboard).toContain("resolveInitialGlobeMode(window.location.search)");
    expect(dashboard).toContain("applyGlobeModePreset(resolved.mode);");
    expect(dashboard).not.toContain('if (resolved.source === "default") return;');
    expect(dashboard).toContain('typeof window === "undefined" ? "trader" : resolveInitialGlobeMode(window.location.search).mode');
    expect(dashboard).toContain("rememberGlobeMode(modeId)");
  });

  it("보드의 위치 보기·마켓 열기·사건 파일 열기가 기존 핸들러에 붙어 있다", () => {
    expect(dashboard).toContain("onTraderBoardViewOnGlobeStable");
    expect(dashboard).toContain("onTraderBoardOpenMarketStable");
    expect(dashboard).toContain("onTraderBoardOpenMarketWindowStable");
    expect(dashboard).toContain("onTraderBoardOpenSignalStable");
    expect(dashboard).toContain("onTraderBoardCloseStable");
    expect(dashboard).toContain("openNewsDossier(item, { fly: false })");
    expect(dashboard).toContain("applyGlobeModePreset(target.mode)");
    expect(dashboard).toContain("unifiedFlyTo(target.lat, target.lng, target.altitude ?? 0.9)");
  });

  it("3키 방송 영구 호스트가 GlobeDashboard에 있고 모드 상태와 보드에 연결된다", () => {
    expect(dashboard).toContain("useTraderLiveTv({");
    expect(dashboard).toContain("mode: globeMode");
    expect(dashboard).toContain("hidden: landingCovered");
    expect(dashboard).toContain("const traderLiveTv = useTraderLiveTv({");
    expect(dashboard).toContain("<TraderLiveTvHost");
    expect(dashboard).toContain("mode={globeMode}");
    expect(dashboard).toContain("blocked={traderLiveTv.blocked}");
    expect(dashboard).toContain("expanded={traderLiveTv.expanded}");
    expect(dashboard).toContain("onToggleExpanded={traderLiveTv.toggleExpanded}");
    expect(dashboard).toContain("liveTv={traderLiveTv.state}");
    expect(dashboard).toContain("onLiveTvToggle={traderLiveTv.toggle}");
    expect(dashboard).toContain("onLiveTvSelect={traderLiveTv.select}");
    expect(dashboard).toContain("liveOfficialChannels={traderLiveTv.liveOfficialChannels}");
    expect(dashboard).toContain("liveTvExpanded={traderLiveTv.expanded}");
    // 호스트는 트레이더 월 조건부 블록 밖(모드 1·2·3 공통)에 있다
    expect(dashboard.indexOf("<TraderLiveTvHost")).toBeGreaterThan(dashboard.indexOf("<TraderSituationBoard"));
  });
});

describe("3 시장 히트맵 — 나스닥 100 전환 배선", () => {
  const boardSrc = read("./TraderSituationBoard.tsx");
  const chartsSrc = read("./traderWall/TraderWallCharts.tsx");
  const heatmapSrc = read("./traderWall/Sp500Heatmap.tsx");
  const hookSrc = read("./traderWall/useSp500Heatmap.ts");

  it("히어로 「나스닥100」 카드는 아래 히트맵을 나스닥 100으로 바꾸는 카드 — 선택되면 주홍 테두리", () => {
    const html = renderToStaticMarkup(
      createElement(TraderWallCharts, {
        lang: "ko",
        group: "core",
        panels: traderWallPanels("core"),
        onGroupChange: () => {},
        tickers: new Map(),
        history: new Map(),
        heatmapUniverse: "nasdaq100",
        onHeatmapUniverseChange: () => {},
      }),
    );
    const row = html.slice(html.indexOf('data-wall-row="nasdaq100"'));
    const li = row.slice(0, row.indexOf("</li>"));
    expect(li).toContain('data-wall-index-switch="nasdaq100"');
    expect(li).toContain('data-wall-index-active="1"');
    expect(li).toContain("border-cv-amber");
    expect(li).toContain('aria-pressed="true"');
    expect(li).toContain("아래 히트맵에 표시 중");
    // 다른 지수 칸(SOX)은 전환 카드가 아니다
    const sox = html.slice(html.indexOf('data-wall-row="sox"'));
    expect(sox.slice(0, sox.indexOf("</li>"))).not.toContain("data-wall-index-switch");
  });

  it("S&P 500을 보고 있으면 나스닥100 카드는 비활성 — 글로벌 지수의 「S&P 500」 카드가 활성이다", () => {
    const core = renderToStaticMarkup(
      createElement(TraderWallCharts, {
        lang: "ko",
        group: "core",
        panels: traderWallPanels("core"),
        onGroupChange: () => {},
        tickers: new Map(),
        history: new Map(),
        heatmapUniverse: "sp500",
        onHeatmapUniverseChange: () => {},
      }),
    );
    const nqRow = core.slice(core.indexOf('data-wall-row="nasdaq100"'));
    const nqLi = nqRow.slice(0, nqRow.indexOf("</li>"));
    expect(nqLi).toContain('data-wall-index-switch="nasdaq100"');
    expect(nqLi).not.toContain('data-wall-index-active="1"');
    expect(nqLi).toContain('aria-pressed="false"');
    expect(nqLi).toContain("누르면 아래 히트맵이 이 지수로 바뀝니다");

    const global = renderToStaticMarkup(
      createElement(TraderWallCharts, {
        lang: "ko",
        group: "global",
        panels: traderWallPanels("global"),
        onGroupChange: () => {},
        tickers: new Map(),
        history: new Map(),
        heatmapUniverse: "sp500",
        onHeatmapUniverseChange: () => {},
      }),
    );
    const gspcRow = global.slice(global.indexOf('data-wall-row="gspc"'));
    const gspcLi = gspcRow.slice(0, gspcRow.indexOf("</li>"));
    expect(gspcLi).toContain('data-wall-index-switch="sp500"');
    expect(gspcLi).toContain('data-wall-index-active="1"');
    expect(gspcLi).toContain("border-cv-amber");
    // 나스닥 종합(^IXIC)은 나스닥 100 히트맵 전환 카드가 아니다
    const ixic = global.slice(global.indexOf('data-wall-row="ixic"'));
    expect(ixic.slice(0, ixic.indexOf("</li>"))).not.toContain("data-wall-index-switch");
  });

  it("보드: 히트맵 유니버스 상태 기본은 S&P 500 · 나스닥 100 훅은 그 지수를 볼 때만 켜진다", () => {
    expect(boardSrc).toContain('const [heatmapUniverse, setHeatmapUniverse] = useState<HeatmapUniverse>("sp500")');
    expect(boardSrc).toContain(
      'const nasdaq100 = useSp500Heatmap(active && heatmapUniverse === "nasdaq100", Boolean(hidden), "nasdaq100")',
    );
    expect(boardSrc).toContain('const heatmapState = heatmapUniverse === "nasdaq100" ? nasdaq100 : sp500');
    expect(boardSrc).toContain("universe={heatmapUniverse}");
    expect(boardSrc).toContain("onUniverseChange={setHeatmapUniverse}");
    expect(boardSrc).toContain("heatmapUniverse={heatmapUniverse}");
    expect(boardSrc).toContain("onHeatmapUniverseChange={setHeatmapUniverse}");
    expect(chartsSrc).toContain("const INDEX_SWITCH_ROWS");
    expect(chartsSrc).toContain("indexActive={indexSwitch != null && indexSwitch === heatmapUniverse}");
    expect(heatmapSrc).toContain("data-heatmap-universe={universe}");
    expect(hookSrc).toContain('universe === "nasdaq100" ? "/api/sp500-heatmap?universe=nasdaq100" : "/api/sp500-heatmap"');
  });

  it("첫 화면은 여전히 S&P 500 — 나스닥 100 토글은 있지만 선택은 S&P 500이고 503종목 받는 중", () => {
    const html = render();
    expect(html).toContain('data-heatmap-universe="sp500"');
    expect(html).toContain("data-heatmap-universe-tabs");
    expect(html).toContain('data-heatmap-universe-tab="nasdaq100" aria-pressed="false"');
    expect(html).toContain("503종목 시세 받는 중");
    expect(html).toContain('data-wall-index-switch="nasdaq100"');
    expect(html).not.toContain('data-wall-index-active="1"');
    // 나스닥 100 시세 주소는 첫 렌더에 나오지 않는다
    expect(html).not.toContain("101종목 시세 받는 중");
  });
});
