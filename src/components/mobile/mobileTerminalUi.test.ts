import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MobileHomeView } from "@/components/MobileHomeView";
import { MobileMarketAlertsView } from "@/components/mobile/MobileMarketAlertsTab";
import { MobileStockDetail } from "@/components/mobile/MobileStockDetail";
import { MobileSparkline } from "@/components/mobile/MobileSparkline";
import { MobileAppTabBar } from "@/components/mobile/MobileAppTabBar";
import { MobileEventsJumpBar, MOBILE_EVENTS_SECTION_ID } from "@/components/mobile/MobileEventsJumpBar";
import { MobileVerdictBadge } from "@/components/mobile/MobileVerdictBadge";
import { SituationSummaryBar } from "@/components/intel/SituationSummaryBar";
import { MobileMoreTab } from "@/components/mobile/MobileMoreTab";
import type { MarketMacroFeedSnapshot } from "@/lib/news/marketMacroStore";
import type { MarketMacroEntry } from "@/lib/news/marketMacroNews";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { CompanyNewsFeedItem, FilingAlertRow, GeoCatalystRow } from "@/lib/mobileApp/alerts";
import type { IntelWatch } from "@/components/intel/useIntelWatch";
import { assessTheaters } from "@/lib/intel/theaterWarnings";
import { summarizeSituations } from "@/lib/intel/situationSummary";

/**
 * 2026-12-21 모바일 IBM Carbon g100 + 블룸버그 터미널 개편, 「증시·거시 알림창」 첫 탭,
 * 116개 심볼 보드·검색·스파크라인·종목 상세, 상황실 모바일 버튼 연결의 회귀 방지.
 */

const NOW_ISO = "2026-12-21T01:30:00Z";
const NOW_MS = Date.parse(NOW_ISO);

function macroEntry(over: Partial<MarketMacroEntry> = {}): MarketMacroEntry {
  return {
    item: {
      id: "m1",
      title: "Oil jumps on Hormuz report",
      titleKo: "호르무즈 보도에 유가 급등",
      link: "https://www.reuters.com/business/oil",
      source: "Reuters",
      publisher: "Reuters",
      pubDate: NOW_ISO,
      summary: "Brent rose.",
      bodyKo: "브렌트유가 올랐다.",
    },
    category: "commodities",
    categories: ["commodities"],
    ...over,
  } as unknown as MarketMacroEntry;
}

const macroSnapshot: MarketMacroFeedSnapshot = {
  fetchedAt: NOW_ISO,
  pending: false,
  items: [macroEntry()],
  urgent: [macroEntry({ item: { ...macroEntry().item, id: "u1", titleKo: "긴급: 호르무즈 봉쇄" } })],
  error: null,
} as unknown as MarketMacroFeedSnapshot;

const official: OfficialRecord = {
  id: "rec-1",
  title: "Treasury sanctions notice",
  agency: "U.S. Treasury",
  source: "Federal Register",
  publishedAt: NOW_ISO,
  url: "https://example.gov/1",
  tier: 1,
} as unknown as OfficialRecord;

const companyNews: CompanyNewsFeedItem[] = [
  {
    id: "c1",
    ticker: "LMT",
    companyName: "Lockheed Martin",
    title: "Lockheed wins missile contract",
    source: "Reuters",
    tier: 1,
    publishedAt: NOW_ISO,
    link: "https://www.reuters.com/business/lmt",
  },
];

const filing: FilingAlertRow = {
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
};

const geo: GeoCatalystRow[] = [
  {
    id: "geo-1",
    title: "Iran closes Strait of Hormuz after tanker seizure",
    at: NOW_MS,
    url: "https://www.reuters.com/world/middle-east/hormuz",
    kinds: ["shipping_halt"],
    kindLabelKo: "해협·운하 중단·우회",
    kindLabelEn: "Shipping halt · reroute",
  },
];

function alertsView(over: Partial<Parameters<typeof MobileMarketAlertsView>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(MobileMarketAlertsView, {
      lang: "ko",
      macro: macroSnapshot,
      filter: "all",
      onFilterChange: () => {},
      companyNews,
      companyNewsState: "ready",
      companyNewsNote: "LMT",
      filingAlerts: [filing],
      officialRecords: [official],
      geopolitics: geo,
      onOpenCase: () => {},
      onOpenOfficialA4: () => {},
      onRefresh: () => {},
      ...over,
    }),
  );
}

