import { describe, expect, it } from "vitest";
import {
  DEFAULT_EQUITY_MOVE_FILTER_MODE,
  EQUITY_DAY_MOVE_THRESHOLD,
  EQUITY_MONTH_TREND_THRESHOLD,
  EQUITY_QUARTER_TREND_THRESHOLD,
  EQUITY_MOVE_CLUE_DISCLAIMER_KO,
  EQUITY_MOVE_FILTER_MODES,
  classifyCoreEquityMoves,
  containsEquityMoveForbiddenWording,
  equityMoveCopyStrings,
  equityMoveFilterModeLabel,
  equityMoveReadingOf,
  evaluateEquityMove,
  filterEquityMoveRows,
  formatEquityMovePercent,
  hiddenMinorCount,
} from "@/lib/markets/equityMoveFilter";
import { CORE_SECTOR_COMPANIES } from "@/lib/companyNewsCore";
import type { StockTickerItem } from "@/lib/stockTickers";

function quote(
  symbol: string,
  changePercent: number | null,
  change1mPercent: number | null = null,
  change3mPercent: number | null = null,
  price: number | null = 100,
): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-22",
    change1mPercent,
    change3mPercent,
    sparkline: [95, 96, 97, 100],
  };
}

describe("equityMoveFilter — 임계치 경계", () => {
  it("임계치는 일간 4.0% · 1개월 15.0% · 3개월 25.0%다", () => {
    expect(EQUITY_DAY_MOVE_THRESHOLD).toBe(4.0);
    expect(EQUITY_MONTH_TREND_THRESHOLD).toBe(15.0);
    expect(EQUITY_QUARTER_TREND_THRESHOLD).toBe(25.0);
  });

  it("일간 3.9%는 미달, 4.0%와 -4.0%는 주목 변동(단기 급등락)이다", () => {
    const below = evaluateEquityMove("LMT", { dayPercent: 3.9, monthPercent: 2.0, quarterPercent: 5.0 });
    expect(below.major).toBe(false);
    expect(below.triggers).toEqual([]);

    const up = evaluateEquityMove("LMT", { dayPercent: 4.0, monthPercent: 2.0, quarterPercent: 5.0 });
    expect(up.major).toBe(true);
    expect(up.dayMove).toBe(true);
    expect(up.triggers).toEqual(["1d"]);
    expect(up.direction).toBe("up");

    const down = evaluateEquityMove("LMT", { dayPercent: -4.0, monthPercent: 2.0, quarterPercent: 5.0 });
    expect(down.major).toBe(true);
    expect(down.dayMove).toBe(true);
    expect(down.direction).toBe("down");

    expect(evaluateEquityMove("LMT", { dayPercent: -3.99, monthPercent: null, quarterPercent: null }).major).toBe(false);
  });

  it("장기 추세 — 1개월 14.9%는 미달, 15.0%는 주목 변동이고 3개월 24.9%는 미달, 25.0%는 주목 변동", () => {
    const monthBelow = evaluateEquityMove("NVDA", { dayPercent: 0.5, monthPercent: 14.9, quarterPercent: 5.0 });
    expect(monthBelow.major).toBe(false);
    expect(monthBelow.monthTrend).toBe(false);

    const monthHit = evaluateEquityMove("NVDA", { dayPercent: 0.5, monthPercent: -15.0, quarterPercent: 5.0 });
    expect(monthHit.major).toBe(true);
    expect(monthHit.monthTrend).toBe(true);
    expect(monthHit.triggers).toEqual(["1m"]);
    expect(monthHit.direction).toBe("down");

    const quarterBelow = evaluateEquityMove("ZIM", { dayPercent: 0.5, monthPercent: 5.0, quarterPercent: 24.9 });
    expect(quarterBelow.major).toBe(false);

    const quarterHit = evaluateEquityMove("ZIM", { dayPercent: 0.5, monthPercent: 5.0, quarterPercent: 25.0 });
    expect(quarterHit.major).toBe(true);
    expect(quarterHit.quarterTrend).toBe(true);
    expect(quarterHit.triggers).toEqual(["3m"]);
    expect(quarterHit.direction).toBe("up");
  });

  it("장기 이력이 없으면 0으로 채우지 않고 「장기 이력 미확인」 상태로 둔다", () => {
    // 일간만 있고 1개월·3개월 이력이 없는 종목 — 일간이 임계치 미만이면 주목 변동이 아니다
    const noLong = evaluateEquityMove("TTE", { dayPercent: 1.2, monthPercent: null, quarterPercent: null });
    expect(noLong.major).toBe(false);
    expect(noLong.longTermUnconfirmed).toBe(true);
    expect(noLong.missingHorizons).toEqual(["1m", "3m"]);

    // 일간 급등락은 있지만 장기 이력이 없는 경우 — 주목 변동이되 장기 이력 미확인을 그대로 남긴다
    const dayOnly = evaluateEquityMove("TTE", { dayPercent: -4.5, monthPercent: null, quarterPercent: null });
    expect(dayOnly.major).toBe(true);
    expect(dayOnly.longTermUnconfirmed).toBe(true);
    expect(dayOnly.triggers).toEqual(["1d"]);

    // 값이 아예 없으면(null) 어느 임계치도 넘지 않는다 — 지어낸 0%가 아니다
    const unknown = evaluateEquityMove("SHEL", { dayPercent: null, monthPercent: null, quarterPercent: null });
    expect(unknown.major).toBe(false);
    expect(unknown.direction).toBe("flat");
  });

  it("여러 임계치를 동시에 넘으면 넘은 것을 모두 적는다", () => {
    const both = evaluateEquityMove("RHM.DE", { dayPercent: 5.1, monthPercent: 18.0, quarterPercent: 40.0 });
    expect(both.triggers).toEqual(["1d", "1m", "3m"]);
    expect(both.strength).toBeCloseTo(Math.max(5.1 / 4, 18 / 15, 40 / 25), 5);
  });
});

