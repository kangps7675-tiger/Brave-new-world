import { describe, expect, it } from "vitest";
import {
  ADSB_LOL_FREE_DAILY_REQUESTS,
  ADSB_LOL_MAX_DIST_NM,
  ADSB_LOL_RADIUS_NM,
  ADSB_WORLD_HUBS,
  adsbLolHubsPerTick,
  adsbLolPointUrl,
  pickHubBatch,
  thinWorldwide,
} from "./adsbWorld";

describe("thinWorldwide", () => {
  it("does not let one longitude band fill the cap", () => {
    const europe = Array.from({ length: 80 }, (_, i) => ({
      id: `eu-${i}`,
      lat: 50,
      lng: 8,
    }));
    const pacific = Array.from({ length: 40 }, (_, i) => ({
      id: `pac-${i}`,
      lat: -33,
      lng: 151,
    }));
    const thinned = thinWorldwide([...europe, ...pacific], {
      cellDeg: 10,
      perCell: 30,
      max: 20,
    });
    const pacificKept = thinned.filter((item) => item.id.startsWith("pac-")).length;
    expect(pacificKept).toBeGreaterThan(0);
    expect(thinned.length).toBe(20);
  });
});

describe("adsb.lol 반경 상한", () => {
  it("상한은 250NM 이다 — API 스키마가 그 위를 403 으로 거절한다", () => {
    expect(ADSB_LOL_MAX_DIST_NM).toBe(250);
    expect(ADSB_LOL_RADIUS_NM).toBeLessThanOrEqual(ADSB_LOL_MAX_DIST_NM);
  });

  it("요청 반경이 상한을 넘지 않는다 (넘기면 허브가 통째로 비었다)", () => {
    for (const requested of [25, 200, 250, 380, 650, 1000, 1500]) {
      const url = adsbLolPointUrl(39, -80, requested);
      const radius = Number(url.split("/").pop());
      expect(radius).toBeLessThanOrEqual(ADSB_LOL_MAX_DIST_NM);
      expect(url).toContain("/v2/point/");
      expect(url).not.toContain("/dist/");
    }
  });

  it("너무 작은 반경은 25NM 로 올려 보낸다", () => {
    expect(adsbLolPointUrl(0, 0, 1).endsWith("/25")).toBe(true);
  });
});

describe("허브 실행 예산", () => {
  it("키가 없으면 하루 한도(500)를 144번 실행으로 나눈 만큼만 부른다", () => {
    const perTick = adsbLolHubsPerTick({ hasKey: false });
    expect(perTick).toBe(Math.floor(ADSB_LOL_FREE_DAILY_REQUESTS / 144));
    expect(perTick).toBeGreaterThanOrEqual(1);
  });

  it("키가 있으면 매 실행 허브 전체를 부를 수 있다", () => {
    expect(adsbLolHubsPerTick({ hasKey: true })).toBeGreaterThan(ADSB_WORLD_HUBS.length);
  });

  it("돌려 가며 고르면 한 주기에 모든 허브가 한 번씩 나온다", () => {
    const batch = 3;
    const seen = new Set<string>();
    for (let tick = 0; tick < ADSB_WORLD_HUBS.length; tick += 1) {
      for (const hub of pickHubBatch(ADSB_WORLD_HUBS, tick, batch)) seen.add(hub.id);
    }
    expect(seen.size).toBe(ADSB_WORLD_HUBS.length);
  });

  it("한 번에 요청한 수보다 많이 고르지 않는다", () => {
    expect(pickHubBatch(ADSB_WORLD_HUBS, 7, 3)).toHaveLength(3);
    expect(pickHubBatch(ADSB_WORLD_HUBS, 0, ADSB_WORLD_HUBS.length * 2)).toHaveLength(
      ADSB_WORLD_HUBS.length,
    );
  });
});

describe("ADSB_WORLD_HUBS", () => {
  it("covers both hemispheres and the date line sides", () => {
    const lats = ADSB_WORLD_HUBS.map((hub) => hub.lat);
    const lngs = ADSB_WORLD_HUBS.map((hub) => hub.lng);
    expect(Math.min(...lats)).toBeLessThan(0);
    expect(Math.max(...lats)).toBeGreaterThan(50);
    expect(Math.min(...lngs)).toBeLessThan(-100);
    expect(Math.max(...lngs)).toBeGreaterThan(140);
    expect(ADSB_WORLD_HUBS.length).toBeGreaterThan(16);
  });

  it("대륙별로 최소 한 곳씩 있다", () => {
    const has = (minLat: number, maxLat: number, minLng: number, maxLng: number) =>
      ADSB_WORLD_HUBS.some(
        (h) => h.lat >= minLat && h.lat <= maxLat && h.lng >= minLng && h.lng <= maxLng,
      );
    expect(has(15, 70, -170, -50)).toBe(true); // 북미
    expect(has(-55, 12, -85, -35)).toBe(true); // 남미
    expect(has(35, 70, -10, 40)).toBe(true); // 유럽
    expect(has(-35, 35, -20, 50)).toBe(true); // 아프리카
    expect(has(0, 60, 40, 140)).toBe(true); // 중동·아시아
    expect(has(-50, -10, 110, 180)).toBe(true); // 오세아니아
  });
});
