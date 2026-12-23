import { describe, expect, it } from "vitest";
import {
  WAR_HISTORY_ANALOGS,
  WAR_HISTORY_MARKET_DATA_FROM,
  WAR_HISTORY_OUTCOMES,
  WAR_HISTORY_SIGNAL_DEFS,
  WAR_HISTORY_SIGNAL_ORDER,
  allowsMarketReaction,
  extractWarHistorySignalTags,
  findWarHistoryAnalog,
  formatSignedPct,
  matchWarHistoryAnalogs,
  summarizeWarHistoryD30,
  warHistoryQuantLine,
  WAR_HISTORY_QUANT_MIN_SAMPLE,
} from "./warHistoryAnalogs";

const ids = WAR_HISTORY_ANALOGS.map((a) => a.id);

/**
 * 인류 전쟁사 패턴 데이터와 매칭 엔진 (2026-12-20 업그레이드).
 *
 * 지키려는 선:
 *  ① 1970년 이후 사례에만 실제 기록된 시세·해운 수치가 출처와 함께 붙고, 그 이전에는 절대 붙지 않는다
 *  ② 이미지는 Wikimedia Commons Public domain 파일만 쓴다
 *  ③ 매칭 입력이 있으면 신호가 실제로 겹치는 사례만 TOP으로 두고, 0점 사례로 3건을 채우지 않는다
 *  ④ 확전 사례와 불발·되돌림 반례를 함께 두고, 1970년 이후 사례마다 D-Day → D+30 비교 요약이 있다
 */
