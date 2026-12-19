import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Z } from "@/lib/uiStack";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("랜딩 막의 층", () => {
  it("전체화면 창(immersive) 위, 진입 게이트 아래에 둔다", () => {
    expect(Z.gate - 2).toBeGreaterThan(Z.immersive);
    expect(Z.gate - 1).toBeLessThan(Z.gate);
    const src = read("./LandingCurtain.tsx");
    expect(src).toContain('z("gate") - 2');
    expect(src).not.toMatch(/zIndex:\s*70[01]/);
  });

  it("첫 진입에 예측 시장 보고서 창을 저절로 열지 않고, 급변 감시만 랜딩 막이 걷힌 뒤에 켠다", () => {
    const dash = read("../GlobeDashboard.tsx");
    expect(dash).toContain("autoOpen={!landingCurtainActive}");
    const chip = read("../globe/PolymarketNavChip.tsx");
    expect(chip).toContain("autoOpenHeadline={false}");
  });
});
