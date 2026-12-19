import { describe, expect, it } from "vitest";
import {
  buildMarketSurgeInput,
  MARKET_SURGE_THRESHOLD_PCT,
  marketSurgeCandidateKey,
  selectMarketSurgeCandidate,
} from "@/lib/marketSurgeAlert";
import type { StockTickerItem } from "@/lib/stockTickers";

function ticker(symbol: string, changePercent: number | null, price: number | null = 100): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: [1, 2],
  };
}

const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);

describe("실물 시장 급변 후보", () => {
  it("기준(±2%)을 넘는 다섯 심볼 중 가장 크게 움직인 하나를 고른다", () => {
    const candidate = selectMarketSurgeCandidate(
      [
        ticker("AAPL", -9), // 대상 아님
        ticker("CL=F", -3.8, 80.13),
        ticker("BZ=F", -5.35, 87.03),
        ticker("^TNX", -2.59, 4.971),
        ticker("GC=F", -1.2, 3665.5), // 기준 미만
      ],
      new Set(),
      NOW,
    );
    expect(candidate).toMatchObject({ symbol: "BZ=F", changePercent: -5.35, direction: "down" });
    expect(candidate?.key).toBe(marketSurgeCandidateKey("BZ=F", "down", NOW));
  });

  it("이미 울린 후보는 건너뛰고 그다음으로 넘어간다", () => {
    const shown = new Set([marketSurgeCandidateKey("BZ=F", "down", NOW)]);
    const candidate = selectMarketSurgeCandidate(
      [ticker("BZ=F", -5.35), ticker("CL=F", -3.8), ticker("DX-Y.NYB", 2.15)],
      shown,
      NOW,
    );
    expect(candidate?.symbol).toBe("CL=F");
  });

  it("기준 미만이거나 등락률이 없으면 후보가 없다", () => {
    expect(selectMarketSurgeCandidate([ticker("CL=F", 1.9), ticker("GC=F", null)], new Set(), NOW)).toBeNull();
    expect(selectMarketSurgeCandidate([], new Set(), NOW)).toBeNull();
    expect(Math.abs(MARKET_SURGE_THRESHOLD_PCT)).toBe(2);
  });

  it("다음 날에는 같은 움직임도 다시 후보가 된다", () => {
    const shown = new Set([marketSurgeCandidateKey("CL=F", "down", NOW)]);
    const tomorrow = NOW + 86_400_000;
    expect(selectMarketSurgeCandidate([ticker("CL=F", -3.8)], shown, tomorrow)?.symbol).toBe("CL=F");
  });

  it("시세 응답에 실린 스파크라인을 후보와 배너 입력까지 그대로 넘긴다", () => {
    const candidate = selectMarketSurgeCandidate(
      [{ ...ticker("CL=F", 4.2, 83.4), sparkline: [78.1, 79.4, 80.2, 83.4] }],
      new Set(),
      NOW,
    );
    expect(candidate?.sparkline).toEqual([78.1, 79.4, 80.2, 83.4]);
    const input = buildMarketSurgeInput(candidate!, null);
    expect(input.sparkline).toEqual([78.1, 79.4, 80.2, 83.4]);
  });

  it("스파크라인 점이 2개 미만이면 싣지 않는다", () => {
    const candidate = selectMarketSurgeCandidate(
      [{ ...ticker("CL=F", 4.2, 83.4), sparkline: [83.4] }],
      new Set(),
      NOW,
    );
    expect(candidate?.sparkline).toBeUndefined();
    expect(buildMarketSurgeInput(candidate!, null).sparkline).toBeUndefined();
  });
});

describe("보라색 경보 입력", () => {
  it("market_surge 종류와 실물 시세·연결 마켓을 싣는다", () => {
    const input = buildMarketSurgeInput(
      { symbol: "CL=F", price: 80.13, changePercent: -3.8, direction: "down", key: "k" },
      { question: "Will WTI hit $85 in December?", probability: 0.37, url: "https://polymarket.com/event/x" },
    );
    expect(input.kind).toBe("market_surge");
    expect(input.marketSurge).toMatchObject({
      symbol: "CL=F",
      changePercent: -3.8,
      price: 80.13,
      probability: 0.37,
      question: "Will WTI hit $85 in December?",
    });
    expect(input.market).toMatchObject({
      question: "Will WTI hit $85 in December?",
      probability: 0.37,
      change: null,
    });
  });

  it("연결 마켓을 못 받으면 시장 줄 없이 세운다 — 값을 지어내지 않는다", () => {
    const input = buildMarketSurgeInput(
      { symbol: "GC=F", price: 3665.5, changePercent: -2.04, direction: "down", key: "k" },
      null,
    );
    expect(input.market).toBeNull();
    expect(input.marketSurge?.probability).toBeNull();
    expect(input.marketSurge?.question).toBeNull();
  });
});
