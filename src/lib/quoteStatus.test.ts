import { describe, expect, it } from "vitest";
import {
  formatQuoteStamp,
  isGlobexWeekendClosure,
  normalizeMarketState,
  pickExtendedSessionQuote,
  quoteInstrumentClass,
  quoteStatusLabel,
  quoteStatusOf,
  quoteStatusTitle,
} from "@/lib/quoteStatus";

/**
 * 시세 상태 판별 — 실시간 / 프리마켓 / 애프터마켓(프리·애프터 공통) / 15분 지연 / 휴장.
 *
 * Yahoo Finance 무료 시세 메타(marketState·exchangeDataDelayedBy·regularMarketTime)만 읽어
 * 가른다. 선물·외환·크립토를 장전·장후에 휴장으로 뭉개지 않는지가 핵심이다.
 */

const CLOSED_TIME = "2026-12-18T21:00:00.000Z"; // 2026-12-19 06:00 KST

describe("거래 시간대 갈래 — 심볼", () => {
  it("크립토는 -USD, 외환은 =X, 선물은 =F, 나머지는 상장 종목이다", () => {
    expect(quoteInstrumentClass("BTC-USD")).toBe("crypto");
    expect(quoteInstrumentClass("ETH-USD")).toBe("crypto");
    expect(quoteInstrumentClass("KRW=X")).toBe("fx");
    expect(quoteInstrumentClass("EURUSD=X")).toBe("fx");
    expect(quoteInstrumentClass("CL=F")).toBe("futures");
    expect(quoteInstrumentClass("ES=F")).toBe("futures");
    expect(quoteInstrumentClass("NVDA")).toBe("listed");
    expect(quoteInstrumentClass("005930.KS")).toBe("listed");
    expect(quoteInstrumentClass("^VIX")).toBe("listed");
    expect(quoteInstrumentClass("DX-Y.NYB")).toBe("listed");
  });
});

