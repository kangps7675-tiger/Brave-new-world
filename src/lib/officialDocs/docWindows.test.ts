import { describe, expect, it } from "vitest";
import type { PolledDoc } from "./matchPolled";
import { DEFAULT_DOC_ROWS, MAX_DOC_DAYS, MAX_DOC_ROWS, STANDING_DOC_DAYS, mergeDocLists, recentDocsQuery, standingDocsQuery } from "./docWindows";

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
  it("API 조회 상한은 10년·400행 — 라우트가 아니라 이 모듈이 갖는다(라우트는 상수를 export할 수 없다)", () => {
    expect(MAX_DOC_DAYS).toBe(3650);
    expect(MAX_DOC_ROWS).toBe(400);
    expect(DEFAULT_DOC_ROWS).toBe(150);
    // 메일 1차 자료 목록은 10년 창을 훑는다(몇십 년 전 조약은 브리핑 분야의 「과거 근거」 자리가 고른다)
    expect(STANDING_DOC_DAYS).toBe(3650);
  });

  it("최근 창과 서 있는 규범 창(나이 제한 없음)을 같은 주소 규칙으로 부른다", () => {
    expect(recentDocsQuery(90)).toBe("/api/official-docs?days=90");
    expect(standingDocsQuery()).toContain("standing=1");
    expect(standingDocsQuery()).not.toContain("days=");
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
