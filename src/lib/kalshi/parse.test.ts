import { describe, expect, it } from "vitest";
import {
  buildKalshiList,
  daysUntilClose,
  kalshiEventUrl,
  parseCents,
  parseDecimal,
  pickLiveMarket,
  resolveKalshiPrice,
  toKalshiMarket,
  type KalshiV2Event,
  type KalshiV2Market,
} from "@/lib/kalshi/parse";

/**
 * v2 응답 읽기 — 호가 중간값을 먼저 보고, 못 읽으면 마지막 체결가, 둘 다 없으면 null.
 * 0%로 채우지 않는 것이 이 파일의 핵심이다.
 */

const NOW = Date.parse("2026-12-16T03:00:00Z");

function market(over: Partial<KalshiV2Market> = {}): KalshiV2Market {
  return {
    ticker: "KXTEST-27JAN01",
    event_ticker: "KXTEST-27",
    title: "Will the truce hold before Jan 1, 2027?",
    yes_sub_title: "Before Jan 1, 2027",
    status: "active",
    close_time: "2027-01-01T15:00:00Z",
    yes_bid_dollars: "0.3400",
    yes_ask_dollars: "0.3600",
    last_price_dollars: "0.3500",
    volume_24h_fp: "1200.00",
    volume_fp: "9000.00",
    open_interest_fp: "4200.00",
    ...over,
  };
}

function event(over: Partial<KalshiV2Event> = {}): KalshiV2Event {
  return {
    event_ticker: "KXTEST-27",
    series_ticker: "KXTEST",
    title: "Will the truce hold?",
    sub_title: "Before Jan 1, 2027",
    category: "Politics",
    markets: [market()],
    ...over,
  };
}

describe("parseCents / parseDecimal", () => {
  it("문자열 달러를 숫자로 바꾸고, 범위를 벗어나면 null", () => {
    expect(parseCents("0.3400")).toBe(0.34);
    expect(parseCents("1.2000")).toBeNull();
    expect(parseCents("")).toBeNull();
    expect(parseCents(null)).toBeNull();
    expect(parseDecimal("1200.50")).toBe(1200.5);
    expect(parseDecimal("nope")).toBeNull();
  });
});

describe("resolveKalshiPrice", () => {
  it("호가가 둘 다 있으면 중간값을 쓴다", () => {
    expect(resolveKalshiPrice(market())).toEqual({ probability: 0.35, basis: "mid" });
  });

  it("호가가 비어 있으면 마지막 체결가로 내려간다", () => {
    expect(resolveKalshiPrice(market({ yes_bid_dollars: "0.0000", yes_ask_dollars: "1.0000", last_price_dollars: "0.0100" }))).toEqual({
      probability: 0.01,
      basis: "last",
    });
  });

  it("읽을 값이 하나도 없으면 null — 0으로 채우지 않는다", () => {
    expect(resolveKalshiPrice(market({ yes_bid_dollars: null, yes_ask_dollars: null, last_price_dollars: "0.0000" }))).toEqual({
      probability: null,
      basis: null,
    });
  });
});

describe("pickLiveMarket", () => {
  it("끝난 마켓과 0·100%에 붙은 마켓은 뺀다", () => {
    const picked = pickLiveMarket(
      event({
        markets: [
          market({ ticker: "A", status: "finalized", volume_24h_fp: "99999" }),
          market({ ticker: "B", yes_bid_dollars: "0.01", yes_ask_dollars: "0.02", volume_24h_fp: "9999" }),
          market({ ticker: "C", volume_24h_fp: "10" }),
        ],
      }),
    );
    expect(picked?.market.ticker).toBe("C");
  });

  it("24시간 거래대금이 가장 큰 마켓을 고른다", () => {
    const picked = pickLiveMarket(
      event({
        markets: [
          market({ ticker: "small", volume_24h_fp: "10" }),
          market({ ticker: "big", volume_24h_fp: "50000", yes_bid_dollars: "0.10", yes_ask_dollars: "0.12" }),
        ],
      }),
    );
    expect(picked?.market.ticker).toBe("big");
    expect(picked?.probability).toBe(0.11);
  });

  it("MVE(여러 사건 묶음) 마켓은 대표로 세우지 않는다", () => {
    const picked = pickLiveMarket(
      event({
        markets: [market({ ticker: "MVE", mve_collection_ticker: "KXMVECROSSCATEGORY" }), market({ ticker: "plain", volume_24h_fp: "10" })],
      }),
    );
    expect(picked?.market.ticker).toBe("plain");
  });
});

describe("toKalshiMarket", () => {
  it("마감까지 남은 날과 사건 주소를 함께 만든다", () => {
    const picked = pickLiveMarket(event())!;
    const row = toKalshiMarket(event(), picked, NOW)!;
    expect(row.ticker).toBe("KXTEST-27JAN01");
    expect(row.seriesTicker).toBe("KXTEST");
    expect(row.probability).toBe(0.35);
    expect(row.priceBasis).toBe("mid");
    expect(row.volume24h).toBe(1200);
    expect(row.openInterest).toBe(4200);
    expect(row.daysToClose).toBe(17);
    expect(row.url).toBe("https://kalshi.com/markets/kxtest");
  });

  it("시리즈 코드가 없으면 사건 코드로 주소를 만든다", () => {
    expect(kalshiEventUrl(null, "KXTEST-27")).toBe("https://kalshi.com/markets/kxtest-27");
  });

  it("마감이 지났으면 0일로 두고 날짜가 없으면 null", () => {
    expect(daysUntilClose("2026-12-01T00:00:00Z", NOW)).toBe(0);
    expect(daysUntilClose(null, NOW)).toBeNull();
  });
});

describe("buildKalshiList", () => {
  const events = [
    event({ event_ticker: "E1", series_ticker: "S1", title: "Will Iran close the strait?", markets: [market({ ticker: "E1-A", volume_24h_fp: "10" })] }),
    event({ event_ticker: "E2", series_ticker: "S2", title: "CPI in December", category: "Economics", markets: [market({ ticker: "E2-A", volume_24h_fp: "9000", title: "Will CPI rise more than 0.2%?" })] }),
    event({ event_ticker: "E3", series_ticker: "S3", title: "Finished event", markets: [market({ ticker: "E3-A", status: "finalized" })] }),
  ];

  it("사건마다 한 줄씩, 거래대금이 큰 순서로 세운다", () => {
    const list = buildKalshiList({ events, now: NOW, limit: 10, topic: "all" });
    expect(list.map((row) => row.ticker)).toEqual(["E2-A", "E1-A"]);
  });

  it("갈래로 거를 수 있다", () => {
    const list = buildKalshiList({ events, now: NOW, limit: 10, topic: "maritime" });
    expect(list.map((row) => row.ticker)).toEqual(["E1-A"]);
  });

  it("대표 마켓이 없는 사건은 빼고, limit을 넘지 않는다", () => {
    const list = buildKalshiList({ events, now: NOW, limit: 1, topic: "all" });
    expect(list).toHaveLength(1);
    expect(list[0]!.eventTicker).toBe("E2");
  });
});
