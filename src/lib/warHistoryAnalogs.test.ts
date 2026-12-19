import { describe, expect, it } from "vitest";
import {
  WAR_HISTORY_ANALOGS,
  WAR_HISTORY_MARKET_DATA_FROM,
  WAR_HISTORY_SIGNAL_DEFS,
  WAR_HISTORY_SIGNAL_ORDER,
  allowsMarketReaction,
  extractWarHistorySignalTags,
  findWarHistoryAnalog,
  matchWarHistoryAnalogs,
} from "./warHistoryAnalogs";

const ids = WAR_HISTORY_ANALOGS.map((a) => a.id);

/**
 * 인류 전쟁사 패턴 데이터와 매칭 엔진 (2026-12-19).
 *
 * 지키려는 선:
 *  ① 1970년 이후 사례에만 실제 기록된 시세·해운 수치가 출처와 함께 붙고, 그 이전에는 절대 붙지 않는다
 *  ② 이미지는 Wikimedia Commons Public domain 파일만 쓴다
 *  ③ 매칭 결과는 항상 TOP 3와 두괄식 한 문장, 그리고 사례마다 반례를 갖는다
 */
describe("전쟁사 패턴 데이터 — 정직성 기준", () => {
  it("고대·근세·세계대전·냉전·현대를 고루 15건 이상 담는다", () => {
    expect(WAR_HISTORY_ANALOGS.length).toBeGreaterThanOrEqual(15);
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
    ]) {
      expect(findWarHistoryAnalog(id), id).not.toBeNull();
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

  it("1970년 이후 사례에는 출처가 붙은 실제 시장·원자재·해운 반응이 있다", () => {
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
  it("해협 봉쇄를 물으면 홍해 위기·수에즈 위기·포에니 전쟁을 앞세운다", () => {
    const r = matchWarHistoryAnalogs("이란 혁명수비대, 호르무즈 해협 봉쇄 위협");
    expect(r.mode).toBe("matched");
    expect(r.matchedTags).toEqual(["chokepoint_blockade"]);
    expect(r.top.map((m) => m.analog.id)).toEqual(["red-sea-2023", "suez-1956", "punic-wars-264bc"]);
    // 두괄식 결론 — 반복된 규칙 한 문장, 가장 닮은 사례 한 문장
    expect(r.insight.ko.match(/\./g)?.length ?? 0).toBe(2);
    expect(r.insight.ko).toContain("가장 닮은 사례는");
    expect(r.insight.ko).toContain("홍해 위기");
    expect(r.insight.en.match(/\./g)?.length ?? 0).toBe(2);
    expect(r.insight.en).toContain("Red Sea Crisis");
  });

  it("병력 집결과 에너지 급등이 겹치면 우크라이나 2022가 1순위다", () => {
    const r = matchWarHistoryAnalogs("러시아, 우크라이나 국경에 병력 집결… 유가 급등");
    expect(r.matchedTags).toEqual(["troop_buildup", "energy_shock"]);
    expect(r.top[0]!.analog.id).toBe("ukraine-2022");
    expect(r.top[0]!.score).toBe(2);
    expect(r.top).toHaveLength(3);
    for (const m of r.top) {
      expect(m.analog.counterThesis.ko.length).toBeGreaterThan(10);
      expect(m.analog.counterThesis.en.length).toBeGreaterThan(10);
    }
  });

  it("에너지 쇼크만 물으면 욤키푸르 전쟁(1973)이 1순위다", () => {
    const r = matchWarHistoryAnalogs({ tags: ["energy_shock"] });
    expect(r.top[0]!.analog.id).toBe("yom-kippur-1973");
    expect(r.top[0]!.analog.marketReaction?.sources.length).toBeGreaterThan(0);
  });

  it("회색지대 침투는 크림반도 합병·조지아 전쟁을 앞에 둔다", () => {
    const r = matchWarHistoryAnalogs("회색지대 침투로 기정사실화");
    expect(r.matchedTags).toEqual(["gray_zone"]);
    expect(r.top.map((m) => m.analog.id)).toEqual(["crimea-2014", "georgia-2008", "red-sea-2023"]);
  });

  it("핵 위기는 쿠바 미사일 위기를 1순위로 두고, 모자란 카드는 다른 사례로 채워 3장을 맞춘다", () => {
    const r = matchWarHistoryAnalogs("핵탄두 배치와 핵실험 재개");
    expect(r.matchedTags).toContain("nuclear_brinkmanship");
    expect(r.top[0]!.analog.id).toBe("cuban-missile-1962");
    expect(r.top).toHaveLength(3);
    for (const m of r.top) expect(m.analog.counterThesis.ko.length).toBeGreaterThan(10);
  });

  it("동맹 조항·공습·수출 통제·원정 보급도 각각 맞는 사례를 찾는다", () => {
    expect(matchWarHistoryAnalogs("나토 동맹 조약과 상호방위").top[0]!.analog.id).toBe("july-crisis-1914");
    expect(matchWarHistoryAnalogs("공습과 미사일 드론 타격").top[0]!.analog.id).toBe("kosovo-1999");
    expect(matchWarHistoryAnalogs("수출 통제와 제재").top.map((m) => m.analog.id)).toContain("ukraine-2022");
    expect(matchWarHistoryAnalogs("장거리 원정 보급선").top[0]!.analog.id).toBe("falklands-1982");
  });

  it("입력이 없으면 아카이브 기본 3건을 돌려주고, 그래도 반례와 한 문장 결론이 붙는다", () => {
    const r = matchWarHistoryAnalogs(null);
    expect(r.mode).toBe("browse");
    expect(r.top.map((m) => m.analog.id)).toEqual(["cuban-missile-1962", "gulf-war-1991", "red-sea-2023"]);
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
      expect(r.top).toHaveLength(3);
      for (const m of r.top) {
        expect(m.analog.counterThesis.ko.trim().length, `${tag}:${m.analog.id}`).toBeGreaterThan(10);
        expect(m.analog.counterThesis.en.trim().length, `${tag}:${m.analog.id}`).toBeGreaterThan(10);
      }
      // 두괄식 결론은 두 문장
      expect(r.insight.ko.match(/\./g)?.length ?? 0).toBe(2);
      expect(r.insight.en.match(/\./g)?.length ?? 0).toBe(2);
    }
  });
});
