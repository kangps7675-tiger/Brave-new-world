import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AllianceGreyzoneStrip } from "@/components/globe/AllianceGreyzoneStrip";
import { CrinkWatchWindow } from "@/components/globe/CrinkWatchWindow";
import { BreakingFlashBanner } from "@/components/globe/FlashAlertOverlay";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import { SignalDrawerSections } from "@/components/globe/desk/SignalDrawerSections";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";
import type { FlashAlert } from "@/lib/flashAlert";

const NOW = Date.parse("2026-12-20T09:00:00Z");

const news: NewsStreamItem[] = [
  {
    id: "gz-1",
    title: "Russian drone violated Romanian airspace, NATO jets scrambled",
    link: "https://www.reuters.com/world/europe/romania-airspace-2026-12-20/",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-20T08:30:00Z",
    theater: "global",
    trustTier: 1,
    outletVetted: true,
  },
  {
    id: "none",
    title: "Iranian missile hits tanker near Strait of Hormuz",
    link: "https://www.reuters.com/world/middle-east/tanker-2026-12-20/",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-20T08:00:00Z",
    theater: "middle-east",
    trustTier: 1,
    outletVetted: true,
  },
];

const poly = {
  id: "pm-nato",
  eventId: "e-nato",
  eventSlug: "nato",
  eventTitle: "NATO after drone incursion",
  question: "Will NATO invoke Article 4 after a drone incursion before 2027?",
  tags: "nato,drone",
  topic: "other",
  probability: 0.21,
  change24h: null,
  volume24h: null,
  liquidity: null,
  endDate: null,
  daysToClose: null,
  tokenId: "t1",
  noTokenId: null,
  conditionId: null,
  url: "https://polymarket.com/event/nato-article-4",
  focus: null,
  theater: null,
  keywordIds: ["nato", "drone"],
  subjects: { ko: ["나토"], en: ["NATO"] },
  evidence: null,
  resolution: null,
} as unknown as PolymarketMarket;

const kalshi = {
  ticker: "K-NATO-4",
  eventTicker: "K-NATO",
  seriesTicker: null,
  eventTitle: "NATO Article 4 after drone incursion",
  question: "Will NATO invoke Article 4 after a drone incursion in 2026?",
  subtitle: null,
  topic: "geopolitics",
  category: "geopolitics",
  probability: 0.18,
  priceBasis: "mid",
  yesBid: null,
  yesAsk: null,
  lastPrice: null,
  volume24h: null,
  openInterest: null,
  closeTime: null,
  daysToClose: 30,
  url: "https://kalshi.com/markets/K-NATO-4",
} as unknown as KalshiMarket;

describe("AllianceGreyzoneStrip — 상황실 요약 탭 스트립", () => {
  it("0건이면 정직한 빈 상태 문구를 한/영으로 보여 준다", () => {
    const ko = renderToStaticMarkup(
      createElement(AllianceGreyzoneStrip, { en: false, news: [news[1]!] }),
    );
    expect(ko).toContain("data-alliance-greyzone-strip");
    expect(ko).toContain('data-alliance-greyzone-count="0"');
    expect(ko).toContain("현재 관측된 회색지대 침범·동맹 조약 발동 공식 신호 없음");

    const en = renderToStaticMarkup(
      createElement(AllianceGreyzoneStrip, { en: true, news: null }),
    );
    expect(en).toContain("No grey-zone incursion or alliance-treaty activation signal observed right now");
    expect(en).not.toMatch(/[가-힣]/);
  });

  it("걸린 신호에 배지·선행 단계·참고 심볼·원문·마켓 링크를 함께 단다", () => {
    const html = renderToStaticMarkup(
      createElement(AllianceGreyzoneStrip, {
        en: false,
        news,
        polymarketMarkets: [poly],
        kalshiMarkets: [kalshi],
      }),
    );
    expect(html).toContain('data-alliance-greyzone-count="1"');
    expect(html).toContain('data-alliance-greyzone-kind="greyzone_drone_incursion"');
    expect(html).toContain('data-alliance-greyzone-phase="leading"');
    expect(html).toContain("회색지대 영공·드론");
    expect(html).toContain("선행 협의·폐쇄");
    expect(html).toContain("^VIX");
    expect(html).toContain("TTF");
    expect(html).toContain("투자 권유·추천 아님");
    expect(html).toContain("data-alliance-greyzone-source");
    expect(html).toContain("data-alliance-greyzone-source-label");
    expect(html).toContain("Reuters");
    expect(html).toContain('href="https://www.reuters.com/world/europe/romania-airspace-2026-12-20/"');
    expect(html).toContain('data-alliance-greyzone-market="polymarket"');
    expect(html).toContain('data-alliance-greyzone-market="kalshi"');
    // 생 URL 문자열을 글로 노출하지 않는다
    expect(html).not.toContain(">https://www.reuters.com");
    // 영원히 투자 권유가 아님을 밝힌다
    expect(html).toContain("투자 권유가 아닙니다");
  });

  it("영어 스트립에는 한국어가 섞이지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(AllianceGreyzoneStrip, { en: true, news }),
    );
    expect(html).toContain("LEADING · CONSULT/CLOSURE");
    expect(html).toContain("Grey-zone airspace · drone");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("상황실 요약 탭에 독립 스트립이 붙어 있다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, {
        open: true,
        onClose: () => undefined,
        lang: "ko",
        news,
        quakes: null,
        now: NOW,
      }),
    );
    expect(html).toContain("data-crink-alliance-greyzone");
    expect(html).toContain("data-alliance-greyzone-strip");
    expect(html).toContain("회색지대 영공·드론");
  });
});

