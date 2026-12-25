import { describe, expect, it } from "vitest";
import { majorOobNodeById } from "@/data/majorMilitaryOob";
import {
  matchOobActivity,
  oobActivityTokens,
  oobActivityTokensWithAncestry,
} from "@/lib/majorOobActivity";

describe("편제 지휘부 ↔ 실시간 속보 매칭", () => {
  it("지휘부 이름·약어·본부 지명에서 고유 토큰을 만든다", () => {
    const node = majorOobNodeById("us-7fleet")!;
    const tokens = oobActivityTokens(node);
    expect(tokens).toEqual(expect.arrayContaining(["yokosuka", "요코스카", "7함대", "seventh", "7th"]));
    // 일반 명사는 토큰이 아니다
    expect(tokens).not.toContain("fleet");
    expect(tokens).not.toContain("함대");
    expect(tokens).not.toContain("일본");
    // 상위 지휘부(태평양함대) 토큰도 포함
    expect(oobActivityTokensWithAncestry("us-7fleet")).toEqual(expect.arrayContaining(["pacific", "pacflt"]));
  });

  it("지휘부 이름이나 본부 지명이 걸리는 군사 이동 기사만 낸다", () => {
    const items = [
      {
        id: "it-1",
        title: "US 7th Fleet carrier strike group deploys from Yokosuka",
        at: 200,
        place: "요코스카",
        url: "https://example.com/1",
      },
      {
        id: "it-2",
        title: "미 제7함대 전단 서태평양 전개",
        at: 100,
        place: "서태평양",
      },
      {
        id: "it-3",
        title: "Bank of Korea cuts rates by 50 basis points",
        at: 300,
        place: "서울",
      },
      {
        id: "it-4",
        title: "Yokosuka city festival draws crowds",
        at: 400,
        place: "요코스카",
      },
    ];
    const out = matchOobActivity(["us-7fleet"], items);
    expect(out.map((o) => o.itemId)).toEqual(["it-1", "it-2"]);
    expect(out[0]!.kind).toBe("naval");
    expect(out[0]!.matched.length).toBeGreaterThan(0);
  });

  it("규칙에 걸리지 않으면 빈 배열 — 가짜 동향을 만들지 않는다", () => {
    expect(
      matchOobActivity(["us-7fleet"], [
        { id: "x", title: "Local election results announced", at: 1, place: "서울" },
      ]),
    ).toEqual([]);
    expect(matchOobActivity(["unknown-node"], [{ id: "x", title: "7th Fleet deploys", at: 1, place: "" }])).toEqual([]);
  });

  it("최신순으로 자르고 limit을 지킨다", () => {
    const items = Array.from({ length: 8 }, (_, i) => ({
      id: `i${i}`,
      title: `US Seventh Fleet deploys patrol ${i}`,
      at: i,
      place: "태평양",
    }));
    const out = matchOobActivity(["us-7fleet"], items, 3);
    expect(out).toHaveLength(3);
    expect(out.map((o) => o.at)).toEqual([7, 6, 5]);
  });
});
