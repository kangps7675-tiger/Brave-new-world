import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  pickFairByCell,
  pickFairVesselsByCell,
  type GeoSamplePoint,
} from "@/lib/aisGlobalSample";

type TestVessel = GeoSamplePoint & {
  id: string;
  category?: "military" | "commercial" | "other";
  disguised?: boolean;
};

type Region = {
  id: string;
  /** 10° 격자 몇 칸을 차지하는지 — 해역마다 센터 밀도가 달라도 점유 칸이 기준이 된다 */
  cells: Array<[number, number]>;
};

const REGIONS: Region[] = [
  { id: "europe", cells: [[5, 0], [5, 1], [4, 0], [4, 1], [5, -1], [4, -1]] },
  { id: "mideast", cells: [[2, 5], [2, 3], [2, 4]] },
  { id: "pacific", cells: [[3, 14], [1, 11], [-4, 15], [-2, -13], [3, -16]] },
  { id: "americas", cells: [[4, -8], [3, -12], [2, -9], [-2, -4], [6, -15]] },
  { id: "indian", cells: [[-1, 8], [-3, 5], [1, 9]] },
  { id: "atlantic", cells: [[0, 0], [-3, 2], [3, -3]] },
];

function fillRegion(region: Region, count: number, prefix: string): TestVessel[] {
  return Array.from({ length: count }, (_, i) => {
    const [latCell, lngCell] = region.cells[i % region.cells.length]!;
    return {
      id: `${prefix}-${i}`,
      lat: latCell * 10 + 1 + (i % 8) * 0.9,
      lng: lngCell * 10 + 1 + (i % 7) * 1.1,
      category: "commercial" as const,
    };
  });
}

function regionOf(point: GeoSamplePoint): string {
  for (const region of REGIONS) {
    for (const [latCell, lngCell] of region.cells) {
      if (
        Math.floor(point.lat / 10) === latCell &&
        Math.floor(point.lng / 10) === lngCell
      ) {
        return region.id;
      }
    }
  }
  return "other";
}

describe("pickFairVesselsByCell — 전역 AIS 균등 표본", () => {
  // 유럽에 1,500척이 몰린 3,000척(실측 전역 응답과 같은 규모)
  const europe = fillRegion(REGIONS[0]!, 1500, "eu");
  const mideast = fillRegion(REGIONS[1]!, 500, "me");
  const pacific = fillRegion(REGIONS[2]!, 400, "pa");
  const americas = fillRegion(REGIONS[3]!, 400, "am");
  const indian = fillRegion(REGIONS[4]!, 100, "in");
  const atlantic = fillRegion(REGIONS[5]!, 100, "at");
  const feed = [...europe, ...mideast, ...pacific, ...americas, ...indian, ...atlantic];

  it("입력 순서로 slice(0, 400) 하면 유럽만 남는다 — 비교 기준", () => {
    const old = feed.slice(0, 400);
    expect(old.filter((v) => regionOf(v) === "europe")).toHaveLength(400);
  });

  it("3,000척이 유럽에 몰려도 모든 대양에 자리가 간다", () => {
    const out = pickFairVesselsByCell(feed, 400);
    expect(out).toHaveLength(400);
    expect(new Set(out.map((v) => v.id)).size).toBe(400);

    const counts = new Map<string, number>();
    for (const vessel of out) {
      const region = regionOf(vessel);
      counts.set(region, (counts.get(region) ?? 0) + 1);
    }
    for (const region of REGIONS) {
      expect(counts.get(region.id) ?? 0, `${region.id} 해역이 빠졌다`).toBeGreaterThanOrEqual(30);
    }
    // 유럽(1,500척)이 상한을 독식하지 않는다 — 점유 격자 6칸 몫만 가진다
    expect(counts.get("europe")!).toBeLessThan(140);
    // 유럽 밖 해역 합계가 3분의 2를 넘는다(옛 slice 결과는 0이었다)
    expect(400 - counts.get("europe")!).toBeGreaterThan(260);
  });

  it("같은 입력이면 같은 표본을 고른다", () => {
    const a = pickFairVesselsByCell(feed, 400).map((v) => v.id);
    const b = pickFairVesselsByCell(feed, 400).map((v) => v.id);
    expect(a).toEqual(b);
  });

  it("상한 이하면 원본 순서를 그대로 둔다", () => {
    const small = feed.slice(0, 50);
    expect(pickFairVesselsByCell(small, 100).map((v) => v.id)).toEqual(
      small.map((v) => v.id),
    );
  });

  it("배열 뒤에 묻힌 군함·위장선도 우선 자리를 받는다", () => {
    const priority: TestVessel[] = [
      { id: "mil-hormuz", lat: 26.5, lng: 56.3, category: "military" },
      { id: "mil-pacific", lat: 32.1, lng: 142.4, category: "military" },
      { id: "mil-atlantic", lat: 41.2, lng: -25.7, category: "military" },
      { id: "disguised-red-sea", lat: 20.1, lng: 38.4, category: "commercial", disguised: true },
    ];
    const out = pickFairVesselsByCell([...feed, ...priority], 400);
    const ids = new Set(out.map((v) => v.id));
    for (const vessel of priority) {
      expect(ids.has(vessel.id), `${vessel.id} 가 잘렸다`).toBe(true);
    }
  });

  it("군함이 한 칸에 몰려도 그 해역 밖 군함이 같이 뽑힌다", () => {
    const crammed = Array.from({ length: 300 }, (_, i) => ({
      id: `crammed-${i}`,
      lat: 27 + (i % 5) * 0.2,
      lng: 55 + (i % 5) * 0.2,
      category: "military" as const,
    }));
    const remote = [
      { id: "far-1", lat: 35, lng: 139, category: "military" as const },
      { id: "far-2", lat: -33, lng: 151, category: "military" as const },
      { id: "far-3", lat: 38, lng: -75, category: "military" as const },
    ];
    const out = pickFairVesselsByCell([...crammed, ...remote], 100);
    const ids = new Set(out.map((v) => v.id));
    for (const vessel of remote) expect(ids.has(vessel.id)).toBe(true);
  });
});

