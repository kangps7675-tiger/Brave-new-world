import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyOceanGlint,
  GLINT_GLSL_FRAGMENT,
  GLINT_GLSL_VERTEX,
  glintDirections,
  glintIntensity,
  glintIntensityAtNormal,
  glintRippleParams,
  glintZoomStrength,
  invertMat4,
  latToMercatorY,
  lonToMercatorX,
  mercatorYToLat,
  multiplyMat4,
  OCEAN_GLINT_CORE_ALPHA,
  OCEAN_GLINT_CORE_COLOR,
  OCEAN_GLINT_CORE_EXPONENT,
  OCEAN_GLINT_HALO_ALPHA,
  OCEAN_GLINT_HALO_COLOR,
  OCEAN_GLINT_HALO_EXPONENT,
  OCEAN_GLINT_LAYER_ID,
  OCEAN_GLINT_LIMB_FADE,
  OCEAN_GLINT_MAX_ALPHA,
  OCEAN_GLINT_REGION_MIN_ZOOM,
  OCEAN_GLINT_RIPPLE,
  OCEAN_GLINT_SUN_FADE,
  OCEAN_GLINT_WATER_MASK_URL,
  OCEAN_GLINT_WATERWAY_INTERMITTENT_FACTOR,
  OCEAN_GLINT_WATERWAY_MAX_PX,
  OCEAN_GLINT_WATERWAY_MIN_PX,
  OCEAN_GLINT_WATERWAY_MIN_ZOOM,
  OCEAN_GLINT_ZOOM_STOPS,
  OceanGlintLayer,
  paintWaterFeatures,
  regionContainsLngLat,
  regionCoversBounds,
  regionFromBounds,
  removeOceanGlint,
  resetOceanGlintForTests,
  riverMaskWidthPx,
  sunDirection,
  unitVector,
  waterLayerIdsFromStyle,
  waterMaskUv,
  type OceanGlintMap,
  type WaterFeatureLike,
} from "@/lib/oceanGlint";

const sun = { lat: 0, lon: 0 };

describe("반사 방향 (glintDirections)", () => {
  it("카메라가 해 바로 아래면 이등분 벡터도 그 점이다", () => {
    const d = glintDirections(sun, { lat: 0, lon: 0 })!;
    expect(d.hx).toBeCloseTo(0, 6);
    expect(d.hy).toBeCloseTo(0, 6);
    expect(d.hz).toBeCloseTo(1, 6);
  });
  it("카메라가 해 반대편이면 반사 자리가 없다", () => {
    expect(glintDirections(sun, { lat: 0, lon: 180 })).toBeNull();
  });
  it("해와 카메라가 60도 떨어지면 반사점은 30도 지점이다", () => {
    const d = glintDirections(sun, { lat: 0, lon: 60 })!;
    // unitVector는 (cos lat sin lon, sin lat, cos lat cos lon) — 경도 30도의 법선과 H가 같아야 한다
    const [nx, ny, nz] = unitVector(0, 30);
    expect(d.hx).toBeCloseTo(nx, 6);
    expect(d.hy).toBeCloseTo(ny, 6);
    expect(d.hz).toBeCloseTo(nz, 6);
  });
  it("해 방향은 unitVector와 같은 축이다", () => {
    const s = sunDirection({ lat: 23.4, lon: -41.2 });
    const u = unitVector(23.4, -41.2);
    expect(s[0]).toBeCloseTo(u[0], 9);
    expect(s[1]).toBeCloseTo(u[1], 9);
    expect(s[2]).toBeCloseTo(u[2], 9);
    expect(Math.hypot(...s)).toBeCloseTo(1, 9);
  });
  it("값이 유한하지 않으면 null", () => {
    expect(glintDirections({ lat: NaN, lon: 0 }, { lat: 0, lon: 0 })).toBeNull();
  });
});

describe("2,000km 궤도 두 갈래 반사 프로필 (glintIntensity)", () => {
  const d = glintDirections(sun, { lat: 0, lon: 60 })!;

  it("정반사점(0°, 30°E)이 가장 밝고 알파 상한을 넘지 않는다", () => {
    const peak = glintIntensity(d, 0, 30);
    expect(peak).toBeGreaterThan(OCEAN_GLINT_MAX_ALPHA * 0.95);
    expect(peak).toBeLessThanOrEqual(OCEAN_GLINT_MAX_ALPHA + 1e-9);
    expect(peak).toBeGreaterThan(glintIntensity(d, 0, 40));
    expect(peak).toBeGreaterThan(glintIntensity(d, 10, 30));
  });

  it("넓은 헤일로 — 반사점에서 15도 벗어나도 옅게 남는다", () => {
    const fifteen = glintIntensity(d, 0, 45);
    expect(fifteen).toBeGreaterThan(0.04);
    // 예전 지수 220이었다면 15도에서 거의 0이었다
    const legacy = Math.pow(Math.cos(15 * (Math.PI / 180)), 220) * 0.38;
    expect(fifteen).toBeGreaterThan(legacy * 10);
  });

  it("좁은 코어 — 20도 밖에서는 급격히 떨어진다", () => {
    const twenty = glintIntensity(d, 0, 50);
    const eight = glintIntensity(d, 0, 38);
    expect(eight).toBeGreaterThan(twenty * 3);
    expect(twenty).toBeLessThan(0.06);
  });

  it("코어 지수가 헤일로 지수보다 크고 두 알파 모두 양수다", () => {
    expect(OCEAN_GLINT_CORE_EXPONENT).toBeGreaterThan(OCEAN_GLINT_HALO_EXPONENT);
    expect(OCEAN_GLINT_HALO_EXPONENT).toBeGreaterThanOrEqual(18);
    expect(OCEAN_GLINT_HALO_EXPONENT).toBeLessThanOrEqual(30);
    expect(OCEAN_GLINT_CORE_EXPONENT).toBeGreaterThanOrEqual(120);
    expect(OCEAN_GLINT_CORE_EXPONENT).toBeLessThanOrEqual(160);
    expect(OCEAN_GLINT_HALO_ALPHA).toBeGreaterThan(0);
    expect(OCEAN_GLINT_CORE_ALPHA).toBeGreaterThan(0);
  });

  it("해가 지평선 아래면 0이다", () => {
    expect(glintIntensity(d, 0, 100)).toBe(0);
  });
  it("카메라 반대편이면 0이다", () => {
    expect(glintIntensity(d, 0, -120)).toBe(0);
  });
  it("법선으로 바로 계산해도 같은 값이다", () => {
    const [nx, ny, nz] = unitVector(0, 30);
    expect(glintIntensityAtNormal(d, nx, ny, nz)).toBeCloseTo(glintIntensity(d, 0, 30), 12);
  });
  it("박명·림 페이드는 0에서 시작해 안쪽에서 1이 된다", () => {
    expect(OCEAN_GLINT_SUN_FADE.from).toBe(0);
    expect(OCEAN_GLINT_LIMB_FADE.from).toBe(0);
    const d90 = glintDirections(sun, { lat: 0, lon: 90 })!;
    // 반사점(0,45)은 해·카메라 모두 45도 위 → 페이드 없음
    const spec = glintIntensity(d90, 0, 45);
    expect(spec).toBeCloseTo(OCEAN_GLINT_MAX_ALPHA, 5);
  });
});