describe("속보 배너·수신함 카드 — 회색지대·동맹 조약 전용 배지와 강조 칩", () => {
  const alert: FlashAlert = {
    id: "breaking:2000",
    kind: "breaking",
    title: "NATO invokes Article 5 after deadly attack on alliance territory",
    text: "NATO invokes Article 5 after deadly attack on alliance territory",
    source: "Reuters",
    category: "flash",
    market: {
      question: "Will NATO invoke Article 5 in 2026?",
      probability: 0.34,
      change: 0.05,
      url: "https://polymarket.com/event/nato-article-5",
    },
    macro: null,
    marketSurge: null,
    url: "https://www.reuters.com/world/europe/nato-article-5-2026-12-20/",
    lat: null,
    lng: null,
    at: 2_000,
  };

  it("속보 배너에 동맹 조약·NATO 4·5조 배지, 공식 발동 칩, 참고 심볼을 단다", () => {
    const html = renderToStaticMarkup(
      createElement(BreakingFlashBanner, {
        lang: "ko",
        alert,
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    expect(html).toContain('data-flash-alliance-grey="alliance_treaty_trigger"');
    expect(html).toContain('data-flash-alliance-phase="triggered"');
    expect(html).toContain("동맹 조약·NATO 4·5조");
    expect(html).toContain("공식 발동");
    expect(html).toContain("^VIX");
    expect(html).toContain("참고 심볼 · 투자 권유 아님");
    expect(html).toContain("data-flash-alliance-market");
  });

  it("속보 배너 영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(BreakingFlashBanner, {
        lang: "en",
        alert,
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    expect(html).toContain("Alliance treaty · NATO Art. 4–5");
    expect(html).toContain("OFFICIAL TRIGGER");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("수신함 카드에 전용 배지·강조 칩·참고 심볼 줄을 단다", () => {
    const item: StackItem = {
      id: "gz-card",
      source: "rss",
      at: NOW,
      title: "Unidentified drones spotted over Oslo airport, flights suspended",
      titleEn: "Unidentified drones spotted over Oslo airport, flights suspended",
      place: "노르웨이",
      lat: 60.19,
      lng: 11.1,
      sea: null,
      sourceLabel: "Reuters",
      url: "https://www.reuters.com/world/europe/oslo-drones-2026-12-20/",
    };
    // 2026-12-26: 회색지대 신호 줄은 하단 시그널 서랍 「보드」로 옮겼다 — 카드의 회색지대 칩은 속보 창에 남는다
    const html = renderToStaticMarkup(
      createElement(SignalDrawerSections, {
        lang: "ko",
        items: [item],
        shipIds: new Set<string>(),
        onSelect: () => undefined,
      }),
    );
    expect(html).toContain("data-flash-greyzone-badge");
    expect(html).toContain("data-flash-greyzone-chip");
    expect(html).toContain("data-flash-greyzone-row");
    expect(html).toContain("회색지대 영공·드론");
    expect(html).toContain("영공·드론 회색지대 신호");
    expect(html).toContain("선행 협의·폐쇄");
    expect(html).toContain("^VIX");
    expect(html).toContain("data-flash-greyzone-signals");
    expect(html).toContain("data-flash-greyzone-source");
    expect(html).toContain("참고 심볼 · 투자 권유 아님");

    // 속보 카드에는 회색지대 칩·원문·심볼 줄이 그대로 붙는다
    const newer: StackItem = {
      id: "other-card",
      source: "rss",
      at: NOW + 60_000,
      title: "Tankers rerouted near Hormuz",
      titleEn: "Tankers rerouted near Hormuz",
      place: "오만",
      lat: 24.5,
      lng: 58.5,
      sea: null,
      sourceLabel: "Reuters",
      url: "https://www.reuters.com/world/middle-east/tankers-2026-12-20/",
    };
    const listHtml = renderToStaticMarkup(
      createElement(LiveFlashDesk, {
        lang: "ko",
        items: [newer, item],
        shipIds: new Set<string>(),
        selectedId: null,
        onSelect: () => undefined,
        onClose: () => undefined,
        onBackToInbox: () => undefined,
        onGoToLocation: () => undefined,
      }),
    );
    expect(listHtml).toContain("data-flash-greyzone-chip");
    expect(listHtml).toContain("data-flash-greyzone-source");
    expect(listHtml).toContain("data-flash-greyzone-symbol=\"^VIX\"");
  });
});
