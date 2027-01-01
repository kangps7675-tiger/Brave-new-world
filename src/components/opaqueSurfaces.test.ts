import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TIP_SURFACE } from "./tooltipSurface";

/**
 * 반투명해서 안 보이는 창 막기 (2026-12-25, 필성 지시).
 *
 * Tailwind 3.4는 색 투명도 꼬리를 눈금(0~100, 5 단위) 안에서만 만든다.
 * `bg-[#0a1830]/96`·`bg-black/92`·`bg-cv-layer/97`은 CSS가 아예 생기지 않아
 * 바탕이 통째로 빠지고, 지도 위에 뜬 설명 창이 투명해져 글자를 못 읽었다.
 */
const read = (p: string) => readFileSync(p, "utf8");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?|mdx)$/.test(name) && !/\.test\./.test(name)) out.push(p);
  }
  return out;
}

const SCALE = new Set([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]);
const MODIFIER =
  /(?<![\w/[-])(?:[a-z0-9-]+:)*(?:bg|text|border|ring|from|via|to|divide|fill|stroke|decoration|placeholder|outline)-(?:\[[^\]\s]+\]|[a-zA-Z]+(?:-[a-zA-Z0-9]+)*)\/(\d+)(?![\w.\]])/g;

describe("Tailwind가 만들지 않는 투명도 꼬리를 쓰지 않는다", () => {
  it("src 전체에 눈금 밖 투명도(/88·/92·/96 등)가 없다", () => {
    const bad: string[] = [];
    for (const file of walk("src")) {
      read(file)
        .split("\n")
        .forEach((line, i) => {
          for (const m of line.matchAll(MODIFIER)) {
            if (!SCALE.has(Number(m[1]))) bad.push(`${file}:${i + 1} ${m[0]}`);
          }
        });
    }
    expect(bad).toEqual([]);
  });

  it("클래스 문자열을 상수로 든 lib·data도 Tailwind가 읽는다", () => {
    const config = read("tailwind.config.ts");
    expect(config).toContain("./src/lib/**/*.{ts,tsx}");
    expect(config).toContain("./src/data/**/*.{ts,tsx}");
  });
});

describe("마우스를 올리면 뜨는 설명 창은 불투명한 먹색이다", () => {
  it("공용 바탕에 투명도가 없다", () => {
    expect(TIP_SURFACE).toContain("bg-[#03070f]");
    expect(TIP_SURFACE).not.toMatch(/bg-[^\s]+\/\d+/);
  });

  for (const file of [
    "src/components/HoverHint.tsx",
    "src/components/CursorHoverCard.tsx",
    "src/components/LayerInfoHoverPanel.tsx",
    "src/components/LayerCategoryPanel.tsx",
  ]) {
    it(`${file}는 공용 바탕을 쓴다`, () => {
      expect(read(file)).toContain("TIP_SURFACE");
    });
  }

  it("지도 위 HTML 이름표는 반투명 rgba 바탕을 쓰지 않는다", () => {
    for (const file of [
      "src/lib/shipMovements/globeOverlay.ts",
      "src/lib/maritime/navalActivityMarkers.ts",
      "src/lib/land/landActivityMarkers.ts",
      "src/lib/warCasualtyOverlay.ts",
      "src/lib/safecastRadiationMarker.ts",
    ]) {
      expect(read(file)).not.toMatch(/background\s*[:=]\s*["']?\s*rgba\((?:8|15),\s*(?:12|23),\s*(?:18|20|42),\s*0\.8\d\)/);
    }
  });
});

describe("지도 위에 뜨는 칩·드롭다운은 바탕이 비치지 않는다", () => {
  const FLOATING = [
    "src/components/WorldTensionChip.tsx",
    "src/components/SanctionsEvasionChip.tsx",
    "src/components/SwpcStatusChip.tsx",
    "src/components/GscpiGauge.tsx",
    "src/components/MarketSessionChip.tsx",
    "src/components/FinintTicker.tsx",
    "src/components/StraitTransitChip.tsx",
    "src/components/globe/NuclearSubStatusChip.tsx",
    "src/components/TrustBadgeChip.tsx",
    "src/components/MapOverlayLegendPanel.tsx",
    "src/components/EconomySupplyChainFixedToggle.tsx",
  ];
  for (const file of FLOATING) {
    it(`${file}의 어두운 바탕에 투명도가 없다`, () => {
      const dark =
        /(?<![:\w/-])bg-(?:black|slate-9\d\d|[a-z]+-950|cv-(?:bg|layer|termBg|termPanel)|\[#[0-3][0-9a-fA-F]{5}\])\/\d+/;
      expect(read(file)).not.toMatch(dark);
    });
  }
});