describe("줌별 반사광 세기 (glintZoomStrength) — 확대해도 꺼지지 않는다", () => {
  it("줌 구간은 단조 감소하고 0~4 궤도에서는 1이다", () => {
    expect(glintZoomStrength(0)).toBe(1);
    expect(glintZoomStrength(2.2)).toBe(1);
    expect(glintZoomStrength(4)).toBe(1);
    for (let i = 1; i < OCEAN_GLINT_ZOOM_STOPS.length; i += 1) {
      expect(OCEAN_GLINT_ZOOM_STOPS[i][1]).toBeLessThanOrEqual(OCEAN_GLINT_ZOOM_STOPS[i - 1][1]);
      expect(OCEAN_GLINT_ZOOM_STOPS[i][0]).toBeGreaterThan(OCEAN_GLINT_ZOOM_STOPS[i - 1][0]);
    }
  });
  it("줌 0~16 어디에서도 0이 되지 않고, 확대 구간에서도 절반 가까이 유지한다", () => {
    for (let z = 0; z <= 16; z += 0.25) {
      const s = glintZoomStrength(z);
      expect(s).toBeGreaterThanOrEqual(0.48);
      expect(s).toBeLessThanOrEqual(1);
    }
    expect(glintZoomStrength(16)).toBeCloseTo(0.48, 6);
    expect(glintZoomStrength(5.5)).toBeCloseTo(0.88, 6);
    expect(glintZoomStrength(10)).toBeCloseTo(0.62, 6);
  });
  it("NaN·범위 밖 줌도 안전한 값으로 떨어진다", () => {
    expect(glintZoomStrength(Number.NaN)).toBe(1);
    expect(glintZoomStrength(-5)).toBe(1);
    expect(glintZoomStrength(99)).toBe(glintZoomStrength(16));
  });
});

describe("물 마스크 좌표", () => {
  it("전역 마스크 uv — (0,0)은 한가운데, 날짜변경선은 0/1로 감긴다", () => {
    expect(waterMaskUv(0, 0)).toEqual({ u: 0.5, v: 0.5 });
    const wrap = waterMaskUv(0, 180);
    expect(wrap.u).toBeCloseTo(0, 9);
    expect(wrap.v).toBeCloseTo(0.5, 9);
    expect(waterMaskUv(90, 0).v).toBeCloseTo(0, 9);
    expect(waterMaskUv(-90, 0).v).toBeCloseTo(1, 9);
  });
  it("메르카토르 변환은 왕복한다", () => {
    expect(latToMercatorY(0)).toBeCloseTo(0.5, 9);
    expect(lonToMercatorX(0)).toBeCloseTo(0.5, 9);
    expect(lonToMercatorX(-180)).toBeCloseTo(0, 9);
    expect(lonToMercatorX(180)).toBeCloseTo(1, 9);
    for (const lat of [-70, -45, -10, 0, 12.5, 47.7, 71]) {
      expect(mercatorYToLat(latToMercatorY(lat))).toBeCloseTo(lat, 6);
    }
    // 위도 ±90은 메르카토르 유효 범위로 잘린다
    expect(Number.isFinite(latToMercatorY(90))).toBe(true);
  });
});

function fakeBounds(west: number, south: number, east: number, north: number) {
  return {
    getWest: () => west,
    getSouth: () => south,
    getEast: () => east,
    getNorth: () => north,
  };
}

