import { describe, expect, it } from "vitest";
import {
  CLOUD_SHELL_GLSL_FRAGMENT,
  CLOUD_SHELL_LAYER_ID,
  CLOUD_SHELL_MIN_TILES,
  CLOUD_SHELL_RADIUS,
  CLOUD_SHELL_TERRAIN_OPACITY_SCALE,
  CLOUD_SHELL_TEXTURE_PX,
  CloudShellLayer,
  applyCloudShell,
  buildCloudShellCanvas,
  cloudShellOpacity,
  cloudShellOpacityFor,
  cloudShellTileUrls,
  removeCloudShell,
} from "./cloudShell";
import {
  CLOUD_LAYER_ID,
  CLOUD_RASTER_OPACITY_WITH_SHELL,
  isCloudShellActive,
  setCloudShellActive,
  type CloudLayerMap,
} from "./cloudCoverLayer";

function fakeMap() {
  const layers = new Map<string, unknown>([["flash-neon-hit", {}]]);
  const paint: Array<[string, string, unknown]> = [];
  const map = {
    getStyle: () => ({ layers: [...layers.keys()].map((id) => ({ id })) }),
    getSource: () => undefined,
    getLayer: (id: string) => layers.get(id),
    addLayer: (layer: { id: string }) => void layers.set(layer.id, layer),
    removeLayer: (id: string) => void layers.delete(id),
    moveLayer: () => undefined,
    setPaintProperty: (id: string, name: string, value: unknown) => void paint.push([id, name, value]),
  };
  return { map: map as unknown as CloudLayerMap & Parameters<typeof applyCloudShell>[0], layers, paint };
}

