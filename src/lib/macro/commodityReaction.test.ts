import { describe, expect, it } from "vitest";
import {
  buildCommodityFeed,
  COMMODITY_LABELS,
  COMMODITY_THEMES,
  themesInText,
} from "@/lib/macro/commodityReaction";

/**
 * 사안 → 원자재 연결.
 *
 * 중동·호르무즈는 원유, 우크라이나·흑해는 밀, 중국·관세는 구리, 유럽·LNG는 가스.
 * 시세가 없는 심볼은 칩을 만들지 않는다 — 0%로 채우면 시장이 조용했다는 거짓말이 된다.
 */

const QUOTES = [
  { symbol: "BZ=F", price: 74.2, changePercent: 3.2, asOf: "2026-12-15" },
  { symbol: "CL=F", price: 70.1, changePercent: 2.8, asOf: "2026-12-15" },
  { symbol: "ZW=F", price: 552.5, changePercent: -0.8, asOf: "2026-12-15" },
  { symbol: "HG=F", price: 4.91, changePercent: null, asOf: null },
  { symbol: "NG=F", price: 3.44, changePercent: 1.1, asOf: "2026-12-15" },
];

describe("사안 낱말 찾기", () => {
  it("영어·한국어 표기를 같이 잡는다", () => {
    expect(themesInText("Will Iran close the Strait of Hormuz?")).toEqual(["middle-east"]);
    expect(themesInText("호르무즈 해협 봉쇄 가능성")).toEqual(["middle-east"]);
    expect(themesInText("Russia and Ukraine ceasefire talks in the Black Sea")).toEqual([
      "russia-ukraine",
    ]);
    expect(themesInText("China tariffs on rare earth exports")).toEqual(["china-trade"]);
    expect(themesInText("European LNG terminal outage")).toEqual(["europe-energy"]);
  });

  it("여러 사안이 한 문장에 있으면 사전 순서대로 돌려준다", () => {
    expect(themesInText("Iran oil and China tariffs")).toEqual(["middle-east", "china-trade"]);
  });

  it("낱말 안에 우연히 들어간 글자로 걸리지 않는다", () => {
    // 오만은 지금 사전에 없다. 회의 장소로만 나오는 나라는 붙이지 않는다
    expect(themesInText("Will the meeting in Oman continue?")).toEqual([]);
    // 'eu'가 'europe' 안에서 걸려도 결과는 유럽 하나다
    expect(themesInText("Europe")).toEqual(["europe-energy"]);
    expect(themesInText("neutral statement")).toEqual([]);
    expect(themesInText("suezmax tanker rates")).toEqual([]);
  });

  it("관계없는 글에는 아무 사안도 붙지 않는다", () => {
    expect(themesInText("Will the Fed raise rates in January?")).toEqual([]);
    expect(themesInText("")).toEqual([]);
  });
});

describe("사안별 시세 칩", () => {
  it("사안마다 정해진 심볼만 싣는다", () => {
    const feed = buildCommodityFeed(["middle-east"], QUOTES);
    expect(feed.ok).toBe(true);
    expect(feed.groups).toHaveLength(1);
    expect(feed.groups[0]!.chips.map((chip) => chip.symbol)).toEqual(["BZ=F", "CL=F"]);
    expect(feed.groups[0]!.chips[0]!.changePercent).toBe(3.2);
    expect(feed.groups[0]!.chips[0]!.label).toEqual({ ko: "브렌트유", en: "Brent" });
  });

  it("등락을 못 읽은 심볼은 빼고, 칩이 없어진 사안도 뺀다", () => {
    const feed = buildCommodityFeed(["china-trade", "russia-ukraine"], QUOTES);
    expect(feed.groups.map((group) => group.theme)).toEqual(["russia-ukraine"]);
    expect(feed.groups[0]!.chips[0]!.changePercent).toBe(-0.8);
    expect(feed.notes).toEqual([]);
  });

  it("시세가 아예 없으면 ok:false와 사유만 준다", () => {
    const feed = buildCommodityFeed(["middle-east"], []);
    expect(feed.ok).toBe(false);
    expect(feed.groups).toEqual([]);
    expect(feed.notes[0]).toContain("원자재 시세");
  });

  it("사안은 걸렸는데 그 심볼 시세가 없으면 사유를 남긴다", () => {
    const feed = buildCommodityFeed(["china-trade"], QUOTES);
    expect(feed.ok).toBe(false);
    expect(feed.notes[0]).toContain("붙일 원자재 시세가 없습니다");
  });

  it("사전의 모든 사안이 실제 심볼·이름을 갖고 있다", () => {
    for (const theme of COMMODITY_THEMES) {
      expect(theme.symbols.length).toBeGreaterThan(0);
      for (const symbol of theme.symbols) {
        expect(COMMODITY_LABELS[symbol].ko.length).toBeGreaterThan(0);
        expect(COMMODITY_LABELS[symbol].en.length).toBeGreaterThan(0);
      }
      expect(theme.keywords.length).toBeGreaterThan(0);
    }
  });
});