describe("지역 물 마스크 사각형 (regionFromBounds)", () => {
  it("시야를 PAD배 넓히고 그 안의 점은 들어간다", () => {
    const b = fakeBounds(120, 30, 130, 40);
    const rect = regionFromBounds(b, 1.35);
    const viewWidth = lonToMercatorX(130) - lonToMercatorX(120);
    expect(rect.width).toBeCloseTo(viewWidth * 1.35, 9);
    expect(regionContainsLngLat(rect, 35, 125)).toBe(true);
    expect(regionContainsLngLat(rect, 35, 119)).toBe(true); // 패딩 안쪽
    expect(regionContainsLngLat(rect, 35, 116)).toBe(false); // 패딩 밖
    expect(regionContainsLngLat(rect, 35, 100)).toBe(false);
    expect(regionCoversBounds(rect, b)).toBe(true);
  });
  it("날짜변경선을 넘는 시야도 이어진다", () => {
    const b = fakeBounds(175, -10, -175, 10); // 서 > 동
    const rect = regionFromBounds(b, 1.35);
    expect(rect.width).toBeGreaterThan(0);
    expect(rect.width).toBeLessThan(0.1);
    expect(regionContainsLngLat(rect, 0, 179)).toBe(true);
    expect(regionContainsLngLat(rect, 0, -179)).toBe(true);
    expect(regionContainsLngLat(rect, 0, 170)).toBe(false);
    expect(regionCoversBounds(rect, b)).toBe(true);
  });
  it("시야가 지역 밖으로 밀리면 덮지 못한다고 알려 준다", () => {
    const rect = regionFromBounds(fakeBounds(120, 30, 130, 40), 1.35);
    expect(regionCoversBounds(rect, fakeBounds(120, 30, 140, 40))).toBe(false);
    expect(regionCoversBounds(rect, fakeBounds(120, 30, 130, 60))).toBe(false);
  });
  it("극 근처 시야는 메르카토르 [0,1] 안으로 잘린다", () => {
    const rect = regionFromBounds(fakeBounds(-20, 60, 20, 89), 1.35);
    expect(rect.y0).toBeGreaterThanOrEqual(0);
    expect(rect.y0 + rect.height).toBeLessThanOrEqual(1 + 1e-9);
    expect(rect.height).toBeGreaterThan(0);
  });
});

describe("행렬 반전 (invertMat4)", () => {
  it("단위행렬의 역은 단위행렬이다", () => {
    const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const inv = invertMat4(id)!;
    for (let i = 0; i < 16; i += 1) expect(inv[i]).toBeCloseTo(id[i], 12);
  });
  it("임의의 4×4 행렬과 곱하면 단위행렬이 나온다", () => {
    const m = [
      2, 0.5, -1, 0.2,
      0.1, 3, 0.7, -0.4,
      -0.5, 0.2, 4, 0.3,
      10, -20, 30, 1,
    ];
    const inv = invertMat4(m)!;
    expect(inv).not.toBeNull();
    const prod = multiplyMat4(inv, m);
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        expect(prod[c * 4 + r]).toBeCloseTo(r === c ? 1 : 0, 9);
      }
    }
  });
  it("특이행렬은 null", () => {
    expect(invertMat4(new Array(16).fill(0))).toBeNull();
    expect(invertMat4([1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0])).toBeNull();
  });
  it("재사용 버퍼(out)를 주면 새 배열을 만들지 않고 그 안에 채운다", () => {
    const out = new Float64Array(16);
    const m = [
      2, 0.5, -1, 0.2,
      0.1, 3, 0.7, -0.4,
      -0.5, 0.2, 4, 0.3,
      10, -20, 30, 1,
    ];
    const inv = invertMat4(m, out);
    expect(inv).toBe(out);
    const prod = multiplyMat4(inv!, m);
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        expect(prod[c * 4 + r]).toBeCloseTo(r === c ? 1 : 0, 9);
      }
    }
    // 특이행렬이면 out을 건드리지 않고 null을 돌려준다
    out.fill(7);
    expect(invertMat4(new Array(16).fill(0), out)).toBeNull();
    expect(out[0]).toBe(7);
  });
});

describe("지도 스타일의 물 레이어 찾기 (waterLayerIdsFromStyle)", () => {
  it("OpenFreeMap dark — water fill + waterway line", () => {
    const ids = waterLayerIdsFromStyle({
      layers: [
        { id: "background", type: "background" },
        { id: "water", type: "fill", "source-layer": "water" },
        { id: "water_name", type: "symbol", "source-layer": "water_name" },
        { id: "waterway", type: "line", "source-layer": "waterway" },
      ],
    });
    expect(ids).toEqual(["water", "waterway"]);
  });
  it("OpenFreeMap liberty — waterway_river/other/tunnel + water", () => {
    const ids = waterLayerIdsFromStyle({
      layers: [
        { id: "waterway_tunnel", type: "line", "source-layer": "waterway" },
        { id: "waterway_river", type: "line", "source-layer": "waterway" },
        { id: "waterway_other", type: "line", "source-layer": "waterway" },
        { id: "water", type: "fill", "source-layer": "water" },
        { id: "waterway_line_label", type: "symbol", "source-layer": "waterway" },
      ],
    });
    expect(ids).toEqual(["waterway_tunnel", "waterway_river", "waterway_other", "water"]);
  });
  it("레이어가 없으면 빈 배열", () => {
    expect(waterLayerIdsFromStyle(undefined)).toEqual([]);
    expect(waterLayerIdsFromStyle({ layers: [] })).toEqual([]);
  });
});

type FakeCtx = {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  ops: string[];
  fills: Array<{ rule: string | undefined; subpaths: Array<Array<[number, number]>> }>;
  strokes: Array<{ width: number; subpaths: Array<Array<[number, number]>> }>;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  closePath: () => void;
  fill: (rule?: string) => void;
  stroke: () => void;
};

function fakeCtx(): FakeCtx {
  let path: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> = [];
  const ctx: FakeCtx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    ops: [],
    fills: [],
    strokes: [],
    fillRect: (x, y, w, h) => ctx.ops.push(`fillRect ${x},${y},${w},${h},${ctx.fillStyle}`),
    beginPath: () => {
      path = [];
      current = [];
    },
    moveTo: (x, y) => {
      if (current.length) path.push(current);
      current = [[x, y]];
    },
    lineTo: (x, y) => {
      current.push([x, y]);
    },
    closePath: () => {
      if (current.length) path.push(current);
      current = [];
    },
    fill: (rule) => {
      if (current.length) path.push(current);
      ctx.fills.push({ rule, subpaths: path });
      path = [];
      current = [];
    },
    stroke: () => {
      if (current.length) path.push(current);
      ctx.strokes.push({ width: ctx.lineWidth, subpaths: path });
      path = [];
      current = [];
    },
  };
  return ctx;
}

