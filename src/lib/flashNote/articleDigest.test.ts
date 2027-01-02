import { describe, expect, it } from "vitest";
import { splitSentences, summarizeArticleBody } from "./articleDigest";

describe("summarizeArticleBody", () => {
  it("첫 문장은 늘 넣고, 수치·발표가 있는 문장을 점수로 골라 원문 순서로 세운다", () => {
    const filler = Array.from({ length: 5 }, (_, i) => `배경 설명 문장 번호 ${"가".repeat(i + 3)} 정도의 일반적인 내용이다.`).join(" ");
    const d = summarizeArticleBody(
      `이란 해군이 유조선 통항을 막았다고 발표했다. ${filler} 미 국방부는 확인하지 않았다고 밝혔다. 유가는 장중 2.5% 올라 배럴당 84달러가 됐다.`,
    );
    expect(d.points.length).toBeLessThanOrEqual(5);
    expect(d.points[0]).toContain("이란 해군");
    expect(d.points.join(" ")).toContain("미 국방부는 확인하지 않았다고 밝혔다");
    expect(d.points.join(" ")).toContain("2.5%");
    expect(d.roles[0]).toBe("lead");
    expect(d.roles).toContain("statement");
    expect(d.roles).toContain("figure");
  });
  it("수치에만 형광펜 표시를 단다", () => {
    const d = summarizeArticleBody("유가는 장중 2.5% 올라 배럴당 84달러가 됐다. 다른 문장도 충분히 길게 하나 더 붙인다.");
    expect(d.points[0]).toContain("**2.5%**");
    expect(d.points[0]!.replace(/\*\*/g, "")).toContain("유가는 장중 2.5% 올라");
  });
  it("저작권·구독 안내 문장은 요점에서 뺀다", () => {
    const d = summarizeArticleBody("이란이 해협 봉쇄를 발표했다고 보도했다. Subscribe to our newsletter for more updates today.");
    expect(d.points.join(" ")).not.toContain("Subscribe");
  });
  it("소수점과 U.S. 약어에서 문장을 끊지 않는다", () => {
    expect(splitSentences("Oil rose 2.5% on Monday. The U.S. said it was ready.")).toHaveLength(2);
  });
  it("따옴표 발언은 15낱말 이하로 자른다", () => {
    const long = Array.from({ length: 25 }, (_, i) => `word${i}`).join(" ");
    const d = summarizeArticleBody(`The minister said “${long}” in a statement on Monday morning.`);
    expect(d.quotes).toHaveLength(1);
    expect(d.quotes[0]!.replace("…", "").trim().split(" ")).toHaveLength(15);
  });
  it("본문이 없거나 너무 짧으면 줄을 만들지 않는다", () => {
    expect(summarizeArticleBody("")).toEqual({ points: [], roles: [], quotes: [] });
    expect(summarizeArticleBody("짧다.")).toEqual({ points: [], roles: [], quotes: [] });
    expect(summarizeArticleBody(null)).toEqual({ points: [], roles: [], quotes: [] });
  });
  it("주소는 걷어 낸다", () => {
    const d = summarizeArticleBody("자세한 내용은 https://example.com/a 를 보라. 이란이 발표했다고 밝혔다.");
    expect(d.points.join(" ")).not.toContain("http");
  });
});

import { buildFlashNote } from "./buildFlashNote";
describe("노트 연결", () => {
  it("본문이 여러 문장이면 무슨 일 칸에 요점 줄이 붙고 제목 줄은 첫 요점만 든다", () => {
    const item = {
      id: "x", title: "제목", titleEn: "Title", source: "rss", sourceLabel: "테스트", at: 1,
      detail: "이란 해군이 유조선 통항을 막았다고 발표했다. 미 국방부는 확인하지 않았다. 유가는 장중 2.5% 올랐다.",
    } as never;
    const note = buildFlashNote({
      item,
      verdict: { info: { verdict: "nodata", sources: [], independentCount: 0 } } as never,
      claim: { targetClaim: { claim: "" }, rows: [], nextChecks: [] } as never,
      evidence: [],
      en: false,
    });
    const what = note.sections.find((s) => s.id === "what")!;
    expect(what.entries[0]!.summary).toBe("이란 해군이 유조선 통항을 막았다고 발표했다.");
    expect(what.entries.map((e) => e.id)).toEqual(expect.arrayContaining(["what-point-2", "what-point-3"]));
    expect(what.entries.find((e) => e.id === "what-point-3")!.headline).toBe("수치·규모");
  });
});
