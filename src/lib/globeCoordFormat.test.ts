import { describe, expect, it } from "vitest";
import { formatGlobeCoord } from "@/lib/globeCoordFormat";

describe("formatGlobeCoord — 커서 좌표 HUD 표기", () => {
  it("북위·동경을 소수 둘째 자리로 적는다", () => {
    expect(formatGlobeCoord({ lat: 37.4234, lng: 126.5312 })).toBe("37.42°N 126.53°E");
  });

  it("남위·서경은 S·W로 적는다", () => {
    expect(formatGlobeCoord({ lat: -33.9, lng: -70.6 })).toBe("33.90°S 70.60°W");
  });

  it("0은 N·E로 둔다", () => {
    expect(formatGlobeCoord({ lat: 0, lng: 0 })).toBe("0.00°N 0.00°E");
  });

  it("값이 없거나 범위를 벗어나면 null — 지어낸 좌표를 그리지 않는다", () => {
    expect(formatGlobeCoord(null)).toBeNull();
    expect(formatGlobeCoord(undefined)).toBeNull();
    expect(formatGlobeCoord({ lat: Number.NaN, lng: 10 })).toBeNull();
    expect(formatGlobeCoord({ lat: 91, lng: 0 })).toBeNull();
    expect(formatGlobeCoord({ lat: 0, lng: -181 })).toBeNull();
    expect(formatGlobeCoord({ lat: 0, lng: Number.POSITIVE_INFINITY })).toBeNull();
  });
});
