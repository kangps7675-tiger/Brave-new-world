import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketOrderBook } from "@/components/globe/polymarket/PolymarketOrderBook";
import { PolymarketWhaleTape } from "@/components/globe/polymarket/PolymarketWhaleTape";
import { PolymarketWalletInspector } from "@/components/globe/polymarket/PolymarketWalletInspector";
import { normalizeOrderBook } from "@/lib/polymarket/clob";

/**
 * 프로 터미널 부품이 실제로 그려지는지 — 숫자·단위·벽 표시가 한 화면에 같이 나오는지.
 * 값은 CLOB 호가에서 계산한 그대로다.
 */

const BOOK = normalizeOrderBook({
  bids: [
    { price: "0.5", size: "20000" }, // $10,000 벽
    { price: "0.49", size: "1000" },
  ],
  asks: [
    { price: "0.52", size: "500" },
    { price: "0.53", size: "500" },
  ],
  timestamp: "1797167330570",
});

describe("PolymarketOrderBook", () => {
  it("스프레드·쏠림·누적 깊이·벽을 한 화면에 적는다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketOrderBook, { lang: "ko", book: BOOK, status: "live" }));
    expect(html).toContain("스프레드");
    expect(html).toContain("2¢");
    expect(html).toContain("잔량 쏠림");
    expect(html).toContain("95.2%");
    expect(html).toContain("사려는 쪽");
    expect(html).toContain("팔려는 쪽");
    // 벽 표시와 누적 금액
    expect(html).toContain("벽 $10k");
    expect(html).toContain('data-pm-wall="1"');
    expect(html).toContain("$10.5k");
    // 누적 깊이 막대는 쏠림 바와 별개로 깊이 요약을 적는다
    expect(html).toContain("±2¢ 깊이");
  });

  it("영어 화면도 같은 값을 영어로 적는다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketOrderBook, { lang: "en", book: BOOK, status: "live" }));
    expect(html).toContain("Spread");
    expect(html).toContain("WALL $10k");
    expect(html).toContain("liquidity split");
    expect(html).not.toContain("스프레드");
  });

  it("호가를 못 받으면 그렇다고 쓴다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketOrderBook, { lang: "ko", book: null, status: "offline" }));
    expect(html).toContain("호가창을 받지 못했습니다");
  });
});

describe("PolymarketWalletInspector", () => {
  it("읽는 중에도 누구 지갑인지 먼저 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketWalletInspector, {
        lang: "ko",
        address: "0x9d84ce0306f8551e02efef1680475fc0f1dc1344",
        alias: "ImJustKen",
      }),
    );
    expect(html).toContain("지갑 인스펙터");
    expect(html).toContain("ImJustKen");
    expect(html).toContain("0x9d84…1344");
    expect(html).toContain("지갑을 읽는 중");
    expect(html).toContain("주문을 넣을 수 없습니다");
  });

  it("영어 화면", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketWalletInspector, {
        lang: "en",
        address: "0x9d84ce0306f8551e02efef1680475fc0f1dc1344",
      }),
    );
    expect(html).toContain("Wallet inspector");
    expect(html).toContain("Reading this wallet");
  });
});

describe("PolymarketWhaleTape", () => {
  it("금액 기준을 고르는 칩과 안내를 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketWhaleTape, { lang: "ko", markets: [], onOpenMarket: () => undefined }),
    );
    expect(html).toContain("전체 고래 테이프");
    expect(html).toContain("$5k+");
    expect(html).toContain("$25k+");
    expect(html).toContain("큰손 체결을 모으는 중");
  });

  it("영어 화면", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketWhaleTape, { lang: "en", markets: [], onOpenMarket: () => undefined }),
    );
    expect(html).toContain("Global whale tape");
    expect(html).toContain("Collecting large trades");
  });
});
