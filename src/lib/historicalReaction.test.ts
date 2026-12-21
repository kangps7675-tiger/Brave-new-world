import { describe, expect, it } from "vitest";
import {
  REACTION_ASSET_CLASSES,
  REACTION_MIN_SAMPLE,
  buildHistoricalReactionTable,
  classifyReactionAsset,
  historicalReactionClassLine,
  historicalReactionEmptyNote,
  historicalReactionNote,
  historicalReactionTitle,
  reactionAssetClassForSymbol,
  reactionAssetClassLabel,
  reactionWindowLine,
} from "./historicalReaction";
import { containsFlowAdviceWording } from "./flowFacts";
import {
  WAR_HISTORY_ANALOGS,
  WAR_HISTORY_MARKET_DATA_FROM,
  type WarHistoryAnalog,
} from "./warHistoryAnalogs";

function caseOf(table: ReturnType<typeof buildHistoricalReactionTable>, id: string, caseId: string) {
  return table.groups.find((g) => g.id === id)!.cases.find((c) => c.id === caseId)!;
}

describe("실측 반응표 — 자산군 분류", () => {
  it("1970년 이후 11개 시세 비교 행을 원유 8·통화 1·주가지수 1·해상 운임 1로 나눈다", () => {
    const table = buildHistoricalReactionTable();
    expect(table.totalCases).toBe(11);
    expect(table.minSample).toBe(REACTION_MIN_SAMPLE);
    expect(table.fromYear).toBe(1973);
    expect(table.toYear).toBe(2023);
    const byId = Object.fromEntries(table.groups.map((g) => [g.id, g]));
    expect(byId.oil!.caseCount).toBe(8);
    expect(byId.currency!.caseCount).toBe(1);
    expect(byId.equity!.caseCount).toBe(1);
    expect(byId.freight!.caseCount).toBe(1);
    expect(table.groups.map((g) => g.id)).toEqual(["oil", "currency", "equity", "freight"]);
  });

  it("비교 자산 이름으로 자산군을 분류한다", () => {
    expect(classifyReactionAsset({ ko: "브렌트유 현물 (EIA)", en: "Brent spot (EIA)" })).toBe("oil");
    expect(classifyReactionAsset({ ko: "원유 게시가격", en: "Posted crude price" })).toBe("oil");
    expect(classifyReactionAsset({ ko: "파운드화 (USD/GBP)", en: "Pound sterling (USD per GBP)" })).toBe("currency");
    expect(classifyReactionAsset({ ko: "대만 가권지수 (TAIEX)", en: "TAIEX index" })).toBe("equity");
    expect(classifyReactionAsset({ ko: "수에즈 통항·해상 운임", en: "Suez transits and freight rates" })).toBe("freight");
    expect(classifyReactionAsset({ ko: "금 선물", en: "Gold futures" })).toBeNull();
  });

  it("자산 심볼로 강조할 자산군을 고른다", () => {
    expect(reactionAssetClassForSymbol("CL=F")).toBe("oil");
    expect(reactionAssetClassForSymbol("BZ=F")).toBe("oil");
    expect(reactionAssetClassForSymbol("ES=F")).toBe("equity");
    expect(reactionAssetClassForSymbol("^GSPC")).toBe("equity");
    expect(reactionAssetClassForSymbol("JPY=X")).toBe("currency");
    expect(reactionAssetClassForSymbol("BDI")).toBe("freight");
    expect(reactionAssetClassForSymbol("LMT")).toBeNull();
    expect(reactionAssetClassForSymbol("")).toBeNull();
  });
});

