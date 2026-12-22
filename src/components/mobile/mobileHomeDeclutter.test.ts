import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MobileHomeView } from "@/components/MobileHomeView";
import { MobileMarketStripView } from "@/components/mobile/MobileMarketStrip";
import { MobileMarketSessionInboxView } from "@/components/mobile/MobileMarketSessionInbox";
import { MobileMarketAlertsView } from "@/components/mobile/MobileMarketAlertsTab";
import { TraderWatchlistStripView } from "@/components/globe/TraderWatchlistStrip";
import type { MarketAssetRow } from "@/lib/marketAssetBoard";
import type { MarketMover } from "@/lib/marketMovers";
import type { MarketSessionInboxItem } from "@/lib/marketSessionInbox";
import type { TraderWatchPin } from "@/lib/traderWatchlist";
import type { TraderWatchData } from "@/lib/traderWatchlistModel";
import type { MarketMacroFeedSnapshot } from "@/lib/news/marketMacroStore";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { CompanyNewsFeedItem, FilingAlertRow, GeoCatalystRow } from "@/lib/mobileApp/alerts";

/**
 * 2026-12-22 모바일 홈 다이어트 회귀 방지.
 *  - 빈 상태 5겹(핀 힌트·PM 0건·장 시작/마감 0건·알림 꺼짐 안내)이 첫 화면을 밀지 않는다
 *  - 뉴스 카드는 제목 + 하단 메타 + CTA 2줄 구조, 중복 급보 배지·회색 요약·가로 구분선 제거
 *  - 헤더는 랜딩과 같은 슬림 [ KO | EN ] 세그먼트 스위치
 */

const NOW_ISO = "2026-12-22T09:30:00Z";
const NOW_MS = Date.parse(NOW_ISO);

const ASSET: MarketAssetRow = {
  symbol: "KAI",
  label: "한국항공우주",
  price: 105_000,
  changePercent: 6.93,
  changeBasis: "prev-day",
  asOf: "2026-12-22",
  quoteSource: "yahoo",
  group: "kr",
  groupLabelKo: "한국",
  groupLabelEn: "Korea",
} as unknown as MarketAssetRow;

const MOVER: MarketMover = {
  market: { question: "Will the Strait of Hormuz close by March?", probability: 0.62 },
  deltaPp: 7.4,
  cause: null,
  chips: [],
} as unknown as MarketMover;

describe("① 예측시장·자산 스트립 — 5%p 급변이 없으면 PM 줄을 숨긴다", () => {
  const render = (over: Partial<Parameters<typeof MobileMarketStripView>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(MobileMarketStripView, {
        lang: "ko",
        loading: false,
        mover: null,
        assets: [ASSET],
        onOpenMarkets: () => {},
        ...over,
      }),
    );

  it("0건이고 로딩도 끝났으면 PM 빈 줄을 그리지 않는다 — 자산 줄은 그대로", () => {
    const html = render();
    expect(html).not.toContain("data-mobile-market-strip-mover");
    expect(html).not.toContain("24시간 안에 5%p 넘게 움직인 예측시장 없음");
    expect(html).toContain("data-mobile-market-strip-assets");
    expect(html).toContain('data-mobile-market-strip-asset="KAI"');
    expect(html).toContain("+6.93%");
  });

  it("5%p 넘게 움직인 시장이 있으면 PM 줄을 세운다", () => {
    const html = render({ mover: MOVER });
    expect(html).toContain("data-mobile-market-strip-mover");
    expect(html).toContain('data-mobile-market-strip-state="ready"');
    expect(html).toContain("Will the Strait of Hormuz close by March?");
    expect(html).toContain("+7.4%p · 24h");
  });

  it("아직 받는 중일 때만 「불러오는 중」 줄을 남긴다 — 0건으로 지어내지 않는다", () => {
    const ko = render({ loading: true });
    expect(ko).toContain("data-mobile-market-strip-loading");
    expect(ko).toContain("예측시장을 불러오는 중…");
    const en = render({ loading: true, lang: "en" });
    expect(en).toContain("Loading prediction markets…");
    expect(en).not.toMatch(/[가-힣]/);
  });
});

