import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import { docKey, hitsOf, newsHaystack, scoreAxisNews } from "./match";
import { COUNTRY_PROFILE_BY_CODE } from "./profiles";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

/** 고르는 규칙 자체 — 낱말 경계와 주소 중복 */

const NOW = Date.parse("2026-12-08T01:00:00Z");

function news(title: string, titleKo?: string): NewsStreamItem {
  return {
    id: title,
    title,
    titleKo,
    link: `https://example.com/${encodeURIComponent(title)}`,
    source: "Example",
    pubDate: new Date(NOW - 3_600_000).toISOString(),
    theater: "china-taiwan",
    trustTier: 1,
  };
}

describe("낱말 찾기", () => {
  it("영문 약칭은 낱말 경계로 찾는다 — pla가 plans에 걸리지 않는다", () => {
    expect(hitsOf("the plans are ready", ["pla"])).toEqual([]);
    expect(hitsOf("pla aircraft crossed the line", ["pla"])).toEqual(["pla"]);
    expect(hitsOf("explain the drill", ["pla", "drill"])).toEqual(["drill"]);
  });

  it("한글 낱말은 글자 그대로 찾는다", () => {
    expect(hitsOf("유조선이 호르무즈에서 피격", ["호르무즈", "유조선"])).toEqual(["호르무즈", "유조선"]);
  });

  it("대소문자를 가리지 않고, 같은 낱말은 한 번만 센다", () => {
    expect(hitsOf("Hormuz and HORMUZ", ["hormuz", "Hormuz"])).toEqual(["hormuz"]);
  });
});

describe("소식 고르기", () => {
  const axis = COUNTRY_PROFILE_BY_CODE.TW.axes[0];

  it("그 갈래 낱말이 하나도 없으면 붙이지 않는다", () => {
    const scored = scoreAxisNews([news("Vietnam seeks trade deal with Washington")], axis, NOW);
    expect(scored).toHaveLength(0);
  });

  it("방공식별구역 소식은 붙는다", () => {
    const scored = scoreAxisNews([news("Taiwan says PLA aircraft crossed ADIZ")], axis, NOW);
    expect(scored).toHaveLength(1);
  });

  it("다른 전선의 소식은 그 갈래 낱말이 둘 이상일 때만 온다", () => {
    const global = { ...news("Taiwan chip makers watch US export control"), theater: "global" as const };
    expect(scoreAxisNews([global], axis, NOW)).toHaveLength(0);
    const tw = { ...news("Taiwan and PLA drill"), theater: "global" as const };
    expect(scoreAxisNews([tw], axis, NOW)).toHaveLength(1);
  });

  it("제목과 번역 제목을 함께 본다", () => {
    const scored = scoreAxisNews([news("PLA drill near Taiwan", "대만 근처 중국군 훈련")], axis, NOW);
    expect(scored[0].hits.length).toBeGreaterThan(1);
    expect(newsHaystack(news("A", "가")).includes("가")).toBe(true);
  });
});

describe("문서 열쇠", () => {
  it("주소의 대소문자만 다른 사본은 같은 문서로 본다", () => {
    const base: PolledDoc = {
      id: "1",
      issuerId: "tw",
      kind: "statement",
      weight: "normal",
      title: "PLA activities",
      url: "https://www.mnd.gov.tw/En/News/PLAAct/88403",
      publishedAt: "2026-12-07",
      summary: "",
      tags: "",
      feed: "tw",
      agency: "MND",
    };
    const copy = { ...base, id: "2", url: "https://www.mnd.gov.tw/en/News/PLAAct/88403" };
    expect(docKey(base)).toBe(docKey(copy));
  });
});