describe("지역 물 마스크 그리기 (paintWaterFeatures)", () => {
  const rect = regionFromBounds(fakeBounds(0, 0, 10, 10), 1);

  it("검은 캔버스를 깔고 폴리곤은 evenodd(구멍 포함)로 흰색을 채운다", () => {
    const ctx = fakeCtx();
    const polygon: WaterFeatureLike = {
      geometry: {
        type: "Polygon",
        coordinates: [
          [[1, 1], [9, 1], [9, 9], [1, 9], [1, 1]],
          [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]],
        ],
      },
    };
    const n = paintWaterFeatures(ctx as never, [polygon], rect, 1024, { degPerPxLon: 0.01, centerLat: 5, zoom: 12 });
    expect(n).toBe(1);
    expect(ctx.ops[0]).toContain("fillRect");
    expect(ctx.fills).toHaveLength(1);
    expect(ctx.fills[0].rule).toBe("evenodd");
    expect(ctx.fills[0].subpaths).toHaveLength(2);
    // 첫 점은 지역 안의 올바른 픽셀 자리로 간다
    const [x, y] = ctx.fills[0].subpaths[0][0];
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(1024);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(1024);
  });

  it("지역 서쪽으로 걸친 타일 다각형은 반대편 끝으로 감기지 않고 음수 x로 간다", () => {
    const ctx = fakeCtx();
    // 사각형은 lon 0~10(패딩 없음). 다각형은 lon -2~6이라 서쪽 일부가 사각형 밖이다
    const polygon: WaterFeatureLike = {
      geometry: {
        type: "Polygon",
        coordinates: [[[-2, 1], [6, 1], [6, 9], [-2, 9], [-2, 1]]],
      },
    };
    paintWaterFeatures(ctx as never, [polygon], rect, 1024, { degPerPxLon: 0.01, centerLat: 5, zoom: 12 });
    const xs = ctx.fills[0].subpaths[0].map((p) => p[0]);
    expect(Math.min(...xs)).toBeLessThan(0); // -2도는 사각형 왼쪽 밖
    expect(Math.max(...xs)).toBeLessThan(1024);
    expect(Math.max(...xs)).toBeGreaterThan(0);
  });

  it("하천(MultiLineString)은 class에 따른 굵기로 흰 선을 긋는다", () => {
    const ctx = fakeCtx();
    const river: WaterFeatureLike = {
      properties: { class: "river" },
      geometry: { type: "MultiLineString", coordinates: [[[1, 5], [5, 5], [9, 5]]] },
    };
    const n = paintWaterFeatures(ctx as never, [river], rect, 1024, { degPerPxLon: 0.001, centerLat: 5, zoom: 12 });
    expect(n).toBe(1);
    expect(ctx.strokes).toHaveLength(1);
    expect(ctx.strokes[0].width).toBeGreaterThan(0.5);
    expect(ctx.strokeStyle).toBe("#ffffff");
  });

  it("빈 피처는 아무것도 안 긋는다", () => {
    const ctx = fakeCtx();
    expect(paintWaterFeatures(ctx as never, [{}], rect, 1024, { degPerPxLon: 0.01, centerLat: 0, zoom: 12 })).toBe(0);
    expect(ctx.fills).toHaveLength(0);
    expect(ctx.strokes).toHaveLength(0);
  });

  it("낮은 줌에서는 작은 수로(stream/drain/ditch)와 터널 구간을 아예 긋지 않는다", () => {
    const rect9 = regionFromBounds(fakeBounds(126, 37, 127, 38), 1);
    const ctx = fakeCtx();
    const feats: WaterFeatureLike[] = [
      { properties: { class: "stream" }, geometry: { type: "LineString", coordinates: [[126.2, 37.5], [126.8, 37.5]] } },
      { properties: { class: "drain" }, geometry: { type: "LineString", coordinates: [[126.2, 37.6], [126.8, 37.6]] } },
      { properties: { class: "ditch" }, geometry: { type: "LineString", coordinates: [[126.2, 37.7], [126.8, 37.7]] } },
      { properties: { class: "river", brunnel: "tunnel" }, geometry: { type: "LineString", coordinates: [[126.2, 37.4], [126.8, 37.4]] } },
      { properties: { class: "river" }, geometry: { type: "LineString", coordinates: [[126.2, 37.3], [126.8, 37.3]] } },
    ];
    const n = paintWaterFeatures(ctx as never, feats, rect9, 1024, { degPerPxLon: 0.0020667, centerLat: 37.5, zoom: 9.5 });
    expect(n).toBe(1);
    expect(ctx.strokes).toHaveLength(1);
    expect(ctx.strokes[0].width).toBeLessThan(1.0);
    expect(ctx.strokes[0].width).toBeGreaterThan(0.3);
  });
});

