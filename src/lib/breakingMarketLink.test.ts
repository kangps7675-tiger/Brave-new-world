import { describe, expect, it } from "vitest";
import {
  axisTimesWithQuote,
  breakingMarketThemesInText,
  breakingPinLabel,
  eventPinPoint,
  pickBreakingMarketChips,
  pinFraction,
  sparklinePoints,
} from "@/lib/breakingMarketLink";
import type { StockTickerItem } from "@/lib/stockTickers";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 1, 0, 0, 0);

function ticker(
  symbol: string,
  sparkline: number[],
  changePercent: number | null = 1.5,
  sparklineAt?: number[],
): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: sparkline.length > 0 ? sparkline[sparkline.length - 1]! : null,
    changePercent,
    changeBasis: "prev-day",
    asOf: null,
    sparkline,
    sparklineAt,
  };
}

const TICKERS: StockTickerItem[] = [
  ticker("BZ=F", [70, 71.5, 72.2, 73.9, 74.2], 3.2),
  ticker("CL=F", [66, 67.1, 68, 69.4, 70.1], 2.8),
  ticker("GC=F", [2400, 2410, 2430, 2445], 1.1),
  ticker("^VIX", [14, 15.5, 18.2, 21.4], 18.4),
  ticker("NG=F", [3.1, 3.2, 3.44], 1.1),
  ticker("ZW=F", [560, 555, 552.5], -0.8),
  ticker("HG=F", [4.8, 4.9, 4.91], null),
];

describe("속보 글 → 시세 사안", () => {
  it("원자재 사전의 네 사안에 금·VIX를 더해 잡는다", () => {
    expect(breakingMarketThemesInText("Iran closes Strait of Hormuz")).toEqual(["middle-east"]);
    expect(breakingMarketThemesInText("Russia grain corridor in the Black Sea")).toEqual([
      "russia-ukraine",
    ]);
    expect(breakingMarketThemesInText("China rare earth export curbs")).toEqual(["china-trade"]);
    expect(breakingMarketThemesInText("European LNG terminal outage")).toEqual(["europe-energy"]);
    expect(breakingMarketThemesInText("Gold jumps on safe haven demand")).toEqual(["gold"]);
    expect(breakingMarketThemesInText("VIX spikes as stocks slide")).toEqual(["vix"]);
  });

  it("한 글자 「금」은 「금리」·「금융」에 걸리지 않는다", () => {
    expect(breakingMarketThemesInText("연준 금리 인상 가능성")).toEqual([]);
    expect(breakingMarketThemesInText("금융 시장 규제")).toEqual([]);
    expect(breakingMarketThemesInText("금값이 뛰었다")).toEqual(["gold"]);
  });

  it("관계없는 글에는 아무 사안도 붙지 않는다", () => {
    expect(breakingMarketThemesInText("Will the meeting in Oman continue?")).toEqual([]);
    expect(breakingMarketThemesInText("")).toEqual([]);
  });
});

describe("배너 자산 칩 고르기", () => {
  it("중동 속보에는 브렌트유와 WTI를 싣는다", () => {
    const chips = pickBreakingMarketChips("이란, 호르무즈 해협 봉쇄", TICKERS);
    expect(chips.map((chip) => chip.symbol)).toEqual(["BZ=F", "CL=F"]);
    expect(chips[0]!.changePercent).toBe(3.2);
    expect(chips[0]!.tone).toBe("up");
    expect(chips[0]!.sparkline).toEqual([70, 71.5, 72.2, 73.9, 74.2]);
  });

  it("사안이 둘이면 서로 다른 자산을 하나씩 고른다", () => {
    const chips = pickBreakingMarketChips("Iran strike sends gold higher", TICKERS);
    expect(chips.map((chip) => chip.symbol)).toEqual(["BZ=F", "GC=F"]);
  });

  it("등락률이 없거나 스파크라인이 빈 종목은 건너뛴다", () => {
    const chips = pickBreakingMarketChips("China tariffs on copper", TICKERS);
    expect(chips).toEqual([]);
    const broken = TICKERS.map((item) =>
      item.symbol === "BZ=F" ? { ...item, sparkline: [70] } : item,
    );
    // 브렌트유 스파크라인이 한 점뿐이면 WTI만 남는다
    expect(pickBreakingMarketChips("Iran closes Hormuz", broken).map((c) => c.symbol)).toEqual([
      "CL=F",
    ]);
  });

  it("시세 응답이 없거나 매칭이 없으면 빈 배열이다", () => {
    expect(pickBreakingMarketChips("Iran closes Hormuz", [])).toEqual([]);
    expect(pickBreakingMarketChips("Fed raises rates", TICKERS)).toEqual([]);
    expect(pickBreakingMarketChips("", TICKERS)).toEqual([]);
  });

  it("스파크라인 시각은 길이가 맞을 때만 칩에 싣는다", () => {
    const times = [T0, T0 + DAY, T0 + 2 * DAY, T0 + 3 * DAY, T0 + 4 * DAY];
    const withTimes = TICKERS.map((item) => (item.symbol === "BZ=F" ? { ...item, sparklineAt: times } : item));
    const chips = pickBreakingMarketChips("Iran closes Hormuz", withTimes);
    expect(chips[0]!.sparklineAt).toEqual(times);
    expect(chips[1]!.sparklineAt).toEqual([]);
  });
});