describe("quoteStatusOf — 네 갈래와 휴장", () => {
  it("크립토는 24시간 거래라 실시간이다", () => {
    const status = quoteStatusOf({
      symbol: "BTC-USD",
      quoteSource: "yahoo",
      marketState: "REGULAR",
      exchangeDataDelayedBy: 0,
      quoteTime: CLOSED_TIME,
    });
    expect(status).toEqual({ kind: "live", delayMinutes: 0, asOf: CLOSED_TIME });
  });

  it("선물·외환은 정규장 밖(PRE·POST 표기가 와도)에도 거래 중 — 15분 지연으로 적는다", () => {
    for (const state of ["REGULAR", "PRE", "POST"]) {
      const future = quoteStatusOf({
        symbol: "CL=F",
        quoteSource: "yahoo",
        marketState: state,
        exchangeDataDelayedBy: 15,
        nowMs: WEEKDAY_NOW,
      });
      expect(future?.kind, `CL=F ${state}`).toBe("delayed");
      expect(future?.delayMinutes).toBe(15);

      // 지연 값이 응답에 없어도 Yahoo 무료 선물·외환 기본값은 15분
      const fx = quoteStatusOf({ symbol: "KRW=X", quoteSource: "yahoo", marketState: state, nowMs: WEEKDAY_NOW });
      expect(fx?.kind, `KRW=X ${state}`).toBe("delayed");
      expect(fx?.delayMinutes).toBe(15);
    }
  });

  it("선물·외환도 주말 전면 휴장(CLOSED)일 때만 휴장이다", () => {
    const future = quoteStatusOf({
      symbol: "ES=F",
      quoteSource: "yahoo",
      marketState: "CLOSED",
      exchangeDataDelayedBy: 15,
      quoteTime: CLOSED_TIME,
    });
    expect(future).toEqual({ kind: "closed", delayMinutes: 15, asOf: CLOSED_TIME });

    const fx = quoteStatusOf({ symbol: "JPY=X", quoteSource: "yahoo", marketState: "CLOSED" });
    expect(fx?.kind).toBe("closed");
  });

  it("상장 종목 PRE는 프리마켓, POST는 애프터마켓이다", () => {
    const pre = quoteStatusOf({
      symbol: "NVDA",
      quoteSource: "yahoo",
      marketState: "PRE",
      quoteTime: "2026-12-19T12:05:00.000Z",
    });
    expect(pre?.kind).toBe("pre");

    const post = quoteStatusOf({
      symbol: "NVDA",
      quoteSource: "yahoo",
      marketState: "POST",
      quoteTime: "2026-12-19T22:10:00.000Z",
    });
    expect(post?.kind).toBe("post");
  });

  it("상장 종목 정규장은 지연 값에 따라 15분 지연 또는 실시간이다", () => {
    expect(
      quoteStatusOf({ symbol: "NVDA", quoteSource: "yahoo", marketState: "REGULAR", exchangeDataDelayedBy: 15 })?.kind,
    ).toBe("delayed");
    // 지연 값이 없으면 무료 Yahoo 주식 기본 15분 지연으로 본다
    expect(
      quoteStatusOf({ symbol: "NVDA", quoteSource: "yahoo", marketState: "REGULAR" })?.kind,
    ).toBe("delayed");
    // 거래소가 지연 0을 명시하면 실시간
    expect(
      quoteStatusOf({ symbol: "NVDA", quoteSource: "yahoo", marketState: "REGULAR", exchangeDataDelayedBy: 0 })?.kind,
    ).toBe("live");
  });

  it("상장 종목 CLOSED만 휴장이다", () => {
    const status = quoteStatusOf({
      symbol: "NVDA",
      quoteSource: "yahoo",
      marketState: "CLOSED",
      exchangeDataDelayedBy: 15,
      quoteTime: CLOSED_TIME,
    });
    expect(status?.kind).toBe("closed");
    expect(status?.asOf).toBe(CLOSED_TIME);
  });

  it("메타가 없거나 모르는 값이면 상태를 지어내지 않고 null이다", () => {
    expect(quoteStatusOf({ symbol: "NVDA" })).toBeNull();
    expect(quoteStatusOf({ symbol: "NVDA", marketState: null })).toBeNull();
    expect(quoteStatusOf({ symbol: "NVDA", marketState: "SOMETHING" })).toBeNull();
    // FRED 관측치에는 장 상태 메타가 없다. Databento는 기준일이 없을 때만 null
    expect(quoteStatusOf({ symbol: "FEDFUNDS", quoteSource: "fred", marketState: "REGULAR" })).toBeNull();
    expect(quoteStatusOf({ symbol: "CL=F", quoteSource: "databento", marketState: "REGULAR" })).toBeNull();
  });

  it("marketState는 대문자로 정리하고 모르는 값은 null이다", () => {
    expect(normalizeMarketState(" pre ")).toBe("PRE");
    expect(normalizeMarketState("closed")).toBe("CLOSED");
    expect(normalizeMarketState("")).toBeNull();
    expect(normalizeMarketState(42)).toBeNull();
  });
});

