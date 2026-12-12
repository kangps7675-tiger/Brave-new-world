import { describe, expect, it } from "vitest";
import { isLayerVisible } from "@/lib/globeLayerAnim";

function fakeMap(opts: {
  layers?: string[];
  visibility?: Record<string, string | undefined>;
  throwOnGetLayer?: boolean;
  throwOnLayout?: boolean;
}) {
  const layers = new Set(opts.layers ?? []);
  return {
    getLayer: (id: string) => {
      if (opts.throwOnGetLayer) throw new Error("style not ready");
      return layers.has(id) ? { id } : undefined;
    },
    getLayoutProperty: (id: string, name: string) => {
      if (opts.throwOnLayout) throw new Error("style not ready");
      expect(name).toBe("visibility");
      return opts.visibility?.[id];
    },
  };
}

describe("isLayerVisible — 애니메이션 루프를 돌릴지 판정", () => {
  it("레이어가 있으면 참", () => {
    expect(isLayerVisible(fakeMap({ layers: ["firms-flame"] }), "firms-flame")).toBe(true);
  });

  it("레이어가 없으면 거짓", () => {
    expect(isLayerVisible(fakeMap({ layers: [] }), "firms-flame")).toBe(false);
  });

  it("visibility가 none이면 거짓 — 꺼진 레이어에 paint를 계속 칠하지 않는다", () => {
    expect(
      isLayerVisible(
        fakeMap({ layers: ["liveua-strikes"], visibility: { "liveua-strikes": "none" } }),
        "liveua-strikes",
      ),
    ).toBe(false);
  });

  it("visibility가 visible이면 참", () => {
    expect(
      isLayerVisible(
        fakeMap({ layers: ["liveua-strikes"], visibility: { "liveua-strikes": "visible" } }),
        "liveua-strikes",
      ),
    ).toBe(true);
  });

  it("맵이 아직 없으면 거짓", () => {
    expect(isLayerVisible(null, "firms-flame")).toBe(false);
    expect(isLayerVisible(undefined, "firms-flame")).toBe(false);
  });

  it("스타일 교체 중 예외가 나도 프레임을 죽이지 않는다", () => {
    expect(isLayerVisible(fakeMap({ throwOnGetLayer: true }), "firms-flame")).toBe(false);
    expect(
      isLayerVisible(fakeMap({ layers: ["firms-flame"], throwOnLayout: true }), "firms-flame"),
    ).toBe(true);
  });
});
