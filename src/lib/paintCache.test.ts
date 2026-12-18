import { describe, expect, it } from "vitest";
import { clearPaintCacheForLayer, setPaintPropertyIfChanged } from "@/lib/paintCache";

function fakeMap() {
  const calls: Array<{ layerId: string; prop: string; value: unknown }> = [];
  return {
    calls,
    setPaintProperty: (layerId: string, prop: string, value: unknown) => {
      calls.push({ layerId, prop, value });
    },
  };
}

describe("setPaintPropertyIfChanged — 같은 값이면 지도 페인트를 다시 칠하지 않는다", () => {
  it("첫 호출은 넣고, 같은 값의 두 번째 호출은 건너뛴다", () => {
    const map = fakeMap();
    const cache = new Map<string, string>();
    expect(setPaintPropertyIfChanged(map, cache, "city-glow", "line-opacity", 0.4)).toBe(true);
    expect(setPaintPropertyIfChanged(map, cache, "city-glow", "line-opacity", 0.4)).toBe(false);
    expect(map.calls).toHaveLength(1);
  });

  it("표현식 배열도 내용이 같으면 건너뛴다", () => {
    const map = fakeMap();
    const cache = new Map<string, string>();
    const exprA = ["interpolate", ["linear"], ["zoom"], 7, 0, 9, 0.4];
    const exprB = ["interpolate", ["linear"], ["zoom"], 7, 0, 9, 0.4];
    expect(setPaintPropertyIfChanged(map, cache, "a", "fill-opacity", exprA)).toBe(true);
    expect(setPaintPropertyIfChanged(map, cache, "a", "fill-opacity", exprB)).toBe(false);
    expect(map.calls).toHaveLength(1);
  });

  it("값이나 레이어·속성이 달라지면 다시 넣는다", () => {
    const map = fakeMap();
    const cache = new Map<string, string>();
    expect(setPaintPropertyIfChanged(map, cache, "a", "fill-opacity", 0.4)).toBe(true);
    expect(setPaintPropertyIfChanged(map, cache, "a", "fill-opacity", 0.5)).toBe(true);
    expect(setPaintPropertyIfChanged(map, cache, "b", "fill-opacity", 0.4)).toBe(true);
    expect(setPaintPropertyIfChanged(map, cache, "a", "line-opacity", 0.4)).toBe(true);
    expect(map.calls).toHaveLength(4);
  });

  it("레이어 캐시를 지우면 같은 값도 다시 넣는다 — 스타일 재로드 뒤", () => {
    const map = fakeMap();
    const cache = new Map<string, string>();
    setPaintPropertyIfChanged(map, cache, "city-glow", "fill-opacity", 0.2);
    setPaintPropertyIfChanged(map, cache, "other", "fill-opacity", 0.9);
    clearPaintCacheForLayer(cache, "city-glow");
    expect(setPaintPropertyIfChanged(map, cache, "city-glow", "fill-opacity", 0.2)).toBe(true);
    expect(setPaintPropertyIfChanged(map, cache, "other", "fill-opacity", 0.9)).toBe(false);
    expect(map.calls).toHaveLength(3);
  });
});
