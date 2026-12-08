import { describe, expect, it } from "vitest";
import { isLandLngLat } from "@/lib/landMask1deg";
import { SEA_EDGES, SEA_NODES, distanceNm, seaNode } from "./seaRoutes";

/**
 * 간선이 1° 육지 격자에서 몇 칸을 스치는지 센다(끝점 제외, 10해리 간격).
 * 1° 칸은 해안선을 60해리 폭으로 넓게 잡으므로 몇 칸 스치는 것은 연안 접근이다.
 * 대륙을 가로지르면 수십~수백 칸이 잡힌다 — 그 선만 실패로 본다.
 */
function landHits(a: string, b: string): number {
  const na = seaNode(a)!;
  const nb = seaNode(b)!;
  const dLng = ((nb.lng - na.lng + 540) % 360) - 180;
  const samples = Math.max(8, Math.ceil(distanceNm([na.lat, na.lng], [nb.lat, nb.lng]) / 10));
  let hits = 0;
  for (let i = 1; i < samples; i += 1) {
    const t = i / samples;
    if (isLandLngLat(na.lng + dLng * t, na.lat + (nb.lat - na.lat) * t)) hits += 1;
  }
  return hits;
}

const MAX_COAST_HITS = 15;

describe("sea routes graph", () => {
  it("간선이 대륙을 가로지르지 않는다", () => {
    const bad = SEA_EDGES.map(([a, b]) => ({ id: `${a}-${b}`, hits: landHits(a, b) })).filter(
      (e) => e.hits > MAX_COAST_HITS,
    );
    expect(bad).toEqual([]);
  });

  it("노드 id가 겹치지 않고 좌표가 범위 안이다", () => {
    const ids = new Set(SEA_NODES.map((n) => n.id));
    expect(ids.size).toBe(SEA_NODES.length);
    for (const n of SEA_NODES) {
      expect(Math.abs(n.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(n.lng)).toBeLessThanOrEqual(360);
    }
  });
});
