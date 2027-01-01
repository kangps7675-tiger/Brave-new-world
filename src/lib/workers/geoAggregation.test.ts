import { describe, expect, it } from "vitest";
import {
  aggregateByKindInTimeWindow,
  clusterPointsOnGrid,
  filterPointsInBbox,
  filterPointsWithinKm,
  haversineKm,
  longitudeDelta,
} from "@/lib/workers/geoAggregation";

type Pt = { id: string; lat: number; lng: number; at?: number; kind?: string };

const pts: Pt[] = [
  { id: "seoul", lat: 37.55, lng: 126.99, at: 1000, kind: "city" },
  { id: "busan", lat: 35.18, lng: 129.07, at: 2000, kind: "city" },
  { id: "tokyo", lat: 35.68, lng: 139.69, at: 3000, kind: "capital" },
  { id: "fiji", lat: -17.8, lng: 178.4, at: 4000, kind: "island" },
  { id: "samoa", lat: -13.8, lng: -172.1, at: 5000, kind: "island" },
  { id: "broken", lat: NaN, lng: 10 },
];

describe("지오 집계 순수 함수", () => {
  it("bbox 안의 점만 — 숫자가 아닌 좌표는 버린다", () => {
    const out = filterPointsInBbox(pts, { minLat: 34, maxLat: 38, minLng: 125, maxLng: 131 });
    expect(out.map((p) => p.id)).toEqual(["seoul", "busan"]);
  });

  it("경도가 감긴 bbox(날짜변경선)도 처리한다", () => {
    const out = filterPointsInBbox(pts, { minLat: -20, maxLat: 0, minLng: 170, maxLng: -170 });
    expect(out.map((p) => p.id)).toEqual(["fiji", "samoa"]);
    expect(longitudeDelta(178.4, -172.1)).toBeCloseTo(9.5, 5);
  });

  it("haversine 거리와 반경 필터", () => {
    const km = haversineKm(37.55, 126.99, 35.18, 129.07);
    expect(km).toBeGreaterThan(300);
    expect(km).toBeLessThan(350);
    const near = filterPointsWithinKm(pts, { lat: 37.55, lng: 126.99 }, 400);
    expect(near.map((p) => p.id)).toEqual(["seoul", "busan"]);
    expect(filterPointsWithinKm(pts, { lat: 0, lng: 0 }, 0)).toEqual([]);
  });

  it("격자 클러스터 — 칸별 중심·건수·id, 결과 순서 고정", () => {
    const cells = clusterPointsOnGrid(pts, 1);
    const seoulCell = cells.find((c) => c.ids.includes("seoul"))!;
    const busanCell = cells.find((c) => c.ids.includes("busan"))!;
    expect(seoulCell).not.toBe(busanCell);
    const total = cells.reduce((n, c) => n + c.count, 0);
    expect(total).toBe(5); // NaN 좌표 1개 제외
    // 같은 입력 → 같은 출력(정렬 고정)
    expect(clusterPointsOnGrid(pts, 1)).toEqual(cells);
    // 키 오름차순
    const keys = cells.map((c) => c.key);
    expect([...keys].sort()).toEqual(keys);
    // 한 칸에 두 점이면 평균 좌표
    const two = clusterPointsOnGrid(
      [
        { id: "a", lat: 10.1, lng: 20.1 },
        { id: "b", lat: 10.3, lng: 20.3 },
      ],
      1,
    );
    expect(two).toHaveLength(1);
    expect(two[0].count).toBe(2);
    expect(two[0].lat).toBeCloseTo(10.2, 6);
    expect(two[0].ids).toEqual(["a", "b"]);
    expect(clusterPointsOnGrid(pts, 0)).toEqual([]);
  });

  it("시간창 집계 — 창 안의 점을 kind별로, 많은 쪽부터", () => {
    const out = aggregateByKindInTimeWindow(pts, { now: 5000, windowMs: 3000 });
    // 창: 2000..5000 → busan(city), tokyo(capital), fiji(island), samoa(island)
    expect(out).toEqual([
      { kind: "island", count: 2 },
      { kind: "capital", count: 1 },
      { kind: "city", count: 1 },
    ]);
    expect(aggregateByKindInTimeWindow(pts, { now: 5000, windowMs: 0 })).toEqual([]);
  });
});
