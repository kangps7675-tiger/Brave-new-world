import { describe, expect, it } from "vitest";
import { selectWorldwideAdsbRows } from "./d1MaritimeAir";

/**
 * D1에는 25분(2~3틱) 분량이 섞여 있고, 틱마다 담긴 지역이 다르다.
 * 정렬 순서대로 max 만 자르면 마지막 틱이 한 지역(예: 보강 수집 3곳)일 때
 * 다른 대륙이 통째로 사라진다 — 운영에서 지구본에 중동만 뜨던 증상.
 */
function aircraft(
  prefix: string,
  count: number,
  lat: number,
  lng: number,
): Array<{ id: string; lat: number; lng: number }> {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`,
    lat: lat + (i % 10) * 0.05,
    lng: lng + (i % 10) * 0.05,
  }));
}

describe("selectWorldwideAdsbRows", () => {
  it("마지막 틱이 한 지역만 담아도 다른 대륙 표본이 남는다", () => {
    const gulfOnlyTick = aircraft("gulf", 300, 26, 56);
    const olderTicks = [
      ...aircraft("us", 80, 39, -80),
      ...aircraft("eu", 80, 50, 8),
      ...aircraft("as", 80, 35, 128),
      ...aircraft("sa", 40, -23, -46),
      ...aircraft("oc", 40, -33, 151),
    ];

    const picked = selectWorldwideAdsbRows([...gulfOnlyTick, ...olderTicks], 300);
    const regions = new Set(picked.map((row) => row.id.split("-")[0]));

    expect(picked.length).toBeLessThanOrEqual(300);
    for (const region of ["gulf", "us", "eu", "as", "sa", "oc"]) {
      expect(regions.has(region)).toBe(true);
    }
  });

  it("한 셀에 몰린 기체가 상한을 다 먹지 않는다", () => {
    const dense = aircraft("dense", 500, 26, 56);
    const picked = selectWorldwideAdsbRows(dense, 100);
    expect(picked.length).toBeLessThanOrEqual(100);
    // 한 셀(8도) 상한 24 — 같은 셀에서 그보다 많이 담지 않는다
    expect(picked.length).toBeLessThanOrEqual(24);
  });

  it("빈 입력은 빈 결과", () => {
    expect(selectWorldwideAdsbRows([], 100)).toEqual([]);
  });
});
