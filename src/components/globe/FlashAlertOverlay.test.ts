import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  activateBreakingAsset,
  activateFlashBanner,
  BreakingFlashBanner,
  FlashAlertOverlay,
} from "@/components/globe/FlashAlertOverlay";
import {
  closeFilingA4,
  getFilingA4State,
  resetFilingA4,
} from "@/lib/filingA4Store";
import { getFilingsDockRequest, resetFilingsDock } from "@/lib/filingDockStore";
import type { OfficialRecord } from "@/lib/officialRecords";
import {
  getBreakingMarketFocus,
  resetBreakingMarketFocus,
} from "@/lib/breakingMarketFocus";
import {
  closeCommodityOverlay,
  getCommodityOverlayFocus,
  resetCommodityOverlayFocus,
} from "@/lib/commodityPolymarketOverlay";
import { pickBreakingMarketChips } from "@/lib/breakingMarketLink";
import type { StockTickerItem } from "@/lib/stockTickers";
import {
  getFlashAlertState,
  pushFlashAlert,
  resetFlashAlert,
  type FlashAlert,
} from "@/lib/flashAlert";
import { upcomingAnnouncements } from "@/lib/announcementCalendar";
import type { MacroCountdownRow } from "@/lib/polymarket/macroMarkets";
import {
  getMacroReportState,
  resetMacroReport,
} from "@/lib/macroReportStore";

const alert: FlashAlert = {
  id: "breaking:1000",
  kind: "breaking",
  title: "호르무즈 해협 통항 중단",
  source: "Reuters",
  category: "strike",
  market: null,
  macro: null,
  marketSurge: null,
  url: null,
  officialRecord: null,
  lat: 26.5,
  lng: 56.2,
  at: 1_000,
};

function renderBanner(
  lang: "ko" | "en",
  value = alert,
  extra: {
    chips?: ReturnType<typeof pickBreakingMarketChips>;
    sparkline?: readonly number[] | null;
    onAssetOpen?: (symbol: string) => void;
  } = {},
) {
  return renderToStaticMarkup(
    createElement(BreakingFlashBanner, {
      lang,
      alert: value,
      chips: extra.chips,
      sparkline: extra.sparkline,
      onAssetOpen: extra.onAssetOpen,
      onOpen: () => undefined,
      onDismiss: () => undefined,
    }),
  );
}

const CHIP_TICKERS: StockTickerItem[] = [
  {
    symbol: "BZ=F",
    label: "Brent Crude",
    price: 74.2,
    changePercent: 3.2,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: [70, 71.5, 72.2, 73.9, 74.2],
  },
  {
    symbol: "CL=F",
    label: "WTI crude",
    price: 70.1,
    changePercent: 2.8,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: [66, 67.1, 68, 69.4, 70.1],
  },
];

