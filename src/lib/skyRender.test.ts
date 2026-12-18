import { describe, expect, it } from "vitest";
import { daysSinceJ2000, greenwichSiderealDeg, planetPoints } from "./celestial";
import { directionMatrix, directionToScreen, type GlobeCamera } from "./celestialView";
import {
  acquireMilkyWayDensity,
  bvToRgb,
  drawSky,
  equatorialToGlobe,
  parseSkyData,
  precessionMatrix,
  skyFrameKey,
  starAlphaStep,
  starRadius,
  STAR_ALPHA_STEPS,
} from "./skyRender";
import stars from "../../public/sky/stars.json";
import milkyWay from "../../public/sky/milkyway.json";

const RAD = Math.PI / 180;
const apply = (m: number[], v: number[]) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
const eq = (ra: number, dec: number) => [
  Math.cos(dec * RAD) * Math.cos(ra * RAD),
  Math.cos(dec * RAD) * Math.sin(ra * RAD),
  Math.sin(dec * RAD),
];
const toRaDec = (v: number[]) => ({
  ra: ((Math.atan2(v[1], v[0]) / RAD) + 360) % 360,
  dec: Math.asin(v[2]) / RAD,
});

describe("세차", () => {
  // astropy FK5(equinox=2026-12-16) 변환값
  const cases: Array<[number, number, number, number]> = [
    [100, 20, 100.3991, 19.9734],
    [279.23, 38.78, 279.4564, 38.8044],
    [37.95, 89.26, 46.7668, 89.3712],
    [213.9, 19.18, 214.2162, 19.0557],
  ];
  for (const [ra, dec, wantRa, wantDec] of cases) {
    it(`J2000 (${ra}, ${dec}) → 2026-12-16`, () => {
      const n = daysSinceJ2000(new Date("2026-12-16T00:00:00Z"));
      const out = toRaDec(apply(precessionMatrix(n), eq(ra, dec)));
      expect(Math.abs(out.ra - wantRa)).toBeLessThan(0.005);
      expect(Math.abs(out.dec - wantDec)).toBeLessThan(0.005);
    });
  }

  it("J2000 당일에는 아무것도 옮기지 않는다", () => {
    const m = precessionMatrix(0);
    expect(m[0]).toBeCloseTo(1, 10);
    expect(m[4]).toBeCloseTo(1, 10);
    expect(m[8]).toBeCloseTo(1, 10);
  });
});

describe("항성시 회전", () => {
  it("적경이 항성시와 같은 방향은 경도 0, 적도에서 보인다", () => {
    const g = 123.4;
    const [east, north, lng0] = apply(equatorialToGlobe(g), eq(g, 0));
    expect(east).toBeCloseTo(0, 10);
    expect(north).toBeCloseTo(0, 10);
    expect(lng0).toBeCloseTo(1, 10);
  });

  it("적경이 항성시보다 90도 크면 동경 90도다", () => {
    const g = 40;
    const [east, , lng0] = apply(equatorialToGlobe(g), eq(g + 90, 0));
    expect(east).toBeCloseTo(1, 10);
    expect(lng0).toBeCloseTo(0, 10);
  });

  it("하루가 지나면 항성시가 0.9856도 앞선다", () => {
    const a = greenwichSiderealDeg(new Date("2026-12-16T00:00:00Z"));
    const b = greenwichSiderealDeg(new Date("2026-12-17T00:00:00Z"));
    expect(((b - a + 360) % 360)).toBeCloseTo(0.98565, 3);
  });
});

describe("카메라 방향 행렬", () => {
  const cam: GlobeCamera = {
    width: 1600, height: 900, centerLat: 35, centerLng: 128, bearing: 0, pitch: 0,
    radiusPx: 300, cameraToCenterPx: 1300,
  };

  it("화면 중심 위경도의 반대편 하늘 방향이 화면 한가운데 온다", () => {
    // 카메라는 지구 바깥에서 중심점을 향하므로 화면 가운데에는 중심점의 지구 반대쪽 우주가 보인다.
    const lat = 35 * RAD;
    const lng = 128 * RAD;
    const outward = [Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng)];
    const m = directionMatrix(cam);
    const v = apply(m, outward.map((c) => -c));
    const p = directionToScreen(v[0], v[1], v[2], cam);
    expect(p?.x).toBeCloseTo(800, 3);
    expect(p?.y).toBeCloseTo(450, 3);
  });

  it("지구 바깥쪽 방향(카메라 뒤쪽)은 그리지 않는다", () => {
    const lat = 35 * RAD;
    const lng = 128 * RAD;
    const outward = [Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng)];
    const v = apply(directionMatrix(cam), outward);
    expect(directionToScreen(v[0], v[1], v[2], cam)).toBeNull();
  });

  it("북쪽 하늘은 화면 위쪽에 온다", () => {
    const v = apply(directionMatrix({ ...cam, centerLat: 0, centerLng: 0 }), [0, 0.2, -1]);
    const p = directionToScreen(v[0], v[1], v[2], { ...cam, centerLat: 0, centerLng: 0 });
    expect(p!.y).toBeLessThan(450);
  });
});