describe("② 증시 장 시작·마감 기록 — 0건이면 통째로 숨기고, 꺼짐 안내는 배지로만", () => {
  const ITEM: MarketSessionInboxItem = {
    id: "us:market-open:2026-12-22",
    market: "us",
    event: "market-open",
    dayKey: "2026-12-22",
    at: NOW_MS,
    eventAt: NOW_MS,
    localTime: "23:30",
    headlineKo: "미국 증시 장 시작 · 09:30 ET",
    headlineEn: "US market open · 09:30 ET",
    detailKo: "뉴욕 정규장이 열렸습니다.",
    detailEn: "New York regular session opened.",
    delivery: "inbox",
  };

  const render = (over: Partial<Parameters<typeof MobileMarketSessionInboxView>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(MobileMarketSessionInboxView, {
        en: false,
        items: [ITEM],
        permission: "default",
        busy: false,
        onEnable: () => {},
        ...over,
      }),
    );

  it("기록이 0건이면 머리·설명 두 줄·권한 안내를 아예 그리지 않는다", () => {
    expect(render({ items: [] })).toBe("");
  });

  it("기록이 있으면 머리 옆에 「알림 허용」 단추, 꺼짐 상태는 한 줄 안내 대신 짧은 배지", () => {
    const canAsk = render({ permission: "default" });
    expect(canAsk).toContain("data-market-session-enable");
    expect(canAsk).toContain("알림 허용");
    expect(canAsk).toContain("미국 증시 장 시작 · 09:30 ET");

    const denied = render({ permission: "denied" });
    expect(denied).not.toContain("브라우저 알림이 꺼져 있어 이 목록에만 남습니다");
    expect(denied).not.toContain("이 브라우저는 알림을 지원하지 않아");
    expect(denied).toContain('data-market-session-permission="denied"');
    expect(denied).toContain("알림 꺼짐");

    const granted = render({ permission: "granted" });
    expect(granted).toContain("알림 켜짐");
    // 항목 사이 가로 구분선은 없다
    expect(granted).not.toMatch(/<li[^>]*border-b/);
  });

  it("영어 화면에는 한글이 남지 않는다", () => {
    const en = render({ en: true, permission: "denied" });
    expect(en).toContain("Market open · close");
    expect(en).toContain("Alerts off");
    expect(en).not.toMatch(/[가-힣]/);
  });
});

describe("③ 워치리스트 스트립 — 폰에서는 핀이 없으면 빈 힌트 줄을 숨긴다", () => {
  const PIN: TraderWatchPin = { kind: "ticker", id: "CL=F", label: "WTI 원유", addedAt: NOW_MS };
  const DATA = {
    tickers: [
      { symbol: "CL=F", label: "WTI 원유", price: 81.32, changePercent: 2.4, changeBasis: "prev-day", asOf: "2026-12-22", quoteSource: "yahoo" },
    ],
    flashpoints: [],
    flashpointWindowHours: 48,
    polymarkets: [],
    kalshiMarkets: [],
    records: [],
    news: [],
  } as unknown as TraderWatchData;

  it("mobile 변형은 핀이 없을 때 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(TraderWatchlistStripView, {
        lang: "ko",
        pins: [],
        data: DATA,
        variant: "mobile",
        now: NOW_MS,
      }),
    );
    expect(html).toBe("");
    expect(html).not.toContain("관심 화약고·티커·폴리마켓을 ☆로 핀 고정해 두세요");
  });

  it("desktop 변형은 종전처럼 ☆ 힌트를 남긴다", () => {
    const html = renderToStaticMarkup(
      createElement(TraderWatchlistStripView, {
        lang: "ko",
        pins: [],
        data: DATA,
        now: NOW_MS,
      }),
    );
    expect(html).toContain("data-trader-watchlist-empty");
    expect(html).toContain("관심 화약고·티커·폴리마켓을 ☆로 핀 고정해 두세요");
  });

  it("mobile 변형에 핀이 있으면 스스로 좌우 여백(px-3)을 갖고 칩을 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(TraderWatchlistStripView, {
        lang: "ko",
        pins: [PIN],
        data: DATA,
        variant: "mobile",
        now: NOW_MS,
      }),
    );
    expect(html).toContain("data-trader-watchlist-strip");
    expect(html).toContain("px-3");
    expect(html).toContain('data-trader-watch-chip="ticker:CL=F"');
    expect(html).toContain("WTI 원유");
  });
});

describe("④ 모바일 헤더 — 랜딩과 같은 슬림 [ KO | EN ] 세그먼트 스위치", () => {
  const header = (lang: "ko" | "en") => {
    const html = renderToStaticMarkup(
      createElement(MobileHomeView, {
        labelLanguage: lang,
        onLabelLanguageChange: () => {},
        mapItems: [],
        onOpenCase: () => {},
        newsPool: [],
        tab: "alerts",
        onTabChange: () => {},
      }),
    );
    const m = html.match(/<header[\s\S]*?<\/header>/);
    return m ? m[0] : "";
  };

  it("한 개짜리 [EN] 단추 대신 KO · EN 두 칸 세그먼트가 서고 현재 언어에 aria-pressed가 켜진다", () => {
    const ko = header("ko");
    expect(ko).toContain("data-mobile-lang-switch");
    expect(ko).not.toContain("data-mobile-lang-toggle");
    expect(ko).toContain('data-mobile-lang-switch-btn="ko"');
    expect(ko).toContain('data-mobile-lang-switch-btn="en"');
    expect(ko).toMatch(/data-mobile-lang-switch-btn="ko"[^>]*data-mobile-lang-switch-active="true"|data-mobile-lang-switch-active="true"[^>]*data-mobile-lang-switch-btn="ko"/);
    expect(ko).toContain(">KO<");
    expect(ko).toContain(">EN<");
    expect(ko).toContain('aria-pressed="true"');
    expect(ko).toContain('aria-pressed="false"');

    const en = header("en");
    expect(en).toMatch(/data-mobile-lang-switch-btn="en"[^>]*data-mobile-lang-switch-active="true"|data-mobile-lang-switch-active="true"[^>]*data-mobile-lang-switch-btn="en"/);
    // 영문 화면 헤더에는 한글이 남지 않는다
    expect(en).not.toMatch(/[가-힣]/);
  });

  it("알림 탭의 워치리스트 자리(host)는 패딩을 스스로 갖지 않는다 — 빈 핀일 때 위 여백이 남지 않게", () => {
    const html = renderToStaticMarkup(
      createElement(MobileHomeView, {
        labelLanguage: "ko",
        onLabelLanguageChange: () => {},
        mapItems: [],
        onOpenCase: () => {},
        newsPool: [],
        tab: "alerts",
        onTabChange: () => {},
      }),
    );
    const host = html.match(/<div[^>]*data-mobile-watchlist-host[^>]*>/);
    expect(host).not.toBeNull();
    expect(host![0]).not.toContain("px-3");
    expect(host![0]).not.toContain("pt-1.5");
  });
});

