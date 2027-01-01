import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { theatersForZoom } from "./conflictTheaterZoom";

const ALL = ["ukraine", "iran", "taiwan", "korea", "kuril", "baltic"] as const;
const FOUR = new Set<(typeof ALL)[number]>(["ukraine", "iran", "taiwan", "korea"]);

describe("확대하면 전장 필터가 풀린다", () => {
  it("지구·대륙 단계에서는 켜 둔 전장만 쓴다", () => {
    expect(theatersForZoom(FOUR, ALL, "global")).toBe(FOUR);
    expect(theatersForZoom(FOUR, ALL, "continent")).toBe(FOUR);
  });

  it("지역·근접·마을 단계에서는 모든 전장이 들어온다", () => {
    for (const tier of ["regional", "near", "village"] as const) {
      expect([...theatersForZoom(FOUR, ALL, tier)].sort()).toEqual([...ALL].sort());
    }
  });

  it("같은 단계에서 여러 번 불러도 같은 집합 참조를 돌려준다", () => {
    const a = theatersForZoom(FOUR, ALL, "regional");
    const b = theatersForZoom(FOUR, ALL, "near");
    expect(b).toBe(a);
    expect(theatersForZoom(FOUR, ALL, "global")).toBe(FOUR);
  });
});

describe("확대 해제는 지도 속성을 새로 만들지 않는다", () => {
  const hook = readFileSync("src/components/globe/hooks/useIncidentMarkers.ts", "utf8");

  it("전장 필터 해제 계산은 conflictEventMarkers useMemo 안에서만 부른다", () => {
    const calls = hook.match(/theatersForZoom\(/g) ?? [];
    expect(calls).toHaveLength(1);
    const start = hook.indexOf("const conflictEventMarkers = useMemo");
    const end = hook.indexOf("}, [", start);
    const body = hook.slice(start, end);
    expect(body).toContain("theatersForZoom(");
  });

  it("그 useMemo의 입력에는 단계 이름(globeLod.tier)만 있고 새 객체가 들어가지 않는다", () => {
    const start = hook.indexOf("const conflictEventMarkers = useMemo");
    const depsStart = hook.indexOf("}, [", start);
    const depsEnd = hook.indexOf("]);", depsStart);
    const deps = hook.slice(depsStart, depsEnd);
    expect(deps).toContain("globeLod.tier");
    expect(deps).not.toMatch(/theatersForZoom|new Set|\[\]|\{/);
  });
});
