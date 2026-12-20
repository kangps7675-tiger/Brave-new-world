import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CapexContextRow } from "@/components/CapexContextRow";
import { BreakingFlashBanner } from "@/components/globe/FlashAlertOverlay";
import { capexContextFor } from "@/lib/capexContext";
import type { FlashAlert } from "@/lib/flashAlert";
import type { StockTickerItem } from "@/lib/stockTickers";

const BANNED = new RegExp("\\uB9E4\\uC218|\\uB9E4\\uB3C4|\\uCD94\\uCC9C|\\uC720\\uB9DD|\\uC218\\uD61C\\uC8FC|\\uC800\\uD3C9\\uAC00|\\uBAA9\\uD45C\\uAC00");

function quote(symbol: string, price: number, changePercent: number): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    changeBasis: "prev-day",
    sparkline: [1, 2, 3],
  };
}

describe("CapexContextRow — 동일 산업군 참고 상장사 · 대표 거점", () => {
  it("한국어 — 참고 상장사 칩·등락률·대표 거점·이동 단추를 그리고 투자 권유 낱말은 없다", () => {
    const ctx = capexContextFor(
      "Stargate breaks ground on $500 billion AI gigafactory in Texas",
    )!;
    expect(ctx).not.toBeNull();
    const onTicker = vi.fn();
    const onFocus = vi.fn();
    const html = renderToStaticMarkup(
      createElement(CapexContextRow, {
        lang: "ko",
        context: ctx,
        tickers: [quote("NVDA", 182.5, 2.34), quote("VRT", 121.2, -1.1)],
        tone: "terminal",
        onTicker,
        onFocus,
      }),
    );
    expect(html).toContain("동일 산업군 참고 상장사 · 투자 권유 아님");
    expect(html).toContain('data-capex-kind="data_center"');
    expect(html).toContain('data-capex-ticker="NVDA"');
    expect(html).toContain("엔비디아");
    expect(html).toContain("+2.3%");
    expect(html).toContain('data-capex-ticker="VRT"');
    expect(html).toContain("-1.1%");
    expect(html).toContain("대표 거점");
    expect(html).toContain("댈러스-포트워스 데이터센터 허브 (텍사스)");
    expect(html).toContain("거점 이동 →");
    expect(html).not.toContain("data-capex-ticker=\"TSM\"");
    expect(html).not.toMatch(BANNED);
  });

  it("영어 — 한국어가 한 글자도 남지 않는다", () => {
    const ctx = capexContextFor("Samsung approves $20 billion semiconductor line at Pyeongtaek campus")!;
    const html = renderToStaticMarkup(
      createElement(CapexContextRow, {
        lang: "en",
        context: ctx,
        tickers: [quote("005930.KS", 72000, 0.5)],
        tone: "paper",
        onTicker: () => {},
        onFocus: () => {},
      }),
    );
    expect(html).toContain("Industry reference tickers · not investment advice");
    expect(html).toContain("Samsung Electronics");
    expect(html).toContain("Reference site");
    expect(html).toContain("Samsung Pyeongtaek campus");
    expect(html).toContain("Go to site →");
    expect(html).not.toMatch(/[가-힣]/);
    expect(html).not.toMatch(BANNED);
  });

  it("금색 국책투자 배너에 참고 상장사·대표 거점 줄이 붙는다", () => {
    const alert = {
      id: "breaking:9000",
      kind: "breaking",
      title: "HD Hyundai Heavy Industries signs $3 billion warship contract in Ulsan",
      text: null,
      source: "Reuters",
      category: "capex",
      market: null,
      macro: null,
      marketSurge: null,
      lat: 35.45,
      lng: 129.4,
      at: 9000,
      newsId: null,
      url: null,
      officialRecord: null,
    } as unknown as FlashAlert;
    const html = renderToStaticMarkup(
      createElement(BreakingFlashBanner, {
        lang: "ko",
        alert,
        chips: [],
        onOpen: () => {},
        onDismiss: () => {},
        onCapexFocus: () => {},
      }),
    );
    expect(html).toContain("국책 투자");
    expect(html).toContain('data-capex-context');
    expect(html).toContain('data-capex-kind="defense_industrial"');
    expect(html).toContain("동일 산업군 참고 상장사 · 투자 권유 아님");
    expect(html).toContain("헌팅턴 잉걸스");
    expect(html).toContain("HD현대중공업");
    expect(html).toContain("울산항 (조선 클러스터)");
    expect(html).toContain("거점 이동 →");
    expect(html).not.toMatch(BANNED);
  });

  it("금색 배너 영어 화면에도 한국어가 없다", () => {
    const alert = {
      id: "breaking:9001",
      kind: "breaking",
      title: "UK government approves $25 billion Sizewell C nuclear power plant",
      text: null,
      source: "Reuters",
      category: "capex",
      market: null,
      macro: null,
      marketSurge: null,
      lat: 52.2,
      lng: 1.6,
      at: 9001,
      newsId: null,
      url: null,
      officialRecord: null,
    } as unknown as FlashAlert;
    const html = renderToStaticMarkup(
      createElement(BreakingFlashBanner, {
        lang: "en",
        alert,
        chips: [],
        onOpen: () => {},
        onDismiss: () => {},
      }),
    );
    expect(html).toContain("Sizewell B NPP");
    expect(html).toContain("Constellation Energy");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