describe("속보 배너", () => {
  it("한국어 — ⚡ 속보, 제목, 발행처와 좌표, 닫기", () => {
    const html = renderBanner("ko");
    expect(html).toContain("속보");
    expect(html).toContain("호르무즈 해협 통항 중단");
    expect(html).toContain("Reuters");
    expect(html).toContain("26.50°N 56.20°E");
    expect(html).toContain("사건 파일 열기");
    expect(html).toContain("속보 배너 닫기");
    expect(html).toContain('role="alert"');
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = renderBanner("en", { ...alert, title: "Hormuz transit halted" });
    expect(html).toContain("BREAKING");
    expect(html).toContain("Open case file");
    expect(html).toContain("Close breaking banner");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("좌표가 없어도 누르면 사건 파일이 열린다 — 좌표 줄만 빠진다", () => {
    const html = renderBanner("ko", { ...alert, lat: null, lng: null });
    expect(html).toContain("호르무즈 해협 통항 중단");
    expect(html).toContain("data-breaking-flash-open");
    expect(html).toContain("사건 파일 열기");
    expect(html).not.toContain("26.50°N");
  });

  it("발행처가 없으면 좌표만 남는다", () => {
    const html = renderBanner("ko", { ...alert, source: null });
    expect(html).toContain("26.50°N 56.20°E");
    expect(html).not.toContain("Reuters");
  });

  it("«왜 맨 위로 튀었나» — 해협·자산 신호가 걸리면 맥락 한 줄, 없으면 분류와 발행처", () => {
    const ko = renderBanner("ko");
    expect(ko).toContain("data-breaking-flash-reason");
    expect(ko).toContain("왜");
    expect(ko).toContain("data-flash-reason-kind=\"insight\"");
    expect(ko).toContain("호르무즈 · 원유/방산 연관 · Reuters");
    expect(ko).not.toContain("타격 속보 · Reuters");

    const en = renderBanner("en", { ...alert, title: "Hormuz transit halted" });
    expect(en).toContain("WHY");
    expect(en).toContain("Hormuz · Oil/Defense linked · Reuters");
    expect(en).not.toMatch(/[가-힣]/);

    const fallback = renderBanner("ko", {
      ...alert,
      title: "정부, 새 정책 발표",
      source: "Reuters",
      category: "charge",
      lat: null,
      lng: null,
    });
    expect(fallback).toContain("data-flash-reason-kind=\"fallback\"");
    expect(fallback).toContain("기소·처분 · Reuters");

    const fallbackEn = renderBanner("en", {
      ...alert,
      title: "Government announces new policy",
      source: "Reuters",
      category: "charge",
      lat: null,
      lng: null,
    });
    expect(fallbackEn).toContain("Charges · Reuters");
    expect(fallbackEn).not.toMatch(/[가-힣]/);
  });

  it("분류·발행처가 없고 걸리는 신호도 없으면 «왜» 줄을 그리지 않는다", () => {
    const html = renderBanner("ko", {
      ...alert,
      title: "정부 새 정책 발표",
      source: null,
      category: null,
      lat: null,
      lng: null,
    });
    expect(html).not.toContain("data-breaking-flash-reason");
    expect(html).toContain("정부 새 정책 발표");
  });

  it("분류·발행처가 없어도 해협·자산 신호가 걸리면 맥락 줄이 선다", () => {
    const html = renderBanner("ko", { ...alert, source: null, category: null });
    expect(html).toContain("data-breaking-flash-reason");
    expect(html).toContain("data-flash-reason-kind=\"insight\"");
    expect(html).toContain("호르무즈 · 원유 연관");
  });

  describe("지정학 사건 + 예측시장 반응", () => {
    const linked: FlashAlert = {
      ...alert,
      title: "이란 호르무즈 조건부 통항 발표",
      market: { question: "호르무즈 해협 봉쇄", probability: 0.42, change: 0.14, url: "https://polymarket.com/e" },
    };

    it("배너 한 장에 제목과 시장 줄이 나란히 선다", () => {
      const html = renderBanner("ko", linked);
      expect(html).toContain("이란 호르무즈 조건부 통항 발표");
      expect(html).toContain("data-breaking-flash-market");
      expect(html).toContain("Polymarket");
      expect(html).toContain("호르무즈 해협 봉쇄");
      expect(html).toContain("42%");
      expect(html).toContain("+14%p");
    });

    it("시장 줄은 «왜» 줄과 따로 선다 — 둘 다 남긴다", () => {
      const html = renderBanner("ko", linked);
      expect(html).toContain("data-breaking-flash-reason");
      expect(html).toContain("호르무즈 · 원유/방산 연관 · Polymarket 24h +14%p · Reuters");
      expect(html).toContain("data-breaking-flash-market");
    });

    it("영어 화면에도 시장 줄이 영어로 선다", () => {
      const html = renderBanner("en", {
        ...linked,
        title: "Iran sets conditional Hormuz transit terms",
        market: { ...linked.market!, question: "Hormuz blockade" },
      });
      expect(html).toContain("data-breaking-flash-market");
      expect(html).toContain("42%");
      expect(html).not.toMatch(/[가-힣]/);
    });

    it("마켓이 없으면 시장 줄을 그리지 않는다", () => {
      const html = renderBanner("ko");
      expect(html).not.toContain("data-breaking-flash-market");
      expect(html).not.toContain("Polymarket");
    });
  });

  describe("영향 자산 칩", () => {
    const chips = pickBreakingMarketChips("이란 호르무즈 해협 봉쇄", CHIP_TICKERS);

    it("심볼·등락률·미니 스파크라인을 배너 하단에 세운다", () => {
      const html = renderBanner("ko", { ...alert, title: "이란 호르무즈 해협 봉쇄" }, { chips });
      expect(html).toContain("data-breaking-flash-assets");
      expect(html).toContain('data-breaking-asset="BZ=F"');
      expect(html).toContain('data-breaking-asset="CL=F"');
      expect(html).toContain("+3.2%");
      expect(html).toContain("+2.8%");
      expect(html.match(/data-breaking-asset-spark/g)?.length).toBe(2);
    });

    it("영어 화면의 자산 칩에 한국어가 남지 않는다", () => {
      const html = renderBanner(
        "en",
        { ...alert, title: "Iran closes Strait of Hormuz" },
        { chips },
      );
      expect(html).toContain("data-breaking-flash-assets");
      expect(html).toContain("ASSETS");
      expect(html).not.toMatch(/[가-힣]/);
    });

    it("칩이 없으면 자산 줄을 그리지 않는다 — 매칭이 없으면 조용히 빠진다", () => {
      const html = renderBanner("ko", alert, { chips: [] });
      expect(html).not.toContain("data-breaking-flash-assets");
      expect(html).not.toContain("data-breaking-asset=");
    });

    it("자산 칩을 누르면 지구본을 옮기고 속보 시점 시세 창을 열고 배너를 내린다", () => {
      resetBreakingMarketFocus();
      pushFlashAlert(
        {
          kind: "breaking",
          title: "이란 호르무즈 해협 봉쇄",
          lat: 26.5,
          lng: 56.2,
        },
        1_500,
      );
      const banner = getFlashAlertState().banner!;
      let fly: [number, number] | null = null;
      activateBreakingAsset(banner, "BZ=F", {
        onFlyTo: (lat, lng) => {
          fly = [lat, lng];
        },
      });
      expect(fly).toEqual([26.5, 56.2]);
      expect(getBreakingMarketFocus()).toMatchObject({
        symbol: "BZ=F",
        at: 1_500,
        title: "이란 호르무즈 해협 봉쇄",
      });
      expect(getFlashAlertState().banner).toBeNull();
    });
  });
});

describe("배너 안 미니 등락 스파크라인", () => {
  const neutral: FlashAlert = {
    ...alert,
    title: "정부 새 정책 발표",
    source: null,
    category: null,
    lat: null,
    lng: null,
  };

  it("알림에 실제 점이 2개 이상 실리면 그래프를 그리고, 오르면 빨강(#ef4444)이다", () => {
    const html = renderBanner("ko", { ...neutral, sparkline: [0.31, 0.33, 0.32, 0.42] });
    expect(html).toContain("data-flash-banner-spark");
    expect(html).toContain('data-flash-spark-tone="up"');
    expect(html).toContain('stroke="#ef4444"');
    expect(html).toContain('data-flash-spark-points="4"');
    // 최고·최저 범위 점선과 마지막 점 표시
    expect(html).toContain('stroke-dasharray="2 2"');
    expect(html).toContain("<circle");
  });

  it("내리면 파랑(#3b82f6)으로 그린다", () => {
    const html = renderBanner("ko", { ...neutral, sparkline: [74, 72.5, 71.8, 70.1] });
    expect(html).toContain("data-flash-banner-spark");
    expect(html).toContain('data-flash-spark-tone="down"');
    expect(html).toContain('stroke="#3b82f6"');
  });

  it("점이 1개거나 빠졌거나 깨진 점이 섞이면 그래프를 그리지 않는다", () => {
    expect(renderBanner("ko", neutral)).not.toContain("data-flash-banner-spark");
    expect(renderBanner("ko", { ...neutral, sparkline: [5] })).not.toContain("data-flash-banner-spark");
    expect(renderBanner("ko", { ...neutral, sparkline: [5, Number.NaN] })).not.toContain(
      "data-flash-banner-spark",
    );
  });

  it("오버레이가 찾은 점이 있으면 알림에 점이 없어도 그린다", () => {
    const html = renderBanner("ko", neutral, { sparkline: [10, 10.5, 11.2] });
    expect(html).toContain("data-flash-banner-spark");
    expect(html).toContain('data-flash-spark-tone="up"');
  });

  it("속보에 붙은 첫 자산 칩의 스파크라인을 배너 그래프로도 그린다", () => {
    const chips = pickBreakingMarketChips("이란 호르무즈 해협 봉쇄", CHIP_TICKERS);
    const html = renderBanner("ko", { ...alert, title: "이란 호르무즈 해협 봉쇄" }, { chips });
    expect(html.match(/data-flash-banner-spark/g)?.length).toBe(1);
    expect(html).toContain('data-flash-spark-tone="up"');
    // 기존 자산 칩 스파크라인 두 개는 그대로 남는다
    expect(html.match(/data-breaking-asset-spark/g)?.length).toBe(2);
  });
});

describe("실물 시장 급변 — 보라색(violet) 배너", () => {
  const surgeAlert: FlashAlert = {
    ...alert,
    id: "market_surge:3000",
    kind: "market_surge",
    title: "market surge CL=F",
    source: null,
    category: null,
    market: {
      question: "Will WTI hit $85 in December?",
      probability: 0.37,
      change: null,
      url: "https://polymarket.com/event/what-price-will-wti-hit-in-december-2026",
    },
    marketSurge: {
      symbol: "CL=F",
      changePercent: 4.2,
      price: 83.4,
      probability: 0.37,
      question: "Will WTI hit $85 in December?",
    },
    lat: null,
    lng: null,
  };

  it("한국어 — 테두리·배지는 보라색(#a855f7), 등락률 숫자만 초록색으로 선다", () => {
    const html = renderBanner("ko", surgeAlert);
    expect(html).toContain("data-flash-surge-main");
    expect(html).toContain("WTI 원유");
    expect(html).toContain("+4.2%");
    expect(html).toContain("text-cv-up");
    expect(html).toContain("border-l-[#a855f7]");
    expect(html).toContain("bg-[#a855f7]");
    expect(html).toContain("실물시장 급변");
    expect(html).toContain("겹침 차트 열기 →");
    expect(html).toContain("data-breaking-flash-open");
    expect(html).toContain("data-breaking-flash-market");
    expect(html).toContain("37%");
    // 지정학 속보의 붉은 배지·매크로의 파란 배지는 이 배너에 없다
    expect(html).not.toContain("bg-cv-danger");
    expect(html).not.toContain("bg-cv-info");
  });

  it("하락은 등락률 숫자만 빨간색이다", () => {
    const html = renderBanner("ko", {
      ...surgeAlert,
      marketSurge: { ...surgeAlert.marketSurge!, changePercent: -3.1 },
    });
    expect(html).toContain("-3.1%");
    expect(html).toContain("text-cv-down");
    expect(html).not.toContain("text-cv-up");
  });

  it("실물 시장 급변 배너 안에 등락 방향 색의 미니 스파크라인을 그린다", () => {
    const up = renderBanner("ko", {
      ...surgeAlert,
      sparkline: [78.1, 79.4, 80.2, 83.4],
    });
    expect(up).toContain("data-flash-banner-spark");
    expect(up).toContain('data-flash-spark-tone="up"');
    expect(up).toContain('stroke="#ef4444"');

    const down = renderBanner("ko", {
      ...surgeAlert,
      marketSurge: { ...surgeAlert.marketSurge!, changePercent: -3.1 },
      sparkline: [86.2, 85.0, 84.1, 83.4],
    });
    expect(down).toContain("data-flash-banner-spark");
    expect(down).toContain('data-flash-spark-tone="down"');
    expect(down).toContain('stroke="#3b82f6"');
  });

  it("실물 시장 급변 배너에 점이 없으면 그래프 자리를 두지 않는다", () => {
    const html = renderBanner("ko", surgeAlert);
    expect(html).not.toContain("data-flash-banner-spark");
    expect(html).toContain("data-flash-surge-main");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = renderBanner("en", {
      ...surgeAlert,
      market: { ...surgeAlert.market!, question: "Will WTI hit $85 in December?" },
    });
    expect(html).toContain("MARKET SURGE");
    expect(html).toContain("WTI crude");
    expect(html).toContain("Open overlap chart →");
    expect(html).not.toMatch(/[\uAC00-\uD7A3]/);
  });

  it("보라색 배너를 누르면 겹침 차트 창이 열리고 배너는 내려간다", () => {
    resetFlashAlert();
    resetCommodityOverlayFocus();
    // 에너지 심볼(WTI·브렌트)의 단순 가격 급변은 에너지 Flash 게이트가 막는다 — 여기서는 비에너지 원자재(금)로
    // 겹침 차트 클릭 동작을 확인한다
    pushFlashAlert(
      {
        kind: "market_surge",
        title: "market surge GC=F",
        marketSurge: {
          symbol: "GC=F",
          changePercent: 2.4,
          price: 3700,
          probability: 0.37,
          question: "Will gold hit $3,800 in December?",
        },
      },
      3_000,
    );
    const banner = getFlashAlertState().banner!;
    expect(banner.kind).toBe("market_surge");
    let flew = 0;
    let opened = 0;
    activateFlashBanner(banner, {
      onFlyTo: () => { flew += 1; },
      onOpenBreakingDossier: () => { opened += 1; },
    });
    expect(getCommodityOverlayFocus()).toMatchObject({ symbol: "GC=F" });
    expect(getFlashAlertState().banner).toBeNull();
    expect(flew).toBe(0);
    expect(opened).toBe(0);
    closeCommodityOverlay();
  });
});

describe("매크로 일정 배너", () => {
  const row: MacroCountdownRow = {
    event: upcomingAnnouncements(new Date("2026-12-16T04:00:00Z"), 1)[0]!,
    match: {
      event: {
        id: "ecb-dec",
        slug: "ecb-dec",
        title: "ECB Interest Rates: December 2026",
        url: "https://polymarket.com/event/ecb-dec",
        endDate: "2026-12-17T11:59:00Z",
        volume24h: 78371,
        outcomes: [
          {
            label: "25 bps increase",
            probability: 0.775,
            tokenId: "tok-ecb",
            question: "Will the ECB announce a 25 bps increase at the December 2026 meeting?",
          },
        ],
      },
      outcome: {
        label: "25 bps increase",
        probability: 0.775,
        tokenId: "tok-ecb",
        question: "Will the ECB announce a 25 bps increase at the December 2026 meeting?",
      },
    },
    liveProbability: null,
  };

  const macroAlert: FlashAlert = {
    ...alert,
    id: "breaking:2000",
    title: "내일 ECB 금리 발표 · D-1",
    source: null,
    category: null,
    market: { question: "ECB 금리 · 25bp 인상", probability: 0.775, change: null, url: "https://polymarket.com/event/ecb-dec" },
    macro: { trigger: "imminent", row },
    lat: null,
    lng: null,
  };

  it("매크로 배너는 좌표가 없어도 누를 수 있고 «매크로 리포트 열기»가 선다", () => {
    const ko = renderBanner("ko", macroAlert);
    expect(ko).toContain("data-breaking-flash-open");
    expect(ko).toContain("매크로 리포트 열기 →");
    expect(ko).not.toContain("사건 파일 열기");
    expect(ko).toContain("data-breaking-flash-macro");
    expect(ko).toContain("매크로");
    expect(ko).toContain("D-1 · 공식 일정");
    expect(ko).toContain("ECB 금리 · 25bp 인상");
    expect(ko).toContain("77.5%");
  });

  it("매크로 배너는 파란색이고 지정학 속보는 붉은색이다", () => {
    const macro = renderBanner("ko", macroAlert);
    expect(macro).toContain("border-l-cv-info");
    expect(macro).toContain("bg-cv-info");
    expect(macro).not.toContain("cv-danger");
    const geo = renderBanner("ko");
    expect(geo).toContain("border-l-cv-danger");
    expect(geo).toContain("bg-cv-danger");
    expect(geo).not.toContain("cv-info");
  });

  it("영어 매크로 배너에는 한국어가 남지 않는다", () => {
    const en = renderBanner("en", {
      ...macroAlert,
      title: "ECB rate tomorrow · D-1",
      market: { ...macroAlert.market!, question: "ECB rate · 25 bps increase" },
    });
    expect(en).toContain("Open macro report →");
    expect(en).toContain("D-1 · official calendar");
    expect(en).not.toMatch(/[가-힣]/);
  });

  it("매크로 배너를 누르면 같은 양피지 리포트가 열리고 배너는 내려간다", () => {
    resetMacroReport();
    pushFlashAlert(
      {
        kind: "breaking",
        title: "내일 ECB 금리 발표 · D-1",
        market: macroAlert.market,
        macro: { trigger: "imminent", row },
      },
      2_000,
    );
    const banner = getFlashAlertState().banner!;
    let flew = 0;
    let opened = 0;
    activateFlashBanner(banner, {
      onFlyTo: () => { flew += 1; },
      onOpenBreakingDossier: () => { opened += 1; },
    });
    expect(getMacroReportState()?.row.event.id).toBe("ecb-2026-12");
    expect(getMacroReportState()?.row.match?.outcome.probability).toBe(0.775);
    expect(getFlashAlertState().banner).toBeNull();
    expect(flew).toBe(0);
    expect(opened).toBe(0);
  });

  it("보통 속보 배너는 매크로 리포트를 열지 않고 지구본을 옮기며 사건 파일도 연다", () => {
    resetMacroReport();
    pushFlashAlert(
      { kind: "breaking", title: "호르무즈 통항 중단", lat: 26.5, lng: 56.2 },
      3_000,
    );
    const banner = getFlashAlertState().banner!;
    let fly: [number, number] | null = null;
    const dossiers: FlashAlert[] = [];
    activateFlashBanner(banner, {
      onFlyTo: (lat, lng) => { fly = [lat, lng]; },
      onOpenBreakingDossier: (value) => { dossiers.push(value); },
    });
    expect(fly).toEqual([26.5, 56.2]);
    expect(dossiers).toHaveLength(1);
    expect(dossiers[0]!.id).toBe(banner.id);
    expect(dossiers[0]!.title).toBe("호르무즈 통항 중단");
    expect(getMacroReportState()).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
  });
});

describe("속보 배너 → 양피지 사건 파일", () => {
  beforeEach(() => {
    resetFlashAlert();
    resetMacroReport();
    resetCommodityOverlayFocus();
  });

  it("배너에 원본 속보 메타데이터(newsId·url·publishedAt)가 실린다", () => {
    pushFlashAlert(
      {
        kind: "breaking",
        title: "호르무즈 해협 통항 중단",
        source: "Reuters",
        lat: 26.5,
        lng: 56.2,
        newsId: " news-123 ",
        url: " https://example.com/story ",
        publishedAt: "2026-12-18T20:00:00.000Z",
      },
      1_000,
    );
    const banner = getFlashAlertState().banner!;
    expect(banner.newsId).toBe("news-123");
    expect(banner.url).toBe("https://example.com/story");
    expect(banner.publishedAt).toBe("2026-12-18T20:00:00.000Z");
  });

  it("메타데이터가 없으면 null로 둔다 — 지어내지 않는다", () => {
    pushFlashAlert({ kind: "breaking", title: "속보 하나", lat: 26.5, lng: 56.2 }, 1_000);
    const banner = getFlashAlertState().banner!;
    expect(banner.newsId).toBeNull();
    expect(banner.url).toBeNull();
    expect(banner.publishedAt).toBeNull();
  });

  it("속보 배너를 누르면 지구본을 옮기고 그 배너로 사건 파일 핸들러를 부른다", () => {
    pushFlashAlert(
      {
        kind: "breaking",
        title: "호르무즈 해협 통항 중단",
        source: "Reuters",
        lat: 26.5,
        lng: 56.2,
        newsId: "news-123",
        url: "https://example.com/story",
        publishedAt: "2026-12-18T20:00:00.000Z",
      },
      1_000,
    );
    const banner = getFlashAlertState().banner!;
    const order: string[] = [];
    const dossiers: FlashAlert[] = [];
    activateFlashBanner(banner, {
      onFlyTo: (lat, lng) => order.push(`fly:${lat},${lng}`),
      onOpenBreakingDossier: (value) => {
        order.push("dossier");
        dossiers.push(value);
      },
    });
    expect(order).toEqual(["fly:26.5,56.2", "dossier"]);
    expect(dossiers).toHaveLength(1);
    expect(dossiers[0]!.newsId).toBe("news-123");
    expect(dossiers[0]!.url).toBe("https://example.com/story");
    expect(dossiers[0]!.publishedAt).toBe("2026-12-18T20:00:00.000Z");
    expect(getFlashAlertState().banner).toBeNull();
  });

  it("좌표가 없으면 날지 않고 사건 파일 핸들러만 부른다", () => {
    pushFlashAlert({ kind: "breaking", title: "좌표 없는 속보", newsId: "news-9" }, 1_000);
    const banner = getFlashAlertState().banner!;
    let flew = 0;
    const dossiers: FlashAlert[] = [];
    activateFlashBanner(banner, {
      onFlyTo: () => { flew += 1; },
      onOpenBreakingDossier: (value) => { dossiers.push(value); },
    });
    expect(flew).toBe(0);
    expect(dossiers).toHaveLength(1);
    expect(dossiers[0]!.newsId).toBe("news-9");
    expect(getFlashAlertState().banner).toBeNull();
  });

  it("매크로·실물 시장 급변 배너는 사건 파일 핸들러를 부르지 않는다", () => {
    pushFlashAlert(
      {
        kind: "market_surge",
        title: "market surge GC=F",
        marketSurge: { symbol: "GC=F", changePercent: 2.4, price: 3700, probability: null, question: null },
      },
      1_000,
    );
    const surge = getFlashAlertState().banner!;
    let opened = 0;
    activateFlashBanner(surge, { onOpenBreakingDossier: () => { opened += 1; } });
    expect(opened).toBe(0);
    closeCommodityOverlay();
  });
});

describe("번쩍임 층", () => {
  beforeEach(() => {
    resetFlashAlert();
  });
  it("처음 화면에서는 아무것도 그리지 않는다 — 첫 화면은 도착이 아니다", () => {
    const html = renderToStaticMarkup(
      createElement(FlashAlertOverlay, { lang: "ko", onFlyTo: () => undefined }),
    );
    expect(html).toBe("");
  });

  it("알림이 서 있어도 서버 렌더에서는 비어 있다 — 포털은 화면에 붙은 뒤에만 열린다", () => {
    pushFlashAlert({ kind: "breaking", title: "새 소식" }, 1_000);
    const html = renderToStaticMarkup(
      createElement(FlashAlertOverlay, { lang: "ko", onFlyTo: () => undefined }),
    );
    expect(html).toBe("");
  });
});

describe("국책·인프라 투자 — 금색(gold) 배너", () => {
  const capexAlert: FlashAlert = {
    ...alert,
    id: "breaking:5000",
    title: "Meta breaks ground on $2 billion AI data center in Louisiana",
    source: "Reuters",
    category: "capex",
    lat: 30.5,
    lng: -91.2,
  };

  it("한국어 — 금색 테두리·금 배지·금색 글씨, 호박빛 속보 배지는 없다", () => {
    const html = renderBanner("ko", capexAlert);
    expect(html).toContain("국책 투자");
    expect(html).toContain('data-flash-badge-tone="gold"');
    expect(html).toContain("border-yellow-400/55");
    expect(html).toContain("border-l-[#eab308]");
    expect(html).toContain("bg-cv-termBg/95");
    expect(html).toContain("rounded-[2px]");
    expect(html).toContain("text-cv-amberText");
    expect(html).toContain("국책·인프라 투자 · Reuters");
    expect(html).toContain("Meta breaks ground on $2 billion AI data center in Louisiana");
    expect(html).toContain("사건 파일 열기");
    // 지정학 속보의 붉은 배지·보라색 배지는 이 배너에 없다
    expect(html).not.toContain("bg-cv-danger");
    expect(html).not.toContain("border-l-cv-danger");
    expect(html).not.toContain("bg-[#a855f7]");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = renderBanner("en", capexAlert);
    expect(html).toContain("STRATEGIC CAPEX");
    expect(html).toContain("Strategic Capex · Reuters");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("금색 테두리는 속보의 붉은 배지·매크로의 파란 배지와 다르다", () => {
    const gold = renderBanner("ko", capexAlert);
    const geo = renderBanner("ko");
    expect(gold).toContain("border-l-[#eab308]");
    expect(geo).toContain("border-l-cv-danger");
    expect(gold).not.toBe(geo);
  });
});

describe("긴급공시·무기수출 — 시안(cyan) 배너", () => {
  const record: OfficialRecord = {
    id: "sec:0001628280-26-066780",
    docNumber: "0001628280-26-066780",
    agency: "U.S. Securities and Exchange Commission (SEC) · LMT",
    source: "US Corporate Filings (8-K)",
    sourceId: "sec",
    publishedAt: "2026-10-22",
    tier: 1,
    importanceTier: 1,
    title: "LMT 8-K — 2.02 Results; 9.01 Statements/exhibits",
    summary: "Lockheed Martin (LMT) Form 8-K filed 2026-10-22.",
    excerpt: "",
    sourceUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/lmt-20261022.htm",
    countries: [],
    matchedKeywords: ["8-K", "2.02", "9.01"],
  };

  const filingAlert: FlashAlert = {
    ...alert,
    id: "breaking:4000",
    kind: "breaking",
    title: "LMT corporate filing · Results",
    source: "SEC EDGAR",
    category: "filing",
    url: record.sourceUrl,
    officialRecord: record,
    lat: null,
    lng: null,
  };

  it("한국어 — 시안 테두리·배지, 분류 문구, A4 원문 보기", () => {
    const html = renderBanner("ko", filingAlert);
    expect(html).toContain("rounded-[2px]");
    expect(html).toContain("border-cyan-400/55");
    expect(html).toContain("border-l-[#22d3ee]");
    expect(html).toContain("bg-cv-termBg/95");
    expect(html).toContain("text-cyan-300");
    expect(html).toContain("긴급공시·무기수출");
    expect(html).toContain("data-breaking-flash-reason");
    expect(html).toContain("긴급공시·무기수출 · SEC EDGAR");
    expect(html).toContain("A4 원문 보기 →");
    expect(html).toContain("LMT corporate filing · Results");
    expect(html).not.toContain("1차 공시·FMS");
    expect(html).not.toContain("FILING · FMS");
    expect(html).not.toContain("bg-cv-danger");
    expect(html).not.toContain("bg-cv-info");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderBanner("en", filingAlert);
    expect(html).toContain("FILINGS · ARMS SALES");
    expect(html).toContain("Corporate Filings · Arms Sales · SEC EDGAR");
    expect(html).toContain("Open A4 record →");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("시안 배너를 누르면 A4 원문 창이 열리고 배너는 내려간다", () => {
    resetFlashAlert();
    resetFilingA4();
    pushFlashAlert(
      {
        kind: "breaking",
        title: "LMT corporate filing · Results",
        source: "SEC EDGAR",
        category: "filing",
        url: record.sourceUrl,
        officialRecord: record,
      },
      4_000,
    );
    const banner = getFlashAlertState().banner!;
    expect(banner.category).toBe("filing");
    expect(banner.officialRecord?.docNumber).toBe("0001628280-26-066780");
    let flew = 0;
    activateFlashBanner(banner, {
      onFlyTo: () => {
        flew += 1;
      },
    });
    expect(getFilingA4State()?.records[0]?.docNumber).toBe("0001628280-26-066780");
    expect(getFilingA4State()?.records[0]?.agency).toBe("U.S. Securities and Exchange Commission (SEC) · LMT");
    expect(getFlashAlertState().banner).toBeNull();
    expect(flew).toBe(0);
    closeFilingA4();
  });

  it("A4 레코드가 없고 원문 url만 있으면 새 탭으로 원문을 연다", () => {
    resetFlashAlert();
    resetFilingsDock();
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    pushFlashAlert(
      {
        kind: "breaking",
        title: "TSM 6-K",
        source: "SEC EDGAR",
        category: "filing",
        url: "https://www.sec.gov/x",
      },
      5_000,
    );
    activateFlashBanner(getFlashAlertState().banner!);
    expect(open).toHaveBeenCalledWith("https://www.sec.gov/x", "_blank", "noopener,noreferrer");
    expect(getFlashAlertState().banner).toBeNull();
    vi.unstubAllGlobals();
  });

  it("원문도 A4 레코드도 없으면 「긴급공시·무기수출」 도크 칸을 연다", () => {
    resetFlashAlert();
    resetFilingsDock();
    pushFlashAlert(
      {
        kind: "breaking",
        title: "DSCA 통보",
        source: "DSCA · Federal Register",
        category: "filing",
      },
      6_000,
    );
    activateFlashBanner(getFlashAlertState().banner!);
    expect(getFilingsDockRequest()).toEqual({ id: "filings", nonce: expect.any(Number) });
    expect(getFlashAlertState().banner).toBeNull();
  });
});
