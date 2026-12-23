import { describe, expect, it } from "vitest";
import {
  formatFuturesBadge,
  formatFuturesChange,
  futuresBadges,
  relatedFutures,
  type FuturesQuote,
} from "@/lib/markets/futuresLink";

/**
 * 예측 마켓에 붙는 선물 — 사안이 닿을 때만 붙고, 등락을 모르면 아무것도 그리지 않는다.
 */

function quotes(rows: Array<[string, number | null]>): Map<string, FuturesQuote> {
  return new Map(
    rows.map(([symbol, changePercent]) => [symbol, { symbol, price: 100, changePercent, asOf: "2026-12-15" }]),
  );
}

describe("relatedFutures", () => {
  it("호르무즈·이란·유가 사안에는 브렌트와 WTI를 붙인다", () => {
    expect(relatedFutures("Will the Strait of Hormuz have zero transits again?")).toContain("BZ=F");
    expect(relatedFutures("US-Iran nuclear deal?")).toContain("CL=F");
  });

  it("확전·군사 행동에는 VIX를 붙인다", () => {
    expect(relatedFutures("Will China invade Taiwan before 2027?", 1)).toEqual(["^VIX"]);
  });

  it("연준·관세·달러 사안에는 달러지수를 붙인다", () => {
    expect(relatedFutures("Fed funds rate at end of 2027", 1)).toEqual(["DX-Y.NYB"]);
  });

  it("관계없는 사안에는 아무것도 붙이지 않는다", () => {
    expect(relatedFutures("Who will be the next Pope?")).toEqual([]);
    expect(relatedFutures("Will GTA VII release before 2027?")).toEqual([]);
  });

  it("한 줄에 두 개까지만 붙인다", () => {
    expect(relatedFutures("Will Israel strike Iran and close the Strait of Hormuz?").length).toBeLessThanOrEqual(2);
    expect(relatedFutures("Will Israel strike Iran and close the Strait of Hormuz?")).toEqual(["BZ=F", "CL=F"]);
  });
});

describe("futuresBadges", () => {
  it("등락을 아는 심볼만 배지로 만든다", () => {
    const badges = futuresBadges("Strait of Hormuz transits", quotes([["BZ=F", 3.24], ["CL=F", null]]), "en");
    expect(badges).toHaveLength(1);
    expect(formatFuturesBadge(badges[0]!)).toBe("Brent +3.2%");
  });

  it("시세가 하나도 없으면 빈 배열 — 화면은 선물 줄을 그리지 않는다", () => {
    expect(futuresBadges("Strait of Hormuz transits", new Map(), "ko")).toEqual([]);
  });

  it("숫자는 소수 첫째 자리로 끊고 부호를 붙인다", () => {
    expect(formatFuturesChange(3.24)).toBe("+3.2%");
    expect(formatFuturesChange(-1.44)).toBe("-1.4%");
    expect(formatFuturesChange(0)).toBe("0.0%");
  });

  it("한국어 화면에서는 한국어 이름을 쓴다", () => {
    const badges = futuresBadges("Strait of Hormuz transits", quotes([["BZ=F", 3.24]]), "ko");
    expect(formatFuturesBadge(badges[0]!)).toBe("브렌트유 +3.2%");
  });
});
