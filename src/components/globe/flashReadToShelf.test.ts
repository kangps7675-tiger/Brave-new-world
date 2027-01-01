import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const desk = readFileSync("src/components/globe/LiveFlashDesk.tsx", "utf8");
const sheet = readFileSync("src/components/BottomIntelStack.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

describe("읽은 속보는 아래로 떨어져 하단 서랍 속보 탭에 쌓인다", () => {
  it("우측 카드를 누르면 읽음 표시와 함께 선반에 쌓고, 떨어지는 동안만 목록에 둔다", () => {
    expect(desk).toContain("pushFlashShelf(it)");
    expect(desk).toContain("selectAndMarkRead(it)");
    expect(desk).toContain("if (shelvedIds.has(it.id)) return false;");
    expect(desk).toContain('falling.has(it.id) ? "desk-card-fall" : ""');
    // 모션을 줄이는 화면은 떨어지는 모션 없이 바로 빠진다
    expect(desk).toContain("prefersReducedMotion()");
  });

  it("모션은 transform·opacity만 쓰고 모션 줄이기에서 끈다", () => {
    const block = css.slice(css.indexOf("@keyframes desk-card-fall"), css.indexOf("@keyframes desk-card-fall") + 400);
    expect(block).toContain("translate3d");
    expect(block).not.toMatch(/\b(top|left|height|width)\s*:/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.desk-card-fall\s*\{\s*animation: none;/);
    expect(css).toContain("animation: desk-card-fall 320ms");
    expect(desk).toContain("const DESK_FALL_MS = 320;");
  });

  it("하단 서랍에 「속보」 탭이 있고 본문은 선반을 그린다", () => {
    expect(sheet).toContain('"flash" | "trading" | "signal" | "reports" | "original"');
    expect(sheet).toContain('primaryBtn("flash", t("intelDrawerFlashTab"), shelfCount)');
    expect(sheet).toContain('primaryTab === "flash" ? (');
    expect(sheet).toContain("<FlashShelfPanel");
    expect(sheet).toContain("data-flash-shelf-list");
  });

  it("선반 탭과 손잡이에는 번역·AI·네트워크 호출이 없다", () => {
    const start = sheet.indexOf("function FlashShelfPanel");
    const end = sheet.indexOf("function BreakingFeedRow");
    const panel = sheet.slice(start, end);
    expect(panel).not.toMatch(/fetch\(|translate|claude|useTr\(/i);
  });
});
