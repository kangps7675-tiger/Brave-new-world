import { describe, expect, it } from "vitest";
import {
  CLOUD_FULL_LUMA,
  CLOUD_LAYER_ID,
  CLOUD_POLAR_FADE_FROM_DEG,
  CLOUD_POLAR_FADE_TO_DEG,
  CLOUD_PEAK_ALPHA,
  CLOUD_RASTER_OPACITY,
  CLOUD_TERRAIN_OPACITY_SCALE,
  CLOUD_ABOVE_ANCHORS,
  CLOUD_SOURCE_ID,
  CLOUD_TILE_PX,
  applyCloudAlpha,
  applyCloudCover,
  cloudBeforeId,
  cloudAlphaForLuma,
  cloudRasterOpacityExpr,
  cloudTintForLuma,
  CLOUD_LOW_TINT_RGB,
  CLOUD_HIGH_TINT_RGB,
  cloudFrameMs,
  cloudFrameIso,
  cloudPolarFade,
  cloudTileBbox3857,
  cloudTileSourceRect,
  cloudTileTemplate,
  cloudWmsTileUrl,
  cloudWorldBbox3857,
  cloudWorldWmsUrl,
  latitudeForTileRow,
  loadCloudWorldBitmap,
  parseCloudTileUrl,
  removeCloudCover,
  resetCloudWorldCacheForTests,
  type CloudLayerMap,
} from "@/lib/cloudCoverLayer";

type FakeLayer = { id: string; type?: string };

function makeFakeMap(layers: FakeLayer[] = [{ id: "background" }]) {
  const added: {
    id: string;
    source: Record<string, unknown>;
  }[] = [];
  const addedLayers: { layer: Record<string, unknown>; beforeId?: string }[] = [];
  const removed: string[] = [];
  const moved: { id: string; beforeId?: string }[] = [];
  const map: CloudLayerMap & {
    added: typeof added;
    addedLayers: typeof addedLayers;
    removed: typeof removed;
    moved: typeof moved;
  } = {
    added,
    addedLayers,
    removed,
    moved,
    getStyle: () => ({ layers }),
    getSource: (id: string) => added.find((s) => s.id === id),
    getLayer: (id: string) =>
      addedLayers.find((l) => l.layer.id === id)?.layer ?? null,
    addSource: (id: string, source: Record<string, unknown>) => {
      added.push({ id, source });
    },
    addLayer: (layer: Record<string, unknown>, beforeId?: string) => {
      addedLayers.push({ layer, beforeId });
    },
    removeLayer: (id: string) => {
      removed.push(id);
      const index = addedLayers.findIndex((l) => l.layer.id === id);
      if (index >= 0) addedLayers.splice(index, 1);
    },
    removeSource: (id: string) => {
      removed.push(id);
      const index = added.findIndex((s) => s.id === id);
      if (index >= 0) added.splice(index, 1);
    },
    moveLayer: (id: string, beforeId?: string) => {
      moved.push({ id, beforeId });
    },
  };
  return map;
}

