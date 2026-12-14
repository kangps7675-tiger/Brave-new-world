import { describe, expect, it } from "vitest";
import {
  aliasOf,
  fetchWallet,
  isWalletAddress,
  parseWalletActivity,
  parseWalletPositions,
  shortAddress,
  walletTotals,
} from "@/lib/polymarket/wallet";

/**
 * 고래 지갑 인스펙터 — Data API v2 행을 화면 모양으로 바꾸는 계산만 본다.
 * 단위(size=주식 수, usdc_size=달러)를 섞지 않고, 값이 없는 행은 버리거나 null로 둔다.
 */

const WALLET = "0x9d84ce0306f8551e02efef1680475fc0f1dc1344";
const CONDITION = "0xa222013f2baf3e9eb0613b7dc45d2fd8a3e63177c21bd282d9bb5133d6a44986";

describe("isWalletAddress", () => {
  it("0x + 40자리만 받는다", () => {
    expect(isWalletAddress(WALLET)).toBe(true);
    expect(isWalletAddress(WALLET.toUpperCase().replace("0X", "0x"))).toBe(true);
    expect(isWalletAddress("0x123")).toBe(false);
    expect(isWalletAddress("0xzz84ce0306f8551e02efef1680475fc0f1dc1344")).toBe(false);
    expect(isWalletAddress("")).toBe(false);
  });
});

describe("parseWalletPositions", () => {
  it("제목이 있고 수량이 남은 포지션만 남긴다", () => {
    const rows = [
      {
        title: "Will X happen?",
        outcome: "Yes",
        current_size: 100.123456,
        current_price: 0.5,
        current_value: 50.06,
        avg_price: 0.4,
        unrealized_pnl: 10.06,
        condition_id: CONDITION,
        slug: "will-x-happen",
        status: "OPEN",
        event_title: "X?",
        name: "ImJustKen",
      },
      { title: "", current_size: 10, current_value: 5 },
      { title: "Zero size", current_size: 0, current_value: 0 },
      { title: "Bad price", current_size: 5, current_price: 1.4, current_value: 7 },
    ];
    const positions = parseWalletPositions(rows);
    expect(positions).toHaveLength(2);
    expect(positions[0]).toMatchObject({
      market: "Will X happen?",
      outcome: "Yes",
      shares: 100.1235,
      price: 0.5,
      valueUsd: 50.06,
      conditionId: CONDITION,
      url: "https://polymarket.com/market/will-x-happen",
      status: "OPEN",
    });
    // 0~1 밖 가격은 null — 가격을 모르는 것과 0을 구분한다
    expect(positions[1]!.price).toBeNull();
  });
});

describe("parseWalletActivity", () => {
  it("초 단위 시각을 ISO로 바꾸고 최근 순으로 정렬한다", () => {
    const rows = [
      { timestamp: 1_797_000_000, type: "TRADE", side: "BUY", size: 10, usdc_size: 4.2, price: 0.42, title: "A", outcome: "Yes" },
      { timestamp: 1_797_200_000, type: "TRADE", side: "SELL", size: 5, usdc_size: 2.5, price: 0.5, title: "B", outcome: "No" },
      { timestamp: 0, type: "TRADE" },
      { type: "TRADE", title: "no timestamp" },
    ];
    const activity = parseWalletActivity(rows);
    expect(activity).toHaveLength(2);
    expect(activity[0]!.market).toBe("B");
    expect(activity[0]!.side).toBe("sell");
    expect(activity[1]!.side).toBe("buy");
    expect(activity[1]!.at).toBe(new Date(1_797_000_000_000).toISOString());
    expect(activity[1]!.usd).toBe(4.2);
  });
});

describe("walletTotals", () => {
  it("평가액 합과 가장 큰 포지션 비중을 낸다", () => {
    const totals = walletTotals([
      { market: "A", outcome: "Yes", shares: 10, price: 0.5, valueUsd: 150, avgPrice: null, unrealizedPnl: null, conditionId: null, url: null, status: "OPEN", eventTitle: null },
      { market: "B", outcome: "No", shares: 10, price: 0.5, valueUsd: 50, avgPrice: null, unrealizedPnl: null, conditionId: null, url: null, status: "OPEN", eventTitle: null },
      { market: "C", outcome: "No", shares: 10, price: 0.5, valueUsd: null, avgPrice: null, unrealizedPnl: null, conditionId: null, url: null, status: "OPEN", eventTitle: null },
    ]);
    expect(totals.openValueUsd).toBe(200);
    expect(totals.valuedPositions).toBe(2);
    expect(totals.topShare).toBe(0.75);
  });

  it("포지션이 하나뿐이면 비중을 말하지 않는다", () => {
    const totals = walletTotals([
      { market: "A", outcome: "Yes", shares: 10, price: 0.5, valueUsd: 100, avgPrice: null, unrealizedPnl: null, conditionId: null, url: null, status: "OPEN", eventTitle: null },
    ]);
    expect(totals.topShare).toBeNull();
  });
});

describe("aliasOf · shortAddress", () => {
  it("이름이나 별칭 첫 값을 쓰고, 주소는 앞6·뒤4로 줄인다", () => {
    expect(aliasOf([{ name: "ImJustKen" }, { pseudonym: "Ample-Instance" }])).toBe("ImJustKen");
    expect(aliasOf([{ name: "" }, { pseudonym: "Ample-Instance" }])).toBe("Ample-Instance");
    expect(aliasOf([{}])).toBeNull();
    expect(shortAddress(WALLET)).toBe("0x9d84…1344");
  });
});

describe("fetchWallet", () => {
  it("주소가 틀리면 네트워크를 부르지 않고 ok:false로 끝낸다", async () => {
    const payload = await fetchWallet("0x1234");
    expect(payload.ok).toBe(false);
    expect(payload.error).toBe("invalid_address");
    expect(payload.positions).toEqual([]);
    expect(payload.source).toBe("error");
  });
});
