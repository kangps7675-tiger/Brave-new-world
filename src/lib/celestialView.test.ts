import { describe, expect, it } from "vitest";
import { projectBody, type GlobeCamera } from "./celestialView";

const cam: GlobeCamera = {
  width: 1600,
  height: 900,
  centerLat: 0,
  centerLng: 0,
  bearing: 0,
  pitch: 0,
  radiusPx: 300,
  cameraToCenterPx: 1000,
};

describe("projectBody", () => {
  it("지구본 뒤쪽에 있는 천체는 그리지 않는다", () => {
    expect(projectBody({ lat: 0, lng: 180 }, 2.5, cam).visible).toBe(false);
  });

  it("지구본 앞쪽에서 판 위를 가리는 천체도 그리지 않는다", () => {
    expect(projectBody({ lat: 0, lng: 0 }, 2.5, cam).visible).toBe(false);
  });

  it("동쪽 가장자리에 있으면 오른쪽에, 서쪽이면 왼쪽에 걸린다", () => {
    const east = projectBody({ lat: 0, lng: 90 }, 2.5, cam);
    const west = projectBody({ lat: 0, lng: -90 }, 2.5, cam);
    expect(east.visible).toBe(true);
    expect(west.visible).toBe(true);
    expect(east.x).toBeGreaterThan(cam.width / 2 + cam.radiusPx);
    expect(west.x).toBeLessThan(cam.width / 2 - cam.radiusPx);
    expect(east.y).toBeCloseTo(cam.height / 2, 5);
  });

  it("북쪽에 있으면 화면 위쪽에 걸린다", () => {
    const north = projectBody({ lat: 90, lng: 0 }, 1.6, cam);
    expect(north.visible).toBe(true);
    expect(north.y).toBeLessThan(cam.height / 2 - 238);
  });

  it("중심 경도를 옮기면 같은 천체가 화면에서 따라 움직인다", () => {
    const moved = projectBody({ lat: 0, lng: 90 }, 2.5, { ...cam, centerLng: 90 });
    expect(moved.visible).toBe(false);
    const edge = projectBody({ lat: 0, lng: 90 }, 2.5, { ...cam, centerLng: 20 });
    expect(edge.visible).toBe(true);
  });

  it("방위를 90도 돌리면 북쪽 천체가 왼쪽으로 간다", () => {
    const b = projectBody({ lat: 90, lng: 0 }, 2.5, { ...cam, bearing: 90 });
    expect(b.x).toBeLessThan(cam.width / 2 - cam.radiusPx);
  });

  it("화면 밖이면 그리지 않는다", () => {
    expect(projectBody({ lat: 0, lng: 90 }, 6, { ...cam, width: 500 }).visible).toBe(false);
  });
});
