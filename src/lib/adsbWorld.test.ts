import { describe, expect, it } from "vitest";
import {
  ADSB_CORE_HUBS,
  ADSB_CRON_TICKS_PER_DAY,
  ADSB_LOL_FREE_DAILY_REQUESTS,
  ADSB_LOL_MAX_DIST_NM,
  ADSB_LOL_RADIUS_NM,
  ADSB_WORLD_HUBS,
  adsbLolHubsPerTick,
  adsbLolPointUrl,
  adsbRotationCycleMs,
  pickHubBatch,
  thinWorldwide,
  type AdsbWorldHub,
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

  it("허브 id 가 겹치지 않는다 — 화면·집계가 hub 로 구분한다", () => {
    const ids = ADSB_WORLD_HUBS.map((hub) => hub.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

/** 무료 회전 15거점이 어느 권역을 맡는지 — 라이브 밀도를 보고 고른 좌표를 고정한다 */
const CORE_REGIONS: Array<{ id: string; lat: number; lng: number; label: string }> = [
  { id: "east-asia", lat: 36.5, lng: 127, label: "한국·동아시아" },
  { id: "tokyo", lat: 35.5, lng: 139.5, label: "도쿄·서태평양" },
  { id: "taiwan", lat: 24, lng: 120.5, label: "대만·남중국해" },
  { id: "singapore", lat: 2, lng: 104, label: "싱가포르·동남아" },
  { id: "india", lat: 19, lng: 73, label: "인도" },
  { id: "gulf", lat: 26, lng: 52, label: "중동·호르무즈" },
  { id: "cairo", lat: 30.1, lng: 31.4, label: "이집트·수에즈" },
  { id: "johannesburg", lat: -26.1, lng: 28.2, label: "남아프리카" },
  { id: "istanbul", lat: 41, lng: 29, label: "터키·흑해" },
  { id: "central-europe", lat: 50, lng: 8.5, label: "중부 유럽" },
  { id: "uk", lat: 51.5, lng: -0.5, label: "영국·북대서양" },
  { id: "us-east", lat: 39, lng: -77, label: "미국 동부" },
  { id: "us-west", lat: 37, lng: -120, label: "미국 서부" },
  { id: "brazil", lat: -23, lng: -46, label: "브라질·남미" },
  { id: "sydney", lat: -33.9, lng: 151.2, label: "시드니·호주" },
];

/** 거친 대륙 분류 — 한 묶음이 한쪽으로 쏠리지 않는지만 본다 */
function regionOf(hub: AdsbWorldHub): string {
  if (hub.lng < -30) return "americas";
  if (hub.lng < 40) return "europe-africa";
  if (hub.lat < 0) return "oceania-indian";
  return "asia-mideast";
}

describe("ADSB_CORE_HUBS — 무료 회전 15거점", () => {
  it("15거점이다", () => {
    expect(ADSB_CORE_HUBS).toHaveLength(15);
  });

  it("브리프의 15개 권역을 하나씩 덮는다", () => {
    for (const region of CORE_REGIONS) {
      const hub = ADSB_CORE_HUBS.find((h) => h.id === region.id);
      expect(hub, `${region.label} 거점이 없다`).toBeTruthy();
      // 좌표가 다른 곳으로 밀리면 엉뚱한 바다를 250NM 원으로 훑게 된다
      expect(Math.abs(hub!.lat - region.lat)).toBeLessThanOrEqual(1);
      expect(Math.abs(hub!.lng - region.lng)).toBeLessThanOrEqual(1);
    }
    expect(new Set(ADSB_CORE_HUBS.map((h) => h.id))).toEqual(new Set(CORE_REGIONS.map((r) => r.id)));
  });

  it("아프리카·흑해가 빠지지 않는다 — 2026-12-15 까지 이 두 곳이 0건이었다", () => {
    const africa = ADSB_CORE_HUBS.filter(
      (h) => h.lng > -20 && h.lng < 45 && h.lat > -35 && h.lat < 35,
    );
    expect(africa.length).toBeGreaterThanOrEqual(2);
    const blackSea = ADSB_CORE_HUBS.find((h) => h.id === "istanbul");
    expect(blackSea).toBeTruthy();
  });

  it("한 묶음(3곳)이 대륙을 두 곳 이상 건넌다 — 한 틱이 비어도 지구가 쏠리지 않게", () => {
    const perTick = adsbLolHubsPerTick({ hasKey: false });
    for (let tick = 0; tick < 15; tick += 1) {
      const batch = pickHubBatch(ADSB_CORE_HUBS, tick, perTick);
      const regions = new Set(batch.map(regionOf));
      expect(regions.size).toBeGreaterThanOrEqual(2);
    }
  });

  it("무료 한도 안에서 다 돌고, 한 바퀴가 50분이다(신선도 55분 안)", () => {
    const perTick = adsbLolHubsPerTick({ hasKey: false });
    expect(perTick).toBe(3);
    expect(perTick * ADSB_CRON_TICKS_PER_DAY).toBeLessThanOrEqual(ADSB_LOL_FREE_DAILY_REQUESTS);
    // 한 바퀴가 민항 D1 신선도(55분)를 넘으면 먼저 돈 허브가 화면에서 사라진다
    expect(adsbRotationCycleMs(perTick)).toBe(50 * 60_000);
    expect(adsbRotationCycleMs(perTick)).toBeLessThan(55 * 60_000);
  });

  it("16거점부터는 신선도 창을 넘는다 — 늘리려면 예산을 같이 올려야 한다", () => {
    const perTick = adsbLolHubsPerTick({ hasKey: false });
    expect(adsbRotationCycleMs(perTick, 16)).toBeGreaterThan(55 * 60_000);
  });

  it("거점을 늘리면 한 바퀴도 같이 늘어난다 (신선도 창 계산 근거)", () => {
    const perTick = adsbLolHubsPerTick({ hasKey: false });
    expect(adsbRotationCycleMs(perTick, ADSB_WORLD_HUBS.length)).toBeGreaterThan(
      adsbRotationCycleMs(perTick),
    );
  });
});
