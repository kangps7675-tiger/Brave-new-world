import { describe, expect, it } from "vitest";
import { daysSinceJ2000, greenwichSiderealDeg } from "./celestial";
import { directionMatrix, directionToScreen, type GlobeCamera } from "./celestialView";
import { bvToRgb, equatorialToGlobe, parseSkyData, precessionMatrix, starRadius } from "./skyRender";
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
