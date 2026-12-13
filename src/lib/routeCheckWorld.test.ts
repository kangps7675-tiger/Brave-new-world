import { beforeEach, describe, expect, it } from "vitest";
import { isLandLngLat } from "@/lib/landMask1deg";
import { ensurePortDirectory, resetPortDirectory, searchPortDirectory, type PortChoice } from "@/lib/portDirectory";
import { resetWorldPortsCache } from "@/lib/ports/worldPorts";
import { checkRoute, type RoutePort } from "@/lib/routeCheck";
import { distanceNm } from "@/lib/seaRoutes";

const NOW = Date.parse("2026-12-08T00:00:00Z");

function asRoutePort(p: PortChoice): RoutePort {
  return {
    id: p.id,
    ko: p.ko,
    en: p.en,
    countryKo: p.countryKo,
    countryEn: p.countryEn,
    lat: p.lat,
    lng: p.lng,
    gateway: p.gateway ?? null,
  };
}

function port(name: string): PortChoice {
  const hit = searchPortDirectory(name, 5).find((h) => h.en.toLowerCase().startsWith(name.toLowerCase()));
  if (!hit) throw new Error(`테스트 항구를 찾지 못했습니다: ${name}`);
  return hit;
}

/** 항로 점열이 육지 칸을 얼마나 지나는지 (근사) — 대륙을 가로지르면 수십 %가 나온다 */
function landShare(points: readonly (readonly [number, number])[]): number {
  let total = 0;
  let land = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const n = Math.max(2, Math.ceil(distanceNm(a, b) / 20));
    for (let s = 1; s < n; s += 1) {
      const t = s / n;
      total += 1;
      if (isLandLngLat(a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t)) land += 1;
    }
  }
  return total ? land / total : 0;
}

/**
 * 세계 항구(WPI)를 고른 뒤의 항로 계산 — 목록에 없던 항구끼리도 거리·일수·길목이
 * 말이 되게 나와야 한다. 손수 고른 항구와 섞어 고르는 경우도 함께 본다.
 */
describe("전 세계 항구 항로 계산", () => {
  beforeEach(async () => {
    resetPortDirectory();
    resetWorldPortsCache();
    await ensurePortDirectory();
  });

  it("필리핀 두 항구: 다바오 → 마닐라", () => {
    const b = checkRoute(asRoutePort(port("Davao")), asRoutePort(port("Manila")), {
      incidents: [],
      warnings: [],
      now: NOW,
      month: 3,
    });
    expect(b).not.toBeNull();
    const gc = Math.round(distanceNm([7.07, 125.6], [14.6, 120.95]));
    expect(b!.selected.lengthNm).toBeGreaterThan(gc);
    expect(b!.selected.lengthNm).toBeLessThan(gc * 2.2);
    expect(b!.selected.days).toBeGreaterThan(0);
    expect(b!.selected.segments.length).toBeGreaterThan(0);
  });

  it("남아공 연안: 월비스베이 → 케이프타운", () => {
    const b = checkRoute(asRoutePort(port("Walvis Bay")), asRoutePort(port("Cape Town")), {
      incidents: [],
      warnings: [],
      now: NOW,
      month: 3,
    });
    expect(b).not.toBeNull();
    expect(b!.selected.lengthNm).toBeGreaterThan(600);
    expect(b!.selected.lengthNm).toBeLessThan(1_300);
    expect(landShare(b!.selected.points)).toBeLessThan(0.3);
  });

  it("태평양 횡단: 호놀룰루 → 마닐라", () => {
    const b = checkRoute(asRoutePort(port("Honolulu")), asRoutePort(port("Manila")), {
      incidents: [],
      warnings: [],
      now: NOW,
      month: 3,
    });
    expect(b).not.toBeNull();
    const gc = Math.round(distanceNm([21.3, -157.87], [14.6, 120.95]));
    expect(b!.selected.lengthNm).toBeGreaterThan(gc);
    expect(b!.selected.lengthNm).toBeLessThan(gc * 1.6);
  });

  it("남태평양 섬 사이도 잇는다", () => {
    const b = checkRoute(asRoutePort(port("Papeete")), asRoutePort(port("Honolulu")), {
      incidents: [],
      warnings: [],
      now: NOW,
      month: 3,
    });
    expect(b).not.toBeNull();
    expect(b!.selected.lengthNm).toBeGreaterThan(2_000);
    expect(b!.selected.lengthNm).toBeLessThan(2_800);
  });

  it("세계 항구와 손수 고른 항구를 섞어도 길목을 짚는다", () => {
    // 다바오 → 싱가포르: 남중국해를 지나 싱가포르 해협으로 들어간다
    const b = checkRoute(asRoutePort(port("Davao")), "singapore", {
      incidents: [],
      warnings: [],
      now: NOW,
      month: 3,
    });
    expect(b).not.toBeNull();
    expect(b!.selected.nodeIds).toContain("singapore");
    expect(b!.selected.lengthNm).toBeGreaterThan(1_000);
    expect(b!.selected.lengthNm).toBeLessThan(2_200);
  });

  it("호수·하천 항구는 바다 항로를 지어내지 않는다", () => {
    const duluth = checkRoute(asRoutePort(port("Duluth")), "rotterdam", {
      incidents: [],
      warnings: [],
      now: NOW,
      month: 3,
    });
    expect(duluth).toBeNull();
    const manaus = checkRoute(asRoutePort(port("Manaus")), "rotterdam", {
      incidents: [],
      warnings: [],
      now: NOW,
      month: 3,
    });
    expect(manaus).toBeNull();
  });
});