describe("cloudAlphaForLuma — 밝기를 구름 알파로", () => {
  it("맑은 하늘은 완전히 투명하다", () => {
    expect(cloudAlphaForLuma(0)).toBe(0);
    expect(cloudAlphaForLuma(104)).toBe(0);
    expect(cloudAlphaForLuma(116)).toBe(0);
    expect(cloudAlphaForLuma(90)).toBe(0);
  });

  it("구름 꼭대기는 상한까지 차오르고 그 위로는 더 짙어지지 않는다", () => {
    const top = cloudAlphaForLuma(CLOUD_FULL_LUMA);
    expect(top).toBeCloseTo(CLOUD_PEAK_ALPHA, 5);
    expect(top).toBeLessThanOrEqual(CLOUD_PEAK_ALPHA);
    expect(cloudAlphaForLuma(245)).toBeCloseTo(CLOUD_PEAK_ALPHA, 2);
  });

  it("2027-01-01 실사 궤도 구름 — 얇은 구름은 옅고 두꺼운 구름은 꼭대기까지 세게", () => {
    // 전 지구 한 장 스트레치 기준: 폭풍 140~190, 깊은 대류 185~200
    const thin = cloudAlphaForLuma(132);
    const front = cloudAlphaForLuma(165);
    const core = cloudAlphaForLuma(CLOUD_FULL_LUMA);
    expect(thin).toBeGreaterThan(0.02);
    expect(thin).toBeLessThan(0.25);
    expect(front).toBeGreaterThan(0.45);
    expect(front).toBeLessThan(0.85);
    expect(core).toBeGreaterThanOrEqual(CLOUD_PEAK_ALPHA);
  });

  it("자료 없음 채움색(순백)은 지운다 — 극지방 흰 사각형 방지", () => {
    expect(cloudAlphaForLuma(255)).toBe(0);
    expect(cloudAlphaForLuma(254)).toBeLessThan(CLOUD_PEAK_ALPHA * 0.2);
  });

  it("밝을수록 알파가 크다(단조 증가 — 채움색 구간 전까지)", () => {
    let prev = -1;
    for (let luma = 100; luma <= 245; luma += 5) {
      const alpha = cloudAlphaForLuma(luma);
      expect(alpha).toBeGreaterThanOrEqual(prev);
      prev = alpha;
    }
  });

  it("옅게 — 전 지구에서도 꼭대기 기울기 상한을 넘기지 않는다", () => {
    for (let luma = 0; luma <= 255; luma += 1) {
      expect(cloudAlphaForLuma(luma)).toBeLessThanOrEqual(CLOUD_PEAK_ALPHA);
    }
    // 12-31 이전(감마 1.7·상한 0.92)보다 중간 밝기가 더 빨리 차오른다 — 뿌연 안개가 아니라 또렷한 구름
    expect(cloudAlphaForLuma(160)).toBeGreaterThan(0.35);
  });
});

describe("cloudTintForLuma — 구름 높이별 색", () => {
  it("낮은 구름은 청회색, 높은 구름은 순백이다", () => {
    expect(cloudTintForLuma(120)).toEqual([...CLOUD_LOW_TINT_RGB]);
    expect(cloudTintForLuma(240)).toEqual([...CLOUD_HIGH_TINT_RGB]);
  });

  it("밝을수록 R·G·B가 모두 단조롭게 밝아진다", () => {
    let prev = [-1, -1, -1];
    for (let luma = 100; luma <= 245; luma += 5) {
      const tint = cloudTintForLuma(luma);
      for (let c = 0; c < 3; c += 1) expect(tint[c]).toBeGreaterThanOrEqual(prev[c]);
      prev = tint;
    }
  });
});