describe("별 목록", () => {
  const data = parseSkyData(stars, milkyWay);

  it("6등성까지 약 5천 개, 밝은 별부터 정렬돼 있다", () => {
    expect(data.stars.mag.length).toBeGreaterThan(4500);
    expect(data.stars.mag.length).toBeLessThan(5600);
    expect(data.stars.mag[0]).toBeLessThan(-1);
    expect(Math.max(...data.stars.mag)).toBeLessThanOrEqual(6.01);
  });

  it("시리우스는 적경 101.3도, 적위 -16.7도 근처다", () => {
    const i = data.stars.mag.indexOf(Math.min(...data.stars.mag));
    const v = [data.stars.xyz[i * 3], data.stars.xyz[i * 3 + 1], data.stars.xyz[i * 3 + 2]];
    const { ra, dec } = toRaDec(v);
    expect(ra).toBeCloseTo(101.29, 1);
    expect(dec).toBeCloseTo(-16.72, 1);
  });

  it("은하수 중심 근처(적경 266도, 적위 -29도)에 가장 짙은 칸이 있다", () => {
    const { xyz, level } = data.milkyWay;
    const c = eq(266.4, -28.9);
    let best = 0;
    let bestLevel = 0;
    for (let i = 0; i < level.length; i++) {
      const dot = xyz[i * 3] * c[0] + xyz[i * 3 + 1] * c[1] + xyz[i * 3 + 2] * c[2];
      if (dot > Math.cos(4 * RAD) && level[i] > bestLevel) {
        bestLevel = level[i];
        best = i;
      }
    }
    expect(best).toBeGreaterThanOrEqual(0);
    expect(bestLevel).toBeGreaterThanOrEqual(4);
  });
});

describe("별 색과 크기", () => {
  it("B−V가 작으면 푸르고 크면 붉다", () => {
    const blue = bvToRgb(-0.2).split(",").map(Number);
    const red = bvToRgb(1.6).split(",").map(Number);
    expect(blue[2]).toBeGreaterThan(blue[0]);
    expect(red[0]).toBeGreaterThan(red[2]);
  });

  it("밝은 별일수록 크게 그린다", () => {
    expect(starRadius(-1.4)).toBeGreaterThan(starRadius(2));
    expect(starRadius(2)).toBeGreaterThan(starRadius(6));
  });
});


