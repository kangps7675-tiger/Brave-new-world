import { describe, expect, it } from "vitest";
import {
  MAJOR_OOB_AS_OF,
  MAJOR_OOB_COUNTRIES,
  MAJOR_OOB_COUNTRY_COUNTS,
  MAJOR_OOB_NODES,
  MAJOR_OOB_SITES,
  majorOobAncestry,
  majorOobChildrenOf,
  majorOobNodeById,
  majorOobNodesAtSite,
  majorOobSiblings,
  majorOobSubtree,
} from "@/data/majorMilitaryOob";

describe("주요국 10개국 전군 편제 자료", () => {
  it("핵심 10개국이 모두 있고 나라마다 편제가 8개 이상이다", () => {
    expect([...MAJOR_OOB_COUNTRIES].sort()).toEqual(
      ["cn", "fr", "in", "ir", "jp", "kp", "kr", "ru", "uk", "us"].sort(),
    );
    for (const country of MAJOR_OOB_COUNTRIES) {
      expect(MAJOR_OOB_COUNTRY_COUNTS[country], country).toBeGreaterThanOrEqual(8);
    }
    expect(MAJOR_OOB_NODES.length).toBeGreaterThanOrEqual(100);
  });

  it("id가 겹치지 않고, 상위 지휘부(parentId)가 같은 나라 안에 있다", () => {
    const ids = MAJOR_OOB_NODES.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const node of MAJOR_OOB_NODES) {
      if (node.parentId == null) continue;
      const parent = majorOobNodeById(node.parentId);
      expect(parent, `${node.id} → ${node.parentId}`).toBeTruthy();
      expect(parent?.country, node.id).toBe(node.country);
    }
  });

  it("나라마다 루트가 정확히 하나이고 사이클이 없다", () => {
    for (const country of MAJOR_OOB_COUNTRIES) {
      const roots = MAJOR_OOB_NODES.filter((n) => n.country === country && n.parentId == null);
      expect(roots, country).toHaveLength(1);
    }
    for (const node of MAJOR_OOB_NODES) {
      const chain = majorOobAncestry(node.id);
      expect(chain[0]?.parentId, node.id).toBeNull();
      expect(chain[chain.length - 1]?.id, node.id).toBe(node.id);
      expect(chain.length, node.id).toBeLessThanOrEqual(8);
    }
  });

  it("모든 값에 유효한 좌표·출처 URL·확인일이 있고 (0,0)은 없다", () => {
    for (const node of MAJOR_OOB_NODES) {
      expect(Number.isFinite(node.lat), node.id).toBe(true);
      expect(Number.isFinite(node.lng), node.id).toBe(true);
      expect(Math.abs(node.lat), node.id).toBeLessThanOrEqual(90);
      expect(Math.abs(node.lng), node.id).toBeLessThanOrEqual(180);
      // (0,0) — 바다 한가운데를 가리키는 빈 좌표는 허용하지 않는다
      expect(Math.abs(node.lat) + Math.abs(node.lng), node.id).toBeGreaterThan(1);
      expect(node.sourceUrl, node.id).toMatch(/^https:\/\//);
      expect(node.asOf, node.id).toBe(MAJOR_OOB_AS_OF);
      expect(node.nameKo.length, node.id).toBeGreaterThan(0);
      expect(node.nameEn.length, node.id).toBeGreaterThan(0);
      expect(node.hqKo.length, node.id).toBeGreaterThan(0);
      expect(node.roleKo.length, node.id).toBeGreaterThan(0);
      expect(node.roleEn.length, node.id).toBeGreaterThan(0);
      expect(node.coordSource.length, node.id).toBeGreaterThan(0);
      expect(["official", "public", "estimate"]).toContain(node.confidence);
      expect(["official", "reference"]).toContain(node.sourceTier);
      expect(["base", "city"]).toContain(node.coordPrecision);
      if (node.sourceTier === "official") expect(node.sourceUrl, node.id).toMatch(/^https:\/\//);
    }
  });

  it("북한은 공개 추정(estimate)으로만 적고 공식 확인처럼 적지 않는다", () => {
    const kp = MAJOR_OOB_NODES.filter((n) => n.country === "kp");
    expect(kp.length).toBeGreaterThanOrEqual(8);
    for (const node of kp) {
      expect(node.confidence, node.id).toBe("estimate");
    }
    // 다른 나라에 공개 추정이 섞여도 근거 없는 공식 표기는 없다
    for (const node of MAJOR_OOB_NODES) {
      if (node.confidence === "estimate") expect(["kp"]).toContain(node.country);
    }
  });

  it("같은 본부(siteId)는 좌표가 같고, 지도 마커는 사이트당 한 점이다", () => {
    const bySite = new Map<string, { lat: number; lng: number }>();
    for (const node of MAJOR_OOB_NODES) {
      const seen = bySite.get(node.siteId);
      if (seen) {
        expect(seen.lat, node.id).toBe(node.lat);
        expect(seen.lng, node.id).toBe(node.lng);
      } else {
        bySite.set(node.siteId, { lat: node.lat, lng: node.lng });
      }
    }
    expect(MAJOR_OOB_SITES.length).toBe(bySite.size);
    const siteNodeCount = MAJOR_OOB_SITES.reduce((acc, s) => acc + s.nodeIds.length, 0);
    expect(siteNodeCount).toBe(MAJOR_OOB_NODES.length);
    for (const site of MAJOR_OOB_SITES) {
      expect(majorOobNodesAtSite(site.siteId).length, site.siteId).toBe(site.nodeIds.length);
    }
  });

  it("하위 지휘부·형제·하위 트리 요약이 실제 계층을 따른다", () => {
    expect(majorOobChildrenOf("us-dod").map((n) => n.id)).toContain("us-indopacom");
    expect(majorOobChildrenOf("us-pacfleet").map((n) => n.id)).toEqual(
      expect.arrayContaining(["us-7fleet", "us-3fleet"]),
    );
    expect(majorOobSiblings("us-7fleet").map((n) => n.id)).toContain("us-3fleet");
    expect(majorOobSiblings("us-dod")).toEqual([]);
    const subtree = majorOobSubtree("us-navy");
    expect(subtree.direct.map((n) => n.id)).toEqual(
      expect.arrayContaining(["us-fleetforces", "us-pacfleet", "us-5fleet", "us-6fleet"]),
    );
    expect(subtree.total).toBeGreaterThan(subtree.direct.length);
    // 상위 계보: 7함대 → 태평양함대 → 해군부 → 국방부
    expect(majorOobAncestry("us-7fleet").map((n) => n.id)).toEqual([
      "us-dod",
      "us-navy",
      "us-pacfleet",
      "us-7fleet",
    ]);
  });

  it("함대·해군 사령부 노드가 실제로 있다 (플래그십 연결 대상)", () => {
    const navy = MAJOR_OOB_NODES.filter((n) => n.branch === "navy");
    expect(navy.length).toBeGreaterThanOrEqual(20);
    for (const id of ["us-7fleet", "us-5fleet", "us-pacfleet", "ru-north-fleet", "ru-pacific-fleet", "cn-north-fleet", "cn-south-fleet", "uk-navy", "fr-fan", "jp-sdf"]) {
      expect(majorOobNodeById(id), id).toBeTruthy();
    }
  });
});