describe("applyCloudAlpha — 타일 RGBA 다시 굽기", () => {
  function tile(width: number, height: number, lumaAt: (x: number, y: number) => number) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const o = (y * width + x) * 4;
        const luma = lumaAt(x, y);
        data[o] = luma;
        data[o + 1] = luma;
        data[o + 2] = luma;
        data[o + 3] = 255;
      }
    }
    return data;
  }

  it("회색조 픽셀을 높이별 색 + 밝기 알파로 바꾼다", () => {
    const data = tile(8, 8, () => 200);
    applyCloudAlpha(data, 8, 8);
    const expected = cloudTintForLuma(200).map((v) => Math.round(v));
    for (let i = 0; i < data.length; i += 4) {
      expect([data[i], data[i + 1], data[i + 2]]).toEqual(expected);
      // 꼭대기 밝기(200)는 거의 불투명하게 굽는다(2027-01-01 실사 궤도 구름)
      expect(data[i + 3]).toBeGreaterThan(200);
      expect(data[i + 3]).toBeLessThanOrEqual(Math.ceil(CLOUD_PEAK_ALPHA * 255));
    }
  });

  it("맑은 하늘은 투명하다", () => {
    const data = tile(8, 8, () => 60);
    applyCloudAlpha(data, 8, 8);
    for (let i = 3; i < data.length; i += 4) expect(data[i]).toBe(0);
  });

  it("자료 없음(순백)은 지우고, 그 경계는 몇 픽셀 걸쳐 부드럽게 만든다", () => {
    const width = 32;
    const data = tile(width, 1, (x) => (x >= 16 ? 255 : 200));
    applyCloudAlpha(data, width, 1);
    const alphaAt = (x: number) => data[x * 4 + 3];
    expect(alphaAt(width - 1)).toBe(0);
    // 경계에 붙은 구름은 깎이고, 멀어지면 원래 밝기를 되찾는다
    expect(alphaAt(15)).toBeLessThan(alphaAt(8));
    expect(alphaAt(15)).toBeGreaterThanOrEqual(0);
    expect(alphaAt(0)).toBeGreaterThan(0);
  });

  it("남동쪽 윤곽에 옅은 그림자를 깔아 구름이 떠 보이게 한다", () => {
    const w = 28;
    const h = 28;
    const data = tile(w, h, (x, y) => (x >= 4 && x < 10 && y >= 4 && y < 10 ? 220 : 60));
    applyCloudAlpha(data, w, h);
    const alphaAt = (x: number, y: number) => data[(y * w + x) * 4 + 3];
    // 구름(+4px 오프셋) 남동쪽에 그림자가 내려앉는다
    expect(alphaAt(13, 13)).toBeGreaterThan(0);
    const shadowOffset = (13 * w + 13) * 4;
    expect(data[shadowOffset]).toBeLessThan(120); // 그림자 색은 어둡다
    // 구름에서 먼 곳은 그대로 투명 — 고른 구름판 전체가 탁해지지 않는다
    expect(alphaAt(24, 24)).toBe(0);
    expect(alphaAt(1, 1)).toBe(0);
  });

  it("북서 능선은 밝게, 남동 사면은 옅게 — 볼록 음영", () => {
    const w = 32;
    const h = 32;
    // (15,15)는 경계 바로 안쪽 — 북서는 230, 남동은 150인 판
    const ridge = tile(w, h, (x, y) => (x + y < 32 ? 230 : 150));
    applyCloudAlpha(ridge, w, h);
    const ridgePixel = (15 * w + 15) * 4;
    expect(ridge[ridgePixel]).toBeGreaterThan(233); // 해를 받는 면은 청백색으로 밝아진다

    // 반대로 남동이 두꺼운 판 — 같은 자리 사면은 옅은 청회색으로 가라앉는다
    const slope = tile(w, h, (x, y) => (x + y < 32 ? 150 : 230));
    applyCloudAlpha(slope, w, h);
    const slopePixel = (15 * w + 15) * 4;
    expect(slope[slopePixel]).toBeLessThan(233);
  });

  it("원본 알파가 있으면 곱해서 살린다(누락 구역이 투명한 타일)", () => {
    const data = tile(8, 8, () => 200);
    data[3] = 0; // 첫 픽셀만 원본이 투명
    applyCloudAlpha(data, 8, 8);
    expect(data[3]).toBe(0);
    expect(data[7]).toBeGreaterThan(0);
  });
});

describe("프레임 시각", () => {
  it("3시간 전 정시로 내린다 — 타일마다 같은 시각이 와야 경계가 안 어긋난다", () => {
    const now = Date.UTC(2026, 11, 14, 15, 47, 12);
    const frame = cloudFrameMs(now);
    expect(frame).toBe(Date.UTC(2026, 11, 14, 12, 0, 0));
    expect(cloudFrameIso(frame)).toBe("2026-12-14T12:00:00.000Z");
  });

  it("같은 시간 안에서는 프레임이 변하지 않는다", () => {
    const base = Date.UTC(2026, 11, 14, 9, 1, 0);
    expect(cloudFrameMs(base)).toBe(cloudFrameMs(base + 50 * 60 * 1000));
  });
});