describe("하천 선폭 — class·줌에 비례한 굵기 (riverMaskWidthPx)", () => {
  // zoom 12의 서울 부근 확대 배율(한 픽셀 ≈ 0.032km; 시야 사각형 너비 0.00588/2^2.5 메르카토르)
  const degPerPxAtZoom = (zoom: number) => 0.0003654 / Math.pow(2, zoom - 12);
  const width = (cls: string, zoom: number, extra: Record<string, unknown> = {}) =>
    riverMaskWidthPx({ properties: { class: cls, ...extra } }, degPerPxAtZoom(zoom), 37.5, zoom);

  it("class 순서: river > canal > stream > drain > ditch", () => {
    const widths = ["river", "canal", "stream", "drain", "ditch"].map((c) => width(c, 12));
    expect(widths[0]).toBeGreaterThan(widths[1]);
    expect(widths[1]).toBeGreaterThan(widths[2]);
    expect(widths[2]).toBeGreaterThan(widths[3]);
    expect(widths[3]).toBeGreaterThan(widths[4]);
    expect(widths[4]).toBeGreaterThanOrEqual(OCEAN_GLINT_WATERWAY_MIN_PX);
  });

  it("같은 class는 줌이 한 단계 오르면 굵어지고, 상한을 넘지 않는다", () => {
    expect(width("river", 12)).toBeCloseTo(width("river", 11) * 2, 1);
    expect(width("river", 14)).toBeGreaterThan(width("river", 12));
    expect(riverMaskWidthPx({ properties: { class: "river" } }, 1e-9, 0, 20)).toBeLessThanOrEqual(
      OCEAN_GLINT_WATERWAY_MAX_PX,
    );
  });

  it("작은 수로는 정해진 줌 아래에서 0(생략)이다", () => {
    const streamMin = OCEAN_GLINT_WATERWAY_MIN_ZOOM.stream;
    const drainMin = OCEAN_GLINT_WATERWAY_MIN_ZOOM.drain;
    const ditchMin = OCEAN_GLINT_WATERWAY_MIN_ZOOM.ditch;
    expect(streamMin).toBeGreaterThanOrEqual(10);
    expect(ditchMin).toBeGreaterThanOrEqual(drainMin);
    expect(ditchMin).toBeGreaterThanOrEqual(11);
    expect(width("stream", streamMin - 0.1)).toBe(0);
    expect(width("stream", streamMin + 1)).toBeGreaterThan(0);
    expect(width("drain", drainMin - 0.1)).toBe(0);
    expect(width("drain", drainMin + 0.1)).toBeGreaterThan(0);
    expect(width("ditch", ditchMin - 0.1)).toBe(0);
    expect(width("ditch", ditchMin + 0.1)).toBeGreaterThan(0);
    expect(width("river", 9.5)).toBeGreaterThan(0);
    expect(width("canal", 9.5)).toBeGreaterThan(0);
  });

  it("계절 하천(intermittent)은 같은 class보다 가늘다", () => {
    const wet = width("river", 12);
    const dry = width("river", 12, { intermittent: 1 });
    expect(dry).toBeLessThan(wet);
    expect(dry).toBeGreaterThan(0);
    expect(dry / wet).toBeLessThanOrEqual(OCEAN_GLINT_WATERWAY_INTERMITTENT_FACTOR + 0.05);
  });

  it("지하 터널 구간은 지표수가 아니라 선을 긋지 않는다", () => {
    expect(width("canal", 12, { brunnel: "tunnel" })).toBe(0);
    expect(width("river", 12, { brunnel: "bridge" })).toBeGreaterThan(0);
  });

  it("한강 줌 9.5에서 지류 선은 본류 폴리곤과 견줄 만큼 굵지 않다(예전 8.8px → 1px 미만)", () => {
    // 실제 서울 시야 지역 사각형 비율: 1024px에 약 0.00588 메르카토르 단위 = 0.002067도/px
    const degPerPx = (0.0058785 * 360) / 1024;
    const w = riverMaskWidthPx({ properties: { class: "river" } }, degPerPx, 37.55, 9.5);
    expect(w).toBeLessThan(1.0);
    expect(w).toBeGreaterThan(0.3);
  });
});

type FakeLayerMap = OceanGlintMap & {
  layers: Array<{ id: string; beforeId?: string; layer?: unknown }>;
  sources: Map<string, unknown>;
  setTilesCalls: number;
};

function fakeLayerMap(): FakeLayerMap {
  const layers: Array<{ id: string; beforeId?: string; layer?: unknown }> = [];
  const sources = new Map<string, unknown>();
  const map: FakeLayerMap = {
    layers,
    sources,
    setTilesCalls: 0,
    getLayer: (id) => layers.find((l) => l.id === id),
    addLayer: (layer: unknown, beforeId?: string) => {
      const rec = layer as { id: string; type?: string; implementation?: { id: string } };
      const id = rec.id ?? rec.implementation?.id ?? OCEAN_GLINT_LAYER_ID;
      const beforeIndex = beforeId ? layers.findIndex((l) => l.id === beforeId) : -1;
      const entry = { id, beforeId, layer };
      if (beforeIndex >= 0) layers.splice(beforeIndex, 0, entry);
      else layers.push(entry);
    },
    removeLayer: (id: string) => {
      const i = layers.findIndex((l) => l.id === id);
      if (i >= 0) layers.splice(i, 1);
    },
    moveLayer: (id: string, beforeId?: string) => {
      const i = layers.findIndex((l) => l.id === id);
      if (i < 0) return;
      const [rec] = layers.splice(i, 1);
      rec.beforeId = beforeId;
      const beforeIndex = beforeId ? layers.findIndex((l) => l.id === beforeId) : -1;
      if (beforeIndex >= 0) layers.splice(beforeIndex, 0, rec);
      else layers.push(rec);
    },
    getStyle: () => ({ layers: layers.map((l) => ({ id: l.id })) }),
  };
  return map;
}

