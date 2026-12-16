import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { activeSourceCredits } from "@/lib/layerAttribution";
import type { LayerPrefs } from "@/lib/layerPrefs";
import {
  WAR_DARKNESS_BBOX,
  WAR_DARKNESS_COORDINATES,
  WAR_DARKNESS_RAMP,
  darknessFromPerc,
  warDarknessOpacity,
} from "@/lib/warDarkness";

const meta = JSON.parse(
  readFileSync(path.join(process.cwd(), "public/data/war-darkness/ukraine.json"), "utf8"),
) as {
  bbox: number[];
  ramp: { from: number; to: number; gamma: number; max: number };
  width: number;
  height: number;
  source: string;
  coverage: string;
};

describe("warDarkness", () => {
  it("구운 이미지의 상자·곡선이 코드 상수와 같다", () => {
    expect(meta.bbox).toEqual([...WAR_DARKNESS_BBOX]);
    expect(meta.ramp).toEqual({ ...WAR_DARKNESS_RAMP });
  });

  it("출처와 기간을 밝힌 메타가 있다", () => {
    expect(meta.source).toContain("CC BY 4.0");
    expect(meta.coverage).toBe("2021-02 ~ 2023-11 (분기 12개)");
  });

  it("파손 비율이 낮으면 0, 높으면 상한까지 오르고 단조 증가한다", () => {
    expect(darknessFromPerc(0)).toBe(0);
    expect(darknessFromPerc(WAR_DARKNESS_RAMP.from)).toBe(0);
    expect(darknessFromPerc(100)).toBeCloseTo(WAR_DARKNESS_RAMP.max, 6);
    expect(darknessFromPerc(Number.NaN)).toBe(0);
    let prev = -1;
    for (let p = 0; p <= 60; p += 2) {
      const d = darknessFromPerc(p);
      expect(d).toBeGreaterThanOrEqual(prev);
      prev = d;
    }
  });

  it("네 모서리가 왼위→오른위→오른아래→왼아래 순서다", () => {
    const [nw, ne, se, sw] = WAR_DARKNESS_COORDINATES;
    expect(nw[0]).toBeLessThan(ne[0]);
    expect(nw[1]).toBeGreaterThan(sw[1]);
    expect(se).toEqual([ne[0], sw[1]]);
  });

  it("낮이면 막이 보이지 않는다", () => {
    expect(warDarknessOpacity(0)).toBe(0);
    expect(warDarknessOpacity(1)).toBe(1);
    expect(warDarknessOpacity(3)).toBe(1);
  });

  it("야경이 켜져 있으면 도시 불빛과 파괴 추정 출처가 함께 나온다", () => {
    const labels = activeSourceCredits({ showNightSide: true } as unknown as LayerPrefs).map((c) => c.label);
    expect(labels.some((l) => l.includes("Natural Earth"))).toBe(true);
    expect(labels.some((l) => l.includes("ETH Zurich") && l.includes("CC BY 4.0"))).toBe(true);
    expect(activeSourceCredits({ showNightSide: false } as unknown as LayerPrefs)).toEqual([]);
  });
});
