import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const desk = readFileSync("src/components/globe/LiveFlashDesk.tsx", "utf8");

describe("속보 갈래는 들어온 순서대로 한 줄기로 쌓인다", () => {
  it("분류·판정으로 나누지 않고 최신순으로 정렬한다", () => {
    expect(desk).toContain('if (feedKind === "flash")');
    expect(desk).toContain(".sort((a, b) => b.at - a.at)");
    expect(desk).toContain('key: "stream", cat: null');
  });

  it("예측시장 연동 묶음은 맨 위에 두고 한 줄기에는 머리글을 그리지 않는다", () => {
    expect(desk).toContain("...pinnedGroup");
    expect(desk).toContain("{g.cat ? (");
  });
});
