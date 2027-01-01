import { describe, expect, it } from "vitest";
import {
  NIGHT_SHADE_PROTOCOL,
  NIGHT_SUN_SMOOTH_STEP_DEG,
  NIGHT_SUN_STEP_DEG,
  applyNightSide,
  nightShadeTileUrl,
  nightSideAppliedKey,
  nightSunKey,
  parseNightTileUrl,
  sunFromNightKey,
} from "./nightSideLayer";

const sun = { lat: 23.44, lon: -56.2 };

function fakeMap() {
  const sources = new Map<string, { tiles?: string[]; setTiles?: (t: string[]) => void }>();
  const layers = new Map<string, unknown>();
  return {
    sources,
    getStyle: () => ({ layers: [] }),
    getSource: (id: string) => sources.get(id),
    getLayer: (id: string) => layers.get(id),
    addSource: (id: string, spec: Record<string, unknown>) => {
      const entry: { tiles?: string[]; setTiles?: (t: string[]) => void } = { tiles: spec.tiles as string[] };
      entry.setTiles = (t: string[]) => {
        entry.tiles = t;
      };
      sources.set(id, entry);
    },
    removeSource: (id: string) => sources.delete(id),
    addLayer: (layer: Record<string, unknown>) => layers.set(String(layer.id), layer),
    removeLayer: (id: string) => layers.delete(id),
  };
}

describe("낮밤 경계 부드러운 이동", () => {
  it("기본은 0.5° 그대로, 부드러운 모드는 0.125°로 접는다", () => {
    expect(NIGHT_SUN_STEP_DEG).toBe(0.5);
    expect(NIGHT_SUN_SMOOTH_STEP_DEG).toBe(0.125);
    expect(nightSunKey(sun)).toBe("47_-112");
    const smooth = nightSunKey(sun, NIGHT_SUN_SMOOTH_STEP_DEG);
    expect(smooth).toBe("188_-450");
    expect(sunFromNightKey(smooth, NIGHT_SUN_SMOOTH_STEP_DEG)).toEqual({ lat: 23.5, lon: -56.25 });
  });

  it("부드러운 타일 주소는 별도 호스트로 파싱되고 0.125° 단위를 지킨다", () => {
    const url = nightShadeTileUrl(sun, "intel", true);
    expect(url.startsWith(`${NIGHT_SHADE_PROTOCOL}://intel-sun-s/`)).toBe(true);
    const parsed = parseNightTileUrl(`${url.replace("{z}/{x}/{y}", "3/1/2")}`, NIGHT_SHADE_PROTOCOL);
    expect(parsed).not.toBeNull();
    expect(parsed!.tone).toBe("intel");
    expect(parsed!.sun.lat).toBeCloseTo(23.5, 5);
    expect(parsed!.sun.lon).toBeCloseTo(-56.25, 5);
    expect(parsed!.z).toBe(3);
    // 기본 주소 형식은 예전 그대로
    expect(parseNightTileUrl(`${NIGHT_SHADE_PROTOCOL}://sun/47_-112/2/1/1`, NIGHT_SHADE_PROTOCOL)!.tone).toBe("terrain");
  });

  it("smooth 옵션은 적용 키에 남고 타일 주소를 갈아 끼운다", () => {
    const map = fakeMap();
    applyNightSide(map, { on: true, sun, tone: "terrain" });
    const basicKey = nightSideAppliedKey(map);
    expect(basicKey).toBe("47_-112");
    applyNightSide(map, { on: true, sun, tone: "terrain", smooth: true });
    expect(nightSideAppliedKey(map)).toBe("188_-450|s");
    const src = map.sources.get("night-side-shade-source");
    expect(src?.tiles?.[0]).toContain("sun-s/188_-450");
    // 같은 부드러운 키를 다시 적용하면 타일을 다시 갈지 않는다
    const tiles = src?.tiles;
    applyNightSide(map, { on: true, sun, tone: "terrain", smooth: true });
    expect(src?.tiles).toBe(tiles);
  });
});