describe("타일 주소", () => {
  it("템플릿과 파서가 서로 맞는다", () => {
    const frame = Date.UTC(2026, 11, 14, 12, 0, 0);
    const template = cloudTileTemplate(frame);
    expect(template).toBe(`noaacloud://gmgs/${frame}/{z}/{x}/{y}`);
    const url = template.replace("{z}", "3").replace("{x}", "5").replace("{y}", "2");
    expect(parseCloudTileUrl(url)).toEqual({ frameMs: frame, z: 3, x: 5, y: 2 });
  });

  it("다른 주소는 받지 않는다", () => {
    expect(parseCloudTileUrl("https://example.test/1/2/3.png")).toBeNull();
    expect(parseCloudTileUrl("noaacloud://gmgs/abc/1/2/3")).toBeNull();
  });

  it("z0 타일은 세계 전체", () => {
    expect(cloudTileBbox3857(0, 0, 0)).toBe(
      "-20037508.34,-20037508.34,20037508.34,20037508.34",
    );
  });

  it("타일이 겹치지 않고 빈틈도 없다", () => {
    const [minX, minY, maxX, maxY] = cloudTileBbox3857(2, 1, 3)
      .split(",")
      .map(Number);
    const right = cloudTileBbox3857(2, 2, 3).split(",").map(Number);
    const below = cloudTileBbox3857(2, 1, 2).split(",").map(Number);
    expect(Math.abs(maxX - right[0])).toBeLessThan(0.02);
    expect(Math.abs(maxY - below[1])).toBeLessThan(0.02);
    expect(minX).toBeLessThan(maxX);
    expect(minY).toBeLessThan(maxY);
  });

  it("WMS 주소에 레이어·CRS·시각·bbox가 모두 들어간다", () => {
    const frame = Date.UTC(2026, 11, 14, 12, 0, 0);
    const url = cloudWmsTileUrl(frame, 2, 3, 1);
    expect(url.startsWith("https://nowcoast.noaa.gov/geoserver/observations/satellite/ows?")).toBe(
      true,
    );
    const query = new URL(url).searchParams;
    expect(query.get("request")).toBe("GetMap");
    expect(query.get("layers")).toBe("global_longwave_imagery_mosaic");
    expect(query.get("crs")).toBe("EPSG:3857");
    expect(query.get("format")).toBe("image/png");
    expect(query.get("transparent")).toBe("true");
    expect(query.get("width")).toBe(String(CLOUD_TILE_PX));
    expect(query.get("time")).toBe("2026-12-14T12:00:00.000Z");
    expect(query.get("bbox")).toBe(cloudTileBbox3857(2, 3, 1));
  });
});

