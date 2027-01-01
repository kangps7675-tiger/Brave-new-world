import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const board = readFileSync("src/components/globe/TraderSituationBoard.tsx", "utf8");
const comp = readFileSync("src/components/globe/traderWall/TraderFlashReaction.tsx", "utf8");

describe("TraderFlashReaction 배선", () => {
  it("금융 배너 바로 아래에 서고 월 히스토리를 그대로 쓴다", () => {
    expect(board.indexOf("<TraderFlashBanner")).toBeLessThan(board.indexOf("<TraderFlashReaction"));
    expect(board).toContain("history={wallHistory}");
  });
  it("원인 단정 없이 문구를 달고 호출이 없으며 월 전체를 다시 그리지 않는다", () => {
    expect(comp).toContain("원인은 확인하지 않음");
    expect(comp).not.toMatch(/fetch\(|translate|claude/i);
    expect(board).not.toMatch(/setNow/);
  });
});
