import { describe, expect, it } from "vitest";
import { MAJOR_OOB_SITES } from "@/data/majorMilitaryOob";
import {
  MAJOR_OOB_BRANCHES,
  MAJOR_OOB_BRANCH_COLOR,
  MAJOR_OOB_LAYER_ID,
  MAJOR_OOB_SOURCE_ID,
  buildMajorOobFc,
  majorOobIconId,
} from "@/lib/majorOobIcon";

describe("전군 편제 지도 마커 데이터", () => {
  it("사이트 수와 같고 좌표 순서가 [경도, 위도]다", () => {
    const fc = buildMajorOobFc();
    expect(fc.features.length).toBe(MAJOR_OOB_SITES.length);
    const f = fc.features[0]!;
    const s = MAJOR_OOB_SITES[0]!;
    expect(f.geometry.coordinates).toEqual([s.lng, s.lat]);
    expect(f.properties.siteId).toBe(s.siteId);
    expect(f.properties.branch).toBe(s.branch);
  });

  it("영문 지명은 en 라벨을 쓴다", () => {
    const fc = buildMajorOobFc(MAJOR_OOB_SITES, "en");
    const site = MAJOR_OOB_SITES.find((s) => s.siteId === "us-yokosuka")!;
    const f = fc.features.find((x) => x.properties.siteId === "us-yokosuka")!;
    expect(f.properties.label).toBe(site.hqEn);
  });

  it("군종 아이콘 id와 색이 여섯 군종 모두 있다", () => {
    for (const branch of MAJOR_OOB_BRANCHES) {
      expect(majorOobIconId(branch)).toBe(`major-oob-${branch}`);
      expect(MAJOR_OOB_BRANCH_COLOR[branch]).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(MAJOR_OOB_LAYER_ID).toBe("major-oob-symbol");
    expect(MAJOR_OOB_SOURCE_ID).toBe("major-oob-source");
  });
});
