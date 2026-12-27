import { describe, expect, it } from "vitest";
import { GRID_TYPES, parseGridShard } from "@/lib/ukraineEvents/grid";
import { recentViinaDots } from "@/lib/ukraineEvents/recentDots";
import { buildViinaDotGeoJson, VIINA_DOT_COLORS, viinaDotColor } from "./viinaEventDots";

const bit = (...n: (typeof GRID_TYPES)[number][]) => n.reduce((m, x) => m | (1 << GRID_TYPES.indexOf(x)), 0);

describe("VIINA 사건 점 색과 데이터", () => {
  const shard = parseGridShard({
    v: 1,
    month: "2026-12",
    types: [...GRID_TYPES],
    rows: [
      [20, 4800, 3700, bit("airstrike", "civcas"), 4, 1],
      [19, 4801, 3701, bit("uav"), 1, 1],
      [18, 4802, 3702, bit("artillery"), 2, 1],
    ],
  })!;
  const fc = buildViinaDotGeoJson(recentViinaDots([shard]));

  it("가장 새 날만 빨간색이고 오래될수록 다른 색이다", () => {
    expect(viinaDotColor(0)).toBe("#ff2a2a");
    expect(new Set(VIINA_DOT_COLORS).size).toBe(3);
    const byAge = fc.features.map((f) => [f.properties?.age, f.properties?.color]);
    expect(byAge).toEqual([
      [0, "#ff2a2a"],
      [1, VIINA_DOT_COLORS[1]],
      [2, VIINA_DOT_COLORS[2]],
    ]);
  });

  it("새 점이 위에 그려지도록 정렬 키가 크다", () => {
    const z = fc.features.map((f) => f.properties?.z as number);
    expect(z).toEqual([3, 2, 1]);
  });

  it("좌표는 [경도, 위도]이고 유형은 한국어로 붙는다", () => {
    expect(fc.features[0]?.geometry).toEqual({ type: "Point", coordinates: [37, 48] });
    expect(fc.features[0]?.properties?.kinds).toBe("공습·민간인 사상 언급");
  });

  it("콜아웃 글은 주요 유형 둘까지와 기사 수이고 사상 언급은 유형으로 안 센다", () => {
    expect(fc.features[0]?.properties?.callout).toBe("공습 · 기사 4건");
    expect(fc.features[1]?.properties?.callout).toBe("드론 · 기사 1건");
  });

  it("자료가 없으면 빈 컬렉션이다", () => {
    expect(buildViinaDotGeoJson(null).features).toEqual([]);
  });
});