describe("실시간 커스텀 레이어 올리기 (applyOceanGlint)", () => {
  afterEach(() => {
    resetOceanGlintForTests();
  });

  it("켜면 커스텀 레이어(id=ocean-glint, type=custom)를 올린다 — raster 타일이 아니다", () => {
    const map = fakeLayerMap();
    applyOceanGlint(map, { on: true });
    expect(map.layers).toHaveLength(1);
    const layer = map.layers[0].layer as OceanGlintLayer;
    expect(layer.id).toBe(OCEAN_GLINT_LAYER_ID);
    expect(layer.type).toBe("custom");
    expect(layer.renderingMode).toBe("2d");
    // 예전처럼 setTiles로 타일 주소를 갈아 끼우지 않는다
    expect(map.setTilesCalls).toBe(0);
  });
  it("같은 지도에 두 번 불러도 레이어가 하나다", () => {
    const map = fakeLayerMap();
    applyOceanGlint(map, { on: true });
    applyOceanGlint(map, { on: true });
    expect(map.layers).toHaveLength(1);
  });
  it("beforeId 레이어가 있으면 그 아래에 둔다", () => {
    const map = fakeLayerMap();
    map.addLayer({ id: "night-side-shade" });
    applyOceanGlint(map, { on: true, beforeId: "night-side-shade" });
    expect(map.layers.find((l) => l.id === OCEAN_GLINT_LAYER_ID)?.beforeId).toBe("night-side-shade");
    expect(map.layers.map((l) => l.id)).toEqual([OCEAN_GLINT_LAYER_ID, "night-side-shade"]);
  });
  it("레이어 자리가 밀리면 moveLayer로 beforeId 바로 아래로 되돌린다", () => {
    const map = fakeLayerMap();
    map.addLayer({ id: "night-side-shade" });
    applyOceanGlint(map, { on: true, beforeId: "night-side-shade" });
    map.addLayer({ id: "something-late" });
    applyOceanGlint(map, { on: true, beforeId: "night-side-shade" });
    expect(map.layers.map((l) => l.id)).toEqual([
      OCEAN_GLINT_LAYER_ID,
      "night-side-shade",
      "something-late",
    ]);
  });
  it("끄면 지운다", () => {
    const map = fakeLayerMap();
    applyOceanGlint(map, { on: true });
    applyOceanGlint(map, { on: false });
    expect(map.layers).toHaveLength(0);
  });
  it("removeOceanGlint는 레이어가 없어도 안전하다", () => {
    const map = fakeLayerMap();
    expect(() => removeOceanGlint(map)).not.toThrow();
  });
});

describe("셰이더 — 실시간 픽셀 계산과 두 갈래 프로필", () => {
  it("프래그먼트 셰이더가 시선 광선 → 구 교차 → 두 갈래 → 물 마스크를 계산한다", () => {
    expect(GLINT_GLSL_FRAGMENT).toContain("u_inv_matrix");
    expect(GLINT_GLSL_FRAGMENT).toContain("dot(o, o) - 1.0");
    expect(GLINT_GLSL_FRAGMENT).toContain("-b - sqrt(disc)");
    // nh^20(16+4)와 nh^150(128+16+4+2)을 제곱 곱셈으로 계산한다
    expect(GLINT_GLSL_FRAGMENT).toContain("float halo = a16 * a4;");
    expect(GLINT_GLSL_FRAGMENT).toContain("float core = a128 * a16 * a4 * a2;");
    expect(GLINT_GLSL_FRAGMENT).toContain("K_HALO = 20.0");
    expect(GLINT_GLSL_FRAGMENT).toContain("K_CORE = 150.0");
    expect(GLINT_GLSL_FRAGMENT).toContain("u_water_global");
    expect(GLINT_GLSL_FRAGMENT).toContain("u_water_region");
    expect(GLINT_GLSL_FRAGMENT).toContain("u_zoom_strength");
    expect(GLINT_GLSL_FRAGMENT).toContain("uniform vec2 u_ripple");
    expect(GLINT_GLSL_FRAGMENT).toContain("vec3 wn = normalize(n + u_ripple.y * ripple)");
    expect(GLINT_GLSL_FRAGMENT).toContain("dot(wn, h)");
    expect(GLINT_GLSL_FRAGMENT).toContain("RIPPLE_SHIMMER_GAIN = 5.0");
    expect(GLINT_GLSL_FRAGMENT).toContain("1.0 + crest * u_ripple.y * RIPPLE_SHIMMER_GAIN");
    // 예전처럼 줌 6.5에서 알파를 0으로 만들지 않는다
    expect(GLINT_GLSL_FRAGMENT).not.toContain("6.5");
    // 미리 곱한 알파 출력
    expect(GLINT_GLSL_FRAGMENT).toContain("outColor = vec4(col * alpha, alpha)");
  });
  it("정점 셰이더는 전체 화면 사각형을 그린다", () => {
    expect(GLINT_GLSL_VERTEX).toContain("a_pos");
    expect(GLINT_GLSL_VERTEX).toContain("v_ndc = a_pos");
  });
  it("상수는 셰이더의 숫자와 같다", () => {
    expect(GLINT_GLSL_FRAGMENT).toContain(`K_HALO = ${OCEAN_GLINT_HALO_EXPONENT}.0`);
    expect(GLINT_GLSL_FRAGMENT).toContain(`K_CORE = ${OCEAN_GLINT_CORE_EXPONENT}.0`);
    // 2026-12-31 ISS 톤 — 하얀 글로우를 덜어 낸 은은한 사광 상한(0.52 → 0.22)
    expect(GLINT_GLSL_FRAGMENT).toContain(`A_MAX = ${OCEAN_GLINT_MAX_ALPHA.toFixed(2)}`);
    expect(GLINT_GLSL_FRAGMENT).toContain(`A_HALO = ${OCEAN_GLINT_HALO_ALPHA.toFixed(2)}`);
    expect(GLINT_GLSL_FRAGMENT).toContain(`A_CORE = ${OCEAN_GLINT_CORE_ALPHA.toFixed(2)}`);
    expect(OCEAN_GLINT_MAX_ALPHA).toBeCloseTo(0.22, 6);
    expect(OCEAN_GLINT_MAX_ALPHA).toBeLessThan(0.3);
    // 색도 셰이더와 같은 은빛~연금빛(웜 화이트)
    expect(OCEAN_GLINT_CORE_COLOR.r).toBeGreaterThanOrEqual(OCEAN_GLINT_CORE_COLOR.b);
    expect(OCEAN_GLINT_HALO_COLOR.r).toBeGreaterThan(OCEAN_GLINT_HALO_COLOR.b);
    expect(OCEAN_GLINT_HALO_COLOR.b).toBeGreaterThan(180);
  });
  it("지역 마스크 최소 줌은 확대 구간에서만 켜진다", () => {
    expect(OCEAN_GLINT_REGION_MIN_ZOOM).toBeGreaterThan(4);
    expect(OCEAN_GLINT_REGION_MIN_ZOOM).toBeLessThan(8);
  });
  it("물 마스크 경로는 같은 출처 정적 파일이다", () => {
    expect(OCEAN_GLINT_WATER_MASK_URL).toBe("/data/water-mask-4096.png");
  });
});

