import { describe, expect, it } from "vitest";
import { classifyFinanceOnlyNoise, isFinanceOnlyBannerItem, isFinanceOnlyNoise } from "./financeOnlyNoise";

/**
 * 위쪽 배너는 «지금 세계 어디가 긴장하는가»를 한 줄로 알리는 자리다.
 * 여기서 확인하는 것은 두 가지다.
 *  1. 시황 기사(지수·실적·경기지표·자산 시세)는 배너 후보에서 빠진다.
 *  2. 그 기사가 지정학과 한 군데라도 닿으면 남는다 — 놓치는 쪽이 훨씬 비싸다.
 * 예시 문장은 실제 피드에 올라왔던 모양이다(2026-12-15 `?lang=en` 표본, 2026-12-16 사용자 지시의
 * 다우·엔비디아·PPI 사례).
 */

describe("시황 기사 걸러 내기", () => {
  describe("지수·주가 등락만 말하는 기사", () => {
    const headlines = [
      "Dow Jones falls 320 points as Treasury yields climb",
      "S&P 500 closes at record high as tech leads",
      "Nasdaq slips as investors weigh the Fed's rate path",
      "Wall Street ends lower ahead of CPI report",
      "코스피, 외국인 매도에 1.2% 하락 마감",
    ];
    it.each(headlines)("%s", (title) => {
      expect(classifyFinanceOnlyNoise(title)).toBe("index-move");
    });
  });

  it("실적·주주 이야기만 하는 기사는 company-earnings", () => {
    expect(classifyFinanceOnlyNoise("Nvidia earnings beat estimates as data center revenue jumps")).toBe(
      "company-earnings",
    );
    expect(classifyFinanceOnlyNoise("Nvidia shares jump 6% on $50 billion buyback plan")).toBe("company-earnings");
    expect(classifyFinanceOnlyNoise("엔비디아 실적 발표 앞두고 목표주가 줄줄이 상향")).toBe("company-earnings");
  });

  it("경기지표·금리만 말하는 기사는 macro-data", () => {
    expect(classifyFinanceOnlyNoise("US producer prices rise 0.4% in November, above forecasts")).toBe("macro-data");
    expect(classifyFinanceOnlyNoise("연준 기준금리 동결에 국채 금리 소폭 상승")).toBe("macro-data");
  });

  it("금·비트코인 시세는 asset-quote", () => {
    expect(classifyFinanceOnlyNoise("Gold hits record high as dollar weakens")).toBe("asset-quote");
    expect(classifyFinanceOnlyNoise("Bitcoin falls 5% in crypto selloff")).toBe("asset-quote");
  });
});

describe("지정학과 닿은 기사는 남긴다", () => {
  const keep = [
    // 해협·에너지 — 유가가 올랐다는 말이 아니라 호르무즈 이야기다
    "Oil surges past $100 a barrel as stocks tumble amid US-Israeli aggression against Iran",
    "Iran threatens to close Strait of Hormuz, sending oil higher",
    // 사우디·후티 — 시장 기사가 아니라 항로 기사다
    "Saudi crown prince urges G20 to secure key shipping lanes as Houthi threats mount",
    // 관세 — 주가가 빠졌어도 사건은 통상 분쟁이다
    "S&P 500 falls as Trump threatens new tariffs on China",
    // 우크라이나 전쟁과 지수
    "Global stocks slide as Russia-Ukraine war enters third year",
    // 지정학과 무관한 기사 — 시황 꼴이 아니면 건드리지 않는다
    "Nvidia unveils new AI chip for data centers",
    "Labour strike at port delays container ships",
    "이란, 호르무즈 조건부 통항 방침 발표",
  ];
  it.each(keep)("%s", (title) => {
    expect(isFinanceOnlyNoise(title)).toBe(false);
  });

  it("전부 대문자로 와도 같은 판정이다", () => {
    expect(isFinanceOnlyNoise("DOW JONES FALLS 320 POINTS AS TREASURY YIELDS CLIMB")).toBe(true);
    expect(isFinanceOnlyNoise("IRAN THREATENS TO CLOSE STRAIT OF HORMUZ")).toBe(false);
  });

  it("빈 글은 시황 기사가 아니다", () => {
    expect(classifyFinanceOnlyNoise("")).toBeNull();
    expect(classifyFinanceOnlyNoise(null)).toBeNull();
    expect(classifyFinanceOnlyNoise("   ")).toBeNull();
  });
});

describe("배너 후보 한 건", () => {
  it("제목이 먼저 — 본문에 주가 얘기가 섞여도 지정학 기사는 남는다", () => {
    expect(
      isFinanceOnlyBannerItem({
        title: "사우디, 예멘 공습 강화",
        text: "사우디, 예멘 공습 강화 사우디아라비아가 예멘 북부를 공습했다. 이날 주가는 하락 마감했다.",
      }),
    ).toBe(false);
  });

  it("제목이 시황이면 본문이 길어도 뺀다", () => {
    expect(
      isFinanceOnlyBannerItem({
        title: "Dow falls 320 points",
        text: "Dow falls 320 points. Traders watched Iran headlines closely.",
      }),
    ).toBe(true);
  });

  it("제목이 비면 매칭 글로 내려간다", () => {
    expect(isFinanceOnlyBannerItem({ title: "", text: "Nasdaq slips as investors weigh rate path" })).toBe(true);
    expect(isFinanceOnlyBannerItem({ title: null, text: "호르무즈 해협 통항 중단" })).toBe(false);
  });
});
