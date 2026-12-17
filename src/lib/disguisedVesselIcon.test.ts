import { describe, expect, it } from "vitest";
import {
  DISGUISED_HALO_FILL,
  DISGUISED_HULL_FILL,
  DISGUISED_HULL_PATH,
  DISGUISED_ICON_SIZE,
  DISGUISED_WARNING_STROKE,
  disguisedVesselHullSvg,
  disguisedVesselIconSvg,
  disguisedVesselMarkSvg,
} from "@/lib/disguisedVesselIcon";

describe("disguisedVesselIconSvg", () => {
  it("붉은 헐에 밝은 테두리를 두른다 — 일반 상선(파랑)과 색 계열이 다르다", () => {
    const svg = disguisedVesselIconSvg();
    expect(svg).toContain(DISGUISED_HULL_PATH);
    expect(svg).toMatch(new RegExp(`fill="${DISGUISED_HULL_FILL}"[^>]*stroke="${DISGUISED_WARNING_STROKE}"`));
  });

  it("헐 뒤에 붉은 경고 후광이 깔린다", () => {
    const svg = disguisedVesselIconSvg();
    expect(svg).toContain(`fill="${DISGUISED_HALO_FILL}" fill-opacity="0.3"`);
  });

  it("헐 안에 흰 느낌표(막대 + 점)가 있다", () => {
    const svg = disguisedVesselIconSvg();
    expect(svg).toMatch(/<rect[^>]*fill="#ffffff"/);
    expect(svg).toMatch(/<circle[^>]*r="1.35"[^>]*fill="#ffffff"/);
  });

  it("지도용 헐은 느낌표가 없고, 느낌표는 헐 없이 따로 그린다", () => {
    expect(disguisedVesselHullSvg()).not.toContain('fill="#ffffff"');
    expect(disguisedVesselHullSvg()).toContain(DISGUISED_HULL_PATH);
    const mark = disguisedVesselMarkSvg();
    expect(mark).toContain('fill="#ffffff"');
    expect(mark).not.toContain(DISGUISED_HULL_PATH);
  });

  it("요청한 크기로 그리고 기본은 34px", () => {
    expect(disguisedVesselIconSvg()).toContain(`width="${DISGUISED_ICON_SIZE.width}"`);
    expect(DISGUISED_ICON_SIZE.width).toBe(34);
    expect(disguisedVesselIconSvg(22)).toContain('width="22"');
    expect(disguisedVesselIconSvg(22)).toContain('height="22"');
  });

  it("viewBox는 32×32 고정 — 회전해도 잘리지 않는다", () => {
    expect(disguisedVesselIconSvg(44)).toContain('viewBox="0 0 32 32"');
  });
});
