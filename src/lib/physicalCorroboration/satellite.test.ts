import { describe, expect, it } from "vitest";
import {
  PHYSICAL_SATELLITE_SPAN_KM,
  buildSatelliteView,
  dailyImageryAvailable,
} from "@/lib/physicalCorroboration/satellite";

const EVENT_AT = Date.parse("2026-12-10T21:00:00Z");

describe("buildSatelliteView", () => {
  it("사건일 UTC 장면과 위성 이름을 밝힌다", () => {
    const view = buildSatelliteView({ lat: 33.5, lng: 126.9, at: EVENT_AT, now: EVENT_AT });
    expect(view).not.toBeNull();
    expect(view?.date).toBe("2026-12-10");
    expect(view?.sourceName).toBe("NOAA-20 VIIRS");
    expect(view?.resolution).toBe("250–500 m");
    expect(view?.halfSpanKm).toBe(PHYSICAL_SATELLITE_SPAN_KM);
    expect(view?.attribution).toContain("NASA GIBS");
  });

  it("GIBS 요청은 GetSnapshot이고 BBOX가 위도 우선이다", () => {
    const view = buildSatelliteView({ lat: 33.5, lng: 126.9, at: EVENT_AT, now: EVENT_AT });
    const url = new URL(view!.url);
    expect(url.searchParams.get("REQUEST")).toBe("GetSnapshot");
    expect(url.searchParams.get("TIME")).toBe("2026-12-10");
    expect(url.searchParams.get("LAYERS")).toBe(view!.layer);
    const bbox = (url.searchParams.get("BBOX") ?? "").split(",").map(Number);
    // minLat,minLon,maxLat,maxLon — 첫 값이 위도(33.5 근처)
    expect(bbox[0]).toBeLessThan(34);
    expect(bbox[1]).toBeLessThan(127);
    expect(bbox[2]).toBeGreaterThan(33);
    expect(bbox[3]).toBeGreaterThan(126);
  });

  it("10m 확대 링크는 센티널-2 Copernicus로 간다", () => {
    const view = buildSatelliteView({ lat: 33.5, lng: 126.9, at: EVENT_AT, now: EVENT_AT });
    expect(view?.href).toContain("browser.dataspace.copernicus.eu");
    expect(view?.href).toContain("S2_L2A_CDAS");
  });

  it("아직 오지 않은 날짜는 오늘에서 멈춘다", () => {
    const now = Date.parse("2026-12-12T04:00:00Z");
    const future = Date.parse("2026-12-20T09:00:00Z");
    const view = buildSatelliteView({ lat: 33.5, lng: 126.9, at: future, now });
    expect(view?.date).toBe("2026-12-12");
  });

  it("2000년 이전 사건에는 일별 트루컬러가 없어 카드를 만들지 않는다", () => {
    const view = buildSatelliteView({ lat: 33.5, lng: 126.9, at: Date.parse("1997-05-01T00:00:00Z") });
    expect(view).toBeNull();
  });

  it("좌표가 잘못되면 null이다", () => {
    expect(buildSatelliteView({ lat: 120, lng: 126.9, at: EVENT_AT })).toBeNull();
    expect(buildSatelliteView({ lat: 33.5, lng: Number.NaN, at: EVENT_AT })).toBeNull();
  });
});

describe("dailyImageryAvailable", () => {
  it("2000-02-24부터 참이다", () => {
    expect(dailyImageryAvailable(Date.parse("1999-12-31T00:00:00Z"))).toBe(false);
    expect(dailyImageryAvailable(Date.parse("2001-01-01T00:00:00Z"))).toBe(true);
  });
});