describe("표시 불투명도 곡선", () => {
  const stops = CLOUD_RASTER_OPACITY.slice(3) as unknown as number[];

  it("줌을 최상위 interpolate 입력으로 쓴다 (MapLibre 규칙)", () => {
    expect(CLOUD_RASTER_OPACITY[0]).toBe("interpolate");
    expect(CLOUD_RASTER_OPACITY[3 - 1]).toEqual(["zoom"]);
  });

  it("줌이 커질수록 옅어지고 줌 6에서 완전히 사라진다", () => {
    const zoomStops: [number, number][] = [];
    for (let i = 0; i < stops.length; i += 2) zoomStops.push([stops[i], stops[i + 1]]);
    for (let i = 1; i < zoomStops.length; i += 1) {
      expect(zoomStops[i][0]).toBeGreaterThan(zoomStops[i - 1][0]);
      expect(zoomStops[i][1]).toBeLessThanOrEqual(zoomStops[i - 1][1]);
    }
    expect(zoomStops[zoomStops.length - 1][1]).toBe(0);
    expect(zoomStops[zoomStops.length - 1][0]).toBe(6);
  });

  it("전 지구에서도 또렷하다 — 0.9 이하, 지형(위성) 모드는 한 번만 옅힌다", () => {
    const values = stops.filter((_, i) => i % 2 === 1);
    for (const value of values) expect(value).toBeLessThanOrEqual(0.9);
  });

  it("2027-01-01 실사 궤도 구름 — 12-31의 0.36 안개를 거두고 지형 배수도 0.92로 올렸다", () => {
    const values = stops.filter((_, i) => i % 2 === 1) as unknown as number[];
    expect(Math.max(...values)).toBeGreaterThanOrEqual(0.85);
    expect(Math.max(...values)).toBeLessThanOrEqual(0.9);
    // 지형 배수는 12-31의 0.72에서 올라갔다(구름을 지우지 않는다)
    expect(CLOUD_TERRAIN_OPACITY_SCALE).toBeGreaterThan(0.72);
    expect(CLOUD_TERRAIN_OPACITY_SCALE).toBeLessThanOrEqual(1);
    // 일반 모드는 원래 식 그대로
    expect(cloudRasterOpacityExpr(false, false)).toBe(CLOUD_RASTER_OPACITY);
    // 지형 모드 — 모든 값에 배수가 곱해지되 마지막 0은 그대로다
    const terrain = cloudRasterOpacityExpr(false, true) as unknown as unknown[];
    expect(terrain[0]).toBe("interpolate");
    expect(terrain[terrain.length - 1]).toBe(0);
    const terrainValues = terrain.filter((_, i) => i >= 4 && i % 2 === 0) as number[];
    for (const v of terrainValues) expect(v).toBeLessThanOrEqual(0.9 * CLOUD_TERRAIN_OPACITY_SCALE + 1e-6);
    expect(terrainValues[0]).toBeCloseTo(0.9 * CLOUD_TERRAIN_OPACITY_SCALE, 3);
    // 껍데기와 이어지는 식도 지형 모드에서 같은 배율로 내려간다
    const shellTerrain = cloudRasterOpacityExpr(true, true) as unknown as number[];
    expect(shellTerrain[6]).toBeCloseTo(0.82 * CLOUD_TERRAIN_OPACITY_SCALE, 3);
  });
});

describe("극지 소거", () => {
  it("타일 행 → 위도: 메르카토르 중앙은 적도, 끝은 극", () => {
    expect(Math.abs(latitudeForTileRow(0, 0, 128, 256))).toBeLessThan(1);
    expect(latitudeForTileRow(0, 0, 0, 256)).toBeGreaterThan(80);
    expect(latitudeForTileRow(0, 0, 255, 256)).toBeLessThan(-80);
  });

  it("소거 시작 위도 아래는 그대로, 끝 위도 위는 완전히 지운다", () => {
    const fade = cloudPolarFade(2, 1, 256); // 위도 40.9°~66.5° — 소거 구간을 걸친다
    let sawPartial = false;
    for (let row = 0; row < 256; row += 1) {
      const lat = Math.abs(latitudeForTileRow(2, 1, row, 256));
      if (lat <= CLOUD_POLAR_FADE_FROM_DEG) expect(fade[row]).toBe(1);
      if (lat >= CLOUD_POLAR_FADE_TO_DEG) expect(fade[row]).toBe(0);
      if (fade[row] > 0 && fade[row] < 1) sawPartial = true;
    }
    expect(sawPartial).toBe(true);
  });

  it("극 위쪽 타일은 거의 다 사라진다", () => {
    const fade = cloudPolarFade(2, 0, 256); // 위도 66.5°~85°
    // 남쪽 끝(66.5°)만 소거 구간 끝자락이라 10% 남짓 남고, 그 위는 사실상 0
    for (let row = 0; row < 256; row += 1) expect(fade[row]).toBeLessThan(0.2);
    expect(fade[0]).toBe(0);
  });
});

