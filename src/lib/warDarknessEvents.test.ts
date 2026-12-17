import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { activeSourceCredits } from "@/lib/layerAttribution";
import type { LayerPrefs } from "@/lib/layerPrefs";
import { WAR_DARKNESS_BBOX } from "@/lib/warDarkness";
import { WAR_DARKNESS_EVENTS_BBOX, WAR_DARKNESS_EVENTS_RAMP, warDarknessEventsOpacity } from "@/lib/warDarknessEvents";

const meta = JSON.parse(
  readFileSync(path.join(process.cwd(), "public/data/war-darkness/ukraine-events.json"), "utf8"),
) as {
  bbox: number[];
  ramp: { from: number; to: number; max: number };
  source: string;
  firstEvent: string;
  maxAlpha: number;
};

describe("warDarknessEvents", () => {
  it("구운 이미지의 상자·곡선이 코드 상수와 같고 건물 파손 층과 같은 상자다", () => {
    expect(meta.bbox).toEqual([...WAR_DARKNESS_EVENTS_BBOX]);
    expect(meta.bbox).toEqual([...WAR_DARKNESS_BBOX]);
    expect(meta.ramp).toEqual({ ...WAR_DARKNESS_EVENTS_RAMP });
  });

  it("건물 자료가 끝난 날(2023-11-24) 뒤부터 세고, 알파 상한은 파손 층보다 낮다", () => {
    expect(meta.firstEvent >= "20231125").toBe(true);
    expect(meta.maxAlpha).toBeLessThanOrEqual(0.3);
    expect(meta.source).toContain("ODbL");
  });

  it("낮이면 보이지 않는다", () => {
    expect(warDarknessEventsOpacity(0)).toBe(0);
    expect(warDarknessEventsOpacity(1)).toBe(1);
  });

  it("야경이 켜져 있으면 VIINA 출처가 같이 나온다", () => {
    const labels = activeSourceCredits({ showNightSide: true } as unknown as LayerPrefs).map((c) => c.label);
    expect(labels.some((l) => l.includes("VIINA") && l.includes("ODbL"))).toBe(true);
  });
});
