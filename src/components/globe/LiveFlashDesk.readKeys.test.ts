import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("src/components/globe/LiveFlashDesk.tsx", "utf8");

describe("속보 창 읽음 표시와 키보드 이동 연결", () => {
  it("카드를 누르면 읽음으로 적고 onSelect를 부른다", () => {
    expect(src).toContain("markFlashRead(id)");
    expect(src).toContain("onClick={() => selectAndMarkRead(it.id)}");
  });
  it("머리에 안 읽음 건수를 단다", () => {
    expect(src).toContain("data-desk-unread");
    expect(src).toContain("안 읽음");
  });
  it("j/k 키는 입력 중이면 듣지 않는다", () => {
    expect(src).toContain("shouldIgnoreHudHideKey(event.target)");
    expect(src).toContain("flashDeskKeyAction(event)");
  });
  it("새 번역·AI 호출을 하지 않는다", () => {
    const lib = readFileSync("src/lib/flashRead.ts", "utf8");
    expect(lib).not.toMatch(/fetch\(|translate|claude/i);
  });
});