describe("pickExtendedSessionQuote — 프리·애프터마켓 가격 우선", () => {
  const base = {
    prePrice: null as number | null,
    preChangePercent: null as number | null,
    preTimeMs: null as number | null,
    postPrice: null as number | null,
    postChangePercent: null as number | null,
    postTimeMs: null as number | null,
    previousClose: 100,
  };

  it("PRE일 때 preMarketPrice·preMarketChangePercent를 고른다", () => {
    const picked = pickExtendedSessionQuote("NVDA", "PRE", {
      ...base,
      prePrice: 105.5,
      preChangePercent: 5.5,
      preTimeMs: Date.parse("2026-12-19T12:05:00.000Z"),
    });
    expect(picked).toEqual({
      price: 105.5,
      changePercent: 5.5,
      timeMs: Date.parse("2026-12-19T12:05:00.000Z"),
    });
  });

  it("POST일 때 postMarketPrice·postMarketChangePercent를 고른다", () => {
    const picked = pickExtendedSessionQuote("NVDA", "POST", {
      ...base,
      prePrice: 105.5,
      postPrice: 98,
      postChangePercent: -2,
      postTimeMs: Date.parse("2026-12-19T22:10:00.000Z"),
    });
    expect(picked?.price).toBe(98);
    expect(picked?.changePercent).toBe(-2);
  });

  it("등락률이 따로 없으면 전일 종가로 계산한다", () => {
    const picked = pickExtendedSessionQuote("NVDA", "PRE", { ...base, prePrice: 110 });
    expect(picked?.price).toBe(110);
    expect(picked?.changePercent).toBeCloseTo(10, 6);
  });

  it("프리·애프터마켓 가격이 없으면 null — 정규장 마지막 가격으로 돌아간다", () => {
    expect(pickExtendedSessionQuote("NVDA", "PRE", base)).toBeNull();
    expect(pickExtendedSessionQuote("NVDA", "POST", { ...base, prePrice: 101 })).toBeNull();
  });

  it("상장 종목이 아니거나 PRE·POST가 아니면 갈아타지 않는다", () => {
    const filled = { ...base, prePrice: 101, postPrice: 99 };
    expect(pickExtendedSessionQuote("CL=F", "PRE", filled)).toBeNull();
    expect(pickExtendedSessionQuote("KRW=X", "POST", filled)).toBeNull();
    expect(pickExtendedSessionQuote("BTC-USD", "PRE", filled)).toBeNull();
    expect(pickExtendedSessionQuote("NVDA", "REGULAR", filled)).toBeNull();
    expect(pickExtendedSessionQuote("NVDA", "CLOSED", filled)).toBeNull();
  });
});

describe("배지 문구", () => {
  it("네 갈래를 한국어·영어로 가른다", () => {
    expect(quoteStatusLabel({ kind: "live", delayMinutes: 0, asOf: null }, "ko")).toBe("실시간");
    expect(quoteStatusLabel({ kind: "live", delayMinutes: 0, asOf: null }, "en")).toBe("live");
    expect(quoteStatusLabel({ kind: "delayed", delayMinutes: 15, asOf: null }, "ko")).toBe("15m 지연");
    expect(quoteStatusLabel({ kind: "delayed", delayMinutes: 15, asOf: null }, "en")).toBe("15m delayed");
    expect(quoteStatusLabel({ kind: "pre", delayMinutes: null, asOf: null }, "ko")).toBe("프리마켓");
    expect(quoteStatusLabel({ kind: "pre", delayMinutes: null, asOf: null }, "en")).toBe("pre-market");
    expect(quoteStatusLabel({ kind: "post", delayMinutes: null, asOf: null }, "ko")).toBe("애프터마켓");
    expect(quoteStatusLabel({ kind: "post", delayMinutes: null, asOf: null }, "en")).toBe("after-market");
  });

  it("휴장은 마지막 체결 기준 시각(한국 시각)을 붙인다", () => {
    expect(quoteStatusLabel({ kind: "closed", delayMinutes: 15, asOf: CLOSED_TIME }, "ko")).toBe(
      "휴장 · 12/19 06:00 KST",
    );
    expect(quoteStatusLabel({ kind: "closed", delayMinutes: 15, asOf: CLOSED_TIME }, "en")).toBe(
      "closed · 12/19 06:00 KST",
    );
    // 좁은 줄용은 KST만 줄이고 날짜·시각은 그대로 둔다
    expect(quoteStatusLabel({ kind: "closed", delayMinutes: 15, asOf: CLOSED_TIME }, "ko", { compact: true })).toBe(
      "휴장 · 12/19 06:00",
    );
    // 기준 시각을 모르면 시각을 지어내지 않는다
    expect(quoteStatusLabel({ kind: "closed", delayMinutes: null, asOf: null }, "ko")).toBe("휴장");
    expect(quoteStatusLabel({ kind: "closed", delayMinutes: null, asOf: null }, "en")).toBe("closed");
  });

  it("기준 시각은 서버·브라우저 시간대와 무관하게 한국 시각으로 적는다", () => {
    expect(formatQuoteStamp("2026-12-18T16:00:00-05:00")).toBe("12/19 06:00");
    expect(formatQuoteStamp("not-a-date")).toBeNull();
    expect(formatQuoteStamp(null)).toBeNull();
  });

  it("툴팁 설명은 상태마다 한 문장이고, 없는 상태에는 없다", () => {
    expect(quoteStatusTitle({ kind: "delayed", delayMinutes: 15, asOf: null }, "ko")).toContain("15분 지연");
    expect(quoteStatusTitle({ kind: "closed", delayMinutes: 15, asOf: CLOSED_TIME }, "ko")).toContain("12/19 06:00");
    expect(quoteStatusTitle({ kind: "pre", delayMinutes: null, asOf: null }, "en")).toMatch(/Pre-market/);
    expect(quoteStatusTitle(null, "ko")).toBeNull();
    expect(quoteStatusLabel(null, "ko")).toBeNull();
  });
});

