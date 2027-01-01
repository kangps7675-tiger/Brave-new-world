import type { LineString, Point } from "geojson";
import { describe, expect, it } from "vitest";
import { buildEntityGraph } from "@/lib/ontology/buildEntityGraph";
import { selectOntologyFocus } from "@/lib/ontology/selectOntologyFocus";
import {
  ONTOLOGY_EDGE_COLORS,
  ONTOLOGY_FOCUS_COLOR,
  ONTOLOGY_NODE_COLORS,
  buildOntologyMapFeatures,
} from "@/lib/ontology/ontologyGeoJson";

const NOW = Date.UTC(2027, 0, 1, 12, 0, 0);

function view() {
  const g = buildEntityGraph({
    now: NOW,
    infra: [
      {
        id: "choke-hormuz",
        kind: "chokepoint",
        name: "호르무즈 해협",
        lat: 26.58,
        lng: 56.25,
        tier: 1,
        meta: { nameEn: "Strait of Hormuz", relatedTickers: "Brent" },
      },
    ],
    breaking: [
      {
        id: "b1",
        title: "Tanker seized near Hormuz",
        lat: 26.6,
        lng: 56.3,
        at: NOW - 3_600_000,
        source: "liveua",
      },
    ],
    tickers: new Map([["BZ=F", 2.4]]),
  });
  return selectOntologyFocus(g, "breaking:b1", { at: NOW })!;
}

describe("buildOntologyMapFeatures — MapLibre GeoJSON", () => {
  it("지도에 좌표가 있는 노드·발광 연결선·포커스 링을 만든다", () => {
    const f = buildOntologyMapFeatures(view());
    const nodeFeatures = f.nodes.features;
    const edgeFeatures = f.edges.features;
    expect(nodeFeatures.length).toBe(2); // breaking + infra (티커는 좌표 없음)
    expect(edgeFeatures.length).toBeGreaterThan(0);
    expect(f.focus.features.length).toBe(1);

    const focus = f.focus.features[0] as { geometry: Point; properties: { c: string; r: number } };
    expect(focus.geometry.coordinates).toEqual([56.3, 26.6]);
    expect(focus.properties.c).toBe(ONTOLOGY_FOCUS_COLOR);

    const line = edgeFeatures[0] as { geometry: LineString; properties: { c: string; w: number; a: number } };
    expect(line.geometry.type).toBe("LineString");
    expect(line.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
    expect(line.properties.c).toBe(ONTOLOGY_EDGE_COLORS.proximity);
    expect(line.properties.w).toBeGreaterThan(0);
    expect(line.properties.a).toBeGreaterThan(0);

    const breaking = nodeFeatures.find((n) => n.properties.id === "breaking:b1")!;
    expect(breaking.properties.c).toBe(ONTOLOGY_NODE_COLORS.breaking);
    expect(breaking.properties.focus).toBe(1);
    expect(breaking.properties.r).toBeGreaterThan(nodeFeatures.find((n) => n.properties.id === "infra:choke-hormuz")!.properties.r);
  });

  it("근거 라벨은 상한(4) 이하이고 실제 거리 문구를 담는다", () => {
    const f = buildOntologyMapFeatures(view());
    expect(f.labels.length).toBeGreaterThan(0);
    expect(f.labels.length).toBeLessThanOrEqual(4);
    expect(f.labels[0]!.textKo).toContain("근접");
    expect(Number.isFinite(f.labels[0]!.lat)).toBe(true);
  });

  it("포커스가 없으면 빈 FeatureCollection", () => {
    const f = buildOntologyMapFeatures(null);
    expect(f.nodes.features).toEqual([]);
    expect(f.edges.features).toEqual([]);
    expect(f.focus.features).toEqual([]);
    expect(f.labels).toEqual([]);
  });
});