describe("equityMoveFilter — 핵심 23개사 분류", () => {
  it("#1100 [기업] 탭 정본 목록 23개사를 그대로 쓴다", () => {
    expect(CORE_SECTOR_COMPANIES.length).toBe(23);
    const rows = classifyCoreEquityMoves([]);
    expect(rows.map((row) => row.company.ticker)).toEqual(CORE_SECTOR_COMPANIES.map((c) => c.ticker));
    expect(rows.every((row) => row.priceUnconfirmed)).toBe(true);
    expect(rows.every((row) => !row.verdict.major)).toBe(true);
  });

  it("보조 토글(주목 변동만 보기) — 임계치를 넘은 종목만, 임계치 대비 큰 순서로 남는다", () => {
    const tickers: StockTickerItem[] = [
      quote("LMT", 3.9), // 미달
      quote("RTX", -4.2), // 단기 급등락
      quote("NVDA", 1.1, 16.0, 30.0), // 1개월·3개월 추세
      quote("ZIM", 0.4, null, 26.0), // 3개월 추세
      quote("012450.KS", 7.5), // 가장 큰 단기 급등락
      quote("XOM", 1.0, 2.0, 4.0),
    ];
    const rows = classifyCoreEquityMoves(tickers);
    const major = filterEquityMoveRows(rows, "major");
    expect(major.map((row) => row.company.ticker)).toEqual(["012450.KS", "NVDA", "RTX", "ZIM"]);
    expect(hiddenMinorCount(rows)).toBe(19);

    // 전체 보기(기본) — 23개사 전부. 주목 변동 종목이 맨 위에, 그 아래에 나머지가 섹터 순서대로
    const all = filterEquityMoveRows(rows, "all");
    expect(all.length).toBe(23);
    expect(all.slice(0, 4).map((row) => row.company.ticker)).toEqual(["012450.KS", "NVDA", "RTX", "ZIM"]);
    expect(all.slice(0, 4).every((row) => row.verdict.major)).toBe(true);
    expect(all.slice(4).every((row) => !row.verdict.major)).toBe(true);
    expect(all.slice(4).map((row) => row.company.ticker)).toEqual(
      CORE_SECTOR_COMPANIES.map((c) => c.ticker).filter(
        (ticker) => !["012450.KS", "NVDA", "RTX", "ZIM"].includes(ticker),
      ),
    );
    // 시세가 없는 23개사 중 나머지도 「가격 미확인」으로 남는다 — 행을 지우지 않는다
    expect(all.filter((row) => row.priceUnconfirmed).length).toBe(17);
  });

  it("기본 모드 상수는 「전체 보기」이고 토글 순서는 전체 보기 → 주목 변동만 보기다", () => {
    expect(DEFAULT_EQUITY_MOVE_FILTER_MODE).toBe("all");
    expect(EQUITY_MOVE_FILTER_MODES).toEqual(["all", "major"]);
    expect(equityMoveFilterModeLabel("all", "ko")).toBe("전체 보기");
    expect(equityMoveFilterModeLabel("major", "ko")).toBe("주목 변동만 보기");
  });

  it("시세 한 줄에서 1일·1개월·3개월을 읽고 없는 값은 null로 둔다", () => {
    expect(equityMoveReadingOf(quote("LMT", 4.2, 15.5, null))).toEqual({
      dayPercent: 4.2,
      monthPercent: 15.5,
      quarterPercent: null,
    });
    expect(equityMoveReadingOf(null)).toEqual({ dayPercent: null, monthPercent: null, quarterPercent: null });
  });
});

