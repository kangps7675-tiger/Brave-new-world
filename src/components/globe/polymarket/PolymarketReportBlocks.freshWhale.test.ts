import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketWhales } from "@/components/globe/polymarket/PolymarketReportBlocks";
import type { PolymarketWhalesPayload } from "@/lib/polymarket/types";

/**
 * 큰손 체결 목록의 신규 큰손 배지 — freshWallet이 true일 때만 붙는다.
 * undefined(확인 못 함)는 배지 없이 기존 목록 그대로다.
 */

function payload(freshWallet?: boolean, walletPriorTrades?: number): PolymarketWhalesPayload {
  return {
    ok: true,
    conditionId: "0x" + "1".repeat(64),
    minUsd: 5000,
    trades: [
      {
        at: "2026-12-18T09:00:00.000Z",
        side: "buy",
        outcome: "Yes",
        shares: 10000,
        price: 0.6,
        usd: 6000,
        wallet: "0x" + "a".repeat(40),
        alias: "whale",
        walletFlag: null,
        ...(freshWallet === undefined ? {} : { freshWallet }),
        ...(walletPriorTrades === undefined ? {} : { walletPriorTrades }),
      },
    ],
    totalUsd: 6000,
    yesUsd: 6000,
    noUsd: 0,
    fetchedAt: "2026-12-18T09:00:05.000Z",
    source: "data-api",
    notes: [],
  };
}

describe("PolymarketWhales 신규 큰손 배지", () => {
  it("freshWallet이 true면 신규 큰손 배지와 이전 거래 건수를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketWhales, { lang: "ko", data: payload(true, 2), loading: false }),
    );
    expect(html).toContain("신규 큰손");
    expect(html).toContain("이전 2건");
    expect(html).toContain("data-pm-fresh-whale");
  });

  it("영어 화면은 Fresh Whale로 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketWhales, { lang: "en", data: payload(true, 1), loading: false }),
    );
    expect(html).toContain("Fresh Whale");
    expect(html).toContain("1 prior");
  });

  it("확인 못 한(undefined)·신규 아님(false)은 배지를 붙이지 않는다", () => {
    const unknown = renderToStaticMarkup(
      createElement(PolymarketWhales, { lang: "ko", data: payload(), loading: false }),
    );
    expect(unknown).not.toContain("신규 큰손");
    expect(unknown).not.toContain("data-pm-fresh-whale");
    const notFresh = renderToStaticMarkup(
      createElement(PolymarketWhales, { lang: "ko", data: payload(false), loading: false }),
    );
    expect(notFresh).not.toContain("신규 큰손");
  });
});
