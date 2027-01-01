import { describe, expect, it } from "vitest";
import {
  CLOUD_SHELL_ALTITUDE,
  CLOUD_SHELL_BASE_ALTITUDE,
  CLOUD_SHELL_GLSL_FRAGMENT,
  CLOUD_SHELL_LAYER_ID,
  CLOUD_SHELL_NIGHT_DIM,
  CLOUD_SHELL_RADIUS,
  CLOUD_SHELL_TERRAIN_OPACITY_SCALE,
  CLOUD_SHELL_TEXTURE_PX,
  CloudShellLayer,
  applyCloudShell,
  cloudShellOpacity,
  cloudShellOpacityFor,
  loadCloudShellTexture,
  removeCloudShell,
} from "./cloudShell";
import {
  CLOUD_LAYER_ID,
  CLOUD_RASTER_OPACITY_WITH_SHELL,
  CLOUD_RASTER_SHELL_MINZOOM,
  CLOUD_SOURCE_ID,
  CLOUD_WORLD_PX,
  cloudWorldWmsUrl,
  isCloudShellActive,
  setCloudShellActive,
  setCloudShellExpected,
  type CloudLayerMap,
} from "./cloudCoverLayer";

function fakeMap() {
  const layers = new Map<string, unknown>([["flash-neon-hit", {}]]);
  const sources = new Map<string, Record<string, unknown>>();
  const addedLayers: { id: string; layer: unknown }[] = [];
  const paint: Array<[string, string, unknown]> = [];
  const map = {
    getStyle: () => ({ layers: [...layers.keys()].map((id) => ({ id })) }),
    getSource: (id: string) => sources.get(id),
    getLayer: (id: string) => layers.get(id),
    addSource: (id: string, source: Record<string, unknown>) => void sources.set(id, source),
    removeSource: (id: string) => void sources.delete(id),
    addLayer: (layer: { id: string }) => {
      layers.set(layer.id, layer);
      addedLayers.push({ id: layer.id, layer });
    },
    removeLayer: (id: string) => void layers.delete(id),
    moveLayer: () => undefined,
    setPaintProperty: (id: string, name: string, value: unknown) => void paint.push([id, name, value]),
  };
  return {
    map: map as unknown as CloudLayerMap & Parameters<typeof applyCloudShell>[0],
    layers,
    sources,
    addedLayers,
    paint,
  };
}