/** 2026-12-16(수) 15:00 UTC — CME 거래 중 */
const WEEKDAY_NOW = Date.parse("2026-12-16T15:00:00Z");

describe("선물 주말 휴장·일봉 종가 (2026-12-20 점검)", () => {
  const SUNDAY_NOW = Date.parse("2026-12-20T18:31:00Z"); // 일요일 12:31 CST
  it("주말엔 Yahoo가 REGULAR라고 해도 선물은 휴장이다", () => {
    const status = quoteStatusOf({
      symbol: "HO=F",
      quoteSource: "yahoo",
      marketState: "REGULAR",
      exchangeDataDelayedBy: 10,
      quoteTime: "2026-12-18T21:59:00.000Z",
      nowMs: SUNDAY_NOW,
    });
    expect(status?.kind).toBe("closed");
    expect(quoteStatusLabel(status, "ko")).toMatch(/^휴장/);
  });

  it("일요일 17시(CST) 재개장 뒤에는 다시 지연으로 적는다", () => {
    const status = quoteStatusOf({
      symbol: "ES=F",
      quoteSource: "yahoo",
      marketState: "REGULAR",
      exchangeDataDelayedBy: 10,
      quoteTime: "2026-12-20T23:20:00.000Z",
      nowMs: Date.parse("2026-12-20T23:30:00Z"),
    });
    expect(status?.kind).toBe("delayed");
  });

  it("평일이어도 마지막 체결이 3시간 넘게 묵었으면 휴장(공휴일)이다", () => {
    const status = quoteStatusOf({
      symbol: "CL=F",
      quoteSource: "yahoo",
      marketState: "REGULAR",
      quoteTime: "2026-12-16T08:00:00.000Z",
      nowMs: WEEKDAY_NOW,
    });
    expect(status?.kind).toBe("closed");
  });

  it("Databento 값은 일봉 종가와 기준일을 단다", () => {
    const status = quoteStatusOf({ symbol: "CL=F", quoteSource: "databento", asOf: "2026-12-18" });
    expect(status).toEqual({ kind: "daily", delayMinutes: null, asOf: "2026-12-18" });
    expect(quoteStatusLabel(status, "ko")).toBe("일봉 종가 · 12/18");
    expect(quoteStatusLabel(status, "en")).toBe("daily close · 12/18");
  });

  it("CME 주말 창은 금요일 17시부터 일요일 17시(미국 중부)까지다", () => {
    expect(isGlobexWeekendClosure(Date.parse("2026-12-18T22:59:00Z"))).toBe(false); // 금 16:59 CST
    expect(isGlobexWeekendClosure(Date.parse("2026-12-18T23:01:00Z"))).toBe(true); // 금 17:01 CST
    expect(isGlobexWeekendClosure(Date.parse("2026-12-19T12:00:00Z"))).toBe(true); // 토
    expect(isGlobexWeekendClosure(Date.parse("2026-12-20T23:01:00Z"))).toBe(false); // 일 17:01 CST
  });
});
