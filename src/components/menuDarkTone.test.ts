import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("메뉴 창은 지도 톤과 상관없이 어두운 불투명이다", () => {
  const dropdown = read("src/components/TopMenuDropdown.tsx");
  const menu = read("src/components/UtilityChromeMenu.tsx");

  it("지형(밝은) 지도 분기가 없다", () => {
    expect(dropdown).not.toContain("useBasemapTone");
    expect(menu).not.toContain("useBasemapTone");
  });

  it("흰 바탕·slate/sky 글자와 반투명 바탕이 돌아오지 않는다", () => {
    for (const src of [dropdown, menu]) {
      expect(src).not.toMatch(/bg-white/);
      expect(src).not.toMatch(/text-slate-|text-sky-|bg-\[#0c1a2e\]/);
    }
  });

  it("바탕은 cv-termBg 불투명이다", () => {
    expect(dropdown).toContain("bg-cv-termBg");
    expect(menu).toContain("bg-cv-termBg");
  });
});
