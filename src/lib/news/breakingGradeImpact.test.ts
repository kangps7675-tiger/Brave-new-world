import { describe, expect, it } from "vitest";
import { computeBreakingGrade } from "@/lib/news/breakingGrade";
import type { NewsStreamItem } from "@/lib/news/types";

function item(over: Partial<NewsStreamItem> & Pick<NewsStreamItem, "title">): NewsStreamItem {
  return {
    id: "n1",
    link: "https://example.com/n1",
    source: "Reuters",
    pubDate: new Date().toISOString(),
    theater: "global",
    trustTier: 1,
    ...over,
  };
}

const impactOf = (over: Partial<NewsStreamItem> & Pick<NewsStreamItem, "title">) =>
  computeBreakingGrade(item(over), [item(over)], 10).axes.impact;

/**
 * 2026-12-29 — 충격 점수의 거짓친구·경제 피드 보강.
 * «trade war»·«shipping rates»·«NATO summit ends»와 economy 피드의 지정학 낱말이
 * 충격 2~4로 올라가 A급 Hero·Flash 후보가 되던 자리.
 */
describe("속보 등급 충격 점수 — 경제·시장 제목의 지정학 충격어 무시", () => {
  it("economy 피드는 제목에 전쟁·미사일·초크포인트 낱말이 있어도 지정학 충격어를 쓰지 않는다", () => {
    expect(impactOf({ title: "Russian missile strike kills 12 in Kyiv", feedTopic: "economy" })).toBe(1);
    expect(impactOf({ title: "Red Sea tanker attack halts shipping", feedTopic: "economy" })).toBe(1);
    expect(
      impactOf({ title: "Russian missile strike kills 12 in Kyiv", feedTopic: "economy", theater: "russia-ukraine" }),
    ).toBe(1);
  });

  it("경제 피드가 아니어도 «무역 전쟁·관세 급등»은 충격 3이 아니다", () => {
    expect(impactOf({ title: "Trade war escalates as tariffs surge" })).toBeLessThanOrEqual(1);
    expect(impactOf({ title: "Tariff war deepens as prices surge" })).toBeLessThanOrEqual(1);
  });

  it("«Red Sea shipping rates plunge» 같은 운임·시세 기사는 초크포인트 충격(4)이 아니다", () => {
    expect(impactOf({ title: "Red Sea shipping rates plunge" })).toBeLessThanOrEqual(1);
    expect(impactOf({ title: "Suez Canal freight rates tumble" })).toBeLessThanOrEqual(1);
    // 군사 사건이 함께면 운임 기사가 아니라 지정학 충격이다
    expect(impactOf({ title: "Red Sea tanker attack halts shipping" })).toBe(4);
  });

  it("«NATO summit ends»는 동맹 충격(2)이 아니다", () => {
    expect(impactOf({ title: "NATO summit ends" })).toBe(0);
    expect(impactOf({ title: "G7 summit concludes with joint statement" })).toBe(0);
  });

  it("통신사·보험사 carrier는 항모 충격이 아니다", () => {
    expect(impactOf({ title: "Telecom carrier earnings beat forecasts" })).toBeLessThanOrEqual(1);
    expect(impactOf({ title: "Aircraft carrier strike group deploys to Pacific" })).toBeGreaterThanOrEqual(2);
  });

  it("정상 회귀 — 지정학 사건과 훈련 문맥은 그대로 점수를 받는다", () => {
    expect(impactOf({ title: "Russian missile strike kills 12 in Kyiv" })).toBe(3);
    expect(impactOf({ title: "Hormuz blockade announced by Iran" })).toBe(4);
    expect(impactOf({ title: "NATO begins large live-fire exercise in the Baltic" })).toBeGreaterThanOrEqual(2);
    expect(impactOf({ title: "Russian drone violates Lithuanian airspace" })).toBeGreaterThanOrEqual(3);
  });
});