describe("pickFairByCell — 전역 민항기 균등 표본", () => {
  const mkAir = (prefix: string, cells: Array<[number, number]>, count: number) =>
    Array.from({ length: count }, (_, i) => {
      const [latCell, lngCell] = cells[i % cells.length]!;
      return {
        id: `${prefix}-${i}`,
        lat: latCell * 10 + 1 + (i % 6) * 0.9,
        lng: lngCell * 10 + 1 + (i % 5) * 1.3,
      };
    });

  const europe = mkAir("eu", [[5, 0], [5, 1], [4, 0], [4, 1], [5, -1], [4, -1]], 2000);
  const us = mkAir("us", [[4, -8], [3, -12], [2, -9], [6, -15]], 500);
  const asia = mkAir("as", [[3, 14], [1, 11], [3, 12], [2, 8]], 300);
  const oceania = mkAir("oc", [[-4, 15], [-3, 12], [-2, -13], [3, -16]], 200);
  const feed = [...europe, ...us, ...asia, ...oceania];

  it("3,000대가 유럽에 몰려도 미주·아시아·오세아니아 하늘이 비지 않는다", () => {
    expect(feed).toHaveLength(3000);
    const out = pickFairByCell(feed, 400);
    expect(out).toHaveLength(400);
    expect(new Set(out.map((a) => a.id)).size).toBe(400);

    const count = (prefix: string) => out.filter((a) => a.id.startsWith(prefix)).length;
    expect(count("eu")).toBeGreaterThan(0);
    expect(count("us")).toBeGreaterThanOrEqual(30);
    expect(count("as")).toBeGreaterThanOrEqual(30);
    expect(count("oc")).toBeGreaterThanOrEqual(30);
    // 옛 slice(0, 400) 였다면 유럽 400대만 남는다
    expect(count("eu")).toBeLessThan(220);
    expect(feed.slice(0, 400).every((a) => a.id.startsWith("eu"))).toBe(true);
  });

  it("셀 크기를 바꾸면 더 넓게 묶어 고른다", () => {
    const fine = pickFairByCell(feed, 50, 10);
    const coarse = pickFairByCell(feed, 50, 30);
    expect(fine).toHaveLength(50);
    expect(coarse).toHaveLength(50);
    // 30° 셀은 점유 칸이 적어 한 라운드가 덜 퍼진다 — 두 결과 모두 중복은 없다
    expect(new Set(fine.map((a) => a.id)).size).toBe(50);
    expect(new Set(coarse.map((a) => a.id)).size).toBe(50);
  });

  it("좌표가 깨진 항목은 뽑지 않는다", () => {
    const broken = [
      { id: "bad-nan", lat: Number.NaN, lng: 10 },
      { id: "bad-lat", lat: 200, lng: 10 },
      ...feed.slice(0, 20),
    ];
    const out = pickFairByCell(broken, 5);
    expect(out).toHaveLength(5);
    expect(out.some((a) => a.id.startsWith("bad-"))).toBe(false);
  });
});

describe("전역뷰 배선 — 셀 균등 표본이 화면·API 경로에 실제로 걸린다", () => {
  const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

  it("/api/ais 와 /api/adsb-traffic 전역 응답이 셀 균등 표본을 쓴다", () => {
    const aisRoute = read("src/app/api/ais/route.ts");
    const adsbRoute = read("src/app/api/adsb-traffic/route.ts");
    expect(aisRoute).toContain("pickFairVesselsByCell(vessels, max)");
    expect(adsbRoute).toContain("pickFairByCell(openSkyWorld.aircraft, max)");
    expect(adsbRoute).toContain("pickFairByCell(liveWorld.aircraft, max)");
  });

  it("전역 폴링은 slice 대신 셀 균등 표본을 쓴다", () => {
    const polling = read("src/components/globe/hooks/useLiveVesselAirPolling.ts");
    expect(polling).toContain('lod === "global" ? pickFairVesselsByCell(list, max)');
    expect(polling).toContain("pickFairByCell(payload.aircraft || [], max)");
  });

  it("전역 표시는 pickInViewOrNearest 대신 셀 균등 표본을 쓴다", () => {
    const overlay = read("src/components/globe/hooks/useLiveOverlayMarkers.ts");
    expect(overlay).toContain(
      "pickFairVesselsByCell(liveFiltered, liveAisDisplayMax(globeLodTier, ultraLite))",
    );
    expect(overlay).toContain(
      "pickFairByCell(civAircraft, liveAirTrafficDisplayMax(globeLodTier, ultraLite))",
    );
    expect(overlay).toContain('globeLodTier === "global"');
  });
});
