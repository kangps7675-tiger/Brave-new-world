import { describe, expect, it } from "vitest";
import {
  cumulativeExpectedBps,
  decisionDateFromEndDate,
  rateOutcomeBps,
  rateOutcomeBpsFromQuestion,
  rateOutcomeLabel,
  rateWindowLabel,
  summarizeDistribution,
  toRatePathWindows,
  toRatePathWindow,
  type RateGammaEvent,
} from "@/lib/macro/ratePath";

/**
 * 폴리마켓 연준 회의 시장 → 금리 경로.
 *
 * 2026-12-16 gamma `fed`·`fomc` 태그에서 실제로 받은 모양을 그대로 쓴다.
 * January 사건 마감은 2027-01-28T04:59Z(동부 1/27 23:59), 결과 다섯 개의 Yes 가격은
 * 0.0075 / 0.0045 / 0.205 / 0.775 / 0.0155였다.
 */

const NOW = Date.parse("2026-12-16T04:30:00Z");

function market(groupItemTitle: string, question: string, price: number) {
  return {
    id: groupItemTitle,
    groupItemTitle,
    question,
    outcomes: JSON.stringify(["Yes", "No"]),
    outcomePrices: JSON.stringify([String(price), String(1 - price)]),
    endDate: "2027-01-28T04:59:00Z",
    closed: false,
    active: true,
  };
}

const januaryEvent: RateGammaEvent = {
  id: "770451",
  title: "Fed Decision in January?",
  slug: "fed-decision-in-january-2027",
  endDate: "2027-01-28T04:59:00Z",
  volume24hr: 1_762_657.98,
  closed: false,
  active: true,
  markets: [
    market("50+ bps decrease", "Will the Fed decrease interest rates by 50+ bps after the January 2027 meeting?", 0.0075),
    market("25 bps decrease", "Will the Fed decrease interest rates by 25 bps after the January 2027 meeting?", 0.0045),
    market("No change", "Will there be no change in Fed interest rates after the January 2027 meeting?", 0.205),
    market("25 bps increase", "Will the Fed increase interest rates by 25 bps after the January 2027 meeting?", 0.775),
    market("50+ bps increase", "Will the Fed increase interest rates by 50+ bps after the January 2027 meeting?", 0.0155),
  ],
};

describe("결과 이름에서 bp 읽기", () => {
  it("인상·인하·동결을 bp로 바꾼다", () => {
    expect(rateOutcomeBps("25 bps increase")).toBe(25);
    expect(rateOutcomeBps("50+ bps increase")).toBe(50);
    expect(rateOutcomeBps("25 bps decrease")).toBe(-25);
    expect(rateOutcomeBps("50+ bps decrease")).toBe(-50);
    expect(rateOutcomeBps("No change")).toBe(0);
    expect(rateOutcomeBps("  no   change ")).toBe(0);
  });

  it("금리 결과가 아닌 이름은 받지 않는다", () => {
    expect(rateOutcomeBps("0")).toBeNull();
    expect(rateOutcomeBps("Hike-Pause-Hike")).toBeNull();
    expect(rateOutcomeBps("≤2.5%")).toBeNull();
    expect(rateOutcomeBps("")).toBeNull();
    expect(rateOutcomeBps(null)).toBeNull();
  });

  it("결과 이름이 비면 질문에서 읽는다", () => {
    expect(
      rateOutcomeBpsFromQuestion("Will the Fed increase interest rates by 25 bps after the March 2027 meeting?"),
    ).toBe(25);
    expect(
      rateOutcomeBpsFromQuestion("Will the Fed decrease interest rates by 50+ bps after the January 2027 meeting?"),
    ).toBe(-50);
    expect(
      rateOutcomeBpsFromQuestion("Will there be no change in Fed interest rates after the January 2027 meeting?"),
    ).toBe(0);
    expect(rateOutcomeBpsFromQuestion("Will the Fed hike-hike-pause in the next three decisions?")).toBeNull();
  });
});

