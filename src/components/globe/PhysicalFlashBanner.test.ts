import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { BreakingFlashBanner, activateFlashBanner } from "@/components/globe/FlashAlertOverlay";
import {
  getAssetCardRequest,
  resetAssetCardRequest,
  subscribeAssetCard,
} from "@/lib/assetCardFocus";
import { buildBreakingMarketChipsForSymbols } from "@/lib/breakingMarketLink";
import {
  getFlashAlertState,
  pushFlashAlert,
  resetFlashAlert,
  type FlashAlert,
} from "@/lib/flashAlert";
import { resetPhysicalFlashMemory } from "@/lib/physicalFlashMemory";
import type { StockTickerItem } from "@/lib/stockTickers";

const TICKERS: StockTickerItem[] = [
  {
    symbol: "BZ=F",
    label: "Brent Crude",
    price: 82.4,
    changePercent: 2.4,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: [78, 79.5, 81.1, 82.4],
  },
  {
    symbol: "NG=F",
    label: "Natural Gas",
    price: 3.4,
    changePercent: 1.1,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: [3.1, 3.2, 3.3, 3.4],
  },
];

const physicalAlert: FlashAlert = {
  id: "breaking:9000",
  kind: "breaking",
  title: "원인 미확인 · 물리 신호 급증 — 호르무즈 GPS 재밍 급증 (+32%p)",
  source: "GPSJam · adsb.lol",
  category: "flash",
  market: null,
  macro: null,
  marketSurge: null,
  physicalAnomaly: {
    kind: "gps-jam",
    sensor: "adsb.lol NIC/NACp · GPSJam",
    sensorKo: "ADS-B NIC/NACp · GPSJam",
    sensorEn: "ADS-B NIC/NACp · GPSJam",
    dedupKey: "gpsjam:abc",
    factKo: "호르무즈에서 실시간 항공기 18대 중 9대가 저정밀 — 재밍인지 다른 인지는 미확인.",
    factEn: "Hormuz: 9 of 18 live aircraft low navigation accuracy. Jamming or another cause is unconfirmed.",
    relatedAssets: ["BZ=F", "NG=F"],
    sourceUrl: "https://gpsjam.org/",
  },
  lat: 26.6,
  lng: 56.3,
  at: 9000,
  url: null,
  officialRecord: null,
};

function renderPhysical(lang: "ko" | "en", alert: FlashAlert = physicalAlert) {
  const chips = buildBreakingMarketChipsForSymbols(alert.physicalAnomaly?.relatedAssets ?? [], TICKERS);
  return renderToStaticMarkup(
    createElement(BreakingFlashBanner, {
      lang,
      alert,
      chips,
      onOpen: () => undefined,
      onDismiss: () => undefined,
    }),
  );
}

beforeEach(() => {
  resetFlashAlert();
  resetPhysicalFlashMemory();
  resetAssetCardRequest();
});

describe("물리 신호 배너 — 연한 주황(orange-300)", () => {
  it("한국어 — 물리 신호 배지·연한 주황 테두리·사실 경계 문구", () => {
    const html = renderPhysical("ko");
    expect(html).toContain("data-flash-badge-tone=\"physical\"");
    expect(html).toContain("물리 신호");
    expect(html).toContain("border-orange-300/70");
    expect(html).toContain("border-l-[#fb923c]");
    expect(html).toContain("bg-[#fdba74]");
    expect(html).toContain("원인 미확인 · 물리 신호 급증");
    expect(html).toContain("재밍인지 다른 인지는 미확인");
    // 기존 색(빨강·보라·시안·노랑) 배지가 아니다
    expect(html).not.toContain("bg-cv-danger");
    expect(html).not.toContain("bg-[#a855f7]");
  });

  it("참고 노출 자산 칩에 «직접 인과 미확인» 경계를 붙인다", () => {
    const html = renderPhysical("ko");
    expect(html).toContain("data-flash-physical-asset-caveat=\"1\"");
    expect(html).toContain("참고 노출 자산 · 직접 인과 미확인");
    expect(html).toContain("data-breaking-asset=\"BZ=F\"");
    expect(html).toContain("data-breaking-asset=\"NG=F\"");
    expect(html).toContain("자산 카드 열기 →");
  });

  it("자산이 없으면 자산 칩 줄 자체를 그리지 않는다", () => {
    const html = renderPhysical("ko", {
      ...physicalAlert,
      physicalAnomaly: { ...physicalAlert.physicalAnomaly!, relatedAssets: [] },
    });
    expect(html).not.toContain("data-breaking-flash-assets");
    expect(html).toContain("지구본에서 보기 →");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderPhysical("en");
    expect(html).toContain("PHYSICAL SIGNAL");
    expect(html).toContain("Cause unconfirmed · physical signal surge");
    expect(html).toContain("Reference exposure only · direct causation unconfirmed");
    expect(html).toContain("Open asset card →");
    expect(html).not.toMatch(/[\uAC00-\uD7A3]/);
  });

  it("배너를 누르면 그 자리로 날아가고 연결된 첫 참고 자산 카드를 연다", () => {
    let notified = 0;
    const unsubscribe = subscribeAssetCard(() => {
      notified += 1;
    });
    let flew = 0;
    activateFlashBanner(physicalAlert, { onFlyTo: () => { flew += 1; } });
    expect(flew).toBe(1);
    expect(notified).toBe(1);
    expect(getAssetCardRequest()?.symbol).toBe("BZ=F");
    unsubscribe();
  });
});

describe("개별 자산 Flash — 1줄 인사이트와 자산 카드", () => {
  function assetSurge(symbol: string, basis: "daily" | "short" = "daily"): FlashAlert {
    return {
      ...physicalAlert,
      id: `market_surge:${symbol}`,
      kind: "market_surge",
      title: `asset flash ${symbol} up`,
      source: null,
      category: null,
      physicalAnomaly: null,
      lat: null,
      lng: null,
      marketSurge: {
        symbol,
        changePercent: basis === "short" ? 1.3 : 3.6,
        price: 180,
        probability: null,
        question: null,
        basis,
        dailyChangePercent: 3.6,
      },
    };
  }

  it("등락률과 구조적 노출을 한 줄로 적되 인과는 단정하지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(BreakingFlashBanner, {
        lang: "ko",
        alert: assetSurge("TSM"),
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    expect(html).toContain("data-flash-asset-insight");
    expect(html).toContain("TSMC ADR +3.6%");
    expect(html).toContain("대만해협·반도체 공급망에 바로 닿는 자산");
    expect(html).toContain("원인 미확인");
    expect(html).toContain("자산 카드 열기 →");
  });

  it("단기 변동이면 직전 관측 대비와 전일 등락을 함께 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(BreakingFlashBanner, {
        lang: "ko",
        alert: assetSurge("TSM", "short"),
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    expect(html).toContain("직전 관측 대비 +1.3%");
    expect(html).toContain("전일 +3.6%");
  });

  it("겹침 차트가 없는 자산(TSMC) 배너를 누르면 자산 상세 카드를 연다", () => {
    pushFlashAlert(
      {
        kind: "market_surge",
        title: "asset flash TSM up",
        marketSurge: {
          symbol: "TSM",
          changePercent: 3.6,
          price: 180,
          probability: null,
          question: null,
          basis: "daily",
          dailyChangePercent: 3.6,
        },
      },
      5_000,
    );
    const banner = getFlashAlertState().banner!;
    activateFlashBanner(banner);
    expect(getAssetCardRequest()?.symbol).toBe("TSM");
    expect(getFlashAlertState().banner).toBeNull();
  });
});
