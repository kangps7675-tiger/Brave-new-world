import { describe, expect, it } from "vitest";
import type { PolledDoc } from "./matchPolled";
import { STANDING_DOC_DAYS, mergeDocLists, recentDocsQuery, standingDocsQuery } from "./docWindows";

const doc = (id: string): PolledDoc =>
  ({
    id,
    issuerId: "us",
    kind: "statement",
    title: id,
    url: `https://gov.test/${id}`,
    publishedAt: "2026-12-01",
    summary: "",
    tags: "",
    feed: "f",
    agency: "",
  }) as PolledDoc;

describe("공식 문서를 받는 두 창", () => {
  it("최근 창과 몇 해 전 조약 창(10년)을 같은 주소 규칙으로 부른다", () => {
    expect(recentDocsQuery(90)).toBe("/api/official-docs?days=90");
    expect(standingDocsQuery()).toContain(`days=${STANDING_DOC_DAYS}`);
    expect(standingDocsQuery()).toContain("kinds=treaty,joint-statement");
    expect(standingDocsQuery()).toContain("limit=200");
  });

  it("두 목록을 합칠 때 같은 문서는 최근 목록의 것을 남긴다(번역 칸이 찼을 수 있다)", () => {
    const recent = [{ ...doc("a"), titleKo: "가" }];
    const standing = [doc("a"), doc("b")];
    const merged = mergeDocLists(recent, standing);
    expect(merged.map((d) => d.id)).toEqual(["a", "b"]);
    expect(merged[0]!.titleKo).toBe("가");
  });
});