describe("미세 물결 파라미터 (glintRippleParams)", () => {
  it("궤도(2,000km)에서는 잔잔한 진폭의 미세 반짝임이다", () => {
    const orbit = glintRippleParams(OCEAN_GLINT_RIPPLE.orbitZoom);
    expect(orbit.freq).toBe(OCEAN_GLINT_RIPPLE.baseFreq);
    expect(orbit.amp).toBeCloseTo(OCEAN_GLINT_RIPPLE.minAmp, 6);
    expect(orbit.amp).toBeGreaterThan(0);
  });

  it("줌이 올라가면 파수는 2배씩, 진폭은 완만히 커지고 상한을 넘지 않는다", () => {
    const z9 = glintRippleParams(9.5);
    const z10 = glintRippleParams(10.5);
    expect(z10.freq / z9.freq).toBeCloseTo(2, 5);
    // 가까이 들어가면 파장을 살짝 늘린다(파수 감쇠) — 순수한 2배보다는 작다
    expect(z9.freq).toBeLessThan(OCEAN_GLINT_RIPPLE.baseFreq * Math.pow(2, 9.5 - OCEAN_GLINT_RIPPLE.orbitZoom));
    expect(z10.amp).toBeGreaterThanOrEqual(z9.amp);
    expect(z9.amp).toBeCloseTo(OCEAN_GLINT_RIPPLE.maxAmp, 6);
    const extreme = glintRippleParams(20);
    expect(extreme.freq).toBeLessThanOrEqual(OCEAN_GLINT_RIPPLE.maxFreq);
    expect(extreme.amp).toBeLessThanOrEqual(OCEAN_GLINT_RIPPLE.maxAmp);
    expect(extreme.amp).toBeGreaterThan(OCEAN_GLINT_RIPPLE.minAmp);
  });

  it("잘못된 줌 값에서도 유한한 기본값을 돌려준다", () => {
    for (const z of [Number.NaN, -3, Number.POSITIVE_INFINITY]) {
      const p = glintRippleParams(z);
      expect(Number.isFinite(p.freq)).toBe(true);
      expect(Number.isFinite(p.amp)).toBe(true);
      expect(p.amp).toBeGreaterThanOrEqual(OCEAN_GLINT_RIPPLE.minAmp);
    }
  });

  it("out 객체를 주면 새 객체를 만들지 않고 그 안에 다시 쓴다", () => {
    const out = { freq: 0, amp: 0 };
    const r = glintRippleParams(7.5, out);
    expect(r).toBe(out);
    expect(r).toEqual(glintRippleParams(7.5));
  });
});

describe("OceanGlintLayer — 지역 마스크 다시 굽기", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("줌 5.5 위에서 물 레이어 피처를 현재 시야 사각형에 굽는다", () => {
    const drawn: string[] = [];
    class FakeCanvas {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
      getContext() {
        return {
          fillStyle: "",
          strokeStyle: "",
          lineWidth: 1,
          lineCap: "butt",
          lineJoin: "miter",
          fillRect: () => drawn.push("fillRect"),
          beginPath: () => {},
          moveTo: () => {},
          lineTo: () => {},
          closePath: () => {},
          fill: () => drawn.push("fill"),
          stroke: () => drawn.push("stroke"),
        };
      }
    }
    vi.stubGlobal("OffscreenCanvas", FakeCanvas);

    const layers = [{ id: "water", type: "fill", "source-layer": "water" }, { id: "waterway", type: "line", "source-layer": "waterway" }];
    let repaints = 0;
    const map = {
      getLayer: () => undefined,
      addLayer: () => {},
      removeLayer: () => {},
      getStyle: () => ({ layers }),
      getZoom: () => 6.5,
      getCenter: () => ({ lat: 35, lng: 125 }),
      getBounds: () => fakeBounds(120, 30, 130, 40),
      queryRenderedFeatures: () => [
        {
          geometry: { type: "Polygon", coordinates: [[[121, 31], [129, 31], [129, 39], [121, 39], [121, 31]]] },
        },
        {
          properties: { class: "river" },
          geometry: { type: "LineString", coordinates: [[121, 32], [122, 33], [123, 34]] },
        },
      ],
      triggerRepaint: () => {
        repaints += 1;
      },
    } as unknown as OceanGlintMap;

    const layer = new OceanGlintLayer();
    // onAdd는 WebGL이 필요하므로 지도만 직접 연결한다
    (layer as unknown as { map: OceanGlintMap }).map = map;
    expect(layer.rebuildRegionMask(true)).toBe(true);
    expect(drawn).toContain("fillRect");
    expect(drawn).toContain("fill");
    expect(drawn).toContain("stroke");
    expect(repaints).toBe(1);
    const applied = layer.appliedRegion;
    expect(applied.zoom).toBe(6.5);
    expect(applied.rect).not.toBeNull();
    expect(regionContainsLngLat(applied.rect!, 35, 125)).toBe(true);
  });

  it("줌이 낮으면 지역 마스크를 굽지 않는다 (전역 마스크가 맡는다)", () => {
    const layer = new OceanGlintLayer();
    (layer as unknown as { map: OceanGlintMap }).map = {
      getLayer: () => undefined,
      addLayer: () => {},
      removeLayer: () => {},
      getStyle: () => ({ layers: [{ id: "water", type: "fill", "source-layer": "water" }] }),
      getZoom: () => 3,
      getCenter: () => ({ lat: 0, lng: 0 }),
      getBounds: () => fakeBounds(-10, -10, 10, 10),
      queryRenderedFeatures: () => [],
    } as unknown as OceanGlintMap;
    expect(layer.rebuildRegionMask(true)).toBe(false);
    expect(layer.appliedRegion.rect).toBeNull();
  });

  it("물 피처가 0개(타일이 아직 안 옴)면 옛 마스크를 지우지 않고 idle 재시도를 예약한다", () => {
    class FakeCanvas {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
      getContext() {
        return {
          fillStyle: "",
          strokeStyle: "",
          lineWidth: 1,
          lineCap: "butt",
          lineJoin: "miter",
          fillRect: () => {},
          beginPath: () => {},
          moveTo: () => {},
          lineTo: () => {},
          closePath: () => {},
          fill: () => {},
          stroke: () => {},
        };
      }
    }
    vi.stubGlobal("OffscreenCanvas", FakeCanvas);
    const layer = new OceanGlintLayer();
    (layer as unknown as { map: OceanGlintMap }).map = {
      getLayer: () => undefined,
      addLayer: () => {},
      removeLayer: () => {},
      getStyle: () => ({ layers: [{ id: "water", type: "fill", "source-layer": "water" }] }),
      getZoom: () => 8,
      getCenter: () => ({ lat: 0, lng: 0 }),
      getBounds: () => fakeBounds(-10, -10, 10, 10),
      queryRenderedFeatures: () => [],
    } as unknown as OceanGlintMap;
    expect(layer.rebuildRegionMask(true)).toBe(false);
    expect(layer.appliedRegion.rect).toBeNull();
    expect((layer as unknown as { pendingIdleRebuild: boolean }).pendingIdleRebuild).toBe(true);
  });
});

