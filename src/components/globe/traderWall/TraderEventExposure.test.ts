import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const board = readFileSync("src/components/globe/TraderSituationBoard.tsx", "utf8");
const comp = readFileSync("src/components/globe/traderWall/TraderEventExposure.tsx", "utf8");

describe("TraderEventExposure 배선", () => {
  it("금융 배너와 같은 속보면 중복으로 그리지 않고 배너 바로 아래에 선다", () => {
    expect(board).toContain("hero.id !== flashHero?.id");
    expect(board.indexOf("<TraderFlashBanner")).toBeLessThan(board.indexOf("<TraderEventExposure"));
  });
  it("인과 단정 없이 참고 문구를 항상 달고 네트워크·번역 호출이 없다", () => {
    expect(comp).toContain("원인 미확인");
    expect(comp).toContain("투자 권유 아님");
    expect(comp).not.toMatch(/fetch\(|translate|claude/i);
  });
});
