import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** 진짜 해는 지구본 뒤쪽 하늘을 볼 때만 걸린다. 그 밖의 시점에서는 해 방향 표지가 대신 선다. */
describe("CelestialOverlay 해 방향 표지", () => {
  const src = readFileSync(new URL("./CelestialOverlay.tsx", import.meta.url), "utf8");

  it("표지 요소가 있고 클릭을 받지 않는 오버레이 안에 있다", () => {
    expect(src).toContain("data-sun-beacon");
    expect(src).toContain("pointer-events-none");
  });

  it("진짜 해가 보이면 표지를 숨긴다", () => {
    expect(src).toMatch(/placeBeacon\(beaconRef\.current, sunVec, s\.visible/);
    expect(src).toMatch(/if \(realSunVisible\)/);
  });

  it("해가 지구본 앞쪽(낮 반구를 볼 때)이면 표지를 숨긴다", () => {
    expect(src).toMatch(/if \(dz >= 0\) \{\s*el\.style\.opacity = "0";/);
  });

  it("달도 같은 방식의 표지를 쓴다", () => {
    expect(src).toContain("data-moon-beacon");
    expect(src).toMatch(/placeBeacon\(moonBeaconRef\.current, moonVec, m\.visible/);
  });
});
