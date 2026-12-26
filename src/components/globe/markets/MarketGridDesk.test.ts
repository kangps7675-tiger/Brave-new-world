import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MarketAssetGridView, type MarketGridState } from "./MarketGridDesk";
import { buildMarketAssetGroups } from "@/lib/marketAssetBoard";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

function ticker(
  symbol: string,
  price: number | null,
  changePercent: number | null,
  sparkline: number[] = [10, 11, 10.5, 12],
): StockTickerItem {
  return { symbol, label: symbol, price, changePercent, changeBasis: "prev-day", asOf: null, sparkline };
}

const FIXTURE: StockTickerItem[] = [
  ticker("ES=F", 5800.5, 1.244),
  ticker("CL=F", 81.32, -0.854),
  ticker("NG=F", 3.1, 0.001),
  ticker("NQ=F", null, null, []),
  ticker("^VIX", 18.98, 2.1),
  ticker("KRW=X", 1344.36, -0.32),
  ticker("LMT", 512.4, 1.1),
  ticker("012450.KS", 412000, 2.4, []),
];

function render(
  over: {
    lang?: LabelLanguage;
    state?: MarketGridState;
    tickers?: StockTickerItem[];
    expandedSymbol?: string | null;
  } = {},
): string {
  return renderToStaticMarkup(
    createElement(MarketAssetGridView, {
      lang: over.lang ?? "ko",
      groups: buildMarketAssetGroups(over.tickers ?? FIXTURE, "all"),
      state: over.state ?? "ready",
      expandedSymbol: over.expandedSymbol ?? null,
      onToggleSymbol: () => {},
    }),
  );
}

/**
 * 2026-12-19 — 시장 큰 창의 「호가창」 칸. 트레이더용으로 탭 없이 한 화면 격자에
 * 선물·옵션·환율·방산주식 차트를 깐다.
 */
afterEach(() => {
  vi.useRealTimers();
});

describe("호가창 칸 — 탭 없는 한 화면 격자", () => {
  it("탭 단추 없이 네 묶음을 소제목으로 한 화면에 함께 그린다", () => {
    const html = render();
    expect(html).toContain("data-market-grid");
    expect(html).not.toContain("data-asset-filter");
    expect(html).not.toContain('role="tab"');
    for (const id of ["futures", "options", "fx", "defense"]) {
      expect(html).toContain(`data-market-grid-group="${id}"`);
      expect(html).toContain(`data-market-grid-cells="${id}"`);
    }
    // 묶음 순서: 선물 → 옵션 → 환율 → 방산·주식
    const order = ["futures", "options", "fx", "defense"].map((id) => html.indexOf(`data-market-grid-group="${id}"`));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]");
    expect(html).toContain("방산·주식");
  });

  it("칸마다 이름·등락률·현재가·일봉 차트를 둔다 — 상승 초록, 하락 빨강", () => {
    const html = render();
    expect(html).toContain('data-market-grid-cell="ES=F" data-asset-tone="up"');
    expect(html).toContain("S&amp;P 500 선물");
    expect(html).toContain("▲ +1.24%");
    expect(html).toContain("5800.50");
    expect(html).toContain('data-market-grid-cell="CL=F" data-asset-tone="down"');
    expect(html).toContain("▼ -0.85%");
    expect(html).toContain('data-chart-tone="up"');
    expect(html).toContain("#34d399");
    expect(html).toContain("#ef4444");
    expect(html).toContain('data-market-grid-cell="LMT"');
    expect(html).toContain("록히드마틴");
  });

  it("가격이 없는 자산은 칸을 만들지 않고 묶음 머리에 미확인으로 센다", () => {
    const html = render();
    expect(html).not.toContain('data-market-grid-cell="NQ=F"');
    expect(html).toContain('data-market-grid-unconfirmed="futures"');
    expect(html).toContain("미확인 16");
    expect(html).toContain("7/114개 확인");
  });

  it("시세 상태 배지 — 실시간·프리마켓·애프터마켓·15m 지연·휴장을 갈라 단다", () => {
    // 선물은 CME 주말 휴장 시간에 「휴장」으로 읽혀서, 시계를 평일 장중으로 고정한다(주말 CI에서 깨졌다).
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-23T15:00:00.000Z"));
    const tickers: StockTickerItem[] = [
      { ...ticker("NVDA", 105, 2.1), marketState: "REGULAR", exchangeDataDelayedBy: 0 },
      { ...ticker("RTX", 180, 1.4), marketState: "PRE", exchangeDataDelayedBy: 15, quoteTime: "2026-12-19T12:05:00.000Z" },
      { ...ticker("LMT", 512.4, 1.1), marketState: "POST", exchangeDataDelayedBy: 15, quoteTime: "2026-12-19T22:10:00.000Z" },
      { ...ticker("ES=F", 5800.5, 1.244), marketState: "REGULAR", exchangeDataDelayedBy: 15 },
      { ...ticker("GEV", 420, -0.4), marketState: "CLOSED", exchangeDataDelayedBy: 15, quoteTime: "2026-12-18T21:00:00.000Z" },
    ];
    const html = render({ tickers });
    expect(html).toContain('data-quote-status="live"');
    expect(html).toContain("실시간");
    expect(html).toContain('data-quote-status="pre"');
    expect(html).toContain("프리마켓");
    expect(html).toContain('data-quote-status="post"');
    expect(html).toContain("애프터마켓");
    expect(html).toContain('data-quote-status="delayed"');
    expect(html).toContain("15m 지연");
    expect(html).toContain('data-quote-status="closed"');
    expect(html).toContain("휴장 · 12/19 06:00");
    // 메타를 못 읽은 종목에는 배지를 지어내지 않는다 (기본 픽스쳐)
    expect(render()).not.toContain("data-quote-status");
  });

  it("차트 점이 모자라면 선을 지어내지 않고 —만 둔다", () => {
    const html = render();
    const cell = html.slice(html.indexOf('data-market-grid-cell="012450.KS"'));
    expect(cell.slice(0, cell.indexOf("</li>"))).toContain("data-market-grid-chart-none");
  });

  it("칸을 누르면 그 묶음 아래에 호가창 스타일 차트가 하나만 펼쳐진다", () => {
    const html = render({ expandedSymbol: "LMT" });
    expect(html).toContain('data-market-grid-expanded="LMT"');
    expect(html).toContain('data-orderbook-panel="ticker"');
    expect(html.split("data-orderbook-panel=").length - 1).toBe(1);
    expect(html).toMatch(/data-market-grid-cell="LMT"[^>]*>.*?aria-expanded="true"/);
    // 방산 묶음 칸 목록 뒤, 같은 묶음 안에 붙는다
    const group = html.slice(html.indexOf('data-market-grid-group="defense"'));
    expect(group.indexOf("data-market-grid-expanded")).toBeGreaterThan(group.indexOf("data-market-grid-cells"));
  });

  it("읽는 중·실패·빈 응답에는 숫자 없이 미확인만 적는다", () => {
    const states: [MarketGridState, string][] = [
      ["loading", "data-market-grid-loading"],
      ["failed", "data-market-grid-failed"],
      ["ready", "data-market-grid-empty"],
    ];
    for (const [state, marker] of states) {
      const html = render({ state, tickers: [] });
      expect(html, state).toContain(marker);
      expect(html, state).toContain("미확인");
      expect(html, state).not.toContain("data-market-grid-cell=");
      expect(html, state).not.toContain("data-market-grid-chart");
    }
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = render({ lang: "en" });
    expect(html).not.toMatch(/[가-힣]/);
    expect(html).toContain("Futures · Options · FX · Defense");
  });

  it("창이 닫혔거나 다른 칸을 볼 때는 시세를 받지 않는다", () => {
    const src = read("./MarketGridDesk.tsx");
    expect(src).toContain("if (!active) return undefined;");
    expect(src).toContain("}, [active]);");
  });
});

