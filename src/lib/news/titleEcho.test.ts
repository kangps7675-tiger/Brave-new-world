import { describe, expect, it } from "vitest";
import { isTitleEchoSummary } from "@/lib/news/titleEcho";

describe("isTitleEchoSummary (15차 점검)", () => {
  it("구글 뉴스 「제목 매체」 요약은 되풀이로 본다", () => {
    expect(
      isTitleEchoSummary(
        "Netflix Stock Has Lost About a Third of Its Value in 2026. Here's Where I Think It Finishes 2027. The Motley Fool",
        "Netflix Stock Has Lost About a Third of Its Value in 2026. Here's Where I Think It Finishes 2027.",
        ["The Motley Fool", "The Motley Fool"],
      ),
    ).toBe(true);
    expect(isTitleEchoSummary("Shell jettisons $3 billion worth of wind and solar Upstream Online", "Shell jettisons $3 billion worth of wind and solar - Upstream Online")).toBe(true);
  });
  it("제목 뒤에 실제 내용이 이어지면 남긴다", () => {
    expect(
      isTitleEchoSummary(
        "Treasury yields were little changed while European counterparts mostly edged higher.",
        "Treasurys Steady, European Bond Yields Mostly Higher Ahead of U.S. Data",
        ["WSJ Markets"],
      ),
    ).toBe(false);
    expect(
      isTitleEchoSummary("Oil falls as Trump plays down strike, analysts say supply risks remain elevated", "Oil falls as Trump plays down strike", ["WSJ"]),
    ).toBe(false);
  });
});

describe("isTitleEchoSummary — 매체 이름을 모르면 이어진 내용으로 본다", () => {
  it("제목에 몇 낱말 덧붙인 요약은 남긴다", () => {
    expect(isTitleEchoSummary("Russia strikes Kyiv overnight killing two", "Russia strikes Kyiv")).toBe(false);
  });
});
