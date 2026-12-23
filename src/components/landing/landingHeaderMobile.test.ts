import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("src/components/landing/LandingContent.tsx", "utf8");

describe("랜딩 머리줄 모바일 폭", () => {
  it("한국 시사점 출구는 sm 아래에서 감춰 머리줄이 375px을 넘지 않는다", () => {
    expect(src).toMatch(/<span className="hidden sm:contents">\s*<ExitLinks/);
  });
  it("오른쪽 묶음이 줄어들 수 있다", () => {
    expect(src).toContain('className="ml-auto flex min-w-0 items-center gap-2 sm:gap-2.5"');
  });
});