describe("마감 시각 → 결정일", () => {
  it("동부 날짜로 옮긴다", () => {
    // 1월 회의는 결정일 1/27이고 마감은 1/28 04:59Z
    expect(decisionDateFromEndDate("2027-01-28T04:59:00Z")).toBe("2027-01-27");
    // 같은 날 23:59Z로 찍히는 회의는 그대로
    expect(decisionDateFromEndDate("2027-04-28T23:59:00Z")).toBe("2027-04-28");
    expect(decisionDateFromEndDate("2027-03-18T03:59:00Z")).toBe("2027-03-17");
  });

  it("값이 없거나 깨졌으면 null", () => {
    expect(decisionDateFromEndDate(null)).toBeNull();
    expect(decisionDateFromEndDate("not-a-date")).toBeNull();
  });
});

describe("회의 하나의 확률 분포", () => {
  it("다섯 결과를 bp 순으로 세우고 기대 변화·중앙값을 낸다", () => {
    const window = toRatePathWindow(januaryEvent, NOW)!;
    expect(window).not.toBeNull();
    expect(window.decisionDate).toBe("2027-01-27");
    expect(window.outcomes.map((outcome) => outcome.bps)).toEqual([-50, -25, 0, 25, 50]);
    // 정규화 전 합은 1.0075 — 원본 가격을 그대로 싣는다
    expect(window.rawProbabilitySum).toBeCloseTo(1.0075, 4);
    const normalized = window.outcomes.reduce((acc, outcome) => acc + outcome.probability, 0);
    expect(normalized).toBeCloseTo(1, 3);
    expect(window.expectedBps).toBeCloseTo(19.5, 1);
    expect(window.medianBps).toBe(25);
    expect(window.volume24h).toBeCloseTo(1_762_657.98, 2);
  });

  it("동결 쪽으로 쏠리면 기대 변화가 0에 가까워진다", () => {
    const hold: RateGammaEvent = {
      ...januaryEvent,
      id: "hold-event",
      markets: [
        market("25 bps decrease", "25 bps decrease?", 0.02),
        market("No change", "No change?", 0.96),
        market("25 bps increase", "25 bps increase?", 0.02),
      ],
    };
    const window = toRatePathWindow(hold, NOW)!;
    expect(window.expectedBps).toBeCloseTo(0, 6);
    expect(window.medianBps).toBe(0);
  });

  it("회의 시장이 아닌 사건은 버린다", () => {
    const parlay: RateGammaEvent = { ...januaryEvent, id: "1108531", title: "Fed decisions (Oct-Jan)" };
    expect(toRatePathWindow(parlay, NOW)).toBeNull();

    const yearly: RateGammaEvent = { ...januaryEvent, id: "51456", title: "How many Fed rate cuts in 2026?" };
    expect(toRatePathWindow(yearly, NOW)).toBeNull();
  });

  it("결과가 둘 미만이면 확률 분포로 쓰지 않는다", () => {
    const single: RateGammaEvent = {
      ...januaryEvent,
      id: "single",
      markets: [market("25 bps increase", "25 bps increase?", 0.775)],
    };
    expect(toRatePathWindow(single, NOW)).toBeNull();
  });

  it("지난 회의는 경로에 넣지 않는다", () => {
    const past: RateGammaEvent = {
      ...januaryEvent,
      id: "past",
      endDate: "2026-12-09T23:59:00Z",
      markets: januaryEvent.markets!.map((m) => ({ ...m, endDate: "2026-12-09T23:59:00Z" })),
    };
    expect(toRatePathWindow(past, NOW)).toBeNull();
  });

  it("닫힌 마켓과 가격이 없는 마켓은 확률에서 뺀다", () => {
    const partial: RateGammaEvent = {
      ...januaryEvent,
      id: "partial",
      markets: [
        market("25 bps decrease", "25 bps decrease?", 0.1),
        market("No change", "No change?", 0.4),
        { ...market("25 bps increase", "25 bps increase?", 0.5), closed: true },
      ],
    };
    const window = toRatePathWindow(partial, NOW)!;
    expect(window.outcomes.map((outcome) => outcome.bps)).toEqual([-25, 0]);
  });
});