describe("하늘 그리기 최적화 — 별 묶어 그리기·버퍼 재사용·중복 프레임 건너뛰기", () => {
  it("별 5천 개를 같은 색·알파 버킷 경로로 묶어 훨씬 적은 fill로 그린다", () => {
    const data = parseSkyData(stars, milkyWay);
    const cam: GlobeCamera = {
      width: 1600, height: 900, centerLat: 35, centerLng: 128, bearing: 0, pitch: 0,
      radiusPx: 300, cameraToCenterPx: 600,
    };
    const date = new Date("2026-12-16T00:00:00Z");
    const calls = { arcs: [] as Array<{ x: number; y: number; r: number }>, fills: 0, fillStyles: [] as string[], clears: 0 };
    let fillStyle = "";
    const ctx = {
      get fillStyle() { return fillStyle; },
      set fillStyle(v: string) { fillStyle = String(v); },
      clearRect() { calls.clears += 1; },
      beginPath() {},
      moveTo() {},
      arc(x: number, y: number, r: number) { calls.arcs.push({ x, y, r }); },
      fill() { calls.fills += 1; calls.fillStyles.push(fillStyle); },
    } as unknown as CanvasRenderingContext2D;

    drawSky(ctx, cam, date, data, { milkyWay: false });

    // 기존 방식과 같은 별이 (화면 안에) 그려지는지 — 기대 개수를 직접 계산해 맞춘다
    const mul3 = (a: number[], b: number[]) => {
      const o = new Array<number>(9).fill(0);
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
      return o;
    };
    const toGlobe = equatorialToGlobe(greenwichSiderealDeg(date));
    const starToCam = mul3(directionMatrix(cam), mul3(toGlobe, precessionMatrix(daysSinceJ2000(date))));
    let expected = 0;
    for (let i = 0; i < data.stars.mag.length; i++) {
      const v = apply(starToCam, [data.stars.xyz[i * 3], data.stars.xyz[i * 3 + 1], data.stars.xyz[i * 3 + 2]]);
      const p = directionToScreen(v[0], v[1], v[2], cam);
      if (!p || p.x < -12 || p.x > cam.width + 12 || p.y < -12 || p.y > cam.height + 12) continue;
      expected += 1;
    }
    // 행성도 점으로 하나씩 그려진다 — 화면에 걸린 행성 수를 더한다
    const ofDate = mul3(directionMatrix(cam), toGlobe);
    let planets = 0;
    for (const planet of planetPoints(date)) {
      const [px, py, pz] = eq(planet.ra, planet.dec);
      const v = apply(ofDate, [px, py, pz]);
      const p = directionToScreen(v[0], v[1], v[2], cam);
      if (p && p.x >= -12 && p.x <= cam.width + 12 && p.y >= -12 && p.y <= cam.height + 12) planets += 1;
    }
    expect(calls.clears).toBe(1);
    expect(calls.arcs).toHaveLength(expected + planets);
    expect(expected).toBeGreaterThan(100);
    // 별마다 fill하지 않고 (색 32 × 알파 32) 버킷 수 이하로만 칠한다
    expect(calls.fills).toBeLessThanOrEqual(32 * STAR_ALPHA_STEPS);
    expect(calls.fills).toBeLessThan(calls.arcs.length);
    // 반지름은 미리 계산된 값 그대로다(Float32 저장 오차·행성 반지름 포함)
    for (const arc of calls.arcs) {
      expect(arc.r).toBeGreaterThanOrEqual(0.39);
      expect(arc.r).toBeLessThanOrEqual(3.5);
    }
    // 두 번째 호출도 버퍼를 재사용해 같은 결과를 낸다
    const before = calls.arcs.length;
    drawSky(ctx, cam, date, data, { milkyWay: false });
    expect(calls.arcs.length).toBe(before * 2);
  });

  it("은하수 밀도 버퍼를 같은 크기면 비워서 재사용하고, 크기가 바뀔 때만 새로 잡는다", () => {
    const a = acquireMilkyWayDensity(10, 8);
    expect(a).toHaveLength(80);
    a[0] = 7;
    a[79] = 9;
    const b = acquireMilkyWayDensity(10, 8);
    expect(b).toBe(a);
    expect(b[0]).toBe(0);
    expect(b[79]).toBe(0);
    const c = acquireMilkyWayDensity(12, 8);
    expect(c).not.toBe(a);
    expect(c).toHaveLength(96);
  });

  it("천체 카탈로그가 별 반지름과 알파 단계를 미리 계산해 둔다", () => {
    const data = parseSkyData(stars, milkyWay);
    for (let i = 0; i < 40; i += 1) {
      expect(data.stars.radius[i]).toBeCloseTo(starRadius(data.stars.mag[i]), 5);
      expect(data.stars.alphaStep[i]).toBe(starAlphaStep(data.stars.mag[i]));
    }
  });

  it("같은 카메라·같은 시간 구간이면 같은 프레임 키, 카메라나 구간이 바뀌면 다른 키", () => {
    const cam: GlobeCamera = {
      width: 1600, height: 900, centerLat: 35, centerLng: 128, bearing: 0, pitch: 0,
      radiusPx: 300, cameraToCenterPx: 1300,
    };
    const base = skyFrameKey(cam, 1_000_000);
    expect(skyFrameKey({ ...cam }, 1_010_000)).toBe(base);
    expect(skyFrameKey({ ...cam, centerLng: 128.1 }, 1_000_000)).not.toBe(base);
    expect(skyFrameKey({ ...cam, bearing: 5 }, 1_000_000)).not.toBe(base);
    expect(skyFrameKey(cam, 1_000_000 + 60_000)).not.toBe(base);
  });
});