describe("전쟁사 패턴 데이터 — 정직성 기준", () => {
  it("고대·근세·세계대전·냉전·현대를 고루 18건을 담는다", () => {
    expect(WAR_HISTORY_ANALOGS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(ids).size).toBe(ids.length);
    const eras = new Set(WAR_HISTORY_ANALOGS.map((a) => a.era));
    expect(eras).toEqual(new Set(["ancient", "early-modern", "world-war", "cold-war", "modern"]));
    // brief가 꼭 짚은 사례들이 있다
    for (const id of [
      "peloponnesian-431bc",
      "punic-wars-264bc",
      "napoleon-russia-1812",
      "july-crisis-1914",
      "poland-1939",
      "suez-1956",
      "cuban-missile-1962",
      "yom-kippur-1973",
      "falklands-1982",
      "gulf-war-1991",
      "kosovo-1999",
      "georgia-2008",
      "crimea-2014",
      "ukraine-2022",
      "red-sea-2023",
      "taiwan-strait-1996",
      "abqaiq-2019",
      "soleimani-2020",
    ]) {
      expect(findWarHistoryAnalog(id), id).not.toBeNull();
    }
  });

  it("확전 사례와 불발·되돌림 반례를 모두 담고 배지 문구가 정해져 있다", () => {
    for (const analog of WAR_HISTORY_ANALOGS) {
      expect(["escalated", "deescalated"], analog.id).toContain(analog.outcome);
    }
    const deescalated = WAR_HISTORY_ANALOGS.filter((a) => a.outcome === "deescalated").map((a) => a.id);
    expect(new Set(deescalated)).toEqual(
      new Set(["cuban-missile-1962", "taiwan-strait-1996", "abqaiq-2019", "soleimani-2020"]),
    );
    const escalated = WAR_HISTORY_ANALOGS.filter((a) => a.outcome === "escalated");
    expect(escalated.length).toBeGreaterThanOrEqual(14);
    expect(WAR_HISTORY_OUTCOMES.escalated).toEqual({ ko: "확전 사례", en: "Escalated case" });
    expect(WAR_HISTORY_OUTCOMES.deescalated).toEqual({
      ko: "불발 · 되돌림 사례",
      en: "De-escalated · pullback case",
    });
    // 불발·되돌림 반례는 실제로 무력 충격 뒤 확전 없이 되돌아간 사례여야 한다
    for (const id of ["taiwan-strait-1996", "abqaiq-2019", "soleimani-2020"]) {
      const analog = findWarHistoryAnalog(id)!;
      expect(analog.outcome, id).toBe("deescalated");
      expect(analog.marketReaction?.comparison.verdict, id).toBe("faded");
    }
  });

  it("1970년 이전 사례에는 시세 수치를 지어내지 않는다", () => {
    for (const analog of WAR_HISTORY_ANALOGS) {
      if (analog.startedYear < WAR_HISTORY_MARKET_DATA_FROM) {
        expect(analog.marketReaction, analog.id).toBeUndefined();
        expect(allowsMarketReaction(analog), analog.id).toBe(false);
        // 달러 시세 같은 가짜 틱이 본문에도 섞이지 않는다
        expect(JSON.stringify(analog), analog.id).not.toMatch(/\$\d/);
      }
    }
  });

  it("1970년 이후 사례에는 출처가 붙은 실제 시장·원자재·해운 반응과 D-Day → D+30 비교가 있다", () => {
    for (const analog of WAR_HISTORY_ANALOGS) {
      if (analog.startedYear < WAR_HISTORY_MARKET_DATA_FROM) continue;
      const mr = analog.marketReaction;
      expect(mr, analog.id).toBeDefined();
      expect(mr!.facts.length, analog.id).toBeGreaterThan(0);
      expect(mr!.sources.length, analog.id).toBeGreaterThan(0);
      for (const source of mr!.sources) {
        expect(source.url, analog.id).toMatch(/^https?:\/\//);
        expect(source.name.length, analog.id).toBeGreaterThan(3);
      }
      for (const fact of mr!.facts) {
        expect(fact.value.ko.length, analog.id).toBeGreaterThan(0);
        expect(fact.value.en.length, analog.id).toBeGreaterThan(0);
        // 숫자 없는 분위기 문구를 수치 자리에 넣지 않는다
        expect(/\d/.test(fact.value.ko) || fact.value.ko.includes("$"), `${analog.id}:${fact.label.ko}`).toBe(true);
      }
      const comparison = mr!.comparison;
      expect(comparison, analog.id).toBeDefined();
      expect(comparison.asset.ko.length, analog.id).toBeGreaterThan(1);
      expect(comparison.asset.en.length, analog.id).toBeGreaterThan(1);
      expect(comparison.dDay.ko.length, analog.id).toBeGreaterThan(3);
      expect(comparison.dDay.en.length, analog.id).toBeGreaterThan(3);
      expect(comparison.d30.ko.length, analog.id).toBeGreaterThan(3);
      expect(comparison.d30.en.length, analog.id).toBeGreaterThan(3);
      expect(["faded", "held", "mixed"], analog.id).toContain(comparison.verdict);
      // 날짜·수치 없는 분위기 문구를 비교표 칸에 넣지 않는다
      expect(/\d/.test(comparison.dDay.ko), `${analog.id}:dDay`).toBe(true);
      expect(/\d/.test(comparison.d30.ko), `${analog.id}:d30`).toBe(true);
      expect(allowsMarketReaction(analog), analog.id).toBe(true);
    }
  });

  it("모든 원사료 이미지는 Wikimedia Commons Public domain 파일이다", () => {
    for (const analog of WAR_HISTORY_ANALOGS) {
      const img = analog.image;
      expect(img.license, analog.id).toBe("Public domain");
      expect(img.url, analog.id).toMatch(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//);
      expect(img.pageUrl, analog.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(img.alt.ko.length, analog.id).toBeGreaterThan(5);
      expect(img.alt.en.length, analog.id).toBeGreaterThan(5);
      expect(img.credit.length, analog.id).toBeGreaterThan(2);
    }
  });

  it("모든 사례에 D-30/D-Day/D+30 구조, 닮은 전조, 반례가 있다", () => {
    for (const analog of WAR_HISTORY_ANALOGS) {
      expect(analog.tags.length, analog.id).toBeGreaterThan(0);
      for (const tag of analog.tags) {
        expect(WAR_HISTORY_SIGNAL_ORDER, analog.id).toContain(tag);
      }
      expect(analog.lesson.ko.length, analog.id).toBeGreaterThan(10);
      expect(analog.lesson.en.length, analog.id).toBeGreaterThan(10);
      expect(analog.phases.pre.ko, analog.id).toContain("D-30");
      expect(analog.phases.onset.ko, analog.id).toContain("D-Day");
      expect(analog.phases.after.ko, analog.id).toContain("D+30");
      expect(analog.sharedSignals.length, analog.id).toBeGreaterThanOrEqual(2);
      expect(analog.counterThesis.ko.length, analog.id).toBeGreaterThan(10);
      expect(analog.counterThesis.en.length, analog.id).toBeGreaterThan(10);
    }
  });

  it("신호 태그 10종은 저마다 안내 문구와 매칭 패턴을 갖는다", () => {
    expect(WAR_HISTORY_SIGNAL_ORDER.length).toBe(10);
    for (const tag of WAR_HISTORY_SIGNAL_ORDER) {
      const def = WAR_HISTORY_SIGNAL_DEFS[tag];
      expect(def.label.ko.length).toBeGreaterThan(1);
      expect(def.label.en.length).toBeGreaterThan(1);
      expect(def.hint.ko.length).toBeGreaterThan(1);
      expect(def.pattern.test(" ")).toBe(false);
    }
  });
});

describe("matchWarHistoryAnalogs — 현재 사안 매칭", () => {
  it("해협 봉쇄를 물으면 홍해 위기·대만해협 위기·수에즈 위기를 앞세우고 확전과 불발 반례를 나란히 둔다", () => {
    const r = matchWarHistoryAnalogs("이란 혁명수비대, 호르무즈 해협 봉쇄 위협");
    expect(r.mode).toBe("matched");
    expect(r.matchedTags).toEqual(["chokepoint_blockade"]);
    expect(r.top.map((m) => m.analog.id)).toEqual(["red-sea-2023", "taiwan-strait-1996", "suez-1956"]);
    expect(r.matchCount).toBe(7);
    expect(r.matches).toHaveLength(7);
    for (const m of r.top) {
      expect(m.score).toBeGreaterThan(0);
      expect(m.matchedTags).toEqual(["chokepoint_blockade"]);
    }
    // 결과별 대조 — 확전 사례와 불발·되돌림 사례를 최대 3건씩
    expect(r.compare.escalated.map((m) => m.analog.id)).toEqual(["red-sea-2023", "suez-1956", "punic-wars-264bc"]);
    expect(r.compare.deescalated.map((m) => m.analog.id)).toEqual(["taiwan-strait-1996", "cuban-missile-1962"]);
    // 두괄식 결론 — 반복된 규칙 한 문장, 터진 쪽과 되돌린 쪽을 나눈 한 문장
    expect(r.insight.ko.match(/\./g)?.length ?? 0).toBe(2);
    expect(r.insight.ko).toContain(
      "가장 닮은 사례는 터진 쪽이 홍해 위기, 수에즈 위기이고, 불발·되돌림 쪽이 제3차 대만해협 위기다.",
    );
    expect(r.insight.en.match(/\./g)?.length ?? 0).toBe(2);
    expect(r.insight.en).toContain("Red Sea Crisis");
    expect(r.insight.en).toContain("Third Taiwan Strait Crisis");
  });

  it("병력 집결과 에너지 급등이 겹치면 우크라이나 2022가 1순위이고 두 결과의 반례가 모두 보인다", () => {
    const r = matchWarHistoryAnalogs("러시아, 우크라이나 국경에 병력 집결… 유가 급등");
    expect(r.matchedTags).toEqual(["troop_buildup", "energy_shock"]);
    expect(r.top[0]!.analog.id).toBe("ukraine-2022");
    expect(r.top[0]!.score).toBe(2);
    expect(r.top[0]!.matchedTags).toEqual(["troop_buildup", "energy_shock"]);
    expect(r.top).toHaveLength(3);
    expect(r.matchCount).toBe(12);
    for (const m of r.top) {
      expect(m.score).toBeGreaterThan(0);
      expect(m.analog.counterThesis.ko.length).toBeGreaterThan(10);
      expect(m.analog.counterThesis.en.length).toBeGreaterThan(10);
    }
    expect(r.compare.escalated.map((m) => m.analog.id)).toEqual(["ukraine-2022", "gulf-war-1991", "yom-kippur-1973"]);
    expect(r.compare.deescalated.map((m) => m.analog.id)).toEqual(["soleimani-2020", "abqaiq-2019", "taiwan-strait-1996"]);
  });

  it("에너지 쇼크만 물으면 욤키푸르 전쟁(1973)이 1순위이고 아브카이크가 불발 반례로 붙는다", () => {
    const r = matchWarHistoryAnalogs({ tags: ["energy_shock"] });
    expect(r.top[0]!.analog.id).toBe("yom-kippur-1973");
    expect(r.top[0]!.analog.marketReaction?.sources.length).toBeGreaterThan(0);
    expect(r.matchCount).toBe(6);
    expect(r.compare.deescalated.map((m) => m.analog.id)).toEqual(["abqaiq-2019"]);
  });

  it("회색지대 침투는 크림반도 합병·조지아 전쟁을 앞에 두고 아브카이크를 반례로 보여 준다", () => {
    const r = matchWarHistoryAnalogs("회색지대 침투로 기정사실화");
    expect(r.matchedTags).toEqual(["gray_zone"]);
    expect(r.top.map((m) => m.analog.id)).toEqual(["crimea-2014", "georgia-2008", "red-sea-2023"]);
    expect(r.matchCount).toBe(5);
    expect(r.compare.deescalated.map((m) => m.analog.id)).toEqual(["abqaiq-2019"]);
  });

  it("핵 위기는 쿠바 미사일 위기를 1순위로 두고, 일치 2건만 정직하게 보여 주며 0점 패딩을 넣지 않는다", () => {
    const r = matchWarHistoryAnalogs("핵탄두 배치와 핵실험 재개");
    expect(r.matchedTags).toContain("nuclear_brinkmanship");
    expect(r.top[0]!.analog.id).toBe("cuban-missile-1962");
    expect(r.top).toHaveLength(2);
    expect(r.matchCount).toBe(2);
    expect(r.top.map((m) => m.analog.id)).toEqual(["cuban-missile-1962", "ukraine-2022"]);
    for (const m of r.top) {
      expect(m.score).toBeGreaterThan(0);
      expect(m.analog.counterThesis.ko.length).toBeGreaterThan(10);
    }
    // 무관한 기본 사례(걸프전 등)를 3장째로 채우지 않는다
    expect(r.top.map((m) => m.analog.id)).not.toContain("gulf-war-1991");
    expect(r.compare.escalated.map((m) => m.analog.id)).toEqual(["ukraine-2022"]);
    expect(r.compare.deescalated.map((m) => m.analog.id)).toEqual(["cuban-missile-1962"]);
  });

  it("두 신호를 함께 고르면 둘 다 겹치는 사례가 1순위로 올라오고, 결과별 대조가 붙는다", () => {
    const r = matchWarHistoryAnalogs({ tags: ["nuclear_brinkmanship", "troop_buildup"] });
    expect(r.mode).toBe("matched");
    expect(r.matchCount).toBe(9);
    expect(r.top).toHaveLength(3);
    expect(r.top[0]!.analog.id).toBe("ukraine-2022");
    expect(r.top[0]!.score).toBe(2);
    expect(r.top[0]!.matchedTags).toEqual(["troop_buildup", "nuclear_brinkmanship"]);
    expect(r.compare.escalated.map((m) => m.analog.id)).toContain("ukraine-2022");
    expect(r.compare.deescalated.map((m) => m.analog.id)).toEqual([
      "cuban-missile-1962",
      "soleimani-2020",
      "taiwan-strait-1996",
    ]);
    expect(r.insight.ko.match(/\./g)?.length ?? 0).toBe(2);
    expect(r.insight.en.match(/\./g)?.length ?? 0).toBe(2);
    expect(r.insight.ko).toContain("가장 닮은 사례는 터진 쪽이 러시아-우크라이나 전쟁");
  });

  it("일치 사례가 2건뿐이면 2건만 돌려주고, 결론도 두 문장을 유지한다", () => {
    const r = matchWarHistoryAnalogs({ tags: ["nuclear_brinkmanship"] });
    expect(r.matchCount).toBe(2);
    expect(r.top).toHaveLength(2);
    expect(r.top.map((m) => m.analog.id)).toEqual(["cuban-missile-1962", "ukraine-2022"]);
    expect(r.insight.ko.match(/\./g)?.length ?? 0).toBe(2);
    expect(r.insight.en.match(/\./g)?.length ?? 0).toBe(2);
  });

  it("동맹 조항·공습·수출 통제·원정 보급도 각각 맞는 사례를 찾는다", () => {
    expect(matchWarHistoryAnalogs("나토 동맹 조약과 상호방위").top[0]!.analog.id).toBe("july-crisis-1914");
    // 공습·미사일은 2020 솔레이마니(불발)와 2019 아브카이크(불발)가 최신순으로 앞서고 코소보(확전)가 이어진다
    expect(matchWarHistoryAnalogs("공습과 미사일 드론 타격").top.map((m) => m.analog.id)).toEqual([
      "soleimani-2020",
      "abqaiq-2019",
      "kosovo-1999",
    ]);
    expect(matchWarHistoryAnalogs("수출 통제와 제재").top.map((m) => m.analog.id)).toContain("ukraine-2022");
    expect(matchWarHistoryAnalogs("장거리 원정 보급선").top[0]!.analog.id).toBe("falklands-1982");
  });

  it("입력이 없으면 아카이브 기본 3건을 돌려주고, 그래도 반례와 한 문장 결론이 붙는다", () => {
    const r = matchWarHistoryAnalogs(null);
    expect(r.mode).toBe("browse");
    expect(r.top.map((m) => m.analog.id)).toEqual(["cuban-missile-1962", "gulf-war-1991", "red-sea-2023"]);
    expect(r.matchCount).toBe(0);
    expect(r.matches).toEqual([]);
    expect(r.compare.escalated.map((m) => m.analog.id)).toEqual(["gulf-war-1991", "red-sea-2023"]);
    expect(r.compare.deescalated.map((m) => m.analog.id)).toEqual(["cuban-missile-1962"]);
    expect(r.insight.ko).toContain("가장 닮은 사례는");
    expect(r.insight.ko.match(/\./g)?.length ?? 0).toBe(2);
    expect(r.insight.en.match(/\./g)?.length ?? 0).toBe(2);
  });

  it("글에서 신호를 뽑지 못한 태그-only 입력은 browse로 떨어진다", () => {
    const r = matchWarHistoryAnalogs({ text: "", tags: [] });
    expect(r.mode).toBe("browse");
    expect(r.top).toHaveLength(3);
    expect(extractWarHistorySignalTags("")).toEqual([]);
    expect(extractWarHistorySignalTags("특별한 단서가 없는 문장")).toEqual([]);
  });

  it("매칭 모드의 TOP에는 점수 0인 사례가 절대 섞이지 않는다", () => {
    const inputs = [
      "핵 위기와 핵실험",
      "호르무즈 해협 봉쇄",
      "공습과 미사일 드론 타격",
      "동맹 조약과 병력 집결",
      "회색지대 침투",
      "장거리 원정 보급선",
      "에너지 쇼크와 제재",
    ];
    for (const input of inputs) {
      const r = matchWarHistoryAnalogs(input);
      expect(r.mode, input).toBe("matched");
      const expectedTop = Math.min(3, r.matches.length);
      expect(r.top.length, input).toBe(expectedTop);
      expect(r.matchCount, input).toBe(r.matches.length);
      for (const m of r.top) {
        expect(m.score, `${input}:${m.analog.id}`).toBeGreaterThan(0);
        expect(m.matchedTags.length, `${input}:${m.analog.id}`).toBe(m.score);
      }
      for (const group of [r.compare.escalated, r.compare.deescalated]) {
        for (const m of group) expect(m.score, `${input}:${m.analog.id}`).toBeGreaterThan(0);
      }
    }
  });

  it("두괄식 결론이 기계적 연결 문구 없이 사람 말투로 읽힌다", () => {
    const samples = [matchWarHistoryAnalogs(null), ...WAR_HISTORY_SIGNAL_ORDER.map((tag) => matchWarHistoryAnalogs({ tags: [tag] }))];
    for (const r of samples) {
      for (const text of [r.insight.ko, r.insight.en]) {
        expect(text).not.toMatch(/견줍|견줘|나눠 본|결말을 알려/);
        expect(text).not.toMatch(/했으며|였으며|남았으며/);
      }
    }
  });

  it("모든 결과는 과거가 결말을 보장하지 않는다는 반례를 빠짐없이 싣는다", () => {
    for (const tag of WAR_HISTORY_SIGNAL_ORDER) {
      const r = matchWarHistoryAnalogs({ tags: [tag] });
      expect(r.top.length, tag).toBeGreaterThan(0);
      expect(r.top.length, tag).toBeLessThanOrEqual(3);
      for (const m of r.top) {
        expect(m.score, `${tag}:${m.analog.id}`).toBeGreaterThan(0);
        expect(m.analog.counterThesis.ko.trim().length, `${tag}:${m.analog.id}`).toBeGreaterThan(10);
        expect(m.analog.counterThesis.en.trim().length, `${tag}:${m.analog.id}`).toBeGreaterThan(10);
      }
      // 두괄식 결론은 두 문장
      expect(r.insight.ko.match(/\./g)?.length ?? 0).toBe(2);
      expect(r.insight.en.match(/\./g)?.length ?? 0).toBe(2);
    }
  });
});

describe("전쟁사 D+30 실측 퀀트 요약", () => {
  const withMarket = WAR_HISTORY_ANALOGS.filter((a) => allowsMarketReaction(a));
  const numeric = withMarket.filter((a) => typeof a.marketReaction?.comparison.d30Pct === "number");

  it("1970년 이후 시세 행에만 d30Pct가 있고, 숫자마다 기준(d30PctBasis)을 붙인다", () => {
    for (const analog of WAR_HISTORY_ANALOGS) {
      const pct = analog.marketReaction?.comparison.d30Pct;
      if (analog.startedYear < WAR_HISTORY_MARKET_DATA_FROM) {
        expect(pct, analog.id).toBeUndefined();
        continue;
      }
      if (typeof pct !== "number") continue;
      expect(Number.isFinite(pct), analog.id).toBe(true);
      expect(pct, analog.id).toBeGreaterThan(-100);
      expect(pct, analog.id).toBeLessThan(500);
      const basis = analog.marketReaction?.comparison.d30PctBasis;
      expect(basis?.ko.trim().length, analog.id).toBeGreaterThan(3);
      expect(basis?.en.trim().length, analog.id).toBeGreaterThan(3);
      // 기준 줄에는 실제 수치가 들어간다 — 지어낸 숫자가 아니다
      expect(/\d/.test(basis!.ko), analog.id).toBe(true);
      expect(/\d/.test(basis!.en), analog.id).toBe(true);
    }
    // 복수 지표가 섞인 홍해(운임·톤수)만 단일 변동률에서 빠진다
    const excluded = withMarket.filter((a) => typeof a.marketReaction?.comparison.d30Pct !== "number");
    expect(excluded.map((a) => a.id)).toEqual(["red-sea-2023"]);
    expect(numeric.length).toBe(withMarket.length - 1);
    expect(numeric.length).toBeGreaterThanOrEqual(10);
  });

  it("비교표 6건(병력 집결·에너지 충격)의 상승·하락·평균·최대·최소를 실제 수치에서 계산한다", () => {
    const r = matchWarHistoryAnalogs({ tags: ["troop_buildup", "energy_shock"] });
    const summary = summarizeWarHistoryD30([...r.compare.escalated, ...r.compare.deescalated]);
    expect(summary.kind).toBe("summary");
    if (summary.kind !== "summary") return;
    expect(summary.sampleCount).toBe(6);
    expect(summary.up).toBe(3);
    expect(summary.down).toBe(3);
    expect(summary.flat).toBe(0);
    expect(summary.meanPct).toBe(46.3);
    expect(summary.maxPct).toBe(301.7);
    expect(summary.minPct).toBe(-39.4);
    expect(summary.excludedCount).toBe(0);
    expect(summary.samples.map((s) => s.id).sort()).toEqual(
      [
        "ukraine-2022",
        "gulf-war-1991",
        "yom-kippur-1973",
        "soleimani-2020",
        "abqaiq-2019",
        "taiwan-strait-1996",
      ].sort(),
    );
    expect(warHistoryQuantLine(summary, "ko")).toBe(
      "유사 사례 6건 실측 요약 (D+30 기준): 상승 3건 · 하락 3건 · 평균 변동 +46.3% (최대 +301.7% / 최소 -39.4%)",
    );
    expect(warHistoryQuantLine(summary, "en")).toContain("Measured summary across 6 similar cases (D+30 basis)");
    expect(warHistoryQuantLine(summary, "en")).toContain("mean +46.3% (max +301.7% / min -39.4%)");
  });

  it("아카이브 전체 1970년 이후 행은 표본 10건, 홍해 1건은 제외로 센다", () => {
    const all = WAR_HISTORY_ANALOGS.map((analog) => ({ analog, score: 1, matchedTags: [] }));
    // 같은 사례를 두 번 넘겨도 중복으로 세지 않는다
    const summary = summarizeWarHistoryD30([...all, ...all]);
    expect(summary.kind).toBe("summary");
    if (summary.kind !== "summary") return;
    expect(summary.rowsWithMarket).toBe(11);
    expect(summary.sampleCount).toBe(10);
    expect(summary.up).toBe(5);
    expect(summary.down).toBe(5);
    expect(summary.meanPct).toBe(28.1);
    expect(summary.maxPct).toBe(301.7);
    expect(summary.minPct).toBe(-39.4);
    expect(summary.excludedCount).toBe(1);
    expect(warHistoryQuantLine(summary, "ko")).toBe(
      "유사 사례 10건 실측 요약 (D+30 기준): 상승 5건 · 하락 5건 · 평균 변동 +28.1% (최대 +301.7% / 최소 -39.4%) · 제외 1건",
    );
  });

  it("표본이 2건 미만이면 숫자를 지어내지 않고 「실측 표본 부족」으로 남긴다", () => {
    expect(WAR_HISTORY_QUANT_MIN_SAMPLE).toBe(2);
    // 기본 둘러보기: 걸프전 1건만 수치가 있고, 홍해는 단일 변동률이 없다
    const browse = matchWarHistoryAnalogs(null);
    const s = summarizeWarHistoryD30([...browse.compare.escalated, ...browse.compare.deescalated]);
    expect(s.kind).toBe("insufficient");
    if (s.kind === "insufficient") {
      expect(s.sampleCount).toBe(1);
      expect(s.rowsWithMarket).toBe(2);
      expect(s.excludedCount).toBe(1);
    }
    const line = warHistoryQuantLine(s, "ko");
    expect(line).toContain("실측 표본 부족");
    expect(line).toContain("1건");
    expect(line).not.toContain("평균 변동");
    expect(warHistoryQuantLine(s, "en")).toContain("Too few measured cases");

    // 1970년 이전 사례만 있으면 표본 0건이다
    const pre1970 = ["cuban-missile-1962", "suez-1956"]
      .map((id) => findWarHistoryAnalog(id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a))
      .map((analog) => ({ analog, score: 1, matchedTags: [] }));
    const zero = summarizeWarHistoryD30(pre1970);
    expect(zero.kind).toBe("insufficient");
    if (zero.kind === "insufficient") {
      expect(zero.sampleCount).toBe(0);
      expect(zero.rowsWithMarket).toBe(0);
      expect(zero.excludedCount).toBe(0);
    }
    expect(warHistoryQuantLine(zero, "ko")).toContain("실측 표본 부족");
  });

  it("부호 표기와 금지 표현 — 매수·매도·추천·수혜주·투자 권유 문구가 없다", () => {
    expect(formatSignedPct(28.14)).toBe("+28.1%");
    expect(formatSignedPct(-39.4)).toBe("-39.4%");
    expect(formatSignedPct(0)).toBe("0.0%");
    expect(formatSignedPct(-0)).toBe("0.0%");

    const all = WAR_HISTORY_ANALOGS.map((analog) => ({ analog, score: 1, matchedTags: [] }));
    const lines = [
      warHistoryQuantLine(summarizeWarHistoryD30(all), "ko"),
      warHistoryQuantLine(summarizeWarHistoryD30(all), "en"),
      warHistoryQuantLine(summarizeWarHistoryD30([]), "ko"),
      warHistoryQuantLine(summarizeWarHistoryD30([]), "en"),
    ];
    for (const line of lines) {
      expect(line, line).not.toMatch(/매수|매도|추천|수혜주|투자\s*권유|\bbuy\b|\bsell\b|\brecommend\w*\b/i);
      expect(line, line).not.toMatch(/확실히|명백히|틀림없/);
    }
  });
});

describe("전쟁사 D+7 실측", () => {
  const withMarket = WAR_HISTORY_ANALOGS.filter((a) => allowsMarketReaction(a));

  it("일별 시세가 있는 사례에만 d7Pct와 기준(d7PctBasis)을 붙이고 1973 게시가격·홍해 운임은 비운다", () => {
    for (const analog of WAR_HISTORY_ANALOGS) {
      const pct = analog.marketReaction?.comparison.d7Pct;
      if (analog.startedYear < WAR_HISTORY_MARKET_DATA_FROM) {
        expect(pct, analog.id).toBeUndefined();
        continue;
      }
      if (typeof pct !== "number") continue;
      expect(Number.isFinite(pct), analog.id).toBe(true);
      const basis = analog.marketReaction?.comparison.d7PctBasis;
      expect(basis?.ko.trim().length, analog.id).toBeGreaterThan(3);
      expect(basis?.en.trim().length, analog.id).toBeGreaterThan(3);
      expect(/\d/.test(basis!.ko), analog.id).toBe(true);
      expect(/\d/.test(basis!.en), analog.id).toBe(true);
    }
    const withoutD7 = withMarket
      .filter((a) => typeof a.marketReaction?.comparison.d7Pct !== "number")
      .map((a) => a.id);
    expect(withoutD7).toEqual(["yom-kippur-1973", "red-sea-2023"]);
    expect(withMarket.length - withoutD7.length).toBe(9);
  });
});
