import { describe, expect, it } from "vitest";
import {
  classifyThumbCategory,
  categoryThumbUrl,
  HUB_GIBS_DAY_LAG,
  hubSnapshotDay,
  nasaGibsSnapshotUrl,
  resolveHubThumbSync,
  hubThumbFallbacks,
} from "./hubThumbResolver";

/** GIBS 일별 트루컬러가 실제로 있는 날 — 날짜를 고정해 매 테스트가 같은 URL을 본다 */
const DAY = "2026-11-01";

function gibsQuery(url: string): URLSearchParams {
  return new URL(url).searchParams;
}

function parseBbox(url: string): number[] {
  return (gibsQuery(url).get("BBOX") ?? "").split(",").map(Number);
}

describe("hubThumbResolver", () => {
  it("핵·미사일 카테고리를 분류한다", () => {
    expect(classifyThumbCategory("Yongbyon reactor expansion")).toBe("nuclear");
    expect(classifyThumbCategory("ICBM launch from Sohae")).toBe("missile");
    expect(classifyThumbCategory("PLA destroyer transit")).toBe("ship");
  });

  it("좌표 있으면 NASA GIBS URL", () => {
    const r = resolveHubThumbSync({
      title: "Yongbyon update",
      lat: 39.8,
      lng: 125.75,
    });
    expect(r.kind).toBe("nasa-gibs");
    expect(r.imageUrl).toContain("wvs.earthdata.nasa.gov");
    expect(r.thumbCredit).toMatch(/NASA/);
  });

  it("좌표 없으면 카테고리 SVG", () => {
    const r = resolveHubThumbSync({ title: "Sanctions package announced" });
    expect(r.kind).toBe("category");
    expect(r.imageUrl).toBe(categoryThumbUrl("sanction"));
  });

  it("숫자가 아닌 좌표는 위성 대신 카테고리로 떨어진다", () => {
    const r = resolveHubThumbSync({
      title: "Front line report",
      lat: Number.NaN,
      lng: 125.75,
    });
    expect(r.kind).toBe("category");
  });

  it("nasaGibsSnapshotUrl 이 bbox를 포함한다", () => {
    expect(nasaGibsSnapshotUrl(10, 110)).toContain("BBOX=");
  });

  it("폴백 체인에 category가 마지막", () => {
    const urls = hubThumbFallbacks({
      title: "Front line",
      placeId: "yongbyon",
      lat: 39.8,
      lng: 125.75,
    });
    expect(urls[urls.length - 1]).toMatch(/categories\//);
  });
});

describe("nasaGibsSnapshotUrl — Worldview Snapshots 규격", () => {
  it("REQUEST 는 GetSnapshot 이고 GetMap 은 쓰지 않는다", () => {
    const url = nasaGibsSnapshotUrl(39.8, 125.75, 512, DAY);
    expect(url.startsWith("https://wvs.earthdata.nasa.gov/api/v1/snapshot?")).toBe(true);
    expect(gibsQuery(url).get("REQUEST")).toBe("GetSnapshot");
    expect(url).not.toContain("GetMap");
  });

  it("TIME 은 default 가 아니라 YYYY-MM-DD 한 날짜다", () => {
    const q = gibsQuery(nasaGibsSnapshotUrl(39.8, 125.75, 512, DAY));
    expect(q.get("TIME")).toBe(DAY);
    expect(q.get("TIME")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(q.get("TIME")).not.toBe("default");
  });

  it("날짜 기본값은 UTC 기준 하루 전", () => {
    expect(HUB_GIBS_DAY_LAG).toBe(1);
    expect(hubSnapshotDay(Date.parse("2026-12-07T01:05:00Z"))).toBe("2026-12-06");
    // UTC 23:59 도 같은 UTC 날짜 — 로컬 시간대에 흔들리지 않는다
    expect(hubSnapshotDay(Date.parse("2026-12-07T23:59:00Z"))).toBe("2026-12-06");
    // 연 경계
    expect(hubSnapshotDay(Date.parse("2026-01-01T00:30:00Z"))).toBe("2025-12-31");
  });

  it("날짜를 주지 않으면 오늘(UTC)보다 앞선 날을 요청한다", () => {
    const time = gibsQuery(nasaGibsSnapshotUrl(39.8, 125.75)).get("TIME") ?? "";
    const todayUtc = new Date().toISOString().slice(0, 10);
    expect(time).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(time < todayUtc).toBe(true);
  });

  it("형식이 틀린 날짜는 무시하고 기본 날짜를 쓴다", () => {
    const time = gibsQuery(nasaGibsSnapshotUrl(39.8, 125.75, 512, "default")).get("TIME");
    expect(time).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(time).not.toBe("default");
  });

  it("BBOX 는 minLat,minLon,maxLat,maxLon 순서다", () => {
    const [south, west, north, east] = parseBbox(nasaGibsSnapshotUrl(39.8, 125.75, 512, DAY));
    // 위도 칸에 경도(125.75)가 들어가면 90을 넘는다 — 그 순서가 아님을 고정한다
    expect(south).toBeLessThan(39.8);
    expect(north).toBeGreaterThan(39.8);
    expect(south).toBeGreaterThan(-90);
    expect(north).toBeLessThan(90);
    expect(west).toBeLessThan(125.75);
    expect(east).toBeGreaterThan(125.75);
    expect(west).toBeGreaterThan(90);
    expect(east).toBeLessThan(180);
  });

  it("투영·레이어·포맷·크기를 규격대로 담는다", () => {
    const q = gibsQuery(nasaGibsSnapshotUrl(39.8, 125.75, 1024, DAY));
    expect(q.get("CRS")).toBe("EPSG:4326");
    expect(q.get("LAYERS")).toBe("VIIRS_NOAA20_CorrectedReflectance_TrueColor");
    expect(q.get("FORMAT")).toBe("image/jpeg");
    expect(q.get("WIDTH")).toBe("1024");
    expect(q.get("HEIGHT")).toBe("1024");
    expect(q.get("WRAP")).toBe("DAY");
    expect(q.get("AUTOSCALE")).toBe("TRUE");
  });

  it("NOAA-20 이전 날짜는 MODIS 트루컬러를 쓴다", () => {
    const q = gibsQuery(nasaGibsSnapshotUrl(39.8, 125.75, 512, "2005-06-01"));
    expect(q.get("LAYERS")).toBe("MODIS_Terra_CorrectedReflectance_TrueColor");
    expect(q.get("REQUEST")).toBe("GetSnapshot");
  });

  it("극지·날짜변경선에서도 BBOX 가 유효 범위를 지킨다", () => {
    const [south, west, north, east] = parseBbox(nasaGibsSnapshotUrl(89.99, 179.96, 512, DAY));
    expect(south).toBeGreaterThanOrEqual(-90);
    expect(north).toBeLessThanOrEqual(90);
    expect(west).toBeGreaterThanOrEqual(-180);
    expect(east).toBeLessThanOrEqual(180);

    const [s2, w2, n2, e2] = parseBbox(nasaGibsSnapshotUrl(-89.99, -179.96, 512, DAY));
    expect(s2).toBeGreaterThanOrEqual(-90);
    expect(n2).toBeLessThanOrEqual(90);
    expect(w2).toBeGreaterThanOrEqual(-180);
    expect(e2).toBeLessThanOrEqual(180);
  });

  it("폴백 체인의 GIBS URL 도 모두 GetSnapshot 이다", () => {
    const urls = hubThumbFallbacks({
      title: "Missile test",
      placeId: "yongbyon",
      lat: 39.8,
      lng: 125.75,
    });
    const gibs = urls.filter((u) => u.includes("wvs.earthdata.nasa.gov"));
    expect(gibs.length).toBeGreaterThan(0);
    for (const url of gibs) {
      expect(gibsQuery(url).get("REQUEST")).toBe("GetSnapshot");
      expect(url).not.toContain("GetMap");
      expect(gibsQuery(url).get("TIME")).not.toBe("default");
    }
  });
});