describe("equityMoveFilter — 문구와 금지 표현 가드", () => {
  it("필수 문구 — 「동시간대 확인된 공시·보도 · 원인 단정 아님」·「주목 변동」·「장기 이력 미확인」·「확인된 관련 기록 없음」·「전체 보기」", () => {
    expect(EQUITY_MOVE_CLUE_DISCLAIMER_KO).toBe("동시간대 확인된 공시·보도 · 원인 단정 아님");
    const ko = equityMoveCopyStrings("ko").join("\n");
    expect(ko).toContain("동시간대 확인된 공시·보도 · 원인 단정 아님");
    expect(ko).toContain("주목 변동");
    expect(ko).toContain("단기 급등락");
    expect(ko).toContain("1개월 추세");
    expect(ko).toContain("3개월 추세");
    expect(ko).toContain("장기 이력 미확인");
    expect(ko).toContain("확인된 관련 기록 없음");
    expect(ko).toContain("주목 변동만 보기");
    expect(ko).toContain("전체 보기");
    expect(ko).toContain("기업 뉴스 · SEC 8-K 공시");
    expect(ko).toContain("DoD/DSCA 공고");
    expect(ko).toContain("동시간대 지정학 이벤트");
    expect(ko).toContain("4.0%");
    expect(ko).toContain("15.0%");
    expect(ko).toContain("25.0%");
  });

  it("이 기능이 만드는 문구에는 인과 단정·투자 권유 표현이 하나도 없다(한국어·영어 모두)", () => {
    for (const lang of ["ko", "en"] as const) {
      for (const text of equityMoveCopyStrings(lang)) {
        expect(containsEquityMoveForbiddenWording(text), `${lang}: ${text}`).toBe(false);
      }
    }
  });

  it("금지 문구 가드는 「악재 때문에 폭락」·매수/매도·목표가·적중을 잡는다", () => {
    for (const bad of [
      "악재 때문에 폭락",
      "실적 악화 때문에 급락했다",
      "지금이 매수 기회",
      "매도 타이밍",
      "목표가 600달러",
      "적중률 90%",
      "투자의견 매수",
      "buy the dip",
      "target price raised",
      "due to weak earnings",
    ]) {
      expect(containsEquityMoveForbiddenWording(bad), bad).toBe(true);
    }
    expect(containsEquityMoveForbiddenWording("동시간대 확인된 공시·보도 · 원인 단정 아님")).toBe(false);
  });

  it("숫자 표기 — 부호와 소수 한 자리, 값이 없으면 —", () => {
    expect(formatEquityMovePercent(4.25)).toBe("+4.3%");
    expect(formatEquityMovePercent(-26.34)).toBe("-26.3%");
    expect(formatEquityMovePercent(0)).toBe("0.0%");
    expect(formatEquityMovePercent(null)).toBe("—");
    expect(formatEquityMovePercent(Number.NaN)).toBe("—");
  });
});
