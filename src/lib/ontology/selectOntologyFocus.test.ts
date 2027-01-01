import { describe, expect, it } from "vitest";
import { buildEntityGraph } from "@/lib/ontology/buildEntityGraph";
import { selectOntologyFocus } from "@/lib/ontology/selectOntologyFocus";

const NOW = Date.UTC(2027, 0, 1, 12, 0, 0);

function graph() {
  return buildEntityGraph({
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
      {
        id: "b-old",
        title: "Old tanker report near Hormuz",
        lat: 26.62,
        lng: 56.3,
        at: NOW - 3 * 86_400_000,
        source: "liveua",
      },
      {
        id: "b-future",
        title: "Fresh tanker report near Hormuz",
        lat: 26.64,
        lng: 56.31,
        at: NOW - 10 * 60_000,
        source: "liveua",
      },
    ],
    tickers: new Map([["BZ=F", -0.4]]),
  });
}

describe("selectOntologyFocus — 포커스 부분 그래프 · 타임라인 필터", () => {
  it("포커스 노드와 직접 이웃·관계만 돌려준다", () => {
    const g = graph();
    const view = selectOntologyFocus(g, "breaking:b1", { at: NOW });
    expect(view).not.toBeNull();
    expect(view!.focus.id).toBe("breaking:b1");
    const ids = view!.nodes.map((n) => n.id);
    expect(ids).toContain("infra:choke-hormuz");
    expect(view!.edges.every((e) => e.from === "breaking:b1" || e.to === "breaking:b1")).toBe(true);
    // 티커는 인프라에 직접 닿아 있어도 breaking:b1의 직접 이웃은 아니다
    expect(ids).not.toContain("ticker:BZ=F");
  });

  it("시점(at)이 포커스 노드보다 이르면 null — 아직 등장하지 않은 사건", () => {
    const g = graph();
    const view = selectOntologyFocus(g, "breaking:b1", { at: NOW - 2 * 3_600_000 });
    expect(view).toBeNull();
  });

  it("시점을 옮기면 그 시점까지 등장한 이웃·관계만 남는다", () => {
    const g = graph();
    // b1은 1시간 전, b-future는 10분 전 — 30분 전 시점에는 b-future가 아직 없다
    const at = NOW - 30 * 60_000;
    const view = selectOntologyFocus(g, "breaking:b1", { at });
    expect(view).not.toBeNull();
    const ids = view!.nodes.map((n) => n.id);
    expect(ids).toContain("breaking:b-old");
    expect(ids).not.toContain("breaking:b-future");
    // 그 시점에는 b1·b-old가 모두 보여 둘 사이 관계선이 살아 있다
    expect(view!.edges.some((e) => e.kind === "proximity" && e.at != null && e.at <= at)).toBe(true);

    // 시점을 지금으로 옮기면 b-future와 그 관계선이 새로 생긴다
    const nowView = selectOntologyFocus(g, "breaking:b1", { at: NOW })!;
    expect(nowView.nodes.map((n) => n.id)).toContain("breaking:b-future");
    expect(nowView.edges.some((e) => e.to === "breaking:b-future" || e.from === "breaking:b-future")).toBe(true);
  });

  it("이웃이 너무 많으면 maxNodes에서 자르고 잘린 수를 알려 준다", () => {
    const g = graph();
    const view = selectOntologyFocus(g, "breaking:b1", { at: NOW, maxNodes: 2 });
    expect(view).not.toBeNull();
    expect(view!.nodes.length).toBeLessThanOrEqual(2);
    expect(view!.omittedNeighbors).toBeGreaterThan(0);
  });

  it("없는 포커스는 null", () => {
    expect(selectOntologyFocus(graph(), "breaking:nope", { at: NOW })).toBeNull();
    expect(selectOntologyFocus(graph(), null)).toBeNull();
  });
});
