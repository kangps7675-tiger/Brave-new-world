import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("src/components/GlobeLoadingScreen.tsx", "utf8");

describe("로딩 화면 언어", () => {
  it("영어 문구가 한국어와 같은 줄 수로 있다", () => {
    const ko = src.match(/ko: \[([\s\S]*?)\],\s*en: \[([\s\S]*?)\],/);
    expect(ko).not.toBeNull();
    const count = (block: string) => (block.match(/"[^"]+",/g) ?? []).length;
    expect(count(ko![1])).toBe(3);
    expect(count(ko![2])).toBe(3);
  });
  it("안내 문구가 고정 한국어로 박혀 있지 않다", () => {
    expect(src).not.toMatch(/\{waitingForMap \? "지도를/);
    expect(src).not.toMatch(/aria-label=\{`로딩 중/);
    expect(src).toContain("useLandingLanguage()");
  });
});
