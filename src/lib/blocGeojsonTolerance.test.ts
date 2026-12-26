import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BLOC_GEOJSON_TOLERANCE } from "./blocGeojsonTolerance";

describe("진영 면 GeoJSON 단순화", () => {
  it("0이 아니다(0이면 큰 나라 윤곽이 타일 한도를 넘는다)", () => {
    expect(BLOC_GEOJSON_TOLERANCE).toBeGreaterThan(0);
  });

  it("지도 소스가 tolerance 0을 다시 쓰지 않는다", () => {
    const src = readFileSync(join(process.cwd(), "src/components/MapGlobeView.tsx"), "utf8");
    expect(src).not.toMatch(/tolerance=\{0\}/);
    expect((src.match(/tolerance=\{BLOC_GEOJSON_TOLERANCE\}/g) ?? []).length).toBe(4);
  });
});
