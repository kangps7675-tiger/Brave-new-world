import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reuseIfSame } from "./useStableArray";

describe("reuseIfSame", () => {
  const a = { id: "a" };
  const b = { id: "b" };

  it("원소가 모두 같은 참조면 이전 배열을 돌려준다", () => {
    const prev = [a, b];
    expect(reuseIfSame(prev, [a, b])).toBe(prev);
  });

  it("빈 배열끼리도 이전 것을 돌려준다", () => {
    const prev: unknown[] = [];
    expect(reuseIfSame(prev, [])).toBe(prev);
  });

  it("길이가 다르면 새 배열이다", () => {
    const next = [a];
    expect(reuseIfSame([a, b], next)).toBe(next);
  });

  it("같은 값을 복사한 객체는 같은 것으로 보지 않는다", () => {
    const next = [{ id: "a" }, b];
    expect(reuseIfSame([a, b], next)).toBe(next);
  });

  it("이전 값이 없으면 새 배열이다", () => {
    const next = [a];
    expect(reuseIfSame(undefined, next)).toBe(next);
  });
});

describe("Neptun 화면 안 위협 목록", () => {
  it("useStableArray로 감싸서 마커 배열이 카메라 이동마다 새로 만들어지지 않는다", () => {
    const src = readFileSync("src/components/globe/hooks/useNeptunGlobeLayer.ts", "utf8");
    expect(src).toContain("const visibleNeptunThreats = useStableArray(visibleNeptunThreatsRaw)");
    expect(src).toContain("const visibleNeptunArchived = useStableArray(visibleNeptunArchivedRaw)");
  });
});
