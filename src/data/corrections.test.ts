import { describe, expect, it } from "vitest";
import { CORRECTIONS } from "./corrections";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

describe("정정 기록 자료", () => {
  it("id가 겹치지 않는다", () => {
    const ids = CORRECTIONS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("날짜 형식과 상태가 맞는다", () => {
    for (const c of CORRECTIONS) {
      expect(c.foundOn).toMatch(DATE);
      if (c.status === "fixed") expect(c.fixedOn).toMatch(DATE);
      else expect(c.fixedOn).toBeNull();
      if (c.fixedOn) expect(c.fixedOn >= c.foundOn).toBe(true);
    }
  });
  it("최신 발견순으로 위에 둔다", () => {
    const days = CORRECTIONS.map((c) => c.foundOn);
    expect([...days].sort().reverse()).toEqual(days);
  });
  it("모든 칸이 두 언어로 채워져 있다", () => {
    for (const c of CORRECTIONS) {
      for (const field of [c.title, c.whatShown, c.why, c.action]) {
        expect(field.ko.trim().length).toBeGreaterThan(10);
        expect(field.en.trim().length).toBeGreaterThan(10);
      }
    }
  });
  it("PR 번호나 코드 이름을 싣지 않는다", () => {
    for (const c of CORRECTIONS) {
      const text = JSON.stringify(c);
      expect(text).not.toMatch(/#\d{2,4}\b|\.tsx?\b|pickLandingCase/);
    }
  });
});