describe("원유 실측 반응 — D+7·D+30 중앙값·범위·상승·하락 횟수", () => {
  it("원유 8건(1973–2022)의 D+7 통계와 D+30 통계를 정확히 낸다", () => {
    const table = buildHistoricalReactionTable();
    const oil = table.groups.find((g) => g.id === "oil")!;
    expect(oil.caseCount).toBe(8);
    expect(oil.fromYear).toBe(1973);
    expect(oil.toYear).toBe(2022);
    expect(oil.escalatedCount).toBe(6);
    expect(oil.deescalatedCount).toBe(2);

    // D+7: 1973 게시가격은 일별 시세가 없어 제외 → 표본 7건
    // 값: -31.0, 12.3, -3.7, -2.7, 16.2, 5.6, -3.3 → 정렬: -31.0, -3.7, -3.3, -2.7, 5.6, 12.3, 16.2
    expect(oil.d7).toEqual({
      window: "d7",
      sampleCount: 7,
      excludedCount: 1,
      enough: true,
      up: 3,
      down: 4,
      flat: 0,
      medianPct: -2.7,
      minPct: -31.0,
      maxPct: 16.2,
      meanPct: -0.9,
    });

    // D+30: 8건. 정렬: -39.4, -21.3, -10.6, -7.1, -3.2, 20.2, 23.5, 301.7
    // 짝수 표본 중앙값 = (-7.1 + -3.2) / 2 = -5.15 → -5.2
    expect(oil.d30).toEqual({
      window: "d30",
      sampleCount: 8,
      excludedCount: 0,
      enough: true,
      up: 3,
      down: 5,
      flat: 0,
      medianPct: -5.2,
      minPct: -39.4,
      maxPct: 301.7,
      meanPct: 33.0,
    });
  });

  it("사례별 D+7 실측값과 기준으로 계산이 맞는다", () => {
    const table = buildHistoricalReactionTable();
    const gulf = caseOf(table, "oil", "gulf-war-1991");
    expect(gulf.d7Pct).toBe(-31.0);
    expect(gulf.d7Basis?.ko).toBe("1월 16일 $30.28 → 1월 24일 $20.90");
    expect(gulf.d30Pct).toBe(-39.4);

    const kosovo = caseOf(table, "oil", "kosovo-1999");
    expect(kosovo.d7Pct).toBe(12.3);
    expect(kosovo.d30Pct).toBe(20.2);

    const georgia = caseOf(table, "oil", "georgia-2008");
    expect(georgia.d7Pct).toBe(-3.7);
    expect(georgia.d30Pct).toBe(-10.6);

    const crimea = caseOf(table, "oil", "crimea-2014");
    expect(crimea.d7Pct).toBe(-2.7);

    const ukraine = caseOf(table, "oil", "ukraine-2022");
    expect(ukraine.d7Pct).toBe(16.2);

    const abqaiq = caseOf(table, "oil", "abqaiq-2019");
    expect(abqaiq.d7Pct).toBe(5.6);
    expect(abqaiq.outcome).toBe("deescalated");

    const soleimani = caseOf(table, "oil", "soleimani-2020");
    expect(soleimani.d7Pct).toBe(-3.3);
    expect(soleimani.outcome).toBe("deescalated");

    // 일별 시세가 없는 1973 게시가격은 D+7을 지어내지 않는다
    const yomKippur = caseOf(table, "oil", "yom-kippur-1973");
    expect(yomKippur.d7Pct).toBeNull();
    expect(yomKippur.d7Basis).toBeNull();
    expect(yomKippur.d30Pct).toBe(301.7);
  });

  it("표본이 2건 미만인 자산군은 중앙값·범위를 내지 않는다", () => {
    const table = buildHistoricalReactionTable();
    const currency = table.groups.find((g) => g.id === "currency")!;
    expect(currency.caseCount).toBe(1);
    expect(currency.d7).toMatchObject({ sampleCount: 1, excludedCount: 0, enough: false, medianPct: null, minPct: null, maxPct: null, meanPct: null, up: 0, down: 1 });
    expect(currency.d30).toMatchObject({ sampleCount: 1, excludedCount: 0, enough: false, medianPct: null, up: 1 });
    expect(caseOf(table, "currency", "falklands-1982").d7Pct).toBe(-1.9);

    const equity = table.groups.find((g) => g.id === "equity")!;
    expect(equity.d7).toMatchObject({ sampleCount: 1, enough: false, medianPct: null });
    expect(caseOf(table, "equity", "taiwan-strait-1996").d7Pct).toBe(2.7);
    expect(caseOf(table, "equity", "taiwan-strait-1996").d30Pct).toBe(16.6);

    // 홍해 운임은 복수 지표 혼재로 단일 변동률이 없다 → 제외 1건
    const freight = table.groups.find((g) => g.id === "freight")!;
    expect(freight.d7).toMatchObject({ sampleCount: 0, excludedCount: 1, enough: false, medianPct: null });
    expect(freight.d30).toMatchObject({ sampleCount: 0, excludedCount: 1, enough: false, medianPct: null });
    const redSea = caseOf(table, "freight", "red-sea-2023");
    expect(redSea.d7Pct).toBeNull();
    expect(redSea.d30Pct).toBeNull();
  });

  it("1970년 이전 사례만 있으면 표본이 비고 통계를 만들지 않는다", () => {
    const pre = WAR_HISTORY_ANALOGS.filter((a) => a.startedYear < WAR_HISTORY_MARKET_DATA_FROM);
    const table = buildHistoricalReactionTable(pre);
    expect(table.groups).toEqual([]);
    expect(table.totalCases).toBe(0);
    expect(table.fromYear).toBeNull();
  });

  it("표본 2건이면 계산이 맞고, 값이 모두 같으면 보합으로 센다", () => {
    const base = WAR_HISTORY_ANALOGS.find((a) => a.id === "abqaiq-2019")!;
    const clone = (id: string, year: number, d7: number, d30: number): WarHistoryAnalog => ({
      ...base,
      id,
      startedYear: year,
      marketReaction: {
        ...base.marketReaction!,
        comparison: {
          ...base.marketReaction!.comparison,
          d7Pct: d7,
          d30Pct: d30,
          d7PctBasis: { ko: "기준", en: "basis" },
          d30PctBasis: { ko: "기준", en: "basis" },
        },
      },
    });
    const table = buildHistoricalReactionTable([clone("a", 2010, 10, 0), clone("b", 2011, 20, 0)]);
    const oil = table.groups.find((g) => g.id === "oil")!;
    expect(oil.d7).toMatchObject({ sampleCount: 2, enough: true, up: 2, down: 0, flat: 0, medianPct: 15, minPct: 10, maxPct: 20, meanPct: 15 });
    expect(oil.d30).toMatchObject({ sampleCount: 2, enough: true, up: 0, down: 0, flat: 2, medianPct: 0, minPct: 0, maxPct: 0 });
    expect(oil.fromYear).toBe(2010);
    expect(oil.toYear).toBe(2011);
  });
});

