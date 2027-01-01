/**
 * 온톨로지 포커스 — 한 노드를 고르면 그 노드에 직접 닿은 관계와 이웃만 추려
 * 지도에 그릴 부분 그래프로 돌려준다. 타임라인 시점(`at`)을 주면 그 시점까지
 * 등장한 노드·관계만 남긴다(역추적 스크러버).
 */

import type { OntologyEdge, OntologyGraph, OntologyNode } from "@/lib/ontology/buildEntityGraph";

export type OntologyFocusView = {
  focus: OntologyNode;
  nodes: OntologyNode[];
  edges: OntologyEdge[];
  /** 직접 연결이 있었지만 상한(노드 수)에 밀려 잘린 이웃 수 */
  omittedNeighbors: number;
};

export type SelectOntologyFocusOptions = {
  /** 이 시각(epoch ms)까지 등장한 노드만 — null/undefined면 전체 */
  at?: number | null;
  maxNodes?: number;
  maxEdges?: number;
};

export const ONTOLOGY_FOCUS_MAX_NODES = 24;
export const ONTOLOGY_FOCUS_MAX_EDGES = 30;

export function isNodeVisibleAt(node: Pick<OntologyNode, "at">, at: number | null | undefined): boolean {
  if (at == null || !Number.isFinite(at)) return true;
  return node.at == null || node.at <= at;
}

export function selectOntologyFocus(
  graph: OntologyGraph,
  focusId: string | null | undefined,
  options: SelectOntologyFocusOptions = {},
): OntologyFocusView | null {
  if (!graph || !focusId) return null;
  const at = options.at == null || !Number.isFinite(options.at) ? null : options.at;
  const maxNodes = Math.max(2, options.maxNodes ?? ONTOLOGY_FOCUS_MAX_NODES);
  const maxEdges = Math.max(1, options.maxEdges ?? ONTOLOGY_FOCUS_MAX_EDGES);

  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const focus = nodeById.get(focusId);
  if (!focus) return null;
  if (!isNodeVisibleAt(focus, at)) return null;

  const visibleEdges = graph.edges.filter((edge) => {
    if (at != null && edge.at != null && edge.at > at) return false;
    const a = nodeById.get(edge.from);
    const b = nodeById.get(edge.to);
    if (!a || !b) return false;
    if (!isNodeVisibleAt(a, at) || !isNodeVisibleAt(b, at)) return false;
    if (edge.from !== focusId && edge.to !== focusId) return false;
    return true;
  });

  visibleEdges.sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1));

  const included = new Set<string>([focusId]);
  const pickedEdges: OntologyEdge[] = [];
  let omittedNeighbors = 0;

  for (const edge of visibleEdges) {
    const otherId = edge.from === focusId ? edge.to : edge.from;
    const other = nodeById.get(otherId);
    if (!other) continue;
    if (!included.has(otherId)) {
      if (included.size >= maxNodes) {
        omittedNeighbors += 1;
        continue;
      }
      included.add(otherId);
    }
    if (pickedEdges.length >= maxEdges) {
      omittedNeighbors += 1;
      continue;
    }
    pickedEdges.push(edge);
  }

  const nodes = graph.nodes.filter((n) => included.has(n.id));
  return { focus, nodes, edges: pickedEdges, omittedNeighbors };
}
