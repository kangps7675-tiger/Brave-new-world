import { describe, expect, it } from "vitest";
import type { FeatureCollection, Geometry } from "geojson";
import {
  AXIS_HUB_ACTIVE_FILL_OPACITY,
  AXIS_HUB_FILL_OPACITY,
  AXIS_SATELLITE_FILL_OPACITY,
  paintAxisHubCountriesGeoJson,
  paintAxisSatelliteCountriesGeoJson,
} from "@/lib/axisHubCountryPolygons";
import { paintAlliedBlocCountriesGeoJson } from "@/lib/alliedBlocCountryPolygons";
import { paintGeoEconBlocCountriesGeoJson } from "@/lib/geoeconBlocCountryPolygons";
import { BLOC_FILL_MAX_OPACITY } from "@/lib/globeOverlayFade";

const SQUARE: Geometry = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ],
  ],
};

function source(props: Record<string, unknown>): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: [{ type: "Feature", properties: props, geometry: SQUARE }],
  };
}

function opacities(collection: FeatureCollection): number[] {
  return collection.features.map((feature) => Number(feature.properties?.fillOpacity));
}

describe("진영 면 불투명도 — 지구본에서는 진영이 읽히는 정도", () => {
  it("축 허브·위성국 면은 0.15~0.26 안에 든다", () => {
    expect(AXIS_HUB_FILL_OPACITY).toBeGreaterThanOrEqual(0.15);
    expect(AXIS_HUB_FILL_OPACITY).toBeLessThanOrEqual(BLOC_FILL_MAX_OPACITY);
    expect(AXIS_HUB_ACTIVE_FILL_OPACITY).toBeLessThanOrEqual(BLOC_FILL_MAX_OPACITY);
    expect(AXIS_SATELLITE_FILL_OPACITY).toBeGreaterThanOrEqual(0.15);
    expect(AXIS_SATELLITE_FILL_OPACITY).toBeLessThanOrEqual(BLOC_FILL_MAX_OPACITY);

    const hub = paintAxisHubCountriesGeoJson(source({ iso: "CHN", name: "China" }));
    expect(opacities(hub)).toEqual([AXIS_HUB_FILL_OPACITY]);
    const activeHub = paintAxisHubCountriesGeoJson(source({ iso: "CHN", name: "China" }), {
      activeIso: "CHN",
    });
    expect(opacities(activeHub)).toEqual([AXIS_HUB_ACTIVE_FILL_OPACITY]);
    const satellite = paintAxisSatelliteCountriesGeoJson(source({ iso: "BLR", name: "Belarus" }));
    expect(opacities(satellite)).toEqual([AXIS_SATELLITE_FILL_OPACITY]);
  });

  it("동맹 블록 면은 모두 0.15~0.26 안에 든다", () => {
    const blocs = [
      ["nato", "FRA"],
      ["aukus", "AUS"],
      ["quad", "IND"],
      ["crink", "RUS"],
      ["crink-aligned", "BLR"],
      ["us-bilateral-treaty", "KOR"],
      ["us-security-partner", "QAT"],
    ] as const;

    for (const [bloc, iso] of blocs) {
      const painted = paintAlliedBlocCountriesGeoJson(source({ bloc, iso, name: iso }), {
        includeCsto: true,
      });
      const [opacity] = opacities(painted);
      expect(opacity, bloc).toBeGreaterThanOrEqual(0.15);
      expect(opacity, bloc).toBeLessThanOrEqual(BLOC_FILL_MAX_OPACITY);
    }
  });

  it("약한 소속 등급은 같은 블록의 기본 면보다 더 옅다", () => {
    const normal = paintAlliedBlocCountriesGeoJson(
      source({ bloc: "us-bilateral-treaty", iso: "KOR", name: "South Korea" }),
    );
    const weaker = paintAlliedBlocCountriesGeoJson(
      source({ bloc: "us-bilateral-treaty", iso: "PHL", name: "Philippines" }),
    );
    expect(opacities(weaker)[0]).toBeLessThan(opacities(normal)[0]!);
    expect(opacities(weaker)[0]).toBeLessThanOrEqual(BLOC_FILL_MAX_OPACITY);
  });

  it("지경학 캠프 면도 0.15~0.26 안에 든다", () => {
    const camps = [
      ["pro-western", "DEU"],
      ["anti-western", "BLR"],
      ["non-aligned", "IDN"],
      ["mixed", "IND"],
    ] as const;

    for (const [camp, iso] of camps) {
      const painted = paintGeoEconBlocCountriesGeoJson(source({ camp, iso, name: iso }));
      const [opacity] = opacities(painted);
      expect(opacity, camp).toBeGreaterThanOrEqual(0.15);
      expect(opacity, camp).toBeLessThanOrEqual(BLOC_FILL_MAX_OPACITY);
    }
  });
});