describe("시장 큰 창 — 「호가창」과 「폴리마켓·칼시」 두 칸", () => {
  const chip = read("../PolymarketNavChip.tsx");

  it("칸은 호가창, 폴리마켓·칼시 두 개이고 탭 역할로 고른다", () => {
    expect(chip).toContain('{ id: "orderbook", labelKo: "호가창", labelEn: "Order book" }');
    expect(chip).toContain('{ id: "prediction", labelKo: "폴리마켓·칼시", labelEn: "Polymarket · Kalshi" }');
    expect(chip).toContain('role="tablist"');
    expect(chip).toContain('role="tab"');
    expect(chip).toContain("aria-selected={on}");
    expect(chip).toContain("data-market-window-tab={item.id}");
  });

  it("보드의 「전체 창」(headless)으로 열면 호가창부터, 상단 칩으로 열면 폴리마켓·칼시부터 보인다", () => {
    expect(chip).toContain('variant === "headless" ? "orderbook" : "prediction"');
    // 검색·급변 카드가 고른 마켓이 있으면 그 마켓이 있는 칸으로 넘긴다
    expect(chip).toContain('if (focusMarketId != null || alertMarketId != null) setCategory("prediction");');
  });

  it("호가창 칸은 격자를, 폴리마켓·칼시 칸은 예전 전체 창(PolymarketPanel)을 그대로 쓴다", () => {
    expect(chip).toContain('<MarketGridDesk lang={lang} active={open && category === "orderbook"} />');
    expect(chip).toContain('data-market-window-body="prediction"');
    // 예측시장 칸은 숨겨도 마운트한다(급변 카드·보고서 창이 여기서 열린다)
    expect(chip).toContain('className={category === "prediction" ? "min-h-0 flex-1 overflow-y-auto" : "hidden"}');
    expect(chip).toContain("<PolymarketPanel");
  });

  it("보드 머리 단추는 「전체 창」이다", () => {
    const card = read("../MarketMoversCard.tsx");
    expect(card).toContain('{en ? "Full view ↗" : "전체 창"}');
    expect(card).not.toContain("Polymarket 전체");
  });
});
