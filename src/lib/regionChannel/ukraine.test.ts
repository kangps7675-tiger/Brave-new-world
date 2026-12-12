import { describe, expect, it } from "vitest";
import { UKRAINE_CHANNEL } from "./ukraine";

describe("우크라이나 채널 설정", () => {
  it("자료 밀도 등급과 그 한계를 함께 적는다", () => {
    expect(UKRAINE_CHANNEL.density.grade).toBe("A");
    expect(UKRAINE_CHANNEL.density.note).toContain("교전의 강도나 피해 규모는 알 수 없습니다");
  });

  it("아직 없는 기능은 준비 중 목록에만 있고 소개 문구에는 없다", () => {
    expect(UKRAINE_CHANNEL.comingSoon.length).toBeGreaterThan(0);
    expect(UKRAINE_CHANNEL.intro).not.toMatch(/속보|양측 주장/);
  });
});
