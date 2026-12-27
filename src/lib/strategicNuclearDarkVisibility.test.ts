import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  GROUND_FACILITY_EXTRUSION_MIN_ZOOM,
  GROUND_FACILITY_MIN_ZOOM,
  GROUND_STRATEGIC_NUCLEAR_COLOR,
  GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM,
  GROUND_STRATEGIC_NUCLEAR_OUTLINE,
  groundFacilityColorExpression,
} from "@/lib/groundFacilities3d";

const ROOT = process.cwd();
const layersSrc = readFileSync(join(ROOT, "src/components/globe/GroundInfraLayers.tsx"), "utf-8");
const globeSrc = readFileSync(join(ROOT, "src/components/MapGlobeView.tsx"), "utf-8");

describe("검은 전략 핵시설 저배율 가독성 — minzoom·윤곽선", () => {
  it("일반 시설 3D 블록은 6, 전략 핵시설 전용 하한은 5.5다", () => {
    expect(GROUND_FACILITY_EXTRUSION_MIN_ZOOM).toBe(6);
    expect(GROUND_FACILITY_MIN_ZOOM).toBe(5.5);
    expect(GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM).toBe(5.5);
    expect(GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM).toBeLessThan(GROUND_FACILITY_EXTRUSION_MIN_ZOOM);
  });

  it("검은 매스 정체성(#0c0f15)은 유지하고 바닥 윤곽선만 은백 불투명도 0.95로 강화한다", () => {
    expect(GROUND_STRATEGIC_NUCLEAR_COLOR).toBe("#0c0f15");
    expect(GROUND_STRATEGIC_NUCLEAR_OUTLINE).toBe("rgba(226, 232, 240, 0.95)");
    const expr = JSON.stringify(groundFacilityColorExpression());
    expect(expr).toContain("strategic");
    expect(expr).toContain(GROUND_STRATEGIC_NUCLEAR_COLOR);
  });

  it("전략 핵시설 전용 3D 레이어는 strategic==1만 5.5부터 그린다", () => {
    const start = layersSrc.indexOf("id={GROUND_STRATEGIC_NUCLEAR_LAYER_ID}");
    const end = layersSrc.indexOf("id={GROUND_FACILITY_SELECTED_LAYER_ID}");
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const strategic = layersSrc.slice(start, end);
    expect(strategic).toContain('type="fill-extrusion"');
    expect(strategic).toContain("minzoom={GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM}");
    expect(strategic).toContain("maxzoom={GROUND_FACILITY_MAX_ZOOM}");
    expect(strategic).toContain('filter={["==", ["get", "strategic"], 1]}');
    expect(strategic).toContain('"fill-extrusion-color": groundFacilityColorExpression()');
  });

  it("일반 3D 레이어는 전략 핵시설을 빼고 6부터만 그린다 — 전략 핵시설은 전용 레이어가 먼저 그린다", () => {
    const start = layersSrc.indexOf("id={GROUND_FACILITY_LAYER_ID}");
    const end = layersSrc.indexOf("id={GROUND_STRATEGIC_NUCLEAR_LAYER_ID}");
    const regular = layersSrc.slice(start, end);
    expect(regular).toContain("minzoom={GROUND_FACILITY_EXTRUSION_MIN_ZOOM}");
    expect(regular).toContain('filter={["!=", ["get", "strategic"], 1]}');
    expect(regular).not.toContain("GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM");
  });

  it("바닥 윤곽선은 6.5부터 선폭 1.4→12에서 2.4, 투명도 0.95로 상시 선명하다", () => {
    const start = layersSrc.indexOf('id="ground-facility-strategic-outline"');
    const end = layersSrc.indexOf("id={GROUND_WIRING_SOURCE_ID}");
    expect(start).toBeGreaterThan(-1);
    const outline = layersSrc.slice(start, end);
    expect(outline).toContain("minzoom={GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM}");
    expect(outline).toContain("maxzoom={GROUND_FACILITY_MAX_ZOOM}");
    expect(outline).toContain('filter={["==", ["get", "strategic"], 1]}');
    expect(outline).toContain('"line-color": GROUND_STRATEGIC_NUCLEAR_OUTLINE');
    expect(outline).toContain('["interpolate", ["linear"], ["zoom"], 6.5, 1.4, 12, 2.4]');
    expect(outline).toContain('"line-opacity": 0.95');
  });

  it("전략 전용 3D 레이어도 클릭 픽킹 대상에 넣는다", () => {
    expect(globeSrc).toContain("GROUND_STRATEGIC_NUCLEAR_LAYER_ID");
    expect(globeSrc).toContain("if (!base.includes(GROUND_STRATEGIC_NUCLEAR_LAYER_ID))");
    expect(globeSrc).toContain(
      "f.layer?.id === GROUND_FACILITY_LAYER_ID ||\n          f.layer?.id === GROUND_STRATEGIC_NUCLEAR_LAYER_ID,",
    );
  });
});
