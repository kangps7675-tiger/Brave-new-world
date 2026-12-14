import { describe, expect, it } from "vitest";
import {
  AIRCRAFT_STROKE,
  CIVIL_FILL,
  MIL_ROLE_COLORS,
} from "@/data/milAircraftSilhouettes";
import { milAircraftIconSvg } from "@/lib/milAircraftIcon";
import type { MilAircraftRole } from "@/lib/milAircraftKind";

const ROLES: MilAircraftRole[] = [
  "fighter",
  "bomber",
  "helicopter",
  "tanker",
  "transport",
  "awacs",
  "recon",
  "patrol",
  "gunship",
  "trainer",
  "uav",
  "other",
];

/** FR24 플랫 레시피 — 두 팔레트가 똑같이 지켜야 하는 값들 */
const FR24_STROKE_WIDTH = "1.1";
const FR24_DETAIL_FILL = "rgba(0, 0, 0, 0.3)";

describe("milAircraftIconSvg — FR24 플랫 스타일", () => {
  it("군용기는 번지는 글로우 필터를 쓰지 않는다", () => {
    for (const role of ROLES) {
      const svg = milAircraftIconSvg(role);
      expect(svg).not.toContain("<filter");
      expect(svg).not.toContain("feGaussianBlur");
      expect(svg).not.toContain("filter=");
      expect(svg).not.toContain("url(#");
    }
  });

  it("군용기 채우기는 항모·군함과 같은 빨강이다", () => {
    for (const role of ROLES) {
      expect(milAircraftIconSvg(role)).toContain(`fill="${MIL_ROLE_COLORS[role]}"`);
    }
    expect(milAircraftIconSvg("fighter")).toContain('fill="#ef4444"');
  });

  it("민항기 채우기는 FR24 노랑 그대로다", () => {
    expect(milAircraftIconSvg("transport", undefined, { palette: "civil" })).toContain(
      `fill="${CIVIL_FILL}"`,
    );
  });

  it("군용·민항이 같은 윤곽(색·두께)과 디테일 처리를 쓴다 — 다른 건 채우기 색뿐", () => {
    for (const role of ROLES) {
      for (const svg of [
        milAircraftIconSvg(role),
        milAircraftIconSvg(role, undefined, { palette: "civil" }),
      ]) {
        expect(svg).toContain(`stroke="${AIRCRAFT_STROKE}"`);
        expect(svg).toContain(`stroke-width="${FR24_STROKE_WIDTH}"`);
        expect(svg).toContain('stroke-linejoin="round"');
      }
    }
    // 디테일(엔진·로터 돔)은 두 팔레트 모두 반투명 검정 — 예전 군용의 흰색 하이라이트는 없다
    expect(milAircraftIconSvg("fighter")).toContain(FR24_DETAIL_FILL);
    expect(milAircraftIconSvg("fighter", undefined, { palette: "civil" })).toContain(
      FR24_DETAIL_FILL,
    );
    expect(milAircraftIconSvg("fighter")).toContain('stroke="none"');
    expect(milAircraftIconSvg("fighter")).not.toContain("rgba(255, 255, 255, 0.22)");
    expect(milAircraftIconSvg("fighter")).not.toContain("rgba(15, 23, 42, 0.38)");
  });

  it("팔레트 차이는 채우기 색 하나뿐 — 동체 path의 표현 속성이 같다", () => {
    const mainPathAttrs = (svg: string) => {
      const m = svg.match(/stroke="[^"]*"\s+stroke-width="[^"]*"\s+stroke-linejoin="[^"]*"/);
      return m?.[0] ?? "";
    };
    const svgTag = (svg: string) => svg.match(/^<svg[^>]*>/)?.[0] ?? "";
    for (const role of ROLES) {
      const military = milAircraftIconSvg(role, { width: 40, height: 40 });
      const civil = milAircraftIconSvg(role, { width: 40, height: 40 }, { palette: "civil" });
      expect(mainPathAttrs(military)).toBe(mainPathAttrs(civil));
      expect(svgTag(military)).toBe(svgTag(civil));
    }
  });

  it("크기를 넘기면 그 크기로 굽는다 (심볼 레이어 2배 해상도)", () => {
    const svg = milAircraftIconSvg("bomber", { width: 76, height: 76 });
    expect(svg).toContain('width="76"');
    expect(svg).toContain('height="76"');
    expect(svg).toContain('viewBox="0 0 40 40"');
  });
});