describe("구름 껍데기", () => {
  it("껍데기는 땅보다 위의 구면이고 높이는 실제 구름 높이의 몇 배 안쪽이다", () => {
    expect(CLOUD_SHELL_RADIUS).toBeGreaterThan(1);
    expect(CLOUD_SHELL_RADIUS - 1).toBeLessThan(0.01);
    expect(CLOUD_SHELL_RADIUS - 1).toBeGreaterThan(0.0015);
    // 3D 두께용 낮은 껍데기(구름 바닥)는 윗면보다 아래에 있다
    expect(CLOUD_SHELL_BASE_ALTITUDE).toBeGreaterThan(0);
    expect(CLOUD_SHELL_BASE_ALTITUDE).toBeLessThan(CLOUD_SHELL_ALTITUDE);
  });

  it("줌 불투명도는 멀리서 가장 짙고 3.6에서 0이 되며 평면 구름과 이어진다", () => {
    // 2027-01-01 실사 궤도 구름 — 밝기 곡선이 맑은 하늘을 0으로 비우므로 0.9대로 올렸다
    expect(cloudShellOpacity(0)).toBeGreaterThan(0.85);
    expect(cloudShellOpacity(0)).toBeLessThanOrEqual(0.92);
    expect(cloudShellOpacity(2.4)).toBeLessThan(cloudShellOpacity(2));
    expect(cloudShellOpacity(3.6)).toBe(0);
    expect(cloudShellOpacity(8)).toBe(0);
    expect(cloudShellOpacity(Number.NaN)).toBeGreaterThan(0);
    // 지형(위성) 모드 배수는 12-31의 0.72에서 올라갔다
    expect(CLOUD_SHELL_TERRAIN_OPACITY_SCALE).toBeGreaterThan(0.72);
    expect(cloudShellOpacityFor(0, true)).toBeCloseTo(cloudShellOpacity(0) * CLOUD_SHELL_TERRAIN_OPACITY_SCALE, 6);
    expect(cloudShellOpacityFor(0, true)).toBeGreaterThan(0.75);
    expect(cloudShellOpacityFor(0, true)).toBeLessThan(cloudShellOpacityFor(0, false));
    // 껍데기가 줄어드는 만큼 평면 구름이 올라온다(합이 크게 꺼지지 않는다)
    expect(CLOUD_RASTER_OPACITY_WITH_SHELL[3]).toBe(2.4);
    expect(CLOUD_RASTER_OPACITY_WITH_SHELL[4]).toBe(0);
    for (const z of [2.4, 3, 3.6]) {
      const raster = z <= 2.4 ? 0 : (0.82 * (z - 2.4)) / 1.2;
      expect(raster + cloudShellOpacity(z)).toBeGreaterThan(0.75);
    }
  });

  it("텍스처는 전 지구 한 장(2048², 메르카토르)이다 — 타일 16장을 이어 붙이지 않는다", () => {
    expect(CLOUD_SHELL_TEXTURE_PX).toBe(2048);
    expect(CLOUD_WORLD_PX).toBe(CLOUD_SHELL_TEXTURE_PX);
    const frame = Date.UTC(2026, 11, 14, 12, 0, 0);
    const url = new URL(cloudWorldWmsUrl(frame));
    expect(url.origin + url.pathname).toBe(
      "https://nowcoast.noaa.gov/geoserver/observations/satellite/ows",
    );
    expect(url.searchParams.get("layers")).toBe("global_longwave_imagery_mosaic");
    expect(url.searchParams.get("width")).toBe("2048");
    expect(url.searchParams.get("height")).toBe("2048");
    expect(url.searchParams.get("crs")).toBe("EPSG:3857");
    expect(url.searchParams.get("time")).toBe("2026-12-14T12:00:00.000Z");
    // 전 지구 bbox라 경계가 세계 반폭(±20037508.34)
    expect(url.searchParams.get("bbox")).toBe(
      "-20037508.34,-20037508.34,20037508.34,20037508.34",
    );
  });

  it("껍데기 텍스처를 못 받으면 null을 돌려 평면 구름에 맡긴다", async () => {
    const failed = await loadCloudShellTexture(1, async () => {
      throw new Error("x");
    });
    expect(failed).toBeNull();
    const bitmap = { width: 2048 } as ImageBitmap;
    const ok = await loadCloudShellTexture(1, async () => bitmap);
    expect(ok).toBe(bitmap);
  });

  it("셰이더는 실사 궤도 구름 — 밝기 곡선·가장자리 샤프닝·해 쪽 자체 음영·림 두께를 GPU에서 그린다", () => {
    const f = CLOUD_SHELL_GLSL_FRAGMENT;
    // 두 구와 교차하고 이음매 mip 문제를 막으며 그림자를 알파로만 더한다(기존 계약)
    expect(f).toContain("u_radius * u_radius");
    expect(f).toContain("textureGrad");
    expect(f).toContain("fwidth");
    expect(f).toContain("u_night_dim");
    expect(f).toContain("float cloudAlpha = aCloud + shadowA * (1.0 - aCloud);");
    // 2027-01-02 지평선 위 하늘 구름 띠를 구름 층 뒤에 합성한다
    expect(f).toContain("vec3 premul = rgb * aCloud + skyRgb * skyAlpha * (1.0 - cloudAlpha);");
    expect(f).toContain("outColor = vec4(premul, alpha);");
    // 밝기 → 밀도 곡선이 cloudCoverLayer.ts와 같은 상수다
    expect(f).toContain("const float CLEAR_LUMA = 116.0 / 255.0;");
    expect(f).toContain("const float FULL_LUMA = 204.0 / 255.0;");
    expect(f).toContain("const float ALPHA_GAMMA = 1.05;");
    expect(f).toContain("const float PEAK_ALPHA = 0.96;");
    // 12-31의 낮은 상수(118·238·1.7)를 되돌리지 않는다
    expect(CLOUD_SHELL_NIGHT_DIM).toBeGreaterThan(0.18);
    expect(f).toContain("smoothstep(POLAR_FROM, POLAR_TO, latDeg)");
    // 가장자리 샤프닝(밉맵 차이), 해 쪽 자체 음영, 낮은 껍데기(림 두께), 박명 토글
    expect(f).toContain("textureLod");
    expect(f).toContain("SHARPEN_GAIN");
    expect(f).toContain("RELIEF_GAIN");
    expect(f).toContain("BASE_SHELL_RADIUS");
    expect(f).toContain("u_twilight");
    // 분기 안에서 미분하지 않도록 첫 return/discard는 맨 끝에만 있다
    const before = f.slice(0, f.indexOf("textureGrad(u_cloud, uvS"));
    expect(before).not.toContain("discard");
  });

  it("applyCloudShell: 올리고, 같은 자리에서 다시 불러도 한 번만 붙고, 끄면 지운다", () => {
    const { map, layers, addedLayers, paint } = fakeMap();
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
    expect(addedLayers.some((l) => l.id === CLOUD_SHELL_LAYER_ID)).toBe(true);
    removeCloudShell(map);
  });

  it("껍데기를 올리면 평면 타일 소스는 줌 3.0부터만 요청하고, 텍스처를 못 받으면 0까지 되돌린다", () => {
    const { map, sources, addedLayers, layers } = fakeMap();
    // 1) 보통(껍데기 없음) 소스는 줌 0부터
    setCloudShellActive(map, false);
    map.addSource?.(CLOUD_SOURCE_ID, { type: "raster", minzoom: 0 });
    expect(sources.get(CLOUD_SOURCE_ID)?.minzoom).toBe(0);
    // 2) 껍데기를 올리면 소스를 minzoom 3.0으로 다시 만든다
    applyCloudShell(map, { on: true, frameMs: 1 });
    expect(sources.get(CLOUD_SOURCE_ID)?.minzoom).toBe(CLOUD_RASTER_SHELL_MINZOOM);
    expect(CLOUD_RASTER_SHELL_MINZOOM).toBeGreaterThan(2.4);
    // 3) 텍스처를 끝내 못 받으면 평면 구름이 저줌까지 전부 맡는다(minzoom 0 복귀)
    const shell = addedLayers.filter((l) => l.id === CLOUD_SHELL_LAYER_ID).at(-1)?.layer as CloudShellLayer;
    shell.onTextureFailed?.();
    expect(sources.get(CLOUD_SOURCE_ID)?.minzoom).toBe(0);
    expect(isCloudShellActive(map)).toBe(false);
    // 4) 다시 기대 상태로 돌리면 3.0
    setCloudShellExpected(map, true, 1);
    expect(sources.get(CLOUD_SOURCE_ID)?.minzoom).toBe(CLOUD_RASTER_SHELL_MINZOOM);
    expect(layers.has(CLOUD_SHELL_LAYER_ID)).toBe(true);
    applyCloudShell(map, { on: false, frameMs: 1 });
    setCloudShellExpected(map, false, 1);
  });

  it("CloudShellLayer.render는 매 프레임 행렬을 새로 만들지 않고 스크래치 버퍼를 재사용한다", () => {
    const matrixUploads: Float32Array[] = [];
    const floats: Record<string, number> = {};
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
      uniform1f: (loc: unknown, value: number) => {
        floats[String(loc)] = value;
      },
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
      uniforms: Record<string, unknown>;
    };
    priv.map = { getZoom: () => 0 };
    priv.program = {};
    priv.vao = {};
    priv.tex = {};
    priv.uploaded = true;
    priv.uniforms = { u_night_dim: "night", u_twilight: "twilight", u_opacity: "opacity" };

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
    // 밤 쪽 구름도 0.18이 아니라 0.62로 남는다(어두운 지구 위 은회색 실루엣)
    expect(floats.night).toBe(CLOUD_SHELL_NIGHT_DIM);
    expect(floats.twilight).toBe(1);
    expect(floats.opacity).toBeCloseTo(cloudShellOpacity(0), 6);
    expect(CLOUD_SHELL_NIGHT_DIM).toBeGreaterThan(0.4);
  });
});
