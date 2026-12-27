import { describe, expect, it } from "vitest";
import { US_CARRIERS_SEED } from "@/data/usCarriers";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import {
  MAJOR_OOB_FLAGSHIP_RULES,
  resolveFlagshipLinksForNode,
  resolveFlagshipLinksForSite,
  resolveOobFlyTarget,
} from "@/lib/majorOobFlagshipLinks";

const assets = { usCarriers: US_CARRIERS_SEED, foreignCarriers: FOREIGN_CARRIERS_SEED };

describe("전군 편제 함대 ↔ 추적 함정 자산 연결", () => {
  it("규칙에 쓰는 지휘부 노드 id는 전부 실제 편제에 있다", () => {
    expect(MAJOR_OOB_FLAGSHIP_RULES.length).toBeGreaterThanOrEqual(10);
    for (const rule of MAJOR_OOB_FLAGSHIP_RULES) {
      expect(rule.tokens.length, rule.nodeId).toBeGreaterThan(0);
      expect(rule.basisKo.length, rule.nodeId).toBeGreaterThan(0);
    }
  });

  it("미 제7함대는 요코스카에 있는 항모(USS George Washington)만 연결한다", () => {
    const links = resolveFlagshipLinksForNode("us-7fleet", assets);
    expect(links.map((l) => l.asset.id)).toEqual(["cvn-73"]);
    expect(links[0]!.asset.location).toContain("Yokosuka");
    expect(links[0]!.asset.asOf).toBe("2026-12-21");
  });

  it("미 제5함대는 CENTCOM 해역으로 적힌 항모만, 제3함대는 동태평양 항모만 연결한다", () => {
    expect(resolveFlagshipLinksForNode("us-5fleet", assets).map((l) => l.asset.id).sort()).toEqual([
      "cvn-71",
      "cvn-77",
    ]);
    expect(resolveFlagshipLinksForNode("us-3fleet", assets).map((l) => l.asset.id)).toEqual(["cvn-70"]);
    const norfolk = resolveFlagshipLinksForNode("us-fleetforces", assets).map((l) => l.asset.id);
    expect(norfolk).toEqual(expect.arrayContaining(["cvn-69", "cvn-75", "cvn-78"]));
    expect(norfolk.every((id) => US_CARRIERS_SEED.find((c) => c.id === id)?.location.includes("Norfolk"))).toBe(true);
  });

  it("중국 북해·남해함대는 각자 모항이 적힌 중국 항모만 연결하고 동해함대는 연결이 없다", () => {
    expect(resolveFlagshipLinksForNode("cn-north-fleet", assets).map((l) => l.asset.id)).toEqual(["cn-cv-16"]);
    expect(resolveFlagshipLinksForNode("cn-south-fleet", assets).map((l) => l.asset.id).sort()).toEqual([
      "cn-cv-17",
      "cn-cv-18",
    ]);
    expect(resolveFlagshipLinksForNode("cn-east-fleet", assets)).toEqual([]);
  });

  it("러시아 북방함대·영국 해군사령부·프랑스 해상전력·자위함대가 각자 모항 자산에만 붙는다", () => {
    expect(resolveFlagshipLinksForNode("ru-north-fleet", assets).map((l) => l.asset.id).sort()).toEqual([
      "ru-080",
      "ru-099",
    ]);
    expect(resolveFlagshipLinksForNode("ru-pacific-fleet", assets)).toEqual([]);
    expect(resolveFlagshipLinksForNode("uk-navy", assets).map((l) => l.asset.id).sort()).toEqual([
      "gb-r08",
      "gb-r09",
    ]);
    expect(resolveFlagshipLinksForNode("fr-fan", assets).map((l) => l.asset.id)).toEqual(["fr-r91"]);
    expect(resolveFlagshipLinksForNode("jp-sdf", assets).map((l) => l.asset.id).sort()).toEqual([
      "jp-ddh-183",
      "jp-ddh-184",
    ]);
  });

  it("모항이 아닌 자산과 규칙 없는 지휘부는 연결하지 않는다(지어내지 않는다)", () => {
    expect(resolveFlagshipLinksForNode("us-dod", assets)).toEqual([]);
    expect(resolveFlagshipLinksForNode("in-western-naval", assets)).toEqual([]);
    // 함선 위치 문구가 바뀌면 연결이 끊긴다
    const moved = US_CARRIERS_SEED.map((c) =>
      c.id === "cvn-73" ? { ...c, location: "South China Sea (underway)" } : c,
    );
    expect(resolveFlagshipLinksForNode("us-7fleet", { ...assets, usCarriers: moved })).toEqual([]);
    // 자산 목록이 비면 빈 배열
    expect(resolveFlagshipLinksForNode("us-7fleet", { usCarriers: [], foreignCarriers: [] })).toEqual([]);
  });

  it("사이트 묶음은 같은 자산을 두 번 싣지 않는다", () => {
    const links = resolveFlagshipLinksForSite(["us-pacfleet", "us-7fleet", "us-3fleet"], assets);
    const keys = links.map((l) => `${l.asset.origin}:${l.asset.id}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(["us:cvn-73", "us:cvn-70"]));
  });

  it("클릭 flyTo 목적지는 연결 자산(없으면 본부)이고 특정 자산을 고를 수 있다", () => {
    const hq = { lat: 35.2932, lng: 139.671, hqKo: "일본 요코스카 해군기지", hqEn: "Fleet Activities Yokosuka, Japan" };
    const toFlag = resolveOobFlyTarget({ nodeId: "us-7fleet", hq, assets });
    expect(toFlag.kind).toBe("flagship");
    expect(toFlag.assetId).toBe("cvn-73");
    expect(toFlag.lat).toBe(35.29);

    const toHq = resolveOobFlyTarget({ nodeId: "us-dod", hq, assets });
    expect(toHq.kind).toBe("hq");
    expect(toHq.lat).toBe(hq.lat);
    expect(toHq.lng).toBe(hq.lng);

    const second = resolveFlagshipLinksForNode("us-5fleet", assets)[1]!;
    const picked = resolveOobFlyTarget({ nodeId: "us-5fleet", hq, assets, assetId: second.asset.id });
    expect(picked.assetId).toBe(second.asset.id);
  });
});
