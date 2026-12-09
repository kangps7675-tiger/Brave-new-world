import { describe, expect, it } from "vitest";
import { normalizeQuakes } from "./usgsQuakes";

const FEATURE_COLLECTION = {
  type: "FeatureCollection",
  metadata: { count: 1 },
  features: [
    {
      id: "us7000test",
      properties: {
        mag: 3.1,
        place: "12 km NE of Homs, Syria",
        time: Date.parse("2026-12-06T10:00:00Z"),
        url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test",
        type: "explosion",
        title: "M 3.1 - 12 km NE of Homs, Syria",
      },
      geometry: { type: "Point", coordinates: [36.74, 34.75, 8.2] },
    },
  ],
};

describe("USGS GeoJSON 정규화", () => {
  it("응답에서 필요한 값만 옮긴다", () => {
    const rows = normalizeQuakes(FEATURE_COLLECTION);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: "us7000test",
      mag: 3.1,
      depthKm: 8.2,
      lat: 34.75,
      lng: 36.74,
      place: "12 km NE of Homs, Syria",
      type: "explosion",
      url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test",
    });
  });

  it("좌표나 시각이 없으면 버린다", () => {
    expect(normalizeQuakes(null)).toEqual([]);
    expect(normalizeQuakes({ features: [] })).toEqual([]);
    expect(normalizeQuakes({ features: [{ id: "x", properties: {}, geometry: { coordinates: [] } }] })).toEqual([]);
  });

  it("규모·깊이가 없으면 0이 아니라 null로 둔다", () => {
    const rows = normalizeQuakes({
      features: [
        {
          id: "us-null",
          properties: { time: Date.parse("2026-12-06T10:00:00Z"), place: "Somewhere" },
          geometry: { type: "Point", coordinates: [10, 20] },
        },
      ],
    });
    expect(rows[0]?.mag).toBeNull();
    expect(rows[0]?.depthKm).toBeNull();
    expect(rows[0]?.url).toBeNull();
  });
});
