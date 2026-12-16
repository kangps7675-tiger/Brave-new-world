import { describe, expect, it } from "vitest";
import { isRelevantKalshiEvent, kalshiCues } from "@/lib/kalshi/filter";

/**
 * Kalshi 목록에 올릴 사건인지 — 스포츠·연예·일기예보·수학 문제와 미국 주 단위 선거를
 * 걷어내고, 지정학·거시와 닿는 말이 실제로 있는 사건만 남기는지 본다.
 */

describe("kalshiCues", () => {
  it("지정학 사건은 geo로 잡는다", () => {
    expect(kalshiCues("Will the Strait of Hormuz have zero transits again?", { category: "Politics", eventTicker: "KXHORMUZZERO-28JAN01" })).toContain("geo");
    expect(kalshiCues("US-Iran nuclear deal?", { category: "Politics" })).toContain("geo");
    expect(kalshiCues("Who will officially lead Venezuela at the end of 2026?", { category: "Politics" })).toContain("geo");
  });

  it("거시 사건은 macro로 잡는다", () => {
    expect(kalshiCues("Fed funds rate at end of 2027", { category: "Economics" })).toContain("macro");
    expect(kalshiCues("CPI YoY in December", { category: "Economics" })).toContain("macro");
  });

  it("스포츠·연예·일기예보 갈래는 말이 걸려도 올리지 않는다", () => {
    expect(kalshiCues("Seattle wins 3rd Period by over 4.5 goals", { category: "Sports" })).toEqual([]);
    expect(kalshiCues("Grand Theft Auto VII Release Date", { category: "Entertainment" })).toEqual([]);
    expect(kalshiCues("Will it rain in New York on Friday?", { category: "Climate and Weather" })).toEqual([]);
  });

  it("미국 주 선거구·대선 경선 사건은 코드로 걷어낸다", () => {
    expect(kalshiCues("Vermont Senate Lamoille winner?", { category: "Elections", eventTicker: "KXSTATELEGVT-28NOV07VTSLAM" })).toEqual([]);
    expect(kalshiCues("Iowa Democratic presidential caucus winner?", { category: "Elections", eventTicker: "KXDPRESPRIMARY-28IA" })).toEqual([]);
  });

  it("사안어가 하나도 없으면 올리지 않는다", () => {
    expect(isRelevantKalshiEvent("Will NYC ban boiling live lobsters?", { category: "Politics" })).toBe(false);
    expect(isRelevantKalshiEvent("Which bills will become law this year?", { category: "Politics" })).toBe(false);
  });

  it("짧은 표기가 다른 단어 안에 들어간 것을 사안으로 세지 않는다", () => {
    // "oil"이 "boiling"에, "iran"이 다른 단어에 우연히 걸리면 안 된다
    expect(kalshiCues("Will NYC ban boiling live lobsters?", { category: "Politics" })).toEqual([]);
    expect(kalshiCues("Will the Texas legislature convene?", { category: "Politics" })).toEqual([]);
  });
});
