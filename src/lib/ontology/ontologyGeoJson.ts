/**
 * 온톨로지 포커스 부분 그래프 → MapLibre GeoJSON(점·발광 연결선·포커스 링·근거 라벨).
 * 대권 호는 저장소의 기존 `greatCircleArc`와 날짜변경선 분할을 그대로 쓴다.
 */

import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import { greatCircleArc } from "@/lib/axisNetworkPaths";
import { splitAntimeridianCoordinates, type LngLat } from "@/lib/antimeridianLine";
import type {
  OntologyEdgeKind,
  OntologyNode,
  OntologyNodeKind,
} from "@/lib/ontology/buildEntityGraph";
import { ONTOLOGY_FOCUS_MAX_EDGES, type OntologyFocusView } from "@/lib/ontology/selectOntologyFocus";

export const ONTOLOGY_NODE_COLORS: Readonly<Record<OntologyNodeKind, string>> = {
  event: "#fb7185",
  breaking: "#f59e0b",
  convergence: "#f97316",
  infra: "#38bdf8",
  cable: "#2dd4bf",
  market: "#34d399",
  ticker: "#fbbf24",
};

export const ONTOLOGY_EDGE_COLORS: Readonly<Record<OntologyEdgeKind, string>> = {
  proximity: "#38bdf8",
  keyword: "#fbbf24",
  country: "#a78bfa",
  ticker: "#fde68a",
  market: "#34d399",
  cable: "#2dd4bf",
};

export const ONTOLOGY_FOCUS_COLOR = "#fbbf24";

const BASE_RADIUS: Readonly<Record<OntologyNodeKind, number>> = {
  event: 5.2,
  breaking: 5.8,
  convergence: 7.2,
  infra: 4.4,
  cable: 3.8,
  market: 4.8,
  ticker: 4,
};

export type OntologyNodeFeatureProps = {
  id: string;
  k: OntologyNodeKind;
  c: string;
  r: number;
  a: number;
  focus: 0 | 1;
};

export type OntologyEdgeFeatureProps = {
  id: string;
  k: OntologyEdgeKind;
  c: string;
  w: number;
  a: number;
};

export type OntologyFocusFeatureProps = {
  c: string;
  r: number;
  a: number;
};

export type OntologyMapLabel = {
  edgeId: string;
  lat: number;
  lng: number;
  textKo: string;
  textEn: string;
};

export type OntologyMapFeatures = {
  nodes: FeatureCollection<Point, OntologyNodeFeatureProps>;
  edges: FeatureCollection<LineString, OntologyEdgeFeatureProps>;
  focus: FeatureCollection<Point, OntologyFocusFeatureProps>;
  labels: OntologyMapLabel[];
};

export const ONTOLOGY_MAX_EDGE_LABELS = 4;

function emptyFeatures(): OntologyMapFeatures {
  return {
    nodes: { type: "FeatureCollection", features: [] },
    edges: { type: "FeatureCollection", features: [] },
    focus: { type: "FeatureCollection", features: [] },
    labels: [],
  };
}

function hasGeo(node: OntologyNode): node is OntologyNode & { lat: number; lng: number } {
  return (
    typeof node.lat === "number" &&
    typeof node.lng === "number" &&
    Number.isFinite(node.lat) &&
    Number.isFinite(node.lng)
  );
}

function radiusFor(node: OntologyNode, isFocus: boolean): number {
  if (isFocus) return 8.5;
  return Math.round((BASE_RADIUS[node.kind] + Math.min(2.6, node.weight / 40)) * 10) / 10;
}

/**
 * 포커스 부분 그래프로 지도에 바로 넣을 피처를 만든다.
 * 좌표 없는 노드(티커)는 카드의 근거 목록에만 나오고 지도 피처에서는 빠진다.
 */
export function buildOntologyMapFeatures(
  view: OntologyFocusView | null,
  options: { maxEdges?: number; maxLabels?: number } = {},
): OntologyMapFeatures {
  if (!view) return emptyFeatures();
  const maxEdges = Math.max(1, options.maxEdges ?? ONTOLOGY_FOCUS_MAX_EDGES);
  const maxLabels = Math.max(0, options.maxLabels ?? ONTOLOGY_MAX_EDGE_LABELS);
  const geoById = new Map<string, OntologyNode & { lat: number; lng: number }>();
  for (const node of view.nodes) {
    if (hasGeo(node)) geoById.set(node.id, node);
  }

  const nodeFeatures: Feature<Point, OntologyNodeFeatureProps>[] = [];
  for (const node of view.nodes) {
    if (!hasGeo(node)) continue;
    const isFocus = node.id === view.focus.id;
    nodeFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [node.lng, node.lat] },
      properties: {
        id: node.id,
        k: node.kind,
        c: ONTOLOGY_NODE_COLORS[node.kind],
        r: radiusFor(node, isFocus),
        a: isFocus ? 1 : 0.88,
        focus: isFocus ? 1 : 0,
      },
    });
  }

  const edgeFeatures: Feature<LineString, OntologyEdgeFeatureProps>[] = [];
  const labels: OntologyMapLabel[] = [];
  const rankedEdges = [...view.edges].sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1));

  for (const edge of rankedEdges) {
    if (edgeFeatures.length >= maxEdges && labels.length >= maxLabels) break;
    const a = geoById.get(edge.from);
    const b = geoById.get(edge.to);
    if (!a || !b) continue;

    if (edgeFeatures.length < maxEdges) {
      const arc = greatCircleArc(a.lat, a.lng, b.lat, b.lng, 24, 0.06);
      const coords: LngLat[] = arc.map((p) => [p.lng, p.lat]);
      const pieces = splitAntimeridianCoordinates(coords);
      const props: OntologyEdgeFeatureProps = {
        id: edge.id,
        k: edge.kind,
        c: ONTOLOGY_EDGE_COLORS[edge.kind],
        w: Math.round((1.3 + edge.strength * 2.1) * 10) / 10,
        a: Math.round((0.52 + edge.strength * 0.42) * 100) / 100,
      };
      for (const piece of pieces) {
        if (piece.length < 2) continue;
        edgeFeatures.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: piece },
          properties: props,
        });
      }
    }

    if (labels.length < maxLabels) {
      const midArc = greatCircleArc(a.lat, a.lng, b.lat, b.lng, 8, 0.06);
      const mid = midArc[Math.floor(midArc.length / 2)];
      if (mid && Number.isFinite(mid.lat) && Number.isFinite(mid.lng)) {
        labels.push({
          edgeId: edge.id,
          lat: mid.lat,
          lng: mid.lng,
          textKo: edge.evidenceShort,
          textEn: edge.evidenceShortEn,
        });
      }
    }
  }

  const focusFeature: Feature<Point, OntologyFocusFeatureProps>[] = hasGeo(view.focus)
    ? [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [view.focus.lng, view.focus.lat] },
          properties: {
            c: ONTOLOGY_FOCUS_COLOR,
            r: 17 + Math.min(8, view.focus.weight / 12),
            a: 0.95,
          },
        },
      ]
    : [];

  return {
    nodes: { type: "FeatureCollection", features: nodeFeatures },
    edges: { type: "FeatureCollection", features: edgeFeatures },
    focus: { type: "FeatureCollection", features: focusFeature },
    labels,
  };
}