describe("① 모바일 껍데기 — IBM·블룸버그 터미널 톤 + 알림 첫 탭", () => {
  const home = (tab: Parameters<typeof MobileHomeView>[0]["tab"] = "alerts") =>
    renderToStaticMarkup(
      createElement(MobileHomeView, {
        labelLanguage: "ko",
        onLabelLanguageChange: () => {},
        mapItems: [],
        onOpenCase: () => {},
        newsPool: [],
        tab,
        onTabChange: () => {},
      }),
    );

  it("알림 탭이 첫 화면에 서고, 바탕 #02040a · 표면 #0f172a · 헤어라인을 쓴다", () => {
    const html = home("alerts");
    expect(html).toContain('data-mobile-app-shell');
    expect(html).toContain('data-mobile-app-tone="terminal"');
    expect(html).toContain('data-tab="alerts"');
    expect(html).toContain("background:#02040a");
    expect(html).toContain("border-color:#334155");
    expect(html).toContain("background:#0f172a");
    expect(html).toContain("data-mobile-alerts-tab");
    expect(html).toContain("data-mobile-watchlist-host");
    expect(html).toContain("data-mobile-alert-macro-section");
    expect(html).toContain("data-mobile-alert-geo-section");
    expect(html).toContain("data-mobile-alert-company-section");
    expect(html).toContain("data-mobile-alert-primary-section");
    // 종이색이 터미널 껍데기(알림 탭)에 새지 않는다
    expect(html).not.toMatch(/#f5efe4|#fbf6ea/i);
  });

  it("하단 탭 바는 알림 · 증시 · 사건 · 지도 · 더보기 다섯 칸이고 알림이 활성이다", () => {
    const html = home("alerts");
    for (const id of ["alerts", "markets", "events", "map", "more"]) {
      expect(html).toContain(`data-mobile-app-tab="${id}"`);
    }
    expect(html).toMatch(/data-mobile-app-tab="alerts"[^>]*data-mobile-app-tab-active="1"|data-mobile-app-tab-active="1"[^>]*data-mobile-app-tab="alerts"/);
    expect(html).toContain("grid-cols-5");
    expect(html).toContain("min-h-[3.5rem]");
  });

  it("증시 탭은 116개 심볼 보드·검색·그룹 칩을 상단(변동성↔선물 대조보다 먼저)에 둔다", () => {
    const html = home("markets");
    expect(html).toContain("data-mobile-market-desk");
    expect(html).toContain("data-mobile-market-palette=\"figma-terminal\"");
    expect(html).toContain("data-mobile-market-symbols");
    expect(html).toContain("data-mobile-market-symbol-search");
    expect(html).toContain("data-mobile-market-symbol-group=\"all\"");
    expect(html).toContain("data-mobile-market-symbol-group=\"semis\"");
    expect(html).toContain("/116");
    expect(html).toContain("data-mobile-market-kalshi");
    expect(html).toContain('placeholder="종목 이름·티커로 검색 (예: NVDA, 호르무즈, 원유)"');
    // 첫 화면 서열: 핵심 급변 보드 → 전체 심볼 → 변동성↔선물 대조 → 핵심 수치
    const board = html.indexOf("data-mobile-market-board");
    const symbols = html.indexOf("data-mobile-market-symbols");
    const contrast = html.indexOf("data-mobile-market-contrast");
    const summary = html.indexOf("data-mobile-market-core") >= 0 ? html.indexOf("data-mobile-market-core") : html.indexOf("M2");
    expect(board).toBeGreaterThan(-1);
    expect(symbols).toBeGreaterThan(board);
    expect(contrast).toBeGreaterThan(symbols);
    expect(summary).toBeGreaterThan(contrast);
  });

  it("사건 탭은 점프 바를 갖고, 지도 탭은 지도 본문을 그린다", () => {
    const events = home("events");
    expect(events).toContain("data-mobile-events-tab");
    expect(events).toContain("data-mobile-events-jump-bar");
    expect(events).toContain('data-mobile-events-jump="feed"');
    const map = home("map");
    expect(map).toContain('data-tab="map"');
    expect(map).toContain("지도에 올릴 사건이 아직 없습니다");
  });
});

describe("② 알림 피드 — 급보·거시·지정학·기업·1차 원문", () => {
  it("네 갈래가 모두 그리고, 지정학은 「시장 영향」 전용 칩과 사건 열기 안내를 단다", () => {
    const html = alertsView();
    expect(html).toContain("data-mobile-alert-urgent");
    // 2026-12-22 모바일 홈 다이어트 — 섹션 제목이 「급보」라 중복 빨간 배지는 달지 않는다
    expect(html).not.toContain("data-mobile-alert-urgent-badge");
    expect(html).toContain("data-mobile-alert-macro-item".replace("-item", "")); // li는 data-mobile-alert-macro
    expect(html).toContain("data-mobile-alert-macro=\"m1\"");
    expect(html).toContain("data-mobile-alert-geo=\"geo-1\"");
    expect(html).toContain('data-mobile-alert-geo-kind="shipping_halt"');
    expect(html).toContain("해협·운하 중단·우회");
    expect(html).toContain("사건 파일 열기:");
    expect(html).toContain("data-mobile-alert-company-item=\"LMT\"");
    expect(html).toContain("data-mobile-alert-filing=\"LMT\"");
    expect(html).toContain("8-K 중대 사건");
    expect(html).toContain('data-mobile-alert-official="rec-1"');
    expect(html).toContain("data-mobile-alert-official-open");
    // 제목 + CTA 2줄 카드 — 회색 요약 본문은 카드에서 뺐다
    expect(html).toContain("data-mobile-alert-cta");
    expect(html).toContain("원문 ↗");
    expect(html).toContain(">보기<");
    expect(html).not.toContain("브렌트유가 올랐다");
    expect(html).not.toContain("Brent rose.");
    // 촘촘한 가로 구분선은 줄이고 패딩으로 나눈다 — 목록 항목에 border-b를 걸지 않는다
    expect(html).not.toMatch(/<li[^>]*border-b/);
    // 투자 권유 문구 금지
    expect(html).not.toMatch(/매수|매도|추천/);
    // 44px 터치
    expect(html).toContain("min-h-[44px]");
  });

  it("값이 없을 때 지어내지 않는다 — 빈 상태는 미확인·차트 대기 문구", () => {
    const html = alertsView({
      macro: { fetchedAt: null, pending: false, items: [], urgent: [], error: null } as unknown as MarketMacroFeedSnapshot,
      companyNews: [],
      companyNewsState: "failed",
      filingAlerts: [],
      geopolitics: [],
    });
    expect(html).toContain("data-mobile-alert-macro-empty");
    expect(html).toContain("data-mobile-alert-geo-empty");
    expect(html).toContain("data-mobile-alert-company-failed");
    expect(html).toContain("미확인");
    expect(html).toContain("data-mobile-alert-filings-empty");
  });

  it("영어 화면에는 한글이 남지 않는다", () => {
    const html = alertsView({ lang: "en", companyNewsNote: "", officialRecords: [] });
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("기업 뉴스가 없으면 최근 7일 창을 밝히는 빈 상태다 — 오래된 기사를 지금 알림처럼 싣지 않는다", () => {
    const ko = alertsView({ companyNews: [], companyNewsState: "ready" });
    expect(ko).toContain("data-mobile-alert-company-empty");
    expect(ko).toContain("최근 7일");
    const en = alertsView({ lang: "en", companyNews: [], companyNewsState: "ready", companyNewsNote: "", officialRecords: [] });
    expect(en).toContain("last 7 days");
    expect(en).not.toMatch(/[가-힣]/);
  });
});

describe("③ 경량 SVG 스파크라인 — 히스토리 있을 때만, 없으면 차트 대기", () => {
  it("히스토리가 있으면 emerald/rose 선 + 1px 격자를 그린다", () => {
    const up = renderToStaticMarkup(createElement(MobileSparkline, { values: [1, 2, 3] }));
    expect(up).toContain('data-mobile-sparkline-state="ready"');
    expect(up).toContain('data-mobile-sparkline-direction="up"');
    expect(up).toContain("stroke=\"#34d399\"");
    expect(up).toContain("stroke-width=\"1\"");
    const down = renderToStaticMarkup(createElement(MobileSparkline, { values: [3, 2, 1] }));
    expect(down).toContain("stroke=\"#ef4444\"");
  });

  it("히스토리가 없으면 선을 그리지 않고 「차트 대기」", () => {
    const html = renderToStaticMarkup(createElement(MobileSparkline, { values: [], waitingLabel: "차트 대기" }));
    expect(html).toContain('data-mobile-sparkline-state="waiting"');
    expect(html).toContain("차트 대기");
    expect(html).not.toContain("<polyline");
    const hidden = renderToStaticMarkup(
      createElement(MobileSparkline, { values: [null, undefined], showWaiting: false }),
    );
    expect(hidden).toBe("");
  });
});

describe("④ 종목 상세 — 차트 · SEC 재무제표 · 더보기 · 8-K/Form 4 · 기업 뉴스", () => {
  const detail = renderToStaticMarkup(
    createElement(MobileStockDetail, {
      symbol: "LMT",
      row: {
        symbol: "LMT",
        label: "Lockheed Martin",
        price: 612.3,
        changePercent: 1.8,
        sparkline: [590, 600, 612.3],
        quoteKind: "delayed",
        asOf: "2026-12-19",
      } as never,
      lang: "ko",
      onBack: () => {},
    }),
  );

  it("전체 화면으로 열리고 뒤로가기 44px · 시세 · SEC EDGAR 칸이 있다", () => {
    expect(detail).toContain("data-mobile-stock-detail");
    expect(detail).toContain('data-mobile-stock-detail-ticker="LMT"');
    expect(detail).toContain("data-mobile-stock-detail-back");
    expect(detail).toContain("min-h-[44px]");
    expect(detail).toContain("data-mobile-stock-detail-quote");
    expect(detail).toContain("data-mobile-stock-detail-sec");
    // PR #1066 수급·포지션 팩트 카드와 과거 유사 사건 실측 반응표가 종목 상세에 그대로 붙는다
    expect(detail).toContain("data-mobile-stock-detail-flow-history");
    expect(detail).toContain("data-flow-fact-panel");
    expect(detail).toContain("data-historical-reaction-panel");
    expect(detail).toContain("SEC");
    expect(detail).toContain("투자 권유");
    expect(detail).not.toMatch(/매수|매도/);
  });

  it("시세가 없으면 — 값을 지어내지 않고 미확인 문구", () => {
    const empty = renderToStaticMarkup(
      createElement(MobileStockDetail, { symbol: "XXXX", row: null, lang: "ko", onBack: () => {} }),
    );
    expect(empty).toContain("미확인");
    expect(empty).toContain("—");
  });
});

describe("⑤ 탭 바 · 구획 바로가기 · 상태 색 · 더보기 내 나라", () => {
  it("탭 바 5칸 · 알림 종 글리프 · 증시 활성 표시", () => {
    const html = renderToStaticMarkup(
      createElement(MobileAppTabBar, { tab: "markets", onTabChange: () => {}, en: false, moreBadge: 2, eventsBadge: 1 }),
    );
    expect(html.match(/data-mobile-app-tab="/g)?.length).toBe(5);
    expect(html).toMatch(/data-mobile-app-tab="markets"[^>]*data-mobile-app-tab-active="1"|data-mobile-app-tab-active="1"[^>]*data-mobile-app-tab="markets"/);
    expect(html).toContain("data-mobile-events-badge");
    expect(html).toContain("min-h-[3.5rem]");
  });

  it("구획 바로가기 5칸은 44px 터치를 지킨다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileEventsJumpBar, { en: false, onJump: () => {}, active: "signals" }),
    );
    expect(html.match(/data-mobile-events-jump="/g)?.length).toBe(5);
    for (const key of Object.keys(MOBILE_EVENTS_SECTION_ID)) {
      expect(html).toContain(`data-mobile-events-jump="${key}"`);
    }
    expect(html).toContain("min-h-[44px]");
  });

  it("VerdictBadge terminal 톤은 터미널 시그널 색(에메랄드·호박·로즈)", () => {
    const ok = renderToStaticMarkup(createElement(MobileVerdictBadge, { verdict: "confirmed", en: false, tone: "terminal" }));
    expect(ok).toContain('data-mobile-verdict-tone="terminal"');
    expect(ok).toContain("#34d399");
    const solo = renderToStaticMarkup(createElement(MobileVerdictBadge, { verdict: "solo", en: false, tone: "terminal" }));
    expect(solo).toContain("#ef4444");
  });

  it("SituationSummaryBar terminal 톤은 종이색이 아니라 터미널 바탕", () => {
    const watch: IntelWatch = {
      cases: [],
      theaters: assessTheaters([], NOW_MS),
      summary: summarizeSituations([], NOW_MS),
      watchSignals: [],
      agenda: [],
      baseline: NOW_MS,
      verdictChanges: [],
      theaterChanges: [],
      navalFailed: false,
      exercisesFailed: false,
      now: NOW_MS,
    };
    const html = renderToStaticMarkup(
      createElement(SituationSummaryBar, {
        watch,
        en: false,
        updatedAt: NOW_MS,
        expanded: false,
        onToggle: () => {},
        controlsId: "x",
        stacked: true,
        tone: "terminal",
      }),
    );
    expect(html).toContain('data-situation-tone="terminal"');
    expect(html).not.toMatch(/#f5efe4|#fffdf7|#fbf6ea/i);
  });

  it("더보기는 내 나라(한국 시사점)를 보조 화면으로 갖는다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileMoreTab, {
        en: false,
        docs: [],
        onOpenSub: () => {},
        onOpenMarkets: () => {},
        onLanguageToggle: () => {},
        hasWarFlows: true,
      }),
    );
    expect(html).toContain("data-mobile-country-link");
    expect(html).toContain("한국 시사점");
    expect(html).toContain("data-mobile-deep-report-link");
  });
});
