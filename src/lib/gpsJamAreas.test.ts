import { describe, expect, it } from "vitest";
import { cellToLatLng, gridDisk, latLngToCell } from "h3-js";
import { buildGpsJamAreas } from "./gpsJamAreas";
import { gpsJamColor, type GpsJamCell } from "./gpsJam";

const HUB = latLngToCell(48.0, 37.0, 4);
const FAR = latLngToCell(35.0, 139.0, 4);

function cell(hex: string, ratio: number, level: GpsJamCell["level"], total = 20): GpsJamCell {
  return { hex, ratio, level, total };
}

/** MultiPolygon 좌표의 모든 링 길이 합 */
function countRingVertices(geometry: { type: string; coordinates: unknown }): number {
  const polys = (geometry as { coordinates: number[][][][] }).coordinates;
  let n = 0;
  for (const rings of polys) for (const ring of rings) n += ring.length;
  return n;
}

describe("GPS 재밍 구역 합치기 — 확대해도 쪼개지지 않는다 (2026-12-27)", () => {
  it("맞닿은 같은 등급 셀은 하나의 MultiPolygon 구역으로 합쳐진다(내부 경계 제거)", () => {
    const disk = gridDisk(HUB, 1); // 중심 + 6개 이웃 = 7셀
    expect(disk.length).toBe(7);
    const cells = disk.map((hex, i) => cell(hex, 0.05 + i * 0.05, "high", 10 + i));

    const areas = buildGpsJamAreas(cells);
    expect(areas).toHaveLength(1);
    const area = areas[0]!;
    expect(area.level).toBe("high");
    expect(area.cellCount).toBe(7);
    expect(area.geometry.type).toBe("MultiPolygon");
    // 셀 7개를 따로 그리면 7×7=49점 — 합치면 바깥 고리 하나만 남는다
    expect(countRingVertices(area.geometry)).toBeLessThan(7 * 7);
    expect(countRingVertices(area.geometry)).toBeGreaterThanOrEqual(12);
    // 구역 대표값은 가장 심한 셀(비율 최대)
    const worst = cells.reduce((a, b) => (b.ratio > a.ratio ? b : a));
    expect(area.hex).toBe(worst.hex);
    expect(area.ratio).toBe(worst.ratio);
    expect(area.total).toBe(worst.total);
    expect(area.name).toBe(`GPS ${Math.round(worst.ratio * 100)}%`);
    const [lat, lng] = cellToLatLng(worst.hex);
    expect(area.center.lat).toBeCloseTo(lat, 6);
    expect(area.center.lng).toBeCloseTo(lng, 6);
  });

  it("떨어진 셀은 서로 다른 구역으로 남는다", () => {
    const areas = buildGpsJamAreas([cell(HUB, 0.3, "high"), cell(FAR, 0.2, "medium")]);
    expect(areas).toHaveLength(2);
    expect(areas.map((a) => a.level).sort()).toEqual(["high", "medium"]);
  });

  it("등급이 다르면 다른 색 구역 — high(빨강) 먼저, medium(주황) · SIGNALS 주황/빨강 계열만", () => {
    const neighbors = gridDisk(HUB, 1).filter((h) => h !== HUB);
    const areas = buildGpsJamAreas([
      cell(neighbors[0]!, 0.04, "medium"),
      cell(HUB, 0.22, "high"),
    ]);
    expect(areas).toHaveLength(2);
    expect(areas[0]!.level).toBe("high");
    expect(areas[1]!.level).toBe("medium");
    expect(areas[0]!.fill).toBe(gpsJamColor("high"));
    expect(areas[1]!.fill).toBe(gpsJamColor("medium"));
    for (const hex of [areas[0]!.fill, areas[1]!.fill]) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      // 무지개(초록·파랑·보라) 금지 — 빨강 채널이 가장 높은 주황/빨강 단색 계열
      expect(r).toBeGreaterThanOrEqual(240);
      expect(b).toBeLessThan(80);
      expect(r).toBeGreaterThan(g);
    }
  });

  it("저등급(low) 셀은 그리지 않고, 빈 입력은 빈 배열", () => {
    expect(buildGpsJamAreas([])).toEqual([]);
    expect(
      buildGpsJamAreas([cell(HUB, 0.01, "low")]),
    ).toEqual([]);
  });

  it("화면(뷰포트)과 무관하게 같은 셀 목록이면 언제나 같은 결과 — 확대·이동 때 다시 계산해도 똑같다", () => {
    const cells = [
      ...gridDisk(HUB, 1).map((hex, i) => cell(hex, 0.1 + i * 0.02, "high", 12 + i)),
      cell(FAR, 0.05, "medium"),
    ];
    const a = buildGpsJamAreas(cells);
    const b = buildGpsJamAreas([...cells].reverse());
    expect(b).toEqual(a);
    // 정렬: 등급(high 먼저) → 비율 내림차순
    expect(a[0]!.level).toBe("high");
    expect(a[a.length - 1]!.level).toBe("medium");
    for (let i = 1; i < a.length; i += 1) {
      if (a[i]!.level === a[i - 1]!.level) {
        expect(a[i]!.ratio).toBeLessThanOrEqual(a[i - 1]!.ratio);
      }
    }
  });

  it("날짜변경선을 넘는 셀도 경도 -180~180 안의 조각으로 나뉜다(지도 가로지르는 띠 금지)", () => {
    const edge = latLngToCell(0, 179.99, 4);
    const cells = gridDisk(edge, 1).map((hex) => cell(hex, 0.2, "high"));
    const areas = buildGpsJamAreas(cells);
    expect(areas.length).toBeGreaterThan(0);
    for (const area of areas) {
      const polys = (area.geometry as { coordinates: number[][][][] }).coordinates;
      for (const rings of polys) {
        for (const ring of rings) {
          let prevLng: number | null = null;
          for (const [lng, lat] of ring) {
            expect(lng).toBeGreaterThanOrEqual(-180);
            expect(lng).toBeLessThanOrEqual(180);
            expect(lat).toBeGreaterThanOrEqual(-90);
            expect(lat).toBeLessThanOrEqual(90);
            if (prevLng !== null) {
              expect(Math.abs(lng - prevLng)).toBeLessThanOrEqual(180);
            }
            prevLng = lng;
          }
        }
      }
    }
    // 셀 수는 그대로 보존된다(날짜변경선에서 잘렸어도 셈은 같다)
    expect(areas.reduce((n, a) => n + a.cellCount, 0)).toBe(cells.length);
  });
});