describe("스파크라인 좌표", () => {
  it("가로는 점 간격, 세로는 최소·최대에 맞춘다", () => {
    const pts = sparklinePoints([10, 20, 15], 100, 20, 2);
    expect(pts).toEqual([
      { x: 0, y: 18 },
      { x: 50, y: 2 },
      { x: 100, y: 10 },
    ]);
  });

  it("점이 2개 미만이거나 숫자가 깨졌으면 null", () => {
    expect(sparklinePoints([1], 100, 20)).toBeNull();
    expect(sparklinePoints([1, Number.NaN], 100, 20)).toBeNull();
    expect(sparklinePoints([1, 2], 0, 20)).toBeNull();
  });
});

describe("속보 시점 핀 위치", () => {
  const times = [T0, T0 + DAY, T0 + 2 * DAY, T0 + 3 * DAY];

  it("점 위의 시각은 그 점의 비율로, 사이 시각은 선형 보간한다", () => {
    expect(pinFraction(times, T0)).toBe(0);
    expect(pinFraction(times, T0 + 3 * DAY)).toBe(1);
    expect(pinFraction(times, T0 + 1.5 * DAY)).toBeCloseTo(0.5, 6);
    expect(pinFraction(times, T0 + DAY / 4)).toBeCloseTo(1 / 12, 6);
  });

  it("범위 밖 시각은 null — 억지로 찍지 않는다", () => {
    expect(pinFraction(times, T0 - 1)).toBeNull();
    expect(pinFraction(times, T0 + 3 * DAY + 1)).toBeNull();
  });

  it("시간축이 없거나 점이 하나뿐이거나 순서가 깨지면 null", () => {
    expect(pinFraction(undefined, T0)).toBeNull();
    expect(pinFraction([], T0)).toBeNull();
    expect(pinFraction([T0], T0)).toBeNull();
    expect(pinFraction([T0 + DAY, T0, T0 + 2 * DAY], T0 + DAY)).toBeNull();
  });

  it("핀 세로 위치는 그 시점의 꺾은선 위다", () => {
    const values = [10, 20, 15, 25];
    const pin = eventPinPoint(values, times, T0 + 1.5 * DAY, 100, 20, 2);
    expect(pin).not.toBeNull();
    expect(pin!.x).toBeCloseTo(50, 6);
    expect(pin!.fraction).toBeCloseTo(0.5, 6);
    // 점1(20 → y=7.33)과 점2(15 → y=12.67)의 중간이 10
    expect(pin!.y).toBeCloseTo(10, 6);
  });

  it("시각 배열 길이가 값과 다르거나 범위 밖이면 null", () => {
    expect(eventPinPoint([10, 20, 15], [T0, T0 + DAY], T0 + DAY / 2, 100, 20)).toBeNull();
    expect(eventPinPoint([10, 20, 15, 25], times, T0 + 10 * DAY, 100, 20)).toBeNull();
  });

  it("단일 시점 정보만 있으면 null", () => {
    expect(eventPinPoint([10], [T0], T0, 100, 20)).toBeNull();
  });

  it("최신 시세 시각이 마지막 봉보다 늦으면 축 끝을 그 시각으로 맞춘다", () => {
    const quoteAt = T0 + 3 * DAY + 4 * 60 * 60 * 1000;
    const axis = axisTimesWithQuote(times, quoteAt);
    expect(axis[axis.length - 1]).toBe(quoteAt);
    // 응답 시각이 마지막 봉보다 이르거나 없으면 축을 그대로 둔다
    expect(axisTimesWithQuote(times, T0 + DAY)).toEqual(times);
    expect(axisTimesWithQuote(times, null)).toEqual(times);
    expect(axisTimesWithQuote(undefined, quoteAt)).toEqual([]);
    // 주말·휴장: 마지막 봉이 금요일이고 응답 시각이 이틀 뒤면 금요일 종가를 일요일 점으로 옮기지 않는다
    const lastBar = T0 + 3 * DAY;
    const sundayQuote = lastBar + 2 * DAY;
    expect(axisTimesWithQuote(times, sundayQuote)).toEqual(times);
    // 방금 들어온 속보가 축 끝에 선다
    expect(pinFraction(axis, quoteAt)).toBe(1);
    expect(pinFraction(times, quoteAt)).toBeNull();
  });
});

describe("핀 라벨", () => {
  it("한국어·영어 라벨에 HH:MM을 붙인다", () => {
    const at = new Date(2026, 11, 16, 18, 5, 0).getTime();
    expect(breakingPinLabel(at, "ko")).toBe("속보 발생 · 18:05");
    expect(breakingPinLabel(at, "en")).toBe("Breaking · 18:05");
  });
});
