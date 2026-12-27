import { describe, expect, it } from "vitest";
import { sunPoint } from "./celestial";
import {
  ATMOSPHERE_INNER,
  ATMOSPHERE_LAYERS,
  ATMOSPHERE_OUTER,
  atmosphereAltitudeFraction,
  atmosphereFrameKey,
  atmosphereInnerThickness,
  drawAtmosphere,
  layerRadialStops,
  limbColorStops,
  limbDot,
  limbLightFromDot,
  radialProfile,
  sunDirectionInCamera,
} from "./atmosphereScatter";
import { globeDisc, type GlobeCamera } from "./celestialView";

const DATE = new Date("2026-12-18T06:00:00Z");

function cameraLookingAt(lat: number, lng: number): GlobeCamera {
  return {
    width: 1200,
    height: 800,
    centerLat: lat,
    centerLng: lng,
    bearing: 0,
    pitch: 0,
    radiusPx: 330,
    cameraToCenterPx: 900,
  };
}

/** 해가 화면 오른쪽 윤곽에 오도록 카메라를 돌린다 */
function sunOnRight(date: Date = DATE): GlobeCamera {
  const sun = sunPoint(date);
  return cameraLookingAt(0, sun.lng - 90);
}

function alphaOf(rgba: string): number {
  return Number(rgba.match(/,([0-9.]+)\)$/)?.[1]);
}

describe("globeDisc", () => {
  it("피치 0이면 중심은 화면 가운데이고 윤곽은 지구본 반지름보다 작다", () => {
    const disc = globeDisc(cameraLookingAt(10, 20));
    expect(disc.x).toBe(600);
    expect(disc.y).toBeCloseTo(400, 6);
    expect(disc.radius).toBeGreaterThan(0);
    expect(disc.radius).toBeLessThan(330 * 1.5);
  });
});

describe("해 방향", () => {
  it("카메라 좌표의 단위 벡터다", () => {
    const v = sunDirectionInCamera(cameraLookingAt(0, 0), DATE);
    expect(Math.hypot(...v)).toBeCloseTo(1, 6);
  });

  it("해 직하점을 바라보면 해는 카메라 쪽(+z)이다", () => {
    const sun = sunPoint(DATE);
    const v = sunDirectionInCamera(cameraLookingAt(sun.lat, sun.lng), DATE);
    expect(v[2]).toBeGreaterThan(0.99);
  });

  it("직하점이 90도 동쪽이면 해는 화면 오른쪽이다", () => {
    const v = sunDirectionInCamera(sunOnRight(), DATE);
    expect(v[0]).toBeGreaterThan(0.9);
  });
});

describe("limbDot·limbLightFromDot", () => {
  it("해쪽 윤곽은 양수, 반대쪽은 음수다", () => {
    const sun: [number, number, number] = [1, 0, 0];
    expect(limbDot(0, sun, 330, 1200)).toBeGreaterThan(0.9);
    expect(limbDot(Math.PI, sun, 330, 1200)).toBeLessThan(-0.9);
  });

  it("캔버스 y는 아래로 늘어 위쪽 해는 phi가 3π/2다", () => {
    const sun: [number, number, number] = [0, 1, 0];
    expect(limbDot((3 * Math.PI) / 2, sun, 330, 1200)).toBeGreaterThan(0.9);
  });

  it("낮은 낮 1, 밤은 밤 1, 경계는 노을이 가장 세다", () => {
    expect(limbLightFromDot(1).day).toBeCloseTo(1, 3);
    expect(limbLightFromDot(1).night).toBeCloseTo(0, 3);
    expect(limbLightFromDot(-1).night).toBeCloseTo(1, 3);
    expect(limbLightFromDot(-1).day).toBe(0);
    const edge = limbLightFromDot(0);
    expect(edge.twilight).toBeGreaterThan(0.9);
    expect(edge.twilight).toBeGreaterThan(limbLightFromDot(1).twilight);
  });
});