describe("다가오는 회의 목록", () => {
  const march: RateGammaEvent = {
    id: "1267895",
    title: "Fed Decision in March?",
    slug: "fed-decision-in-march-2027",
    endDate: "2027-03-18T03:59:00Z",
    volume24hr: 16_284.82,
    markets: [
      market("25 bps decrease", "March 25 bps decrease?", 0.039),
      market("No change", "March no change?", 0.375),
      market("25 bps increase", "March 25 bps increase?", 0.565),
    ],
  };

  it("결정일 가까운 순으로 세운다", () => {
    const windows = toRatePathWindows([march, januaryEvent], { now: NOW });
    expect(windows.map((window) => window.decisionDate)).toEqual(["2027-01-27", "2027-03-17"]);
  });

  it("같은 결정일에 사건이 둘이면 거래대금이 큰 쪽을 남긴다", () => {
    const duplicate: RateGammaEvent = { ...januaryEvent, id: "dup", volume24hr: 9_999_999 };
    const windows = toRatePathWindows([duplicate, januaryEvent], { now: NOW });
    expect(windows).toHaveLength(1);
    expect(windows[0]!.volume24h).toBe(9_999_999);
  });

  it("개수 상한을 지킨다", () => {
    const windows = toRatePathWindows([march, januaryEvent], { now: NOW, limit: 1 });
    expect(windows).toHaveLength(1);
  });
});

describe("확률 분포 요약", () => {
  it("가중 평균과 누적 50% 지점을 낸다", () => {
    const summary = summarizeDistribution([
      { bps: 0, probability: 0.4 },
      { bps: 25, probability: 0.6 },
    ]);
    expect(summary.expectedBps).toBeCloseTo(15, 6);
    expect(summary.medianBps).toBe(25);
    expect(summary.sum).toBeCloseTo(1, 6);
  });

  it("확률이 전부 0이면 0으로 둔다", () => {
    expect(summarizeDistribution([{ bps: 25, probability: 0 }])).toEqual({
      expectedBps: 0,
      medianBps: 0,
      sum: 0,
    });
  });
});

describe("누적 기대 변화와 화면 문구", () => {
  it("회의 순서대로 기대 변화를 더한다", () => {
    const windows = toRatePathWindows([januaryEvent], { now: NOW });
    const cumulative = cumulativeExpectedBps(windows);
    expect(cumulative).toEqual([19.5]);
  });

  it("누적은 소수 한 자리로 반올림한다", () => {
    const fake = [{ expectedBps: 0.1 }, { expectedBps: 0.2 }];
    expect(cumulativeExpectedBps(fake)).toEqual([0.1, 0.3]);
  });

  it("회의 이름은 한국어·영어로 짧게 줄인다", () => {
    expect(rateWindowLabel("2027-01-27", "ko")).toBe("2027년 1월");
    expect(rateWindowLabel("2027-01-27", "ko", "short")).toBe("1월");
    expect(rateWindowLabel("2027-01-27", "en")).toBe("Jan 2027");
    expect(rateWindowLabel("2027-01-27", "en", "short")).toBe("Jan");
    expect(rateWindowLabel(null, "ko")).toBe("날짜 없음");
  });

  it("결과 이름은 뜻이 드러나게 바꾼다", () => {
    expect(rateOutcomeLabel(25, "ko")).toBe("25bp 인상");
    expect(rateOutcomeLabel(-50, "ko")).toBe("50bp 인하");
    expect(rateOutcomeLabel(0, "ko")).toBe("동결");
    expect(rateOutcomeLabel(25, "en", "25 bps increase")).toBe("25 bps increase");
  });
});