describe("applyCloudCover — 지도에 올리고 내리기", () => {
  const frame = Date.UTC(2026, 11, 14, 12, 0, 0);

  it("켜면 래스터 소스·레이어를 넣고 라벨(symbol) 아래에 앉힌다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "place-label", type: "symbol" }]);
    applyCloudCover(map, { on: true, frameMs: frame });

    expect(map.added[0]?.id).toBe(CLOUD_SOURCE_ID);
    expect(map.added[0]?.source.tiles).toEqual([cloudTileTemplate(frame)]);
    expect(map.added[0]?.source.type).toBe("raster");
    expect(map.added[0]?.source.tileSize).toBe(CLOUD_TILE_PX);
    expect(map.addedLayers[0]?.layer.id).toBe(CLOUD_LAYER_ID);
    expect(map.addedLayers[0]?.beforeId).toBe("place-label");
    const paint = map.addedLayers[0]?.layer.paint as Record<string, unknown>;
    expect(paint["raster-resampling"]).toBe("linear");
    expect(paint["raster-opacity"]).toEqual(CLOUD_RASTER_OPACITY);
  });

  it("두 번 켜도 레이어를 중복으로 만들지 않는다", () => {
    const map = makeFakeMap();
    applyCloudCover(map, { on: true, frameMs: frame });
    applyCloudCover(map, { on: true, frameMs: frame });
    expect(map.added).toHaveLength(1);
    expect(map.addedLayers).toHaveLength(1);
  });

  it("끄면 레이어와 소스를 같이 지운다 — 타일 요청도 멈춘다", () => {
    const map = makeFakeMap();
    applyCloudCover(map, { on: true, frameMs: frame });
    applyCloudCover(map, { on: false, frameMs: frame });
    expect(map.removed).toContain(CLOUD_LAYER_ID);
    expect(map.removed).toContain(CLOUD_SOURCE_ID);
  });

  it("프레임이 바뀌면 소스를 갈아 끼운다", () => {
    const map = makeFakeMap();
    applyCloudCover(map, { on: true, frameMs: frame });
    applyCloudCover(map, { on: true, frameMs: frame + 60 * 60 * 1000 });
    expect(map.removed).toContain(CLOUD_SOURCE_ID);
    expect(map.added).toHaveLength(1);
    expect(map.added[0]?.source.tiles).toEqual([
      cloudTileTemplate(frame + 60 * 60 * 1000),
    ]);
    expect(map.addedLayers).toHaveLength(1);
  });

  it("속보 핀·지명 바로 아래에 끼워 넣는다 — 항공기 위, 핀 아래", () => {
    const map = makeFakeMap([
      { id: "background" },
      { id: "place-label", type: "symbol" },
      { id: "aircraft-symbols", type: "symbol" },
      { id: "flash-neon-hit", type: "circle" },
      { id: "map-labels-text", type: "symbol" },
    ]);
    expect(cloudBeforeId(map)).toBe(CLOUD_ABOVE_ANCHORS[0]);
    applyCloudCover(map, { on: true, frameMs: frame });
    expect(map.addedLayers[0]?.beforeId).toBe("flash-neon-hit");
  });

  it("핀이 없으면 지명 위를 지킨다", () => {
    const map = makeFakeMap([
      { id: "background" },
      { id: "aircraft-symbols", type: "symbol" },
      { id: "map-labels-text", type: "symbol" },
    ]);
    expect(cloudBeforeId(map)).toBe("map-labels-text");
  });

  it("React 레이어가 늦게 붙어 순서가 밀리면 moveLayer로 되돌린다", () => {
    const map = makeFakeMap([
      { id: "background" },
      { id: "flash-neon-hit", type: "circle" },
      { id: "map-labels-text", type: "symbol" },
    ]);
    applyCloudCover(map, { on: true, frameMs: frame });
    applyCloudCover(map, { on: true, frameMs: frame });
    expect(map.moved.at(-1)).toEqual({ id: CLOUD_LAYER_ID, beforeId: "flash-neon-hit" });
  });

  it("지도가 소스 조작을 거부해도 던지지 않는다 — 구름 없이 지도는 돈다", () => {
    const map: CloudLayerMap = {
      getStyle: () => ({ layers: [] }),
      getSource: () => null,
      getLayer: () => null,
      addSource: () => {
        throw new Error("style not loaded");
      },
    };
    expect(() => applyCloudCover(map, { on: true, frameMs: frame })).not.toThrow();
    expect(() => removeCloudCover(map)).not.toThrow();
  });
});

