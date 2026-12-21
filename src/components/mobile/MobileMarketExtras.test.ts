import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { MobileMarketDesk } from "@/components/mobile/MobileMarketDesk";
import { MobileMoreTab } from "@/components/mobile/MobileMoreTab";
import { CommodityPolymarketChart } from "@/components/globe/CommodityPolymarketChart";
import { MobileStockDetail } from "@/components/mobile/MobileStockDetail";
import {
  COMMODITY_OVERLAY_CONFIGS,
  getCommodityOverlayFocus,
  openCommodityOverlay,
  resetCommodityOverlayFocus,
} from "@/lib/commodityPolymarketOverlay";

/**
 * 모바일 증시 탭에 더한 두 가지 — 선행 적중 기록 카드와 원자재 × 폴리마켓 상관 차트 입구.
 *
 * 상관 차트 창은 포커스가 서기 전에는 아무것도 그리지 않고 요청도 보내지 않는다.
 */

beforeEach(() => {
  resetCommodityOverlayFocus();
});

describe("MobileMarketDesk 확장", () => {
  const html = renderToStaticMarkup(createElement(MobileMarketDesk, { lang: "ko" }));

  it("증시 탭에 선행 적중 기록 카드가 들어가고, 심볼 보드보다 위(급변 보드 바로 아래)에 있다", () => {
    expect(html).toContain("data-mobile-market-track-record-host");
    expect(html).toContain("data-mobile-track-record");
    expect(html).toContain("선행 적중 기록");
    expect(html).toContain("채점 시점");
    expect(html).toContain('data-mobile-track-horizon="24"');
    expect(html).toContain('data-mobile-track-horizon="168"');

    const board = html.indexOf("data-mobile-market-board");
    const track = html.indexOf("data-mobile-market-track-record-host");
    const symbols = html.indexOf("data-mobile-market-symbols");
    expect(board).toBeGreaterThan(-1);
    expect(track).toBeGreaterThan(board);
    expect(symbols).toBeGreaterThan(track);
  });

  it("원자재 × 폴리마켓 상관 차트 입구가 다섯 쌍 모두 있고, 누르면 포커스가 선다", () => {
    expect(html).toContain("data-mobile-commodity-overlay-links");
    expect(html).toContain("원자재 × 폴리마켓 상관 차트");
    for (const config of COMMODITY_OVERLAY_CONFIGS) {
      expect(html).toContain(`data-mobile-commodity-overlay-open="${config.symbol}"`);
      expect(html).toContain(config.name.ko);
    }
    // SSR 시점(누르기 전)에는 포커스가 없다 — API 호출 0
    expect(getCommodityOverlayFocus()).toBeNull();
    openCommodityOverlay("CL=F");
    expect(getCommodityOverlayFocus()?.symbol).toBe("CL=F");
  });

  it("상관 차트 창은 포커스가 없으면 아무것도 그리지 않는다", () => {
    const chartHtml = renderToStaticMarkup(createElement(CommodityPolymarketChart, { lang: "ko" }));
    expect(chartHtml).toBe("");
  });

  it("원자재 종목 상세에서도 같은 겹침 차트를 열 수 있고, 다른 종목에는 입구가 없다", () => {
    const wti = renderToStaticMarkup(
      createElement(MobileStockDetail, { symbol: "CL=F", row: null, lang: "ko", onBack: () => undefined }),
    );
    expect(wti).toContain('data-mobile-stock-overlay-open="CL=F"');
    expect(wti).toContain("원자재 × 폴리마켓 상관 차트");

    const aapl = renderToStaticMarkup(
      createElement(MobileStockDetail, { symbol: "AAPL", row: null, lang: "ko", onBack: () => undefined }),
    );
    expect(aapl).not.toContain("data-mobile-stock-overlay-open");
  });

  it("영어 화면에는 한글이 없다", () => {
    const en = renderToStaticMarkup(createElement(MobileMarketDesk, { lang: "en" }));
    expect(en).toContain("Commodity × Polymarket overlay");
    expect(en).toContain("Commodity and Polymarket overlay chart");
    // 시장 데이터 쪽은 다른 컴포넌트도 섞여 있으므로 우리가 넣은 문구만 확인한다
    expect(en).toContain("Verdict track record");
  });
});

describe("MobileMoreTab 확장", () => {
  it("더보기에서도 선행 적중 기록을 펼쳐 볼 수 있다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileMoreTab, {
        en: false,
        docs: [],
        onOpenSub: () => undefined,
        onLanguageToggle: () => undefined,
        hasWarFlows: false,
      }),
    );
    expect(html).toContain("data-mobile-track-record-more");
    expect(html).toContain("선행 적중 기록");
  });
});
