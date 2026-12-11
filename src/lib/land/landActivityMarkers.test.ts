import { describe, expect, it } from "vitest";
import {
  LAND_MARKER_LIMIT,
  buildLandActivityMarkers,
  landItemHasPoint,
  landMarkersFromItems,
} from "@/lib/land/landActivityMarkers";
import {
  LAND_GROUP_COLORS,
  LAND_GROUP_ORDER,
  type LandActivityItem,
  type LandPrecision,
} from "@/lib/land/landMilitaryActivity";

function item(over: Partial<LandActivityItem> & { id: string }): LandActivityItem {
  return {
    id: over.id,
    title: over.title ?? "Ground report",
    titleKo: over.titleKo ?? null,
    summary: null,
    url: null,
    publisher: null,
    publishedAt: over.publishedAt ?? "2026-12-10T09:00:00.000Z",
    lat: over.lat ?? null,
    lng: over.lng ?? null,
    placeLabel: null,
    precision: over.precision ?? "coordinate",
    continent: over.continent ?? "europe",
    countryIso3: over.countryIso3 ?? "UKR",
    countryName: over.countryName ?? { ko: "우크라이나", en: "Ukraine" },
    group: over.group ?? "ukraine",
    kind: over.kind ?? "strike",
    source: over.source ?? "gdelt",
    evidence: null,
    ...over,
  };
}

const COORD: LandPrecision = "coordinate";
const CITY: LandPrecision = "city";

describe("landActivityMarkers — 좌표가 확인된 것만 지구본에 올린다", () => {
  it("국가만·대륙만·위치 미상 항목은 좌표가 없으니 마커를 만들지 않는다", () => {
    const items: LandActivityItem[] = [
      item({ id: "country", precision: "country", countryIso3: "RUS", group: "russia" }),
      item({ id: "continent", precision: "continent", countryIso3: null, group: "unknown", continent: "asia" }),
      item({ id: "unknown", precision: "unknown", countryIso3: null, group: "unknown", continent: null }),
    ];
    expect(items.every((row) => !landItemHasPoint(row))).toBe(true);
    const build = buildLandActivityMarkers(items, "ko");
    expect(build.markers).toHaveLength(0);
    expect(build.summary).toEqual({ located: 0, shown: 0, omitted: 0 });
  });

  it("좌표가 있어도 숫자가 아니면(NaN) 찍지 않는다", () => {
    const bad = item({ id: "nan", lat: Number.NaN, lng: 30 });
    expect(landItemHasPoint(bad)).toBe(false);
    expect(landMarkersFromItems([bad], "ko")).toEqual([]);
  });

  it("자료 좌표는 실선(approx=false), 기사 지명 도시는 점선(approx=true)으로 구분한다", () => {
    const markers = landMarkersFromItems(
      [
        item({ id: "coord", lat: 48.0, lng: 37.8, precision: COORD }),
        item({ id: "city", lat: 50.45, lng: 30.52, precision: CITY }),
      ],
      "ko",
    );
    const byId = new Map(markers.map((marker) => [marker.id, marker]));
    expect(byId.get("coord")?.approx).toBe(false);
    expect(byId.get("city")?.approx).toBe(true);
    expect(byId.get("coord")?.markerId).toBe("land-coord");
    expect(byId.get("coord")?.lat).toBe(48.0);
    expect(byId.get("coord")?.lng).toBe(37.8);
  });

  it("이름표는 국가 묶음·활동 종류를 한국어와 영어로 적는다", () => {
    const row = item({ id: "label", group: "russia", kind: "exercise", lat: 55.7, lng: 37.6 });
    expect(landMarkersFromItems([row], "ko")[0]?.label).toBe("러시아 · 훈련");
    expect(landMarkersFromItems([row], "en")[0]?.label).toBe("Russia · Exercise");
    expect(landMarkersFromItems([row], "ko")[0]?.color).toBe(LAND_GROUP_COLORS.russia);
  });

  it("상한에 걸려도 정확한 좌표가 기사 지명보다 먼저 남는다", () => {
    const items: LandActivityItem[] = [
      item({ id: "city-new", lat: 50, lng: 30, precision: CITY, publishedAt: "2026-12-11T00:00:00.000Z" }),
      item({ id: "city-old", lat: 51, lng: 31, precision: CITY, publishedAt: "2026-12-10T00:00:00.000Z" }),
      item({ id: "coord-old", lat: 47, lng: 35, precision: COORD, publishedAt: "2026-12-01T00:00:00.000Z" }),
    ];
    const build = buildLandActivityMarkers(items, "ko", 2);
    expect(build.markers.map((marker) => marker.id)).toEqual(["coord-old", "city-new"]);
    expect(build.summary).toEqual({ located: 3, shown: 2, omitted: 1 });
  });

  it("기본 상한은 목록보다 크지 않고, 자른 수를 그대로 보고한다", () => {
    const many: LandActivityItem[] = Array.from({ length: LAND_MARKER_LIMIT + 7 }, (_, index) =>
      item({
        id: `row-${index}`,
        lat: 40 + index * 0.01,
        lng: 20 + index * 0.01,
        publishedAt: `2026-12-10T${String(index % 24).padStart(2, "0")}:00:00.000Z`,
      }),
    );
    const build = buildLandActivityMarkers(many, "ko");
    expect(build.markers).toHaveLength(LAND_MARKER_LIMIT);
    expect(build.summary.located).toBe(LAND_MARKER_LIMIT + 7);
    expect(build.summary.omitted).toBe(7);
    expect(new Set(build.markers.map((marker) => marker.markerId)).size).toBe(LAND_MARKER_LIMIT);
  });

  it("국가 묶음마다 마커 색이 있다", () => {
    for (const group of LAND_GROUP_ORDER) {
      expect(LAND_GROUP_COLORS[group]).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