describe("⑤ 뉴스 카드 다이어트 — 제목 + 메타 + CTA, 구분선 절반 이하", () => {
  const entry = (id: string, urgent = false) => ({
    item: {
      id,
      title: "Oil jumps on Hormuz report",
      titleKo: "호르무즈 보도에 유가 급등",
      link: "https://www.reuters.com/business/oil",
      source: "Reuters",
      pubDate: NOW_ISO,
      summary: "Brent rose on the report.",
      bodyKo: "브렌트유가 보도 직후 올랐다.",
    },
    category: "commodities",
    categories: ["commodities"],
    urgent,
  });

  const macro = {
    fetchedAt: NOW_ISO,
    pending: false,
    items: [entry("m1")],
    urgent: [entry("u1", true)],
    error: null,
  } as unknown as MarketMacroFeedSnapshot;

  const html = renderToStaticMarkup(
    createElement(MobileMarketAlertsView, {
      lang: "ko",
      macro,
      filter: "all",
      onFilterChange: () => {},
      companyNews: [
        {
          id: "c1",
          ticker: "LMT",
          companyName: "Lockheed Martin",
          title: "Lockheed wins missile contract",
          source: "Reuters",
          tier: 1,
          publishedAt: NOW_ISO,
          link: "https://www.reuters.com/business/lmt",
        } as CompanyNewsFeedItem,
      ],
      companyNewsState: "ready",
      companyNewsNote: "LMT",
      filingAlerts: [
        {
          id: "f1",
          ticker: "LMT",
          companyName: "Lockheed Martin",
          category: "material",
          form: "8-K",
          title: "8-K · Item 2.02 Results of Operations",
          date: "2026-12-19",
          url: "https://www.sec.gov/Archives/edgar/data/1/8k.htm",
          items: ["2.02"],
          kindLabelKo: "8-K 중대 사건",
          kindLabelEn: "8-K material event",
        } as FilingAlertRow,
      ],
      officialRecords: [
        {
          id: "rec-1",
          title: "Treasury sanctions notice",
          agency: "U.S. Treasury",
          source: "Federal Register",
          publishedAt: NOW_ISO,
          tier: 1,
        } as unknown as OfficialRecord,
      ],
      geopolitics: [
        {
          id: "geo-1",
          title: "Iran closes Strait of Hormuz after tanker seizure",
          at: NOW_MS,
          url: "https://www.reuters.com/world/middle-east/hormuz",
          kinds: ["shipping_halt"],
          kindLabelKo: "해협·운하 중단·우회",
          kindLabelEn: "Shipping halt · reroute",
        } as GeoCatalystRow,
      ],
      onOpenCase: () => {},
      onOpenOfficialA4: () => {},
      onRefresh: () => {},
    }),
  );

  it("카드마다 슬림 CTA가 붙고, 중복 급보 배지·회색 요약은 사라졌다", () => {
    expect(html).toContain("data-mobile-alert-cta");
    expect(html).toContain("원문 ↗");
    expect(html).toContain(">보기<");
    expect(html).not.toContain("data-mobile-alert-urgent-badge");
    expect(html).not.toContain("브렌트유가 보도 직후 올랐다");
    expect(html).not.toContain("Brent rose on the report.");
    // 메타 한 줄: 카테고리 · 매체 · 시각
    expect(html).toContain('data-mobile-alert-category="commodities"');
    expect(html).toContain("Reuters");
    expect(html).toContain("12.22 09:30Z");
  });

  it("가로 구분선은 섹션 경계에만 남는다 — 목록 행 border-b 없음", () => {
    expect(html).not.toMatch(/<li[^>]*border-b/);
    const lines = html.match(/border-(?:t|b)(?!\w)/g) ?? [];
    // 급보/거시/지정학/기업/기업·핵심 23개사/1차 원문 6구획 — 구획 경계선만 (종전 행마다 1줄씩 있던 것 제거)
    expect(lines.length).toBeLessThanOrEqual(5);
  });
});
