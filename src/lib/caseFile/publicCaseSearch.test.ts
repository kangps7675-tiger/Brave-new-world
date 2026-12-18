import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { searchPublicCases, type PublicCaseListItem } from "./publicCaseSearch";

const item = (id: string, title: string | null, verdict = "confirmed"): PublicCaseListItem => ({
  id,
  title,
  verdict,
  eventType: "strike",
  updatedAt: "2026-12-18T00:00:00.000Z",
});

const ITEMS = [
  item("case_aaaaaa1", "하르키우 병원 피격"),
  item("case_aaaaaa2", "흑해 곡물선 통항 중단", "partial"),
  item("case_aaaaaa3", null),
  item("bad id!", "하르키우 잘못된 번호"),
];

describe("searchPublicCases", () => {
  it("두 글자 미만이면 비운다", () => {
    expect(searchPublicCases(ITEMS, "하")).toEqual([]);
  });

  it("제목에 든 낱말로 찾고 판정 이름을 힌트에 적는다", () => {
    const hits = searchPublicCases(ITEMS, "하르키우");
    expect(hits).toHaveLength(1);
    expect(hits[0].href).toBe("/case/case_aaaaaa1");
    expect(hits[0].hint.ko).toBe("사건 파일 · 확인");
  });

  it("제목이 없거나 번호 꼴이 아닌 사건은 거른다", () => {
    expect(searchPublicCases(ITEMS, "잘못된")).toEqual([]);
  });

  it("앞에서 시작하는 제목이 중간에 든 제목보다 먼저 나온다", () => {
    const items = [item("case_bbbbbb1", "큰 곡물선 사고"), item("case_bbbbbb2", "곡물선 피격")];
    expect(searchPublicCases(items, "곡물선").map((h) => h.id)).toEqual([
      "case:case_bbbbbb2",
      "case:case_bbbbbb1",
    ]);
  });

  it("한도를 넘기지 않는다", () => {
    const many = Array.from({ length: 9 }, (_, i) => item(`case_cccccc${i}`, `곡물선 ${i}`));
    expect(searchPublicCases(many, "곡물선", 3)).toHaveLength(3);
  });
});

describe("공개 표시 배선", () => {
  const read = (p: string) => readFileSync(p, "utf8");

  it("목록 쿼리는 공개 사건만 읽는다", () => {
    expect(read("src/lib/caseFile/store.ts")).toContain(".where(eq(cases.isPublic, 1))");
  });

  it("공개 목록 API는 근거·본문 칸을 고르지 않는다", () => {
    const store = read("src/lib/caseFile/store.ts");
    const list = store.slice(store.indexOf("export async function listPublicCases"));
    expect(list.slice(0, list.indexOf("setCasePublic"))).not.toContain("snapshotJson");
  });

  it("공개 표시를 바꾸는 API는 편집자 키를 먼저 본다", () => {
    const route = read("src/app/api/cases/[id]/public/route.ts");
    expect(route.indexOf("authorizeCaseEditor")).toBeGreaterThan(-1);
    expect(route.indexOf("authorizeCaseEditor")).toBeLessThan(route.indexOf("setCasePublic("));
  });

  it("마이그레이션은 기본값 0(비공개)이다", () => {
    expect(read("drizzle/0057_case_public_flag.sql")).toContain("DEFAULT 0");
  });

  it("검색창이 공개 사건 줄을 바로가기에 합친다", () => {
    expect(read("src/components/HoverNav.tsx")).toContain("searchPublicCases(publicCases, query, 4)");
  });
});