describe("limbColorStops", () => {
  it("앞뒤 정지점이 같아 이음새가 없다", () => {
    const stops = limbColorStops(sunOnRight(), DATE);
    expect(stops).toHaveLength(73);
    expect(stops[0].rgba).toBe(stops[72].rgba);
    expect(stops[0].offset).toBe(0);
    expect(stops[72].offset).toBe(1);
  });

  it("해쪽 윤곽이 반대쪽보다 훨씬 밝다", () => {
    const stops = limbColorStops(sunOnRight(), DATE);
    const dayAlpha = alphaOf(stops[0].rgba);
    const nightAlpha = alphaOf(stops[36].rgba);
    expect(dayAlpha).toBeGreaterThan(0.8);
    expect(nightAlpha).toBeLessThan(0.2);
  });

  it("낮밤 경계에서는 주황 쪽(빨강이 파랑보다 큼)이다", () => {
    // 춘분 무렵은 해가 적도 위라, 해가 오른쪽이면 위쪽 윤곽(phi = 3π/2)이 해와 직각이다
    const equinox = new Date("2026-03-20T12:00:00Z");
    const stops = limbColorStops(sunOnRight(equinox), equinox);
    const top = stops[54].rgba.match(/rgba\((\d+),(\d+),(\d+)/)!;
    expect(Number(top[1])).toBeGreaterThan(Number(top[3]));
  });

  it("경계 노을은 불덩이처럼 튀지 않게 채도·밝기·알파를 낮춘 소프트 앰버다", () => {
    const equinox = new Date("2026-03-20T12:00:00Z");
    const stops = limbColorStops(sunOnRight(equinox), equinox);
    const top = stops[54].rgba.match(/rgba\((\d+),(\d+),(\d+),([0-9.]+)\)/)!;
    const [r, b] = [Number(top[1]), Number(top[3])];
    const alpha = Number(top[4]);
    // 은은하게 남을 만큼은 보이되, 예전 선명한 주황(알파 약 0.72)보다 낮다
    expect(alpha).toBeGreaterThan(0.3);
    expect(alpha).toBeLessThan(0.5);
    // 빨강 우세는 유지하되 채도를 낮춰 빨강·파랑 간극을 줄인다(예전 약 173)
    expect(r).toBeGreaterThan(b);
    expect(r - b).toBeLessThan(120);
    expect(r).toBeLessThan(255);
  });
});

describe("radialProfile", () => {
  it("0에서 시작해 0으로 끝나고 윤곽 근처가 가장 세다", () => {
    const profile = radialProfile();
    expect(profile[0].alpha).toBe(0);
    expect(profile[profile.length - 1].alpha).toBe(0);
    const peak = profile.reduce((a, b) => (b.alpha > a.alpha ? b : a));
    expect(peak.alpha).toBeLessThanOrEqual(1);
    for (let i = 1; i < profile.length; i++) expect(profile[i].offset).toBeGreaterThan(profile[i - 1].offset);
  });
});

function fakeCtx(withConic: boolean) {
  const calls: string[] = [];
  const gradient = () => ({ addColorStop: () => undefined });
  const ctx = {
    globalCompositeOperation: "source-over" as GlobalCompositeOperation,
    fillStyle: "" as unknown,
    save: () => calls.push("save"),
    restore: () => calls.push("restore"),
    clearRect: () => calls.push("clear"),
    fillRect: () => calls.push(`fill:${ctx.globalCompositeOperation}`),
    createRadialGradient: () => gradient(),
    ...(withConic ? { createConicGradient: () => gradient() } : {}),
  };
  return { ctx: ctx as unknown as Parameters<typeof drawAtmosphere>[0], calls };
}

describe("drawAtmosphere", () => {
  it("색을 먼저 깔고 destination-in으로 세기 곡선을 곱한다", () => {
    const { ctx, calls } = fakeCtx(true);
    expect(drawAtmosphere(ctx, cameraLookingAt(0, 0), DATE)).toBe(true);
    expect(calls.filter((c) => c.startsWith("fill:"))).toEqual(["fill:source-over", "fill:destination-in"]);
  });

  it("콘 그라데이션이 없는 브라우저면 그리지 않는다", () => {
    const { ctx, calls } = fakeCtx(false);
    expect(drawAtmosphere(ctx, cameraLookingAt(0, 0), DATE)).toBe(false);
    expect(calls.some((c) => c.startsWith("fill:"))).toBe(false);
  });

  it("지구본이 점만 하면 그리지 않는다", () => {
    const { ctx } = fakeCtx(true);
    const tiny = { ...cameraLookingAt(0, 0), radiusPx: 2 };
    expect(drawAtmosphere(ctx, tiny, DATE)).toBe(false);
  });

  it("화면 네 모서리가 띠 안쪽 반지름보다 가까우면 채우지 않고 끝낸다", () => {
    // 줌 4~5.5 구간: 윤곽은 화면 밖으로 크게 벗어나 띠가 화면에 닿지 않는다
    const { ctx, calls } = fakeCtx(true);
    const zoomedIn = { ...cameraLookingAt(0, 0), radiusPx: 2607, cameraToCenterPx: 950 };
    expect(drawAtmosphere(ctx, zoomedIn, DATE)).toBe(false);
    expect(calls.filter((c) => c.startsWith("fill:"))).toEqual([]);
  });

  it("띠가 화면 모서리에 조금이라도 걸치면 그린다", () => {
    const { ctx, calls } = fakeCtx(true);
    const zoomEdge = { ...cameraLookingAt(0, 0), radiusPx: 1304, cameraToCenterPx: 950 };
    expect(drawAtmosphere(ctx, zoomEdge, DATE)).toBe(true);
    expect(calls.filter((c) => c.startsWith("fill:"))).toEqual(["fill:source-over", "fill:destination-in"]);
  });
});

describe("atmosphereFrameKey", () => {
  it("같은 분 안에서는 같고 다음 분에는 달라진다", () => {
    const cam = cameraLookingAt(5, 5);
    const t = DATE.getTime();
    expect(atmosphereFrameKey(cam, t)).toBe(atmosphereFrameKey(cam, t + 20_000));
    expect(atmosphereFrameKey(cam, t)).not.toBe(atmosphereFrameKey(cam, t + 61_000));
  });

  it("카메라가 돌면 달라진다", () => {
    const t = DATE.getTime();
    expect(atmosphereFrameKey(cameraLookingAt(5, 5), t)).not.toBe(atmosphereFrameKey(cameraLookingAt(5, 40), t));
  });
});

describe("고도 층", () => {
  it("층은 아래부터 대류권·성층권·중간권·열권이고 경계가 이어진다", () => {
    expect(ATMOSPHERE_LAYERS.map((l) => l.id)).toEqual(["troposphere", "stratosphere", "mesosphere", "thermosphere"]);
    expect(ATMOSPHERE_LAYERS[0].altKm[0]).toBe(0);
    expect(ATMOSPHERE_LAYERS[0].altKm[1]).toBe(12);
    expect(ATMOSPHERE_LAYERS[1].altKm).toEqual([12, 50]);
    expect(ATMOSPHERE_LAYERS[3].altKm[1]).toBe(600);
  });

  it("고도 600km는 윤곽 바깥 ATMOSPHERE_OUTER에 오고 위로 갈수록 커진다", () => {
    expect(atmosphereAltitudeFraction(0)).toBe(0);
    expect(atmosphereAltitudeFraction(600)).toBeCloseTo(ATMOSPHERE_OUTER, 10);
    const f = [12, 50, 85, 95, 600].map(atmosphereAltitudeFraction);
    for (let i = 1; i < f.length; i++) expect(f[i]).toBeGreaterThan(f[i - 1]);
  });

  it("층마다 세기 곡선은 0에서 시작해 0으로 끝나고 offset이 늘어난다", () => {
    for (const layer of ATMOSPHERE_LAYERS) {
      const stops = layerRadialStops(layer, ATMOSPHERE_INNER);
      expect(stops.length).toBeGreaterThanOrEqual(4);
      expect(stops[0].alpha).toBe(0);
      expect(stops[stops.length - 1].alpha).toBe(0);
      for (let i = 1; i < stops.length; i++) expect(stops[i].offset).toBeGreaterThan(stops[i - 1].offset);
      for (const s of stops) {
        expect(s.offset).toBeGreaterThanOrEqual(0);
        expect(s.offset).toBeLessThanOrEqual(1);
        expect(s.alpha).toBeLessThanOrEqual(layer.peakAlpha);
      }
    }
  });

  it("대류권은 윤곽 안쪽으로도 번지고 나머지 층은 윤곽 바깥에서만 칠한다", () => {
    const span = ATMOSPHERE_INNER + ATMOSPHERE_OUTER;
    const limb = ATMOSPHERE_INNER / span;
    const trop = layerRadialStops(ATMOSPHERE_LAYERS[0], ATMOSPHERE_INNER);
    expect(trop.some((s) => s.offset < limb && s.alpha > 0)).toBe(true);
    for (const layer of ATMOSPHERE_LAYERS.slice(1)) {
      const stops = layerRadialStops(layer, ATMOSPHERE_INNER);
      expect(stops.filter((s) => s.offset < limb).every((s) => s.alpha === 0)).toBe(true);
    }
  });

  it("층의 가장 짙은 곳이 아래층에서 위층으로 올라간다", () => {
    const peakOffset = (i: number) => {
      const stops = layerRadialStops(ATMOSPHERE_LAYERS[i], ATMOSPHERE_INNER);
      return stops.reduce((a, b) => (b.alpha > a.alpha ? b : a)).offset;
    };
    expect(peakOffset(1)).toBeGreaterThan(peakOffset(0));
    expect(peakOffset(2)).toBeGreaterThan(peakOffset(1));
    expect(peakOffset(3)).toBeGreaterThan(peakOffset(2));
  });

  it("비스듬히 볼수록 지평선 안쪽 안개가 두꺼워진다", () => {
    expect(atmosphereInnerThickness(0)).toBeCloseTo(ATMOSPHERE_INNER, 10);
    expect(atmosphereInnerThickness(60)).toBeCloseTo(ATMOSPHERE_INNER * 2.6, 10);
    expect(atmosphereInnerThickness(85)).toBeCloseTo(ATMOSPHERE_INNER * 2.6, 10);
    expect(atmosphereInnerThickness(30)).toBeGreaterThan(atmosphereInnerThickness(10));
  });

  it("노을 쪽 색은 아래부터 주황·크림·파랑 순서다", () => {
    const [trop, strat, meso] = ATMOSPHERE_LAYERS.map((l) => l.palette.twilight);
    expect(trop[0]).toBeGreaterThan(trop[2]);
    expect(strat[0]).toBeGreaterThan(200);
    expect(strat[1]).toBeGreaterThan(200);
    expect(meso[2]).toBeGreaterThan(meso[0]);
  });

  it("층별 팔레트로도 앞뒤 정지점이 같고 낮 쪽이 밤 쪽보다 밝다", () => {
    const stops = limbColorStops(sunOnRight(), DATE, ATMOSPHERE_LAYERS[1].palette);
    expect(stops).toHaveLength(73);
    expect(stops[0].rgba).toBe(stops[72].rgba);
    expect(alphaOf(stops[0].rgba)).toBeGreaterThan(alphaOf(stops[36].rgba));
  });
});

function layeredCtx() {
  const calls: string[] = [];
  const gradient = () => ({ addColorStop: () => undefined });
  const make = (tag: string) => {
    const c = {
      globalCompositeOperation: "source-over" as GlobalCompositeOperation,
      fillStyle: "" as unknown,
      strokeStyle: "" as unknown,
      lineWidth: 1,
      globalAlpha: 1,
      save: () => undefined,
      restore: () => undefined,
      clearRect: () => calls.push(`${tag}:clear`),
      fillRect: () => calls.push(`${tag}:fill:${c.globalCompositeOperation}`),
      createRadialGradient: () => gradient(),
      createConicGradient: () => gradient(),
      drawImage: () => calls.push(`${tag}:drawImage`),
      beginPath: () => undefined,
      arc: () => calls.push(`${tag}:arc`),
      stroke: () => calls.push(`${tag}:stroke:${c.globalAlpha}`),
    };
    return c;
  };
  const main = make("main");
  const scratch = make("scratch");
  return {
    ctx: main as unknown as Parameters<typeof drawAtmosphere>[0],
    scratch: { canvas: {} as unknown as CanvasImageSource, ctx: scratch as unknown as Parameters<typeof drawAtmosphere>[0] },
    calls,
  };
}

describe("drawAtmosphere 층별 그리기", () => {
  it("층마다 보조 캔버스에 색을 깔고 세기 곡선을 곱한 뒤 본 캔버스에 올린다", () => {
    const { ctx, scratch, calls } = layeredCtx();
    expect(drawAtmosphere(ctx, cameraLookingAt(0, 0), DATE, { scratch })).toBe(true);
    const drawn = calls.filter((c) => c === "main:drawImage");
    expect(drawn).toHaveLength(4);
    const scratchFills = calls.filter((c) => c.startsWith("scratch:fill:"));
    expect(scratchFills).toEqual(
      ATMOSPHERE_LAYERS.flatMap(() => ["scratch:fill:source-over", "scratch:fill:destination-in"]),
    );
  });

  it("본 캔버스에는 destination-in으로 지우는 칠이 없다(쌓은 층을 안 지운다)", () => {
    const { ctx, scratch, calls } = layeredCtx();
    drawAtmosphere(ctx, cameraLookingAt(0, 0), DATE, { scratch });
    expect(calls.filter((c) => c.startsWith("main:fill:"))).toEqual([]);
  });

  it("밤 쪽 대기광 고리를 세 겹으로 긋고 알파가 점점 짙어진다", () => {
    const { ctx, scratch, calls } = layeredCtx();
    drawAtmosphere(ctx, cameraLookingAt(0, 0), DATE, { scratch });
    const strokes = calls.filter((c) => c.startsWith("main:stroke:")).map((c) => Number(c.split(":")[2]));
    expect(strokes).toEqual([0.05, 0.09, 0.16]);
  });

  it("약한 기기는 성층권과 열권 두 겹만 그리고 대기광은 뺀다", () => {
    const { ctx, scratch, calls } = layeredCtx();
    drawAtmosphere(ctx, cameraLookingAt(0, 0), DATE, { scratch, lite: true });
    expect(calls.filter((c) => c === "main:drawImage")).toHaveLength(2);
    expect(calls.some((c) => c.startsWith("main:stroke"))).toBe(false);
  });

  it("보조 캔버스가 없으면 예전처럼 한 겹으로 그린다", () => {
    const { ctx, calls } = layeredCtx();
    expect(drawAtmosphere(ctx, cameraLookingAt(0, 0), DATE)).toBe(true);
    expect(calls.filter((c) => c.startsWith("main:fill:"))).toEqual(["main:fill:source-over", "main:fill:destination-in"]);
    expect(calls.some((c) => c.includes("drawImage"))).toBe(false);
  });
});
