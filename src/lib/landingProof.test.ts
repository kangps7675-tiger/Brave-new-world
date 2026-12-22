import { describe, expect, it } from "vitest";
import { exampleLandingCase, type LandingCaseCard } from "@/lib/landingLiveCase";
import { landingProofFor, proofEligible } from "@/lib/landingProof";
import type { StockTickerItem } from "@/lib/stockTickers";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);

function ticker(
  symbol: string,
  sparkline: number[],
  sparklineAt: number[] | undefined,
  changePercent: number | null = 1.5,
  label = symbol,
): StockTickerItem {
  return {
    symbol,
    label,
    price: sparkline[sparkline.length - 1] ?? null,
    changePercent,
    changeBasis: "prev-day",
    asOf: null,
    sparkline,
    sparklineAt,
  };
}

/** 최근 5시간, 1시간 간격 */
const AXIS = [NOW - 4 * HOUR, NOW - 3 * HOUR, NOW - 2 * HOUR, NOW - HOUR, NOW];

const TICKERS: StockTickerItem[] = [
  ticker("BZ=F", [70, 71, 72, 73, 74], AXIS, 3.2, "브렌트유"),
  ticker("CL=F", [66, 67, 68, 69, 70], AXIS, 2.8, "WTI"),
  ticker("GC=F", [2400, 2410, 2430, 2445, 2450], undefined, 1.1, "금"),
];

function liveCase(over: Partial<LandingCaseCard> = {}): LandingCaseCard {
  return {
    kind: "live",
    verdict: "confirmed",
    independentCount: 3,
    sourceNames: ["Reuters", "AP", "BBC"],
    title: "Iran closes Strait of Hormuz to tanker traffic",
    line: null,
    titleUntranslated: false,
    at: NOW - 2 * HOUR,
    todayKst: true,
    lat: 26.5,
    lng: 56.3,
    caseId: "c1",
    ...over,
  };
}

describe("proofEligible", () => {
  it("실제 사건이고 판정이 확인·유력일 때만 통과한다", () => {
    expect(proofEligible(liveCase())).toBe(true);
    expect(proofEligible(liveCase({ verdict: "likely" }))).toBe(true);
    expect(proofEligible(liveCase({ verdict: "solo" }))).toBe(false);
    expect(proofEligible(liveCase({ verdict: "nodata" }))).toBe(false);
  });

  it("예시 카드와 시각 없는 사건은 통과하지 못한다", () => {
    expect(proofEligible(exampleLandingCase("ko", NOW))).toBe(false);
    expect(proofEligible(liveCase({ at: null }))).toBe(false);
    expect(proofEligible(null)).toBe(false);
  });
});

describe("landingProofFor", () => {
  it("호르무즈 사건에 브렌트·WTI 칩과 속보 시각 핀을 붙인다", () => {
    const proof = landingProofFor(liveCase(), TICKERS, NOW);
    expect(proof).not.toBeNull();
    expect(proof!.eventAt).toBe(NOW - 2 * HOUR);
    expect(proof!.chips.map((c) => c.chip.symbol)).toEqual(["BZ=F", "CL=F"]);
    expect(proof!.chips[0]!.label).toBe("브렌트유");
    // 2시간 전은 5점 축의 정중앙
    expect(proof!.chips[0]!.pin.fraction).toBeCloseTo(0.5, 5);
  });

  it("속보 시각이 차트 시간축 밖이면 칩을 만들지 않는다", () => {
    expect(landingProofFor(liveCase({ at: NOW - 9 * HOUR }), TICKERS, NOW)).toBeNull();
    expect(landingProofFor(liveCase({ at: NOW + 3 * HOUR }), TICKERS, NOW)).toBeNull();
  });

  it("시간축이 없는 종목은 핀을 못 찍으니 뺀다", () => {
    const onlyUntimed = [ticker("BZ=F", [70, 71, 72], undefined, 3.2)];
    expect(landingProofFor(liveCase(), onlyUntimed, NOW)).toBeNull();
    const mixed = [ticker("BZ=F", [70, 71, 72], undefined, 3.2), TICKERS[1]!];
    expect(landingProofFor(liveCase(), mixed, NOW)!.chips.map((c) => c.chip.symbol)).toEqual(["CL=F"]);
  });

  it("사안이 시세 사전에 안 걸리면 null이다", () => {
    expect(landingProofFor(liveCase({ title: "Cabinet reshuffle announced in Lisbon" }), TICKERS, NOW)).toBeNull();
  });

  it("등락률이 비어 있는 종목(묵은 값)은 칩이 되지 못한다", () => {
    const stale = [
      ticker("BZ=F", [70, 71, 72, 73, 74], AXIS, null),
      ticker("CL=F", [66, 67, 68, 69, 70], AXIS, null),
    ];
    expect(landingProofFor(liveCase(), stale, NOW)).toBeNull();
  });

  it("확인·유력이 아닌 사건과 예시 카드에는 붙이지 않는다", () => {
    expect(landingProofFor(liveCase({ verdict: "solo" }), TICKERS, NOW)).toBeNull();
    expect(landingProofFor(exampleLandingCase("ko", NOW), TICKERS, NOW)).toBeNull();
  });

  it("시세 목록이 비면 null이다", () => {
    expect(landingProofFor(liveCase(), [], NOW)).toBeNull();
  });
});
