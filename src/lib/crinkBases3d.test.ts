import { describe, expect, it } from "vitest";
import {
  buildCrinkBaseExtrusionFc,
  buildCrinkBasePointFc,
  CRINK_BASE_EXTRUSION_MIN_ZOOM,
  crinkBaseBlocks,
  crinkBaseColorExpression,
  crinkBaseHeightExpression,
  crinkBaseOpacityExpression,
  crinkBaseOutlineColorExpression,
} from "@/lib/crinkBases3d";
import { CRINK_BASES, CRINK_COUNTRY_META } from "@/data/crinkBases";
import { isValidClosedRing } from "@/lib/groundFacilities3d";

describe("CRINK 기지 경량 3D 형상", () => {
  it("돌출 최소 줌은 6이다 — 지상 전략시설 3D(6)와 같은 시작 줌", () => {
    expect(CRINK_BASE_EXTRUSION_MIN_ZOOM).toBe(6);
  });

  it("기지마다 유형별 블록이 1개 이상이고 링은 닫힌 유효 폴리곤이다", () => {
    for (const base of CRINK_BASES) {
      const blocks = crinkBaseBlocks(base);
      expect(blocks.length, base.id).toBeGreaterThan(0);
      for (const block of blocks) {
        expect(isValidClosedRing(block.ring), `${base.id}:${block.part}`).toBe(true);
        expect(block.heightM).toBeGreaterThan(0);
        expect(block.baseM).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("유형별 블록 구성이 다르다(해군 부두·공군 활주로·전략 돔)", () => {
    const naval = crinkBaseBlocks({ lat: 35, lng: 120, kind: "naval" }).map((b) => b.part);
    const air = crinkBaseBlocks({ lat: 35, lng: 120, kind: "airbase" }).map((b) => b.part);
    const strategic = crinkBaseBlocks({ lat: 35, lng: 120, kind: "strategic" }).map((b) => b.part);
    expect(naval).toContain("pier");
    expect(air).toContain("runway");
    expect(strategic).toContain("dome");
  });

  it("extrusion FeatureCollection은 기지·국가 팔레트·높이 속성을 담는다", () => {
    const fc = buildCrinkBaseExtrusionFc();
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features.length).toBeGreaterThanOrEqual(CRINK_BASES.length);
    const baseIds = new Set(fc.features.map((f) => String(f.properties?.baseId)));
    for (const base of CRINK_BASES) expect(baseIds.has(base.id), base.id).toBe(true);
    const cn = fc.features.find((f) => f.properties?.baseId === "cn-yulin")!;
    expect(cn.properties?.color).toBe(CRINK_COUNTRY_META.CN.fill);
    expect(cn.properties?.outline).toBe(CRINK_COUNTRY_META.CN.outline);
    expect(Number(cn.properties?.heightM)).toBeGreaterThan(0);
    // 모든 피처는 폴리곤이고 유한 좌표를 가진다
    for (const f of fc.features) {
      expect(f.geometry.type).toBe("Polygon");
      const ring = f.geometry.coordinates[0];
      for (const [lng, lat] of ring) {
        expect(Number.isFinite(lng)).toBe(true);
        expect(Number.isFinite(lat)).toBe(true);
      }
    }
  });

  it("저줌용 점 FeatureCollection은 기지 수만큼 점을 만든다", () => {
    const fc = buildCrinkBasePointFc();
    expect(fc.features.length).toBe(CRINK_BASES.length);
    for (const f of fc.features) {
      expect(f.geometry.type).toBe("Point");
      expect(typeof f.properties?.baseId).toBe("string");
      expect(typeof f.properties?.color).toBe("string");
    }
  });

  it("표현식은 피처 속성 색을 쓰고 높이·불투명도는 최상위 interpolate zoom 입력이다", () => {
    expect(crinkBaseColorExpression()).toEqual(["get", "color"]);
    expect(crinkBaseOutlineColorExpression()).toEqual(["get", "outline"]);
    const height = crinkBaseHeightExpression();
    expect(height[0]).toBe("interpolate");
    expect(height[2]).toEqual(["zoom"]);
    // 3D 시작 줌 6이 첫 스톱이고, 그 뒤 스톱은 엄격히 증가한다
    expect(height[3]).toBe(6);
    expect(height[4]).toEqual(["*", ["get", "heightM"], 48]);
    const stops = [height[3], height[5], height[7], height[9], height[11]] as number[];
    for (let i = 1; i < stops.length; i += 1) expect(stops[i]).toBeGreaterThan(stops[i - 1]);
    const opacity = crinkBaseOpacityExpression();
    expect(opacity[0]).toBe("interpolate");
    expect(opacity[2]).toEqual(["zoom"]);
  });
});