describe("실측 반응표 문구 — 표본·기간·반례·한계", () => {
  it("창별 한 줄에 표본 수·중앙값·범위·상승·하락 횟수를 적는다", () => {
    const table = buildHistoricalReactionTable();
    const oil = table.groups.find((g) => g.id === "oil")!;
    const d7 = reactionWindowLine(oil.d7, "ko");
    expect(d7).toContain("D+7");
    expect(d7).toContain("표본 7건");
    expect(d7).toContain("중앙값 -2.7%");
    expect(d7).toContain("범위 -31.0% ~ +16.2%");
    expect(d7).toContain("상승 3건");
    expect(d7).toContain("하락 4건");
    expect(d7).toContain("제외 1건");

    const d30 = reactionWindowLine(oil.d30, "ko");
    expect(d30).toContain("표본 8건");
    expect(d30).toContain("중앙값 -5.2%");
    expect(d30).toContain("상승 3건");
    expect(d30).toContain("하락 5건");

    const en = reactionWindowLine(oil.d7, "en");
    expect(en).toContain("median -2.7%");
    expect(en).toContain("up 3");
    expect(en).toContain("down 4");
  });

  it("표본이 모자라면 통계를 내지 않았다고 적는다", () => {
    const table = buildHistoricalReactionTable();
    const currency = table.groups.find((g) => g.id === "currency")!;
    expect(reactionWindowLine(currency.d7, "ko")).toBe("D+7: 실측 1건 — 표본 부족으로 통계 미산출");
    expect(reactionWindowLine(currency.d7, "en")).toContain("too few for a statistic");

    const freight = table.groups.find((g) => g.id === "freight")!;
    expect(reactionWindowLine(freight.d30, "ko")).toBe("D+30: 단일 변동률 없음 — 해당 자료 없음");
  });

  it("자산군 요약 줄에 사례 수·기간·반례 수가 들어간다", () => {
    const table = buildHistoricalReactionTable();
    const oil = table.groups.find((g) => g.id === "oil")!;
    const line = historicalReactionClassLine(oil, "ko");
    expect(line).toContain("원유 · 8건(1973–2022)");
    expect(line).toContain("불발·되돌림 반례 2건");
    expect(line).toContain("D+7 표본 7건");
    expect(line).toContain("D+30 표본 8건");
  });

  it("하단 고지에 표본 기준·제외·예측 아님을 적는다", () => {
    const ko = historicalReactionNote("ko");
    expect(ko).toContain("1970년 이후");
    expect(ko).toContain("미래 결과를 예측하지 않습니다");
    expect(ko).toContain("표본 2건 미만은 통계를 내지 않고");
    expect(ko).toContain("제외합니다");
    const en = historicalReactionNote("en");
    expect(en).toContain("do not predict future outcomes");
    expect(en).toContain("below 2 samples");
    expect(historicalReactionTitle("ko")).toBe("과거 유사 사건 실측 반응");
    expect(historicalReactionEmptyNote("ko")).toContain("직접 대응하는 실측 자산군이 없습니다");
  });

  it("모든 문구(한국어·영어)에 투자 의견 금지어가 0건이다", () => {
    const table = buildHistoricalReactionTable();
    const texts: string[] = [
      historicalReactionTitle("ko"),
      historicalReactionTitle("en"),
      historicalReactionNote("ko"),
      historicalReactionNote("en"),
      historicalReactionEmptyNote("ko"),
      historicalReactionEmptyNote("en"),
      ...REACTION_ASSET_CLASSES.map((c) => reactionAssetClassLabel(c.id, "ko")),
      ...REACTION_ASSET_CLASSES.map((c) => reactionAssetClassLabel(c.id, "en")),
    ];
    for (const group of table.groups) {
      texts.push(historicalReactionClassLine(group, "ko"), historicalReactionClassLine(group, "en"));
      texts.push(reactionWindowLine(group.d7, "ko"), reactionWindowLine(group.d7, "en"));
      texts.push(reactionWindowLine(group.d30, "ko"), reactionWindowLine(group.d30, "en"));
    }
    for (const text of texts) {
      expect(containsFlowAdviceWording(text), text).toBe(false);
    }
  });

  it("전쟁사 아카이브의 1970년 이후 비교 행에는 모두 날짜·숫자 근거가 있다", () => {
    const withMarket = WAR_HISTORY_ANALOGS.filter((a) => a.marketReaction && a.startedYear >= WAR_HISTORY_MARKET_DATA_FROM);
    expect(withMarket.length).toBe(11);
    for (const analog of withMarket) {
      const comparison = analog.marketReaction!.comparison;
      if (comparison.d30Pct != null) {
        expect(comparison.d30PctBasis, analog.id).toBeDefined();
        expect(/\d/.test(comparison.d30PctBasis!.ko), analog.id).toBe(true);
      }
      if (comparison.d7Pct != null) {
        expect(Number.isFinite(comparison.d7Pct), analog.id).toBe(true);
        expect(comparison.d7PctBasis, analog.id).toBeDefined();
        expect(/\d/.test(comparison.d7PctBasis!.ko), analog.id).toBe(true);
      }
    }
  });
});