describe("OceanGlintLayer — 드래그 중 폭주 완화", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  class FakeMaskCanvas {
    width: number;
    height: number;
    constructor(width: number, height: number) {
      this.width = width;
      this.height = height;
    }
    getContext() {
      return {
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        lineCap: "butt",
        lineJoin: "miter",
        fillRect: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        closePath: () => {},
        fill: () => {},
        stroke: () => {},
      };
    }
  }

  it("드래그(move)로는 지역 마스크를 다시 굽지 않고 moveend·idle에서만 굽는다", () => {
    vi.stubGlobal("OffscreenCanvas", FakeMaskCanvas);
    const handlers: Record<string, Array<() => void>> = {};
    let queries = 0;
    let repaints = 0;
    const map = {
      on: (event: string, handler: () => void) => {
        (handlers[event] ??= []).push(handler);
      },
      off: (event: string, handler: () => void) => {
        handlers[event] = (handlers[event] ?? []).filter((h) => h !== handler);
      },
      getStyle: () => ({ layers: [{ id: "water", type: "fill", "source-layer": "water" }] }),
      getZoom: () => 6.5,
      getCenter: () => ({ lat: 35, lng: 125 }),
      getBounds: () => fakeBounds(120, 30, 130, 40),
      queryRenderedFeatures: () => {
        queries += 1;
        return [
          {
            geometry: {
              type: "Polygon",
              coordinates: [[[121, 31], [129, 31], [129, 39], [121, 39], [121, 31]]],
            },
          },
        ];
      },
      triggerRepaint: () => {
        repaints += 1;
      },
    } as unknown as OceanGlintMap;

    const layer = new OceanGlintLayer();
    const priv = layer as unknown as {
      map: OceanGlintMap;
      attachMapEvents: () => void;
      detachMapEvents: () => void;
    };
    priv.map = map;
    priv.attachMapEvents();

    // move(드래그 중) 리스너를 아예 달지 않는다 — 1024×1024 캔버스 재생성·피처 질의·텍스처 업로드가 없다
    expect(handlers.move).toBeUndefined();
    expect(handlers.moveend?.length).toBe(1);
    expect(handlers.idle?.length).toBe(1);
    expect(queries).toBe(0);

    // 이동이 끝나면(moveend) 한 번 굽는다
    for (const h of handlers.moveend) h();
    expect(queries).toBe(1);
    expect(repaints).toBe(1);
    expect(layer.appliedRegion.zoom).toBe(6.5);
    expect(layer.appliedRegion.rect).not.toBeNull();

    // 타일이 다 온 idle에서 한 번 더 최신 시야로 굽는다
    for (const h of handlers.idle) h();
    expect(queries).toBe(2);

    // 해제하면 moveend·idle 리스너가 남지 않는다
    priv.detachMapEvents();
    expect(handlers.moveend).toHaveLength(0);
    expect(handlers.idle).toHaveLength(0);
  });

  it("render는 매 프레임 행렬·물결 버퍼를 새로 만들지 않고 스크래치를 재사용한다", () => {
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
      uniform4f: () => {},
      uniform1f: () => {},
      uniform2f: () => {},
      activeTexture: () => {},
      bindTexture: () => {},
      uniform1i: () => {},
      drawArrays: () => {},
    } as unknown as WebGL2RenderingContext;

    const layer = new OceanGlintLayer();
    const priv = layer as unknown as {
      map: OceanGlintMap;
      program: unknown;
      vao: unknown;
      texGlobal: unknown;
      texRegion: unknown;
      globalUploaded: boolean;
    };
    priv.map = { getZoom: () => 0 } as unknown as OceanGlintMap;
    priv.program = {};
    priv.vao = {};
    priv.texGlobal = {};
    priv.texRegion = {};
    priv.globalUploaded = true;

    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const shifted = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1];
    const options = (mainMatrix: number[]) =>
      ({ defaultProjectionData: { mainMatrix } }) as unknown as Parameters<OceanGlintLayer["render"]>[1];

    layer.render(gl, options(identity));
    layer.render(gl, options(shifted));

    expect(matrixUploads).toHaveLength(2);
    // 같은 Float32Array 인스턴스를 두 프레임 내내 다시 쓴다
    expect(matrixUploads[0]).toBe(matrixUploads[1]);
    expect(matrixUploads[0][0]).toBeCloseTo(1, 6);
    // 두 번째 프레임은 새 역행렬로 갱신된다(이동 +1 → 역행렬 이동 −1)
    expect(matrixUploads[1][12]).toBeCloseTo(-1, 6);
  });
});