describe("전 지구 한 장 원본과 타일 잘라내기", () => {
  it("전 지구 WMS 주소는 2048²·세계 전체 bbox·같은 레이어/시각", () => {
    expect(cloudWorldBbox3857()).toBe("-20037508.34,-20037508.34,20037508.34,20037508.34");
    const frame = Date.UTC(2026, 11, 14, 12, 0, 0);
    const q = new URL(cloudWorldWmsUrl(frame)).searchParams;
    expect(q.get("width")).toBe("2048");
    expect(q.get("height")).toBe("2048");
    expect(q.get("layers")).toBe("global_longwave_imagery_mosaic");
    expect(q.get("bbox")).toBe(cloudWorldBbox3857());
    expect(q.get("time")).toBe("2026-12-14T12:00:00.000Z");
  });

  it("z/x/y 타일은 2048² 원본의 해당 사각형이다 — 이음매가 없다", () => {
    expect(cloudTileSourceRect({ z: 2, x: 1, y: 3 }, 2048)).toEqual({ sx: 512, sy: 1536, sw: 512, sh: 512 });
    expect(cloudTileSourceRect({ z: 3, x: 7, y: 0 }, 2048)).toEqual({ sx: 1792, sy: 0, sw: 256, sh: 256 });
    // z0 타일은 원본 전체
    expect(cloudTileSourceRect({ z: 0, x: 0, y: 0 }, 2048)).toEqual({ sx: 0, sy: 0, sw: 2048, sh: 2048 });
    // 타일 수가 원본을 빈틈없이 덮는다
    const covered = cloudTileSourceRect({ z: 2, x: 3, y: 3 }, 2048);
    expect(covered.sx + covered.sw).toBe(2048);
    expect(covered.sy + covered.sh).toBe(2048);
  });

  it("원본은 프레임당 한 번만 받고(공유), 실패한 프레임은 다시 시도한다", async () => {
    resetCloudWorldCacheForTests();
    const frame = 1_700_000_000_000;
    let calls = 0;
    const fake = { width: 2048, close: () => {} } as unknown as ImageBitmap;
    const loader = async () => {
      calls += 1;
      return fake;
    };
    const [a, b] = await Promise.all([
      loadCloudWorldBitmap(frame, loader),
      loadCloudWorldBitmap(frame, loader),
    ]);
    expect(a).toBe(fake);
    expect(b).toBe(fake);
    expect(calls).toBe(1);
    // 같은 프레임은 캐시에서 바로
    expect(await loadCloudWorldBitmap(frame, loader)).toBe(fake);
    expect(calls).toBe(1);

    // 실패하면 캐시에서 지워 다음 호출이 다시 받는다
    resetCloudWorldCacheForTests();
    const frame2 = frame + 3_600_000;
    let attempts = 0;
    const flaky = async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("network");
      return fake;
    };
    await expect(loadCloudWorldBitmap(frame2, flaky)).rejects.toThrow("network");
    expect(await loadCloudWorldBitmap(frame2, flaky)).toBe(fake);
    expect(attempts).toBe(2);
    resetCloudWorldCacheForTests();
  });
});
