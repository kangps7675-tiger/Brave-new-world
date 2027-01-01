import { describe, expect, it } from "vitest";
import { splitSentences, summarizeArticleBody } from "./articleDigest";

describe("summarizeArticleBody", () => {
  it("본문 앞 문장 3개를 원문 순서대로 고른다", () => {
    const d = summarizeArticleBody(
      "이란 해군이 유조선 통항을 막았다고 발표했다. 미 국방부는 확인하지 않았다. 유가는 장중 2.5% 올랐다. 네 번째 문장은 뺀다.",
    );
    expect(d.points).toHaveLength(3);
    expect(d.points[0]).toContain("이란 해군");
    expect(d.points.join(" ")).not.toContain("네 번째");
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
    expect(summarizeArticleBody("")).toEqual({ points: [], quotes: [] });
    expect(summarizeArticleBody("짧다.")).toEqual({ points: [], quotes: [] });
    expect(summarizeArticleBody(null)).toEqual({ points: [], quotes: [] });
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
  });
});