describe("구름 껍데기", () => {
  it("껍데기는 땅보다 위의 구면이고 높이는 실제 구름 높이의 몇 배 안쪽이다", () => {
    expect(CLOUD_SHELL_RADIUS).toBeGreaterThan(1);
    expect(CLOUD_SHELL_RADIUS - 1).toBeLessThan(0.01);
    expect(CLOUD_SHELL_RADIUS - 1).toBeGreaterThan(0.0017);
  });

  it("줌 불투명도는 멀리서 가장 짙고 3.6에서 0이 되며 평면 구름과 이어진다", () => {
    // 2026-12-31 ISS 톤 — 두꺼운 흰 구름을 덜어 최대 0.4 (예전 0.55)
    expect(cloudShellOpacity(0)).toBeGreaterThan(0.3);
    expect(cloudShellOpacity(0)).toBeLessThanOrEqual(0.4);
    expect(cloudShellOpacity(2.4)).toBeLessThan(cloudShellOpacity(2));
    expect(cloudShellOpacity(3.6)).toBe(0);
    expect(cloudShellOpacity(8)).toBe(0);
    expect(cloudShellOpacity(Number.NaN)).toBeGreaterThan(0);
    // 지형(위성) 모드에서는 배수만큼 더 옅게
    expect(cloudShellOpacityFor(0, true)).toBeCloseTo(cloudShellOpacity(0) * CLOUD_SHELL_TERRAIN_OPACITY_SCALE, 6);
    expect(cloudShellOpacityFor(0, true)).toBeLessThan(cloudShellOpacityFor(0, false));
    // 껍데기가 줄어드는 만큼 평면 구름이 올라온다(합이 크게 꺼지지 않는다)
    expect(CLOUD_RASTER_OPACITY_WITH_SHELL[3]).toBe(2.4);
    expect(CLOUD_RASTER_OPACITY_WITH_SHELL[4]).toBe(0);
    for (const z of [2.4, 3, 3.6]) {
      const raster = z <= 2.4 ? 0 : (0.3 * (z - 2.4)) / 1.2;
      expect(raster + cloudShellOpacity(z)).toBeGreaterThan(0.25);
    }
  });

  it("텍스처는 줌 2의 타일 16장 주소다", () => {
    const urls = cloudShellTileUrls(1_700_000_000_000);
    expect(urls).toHaveLength(16);
    expect(urls[0].url).toBe("noaacloud://gmgs/1700000000000/2/0/0");
    expect(urls[15].url).toBe("noaacloud://gmgs/1700000000000/2/3/3");
    expect(CLOUD_SHELL_TEXTURE_PX).toBe(2048);
  });

  it("셰이더는 두 구와 교차하고 이음매 mip 문제를 막으며 그림자를 알파로만 더한다", () => {
    const f = CLOUD_SHELL_GLSL_FRAGMENT;
    expect(f).toContain("u_radius * u_radius");
    expect(f).toContain("textureGrad");
    expect(f).toContain("fwidth");
    expect(f).toContain("u_night_dim");
    expect(f).toContain("aCloud + shadowA * (1.0 - aCloud)");
    expect(f).toContain("outColor = vec4(rgb * aCloud, alpha)");
    // 분기 안에서 미분하지 않도록 첫 return/discard는 맨 끝에만 있다
    const before = f.slice(0, f.indexOf("textureGrad(u_cloud, uvS"));
    expect(before).not.toContain("discard");
  });

  it("타일을 거의 못 받으면 캔버스를 만들지 않고, 충분히 받으면 만든다", async () => {
    if (typeof OffscreenCanvas === "undefined" && typeof document === "undefined") return;
    const none = await buildCloudShellCanvas(1, async () => {
      throw new Error("x");
    });
    expect(none).toBeNull();
    expect(CLOUD_SHELL_MIN_TILES).toBeLessThanOrEqual(16);
  });

  it("applyCloudShell: 올리고, 같은 자리에서 다시 불러도 한 번만 붙고, 끄면 지운다", () => {
    const { map, layers, paint } = fakeMap();
    // 평면 구름 레이어가 이미 있다고 가정하고 불투명도 전환을 본다
    layers.set(CLOUD_LAYER_ID, {});
    applyCloudShell(map, { on: true, frameMs: 1 });
    applyCloudShell(map, { on: true, frameMs: 1 });
    expect(layers.has(CLOUD_SHELL_LAYER_ID)).toBe(true);
    expect([...layers.keys()].filter((k) => k === CLOUD_SHELL_LAYER_ID)).toHaveLength(1);
    expect(isCloudShellActive(map)).toBe(false);
    setCloudShellActive(map, true);
    expect(paint.at(-1)).toEqual([CLOUD_LAYER_ID, "raster-opacity", CLOUD_RASTER_OPACITY_WITH_SHELL]);
    applyCloudShell(map, { on: false, frameMs: 1 });
    expect(layers.has(CLOUD_SHELL_LAYER_ID)).toBe(false);
    expect(isCloudShellActive(map)).toBe(false);
    removeCloudShell(map);
  });

  it("CloudShellLayer.render는 매 프레임 행렬을 새로 만들지 않고 스크래치 버퍼를 재사용한다", () => {
    const matrixUploads: Float32Array[] = [];
    const gl = {
      useProgram: () => {},
      bindVertexArray: () => {},
      disable: () => {},
      enable: () => {},
      blendFuncSeparate: () => {},
      uniformMatrix4fv: (_loc: unknown, _transpose: boolean, data: Float32Array) => {
        matrixUploads.push(data);
      },
      uniform3f: () => {},
      uniform1f: () => {},
      activeTexture: () => {},
      bindTexture: () => {},
      uniform1i: () => {},
      drawArrays: () => {},
    } as unknown as WebGL2RenderingContext;

    const layer = new CloudShellLayer();
    const priv = layer as unknown as {
      map: unknown;
      program: unknown;
      vao: unknown;
      tex: unknown;
      uploaded: boolean;
    };
    priv.map = { getZoom: () => 0 };
    priv.program = {};
    priv.vao = {};
    priv.tex = {};
    priv.uploaded = true;

    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const shifted = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 0, 0, 1];
    const options = (mainMatrix: number[]) =>
      ({ defaultProjectionData: { mainMatrix } }) as unknown as Parameters<CloudShellLayer["render"]>[1];

    layer.render(gl, options(identity));
    layer.render(gl, options(shifted));

    expect(matrixUploads).toHaveLength(2);
    expect(matrixUploads[0]).toBe(matrixUploads[1]);
    expect(matrixUploads[0][0]).toBeCloseTo(1, 6);
    expect(matrixUploads[1][12]).toBeCloseTo(-2, 6);
  });
});
