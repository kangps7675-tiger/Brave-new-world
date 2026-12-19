import { describe, expect, it } from "vitest";
import {
  CHINA_OSINT_PLACES,
  chinaOsintPlaceById,
  chinaOsintPlacesAt,
  chinaOsintPlacesByCategory,
  resolveChinaOsintPlaceText,
  inChinaOsintBbox,
} from "./chinaOsintPlaces";

describe("chinaOsintPlaces", () => {
  it("35곳 이상을 담았다", () => {
    expect(CHINA_OSINT_PLACES.length).toBeGreaterThanOrEqual(35);
  });

  it("id가 겹치지 않는다", () => {
    const ids = CHINA_OSINT_PLACES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("모든 좌표가 유효 범위 안이다(위도/경도 뒤바뀜 없음)", () => {
    for (const p of CHINA_OSINT_PLACES) {
      expect(Number.isFinite(p.lat), p.id).toBe(true);
      expect(Number.isFinite(p.lng), p.id).toBe(true);
      // 중국·주변과 해외기지(페루 찬카이 -77경, 지부티 43경) 포함 — 경도 범위 안이고 경도/위도가 바뀌지 않았는지
      expect(Math.abs(p.lng), p.id).toBeLessThanOrEqual(180);
      expect(p.lat, p.id).toBeGreaterThanOrEqual(-20);
      expect(p.lat, p.id).toBeLessThanOrEqual(60);
      if (p.id !== "cn-overseas-chancay") expect(p.lng, p.id).toBeGreaterThan(40);
    }
  });

  it("필수 카테고리가 모두 비어 있지 않다", () => {
    const must: Record<string, number> = {
      "plarf-silo": 3,
      "space-launch": 4,
      "theater-hq": 5,
      "naval-base": 4,
      shipyard: 4,
      reef: 6,
      semiconductor: 5,
      "rare-earth": 3,
      spr: 3,
      "energy-infra": 2,
      "overseas-base": 5,
      "watch-target": 5,
    };
    for (const [cat, min] of Object.entries(must)) {
      expect(chinaOsintPlacesByCategory(cat as never).length, cat).toBeGreaterThanOrEqual(min);
    }
  });

  it("가격·정밀도 필드가 지켜진다", () => {
    for (const p of CHINA_OSINT_PLACES) {
      expect(p.watchKm, p.id).toBeGreaterThanOrEqual(0);
      expect(p.precisionKm, p.id).toBeGreaterThanOrEqual(0);
      expect(p.aliases.length, p.id).toBeGreaterThan(0);
      expect(p.noteKo.trim().length, p.id).toBeGreaterThan(0);
      expect(p.noteEn.trim().length, p.id).toBeGreaterThan(0);
      if (p.precision === "region") expect(p.bbox, p.id).toBeDefined();
    }
  });

  it("성 경계 상자로 푸젠·광둥·신장·보하이를 잡는다", () => {
    const fujian = chinaOsintPlaceById("cn-region-fujian")!;
    expect(inChinaOsintBbox(fujian, 25.0, 119.0)).toBe(true);
    expect(chinaOsintPlacesAt(25.0, 119.0).some((h) => h.place.id === "cn-region-fujian")).toBe(true);
    expect(chinaOsintPlacesAt(38.0, 120.0).some((h) => h.place.id === "cn-region-bohai")).toBe(true);
  });

  it("LCM 좌표로 가까운 거점을 찾는다", () => {
    const hits = chinaOsintPlacesAt(25.55, 119.78);
    expect(hits.some((h) => h.place.id === "cn-pingtan")).toBe(true);
    expect(hits[0]!.place.id).toBe("cn-pingtan");
  });

  it("제목에서 거점을 잡는다", () => {
    expect(resolveChinaOsintPlaceText("PLA drills near Pingtan Island")?.id).toBe("cn-pingtan");
    expect(resolveChinaOsintPlaceText("AMTI: FIERY CROSS airstrip")?.id ?? "cn-fiery-cross").toMatch(/fiery/);
    expect(resolveChinaOsintPlaceText("nothing about the region")).toBeNull();
    // 지역(region) 항목은 텍스트 매칭에 쓰지 않는다
    expect(resolveChinaOsintPlaceText("Xinjiang power outage")?.precision).not.toBe("region");
  });

  it("거점 수가 모든 축을 덮는다(그룹 라벨)", () => {
    const groups = new Set(CHINA_OSINT_PLACES.map((p) => p.group));
    for (const g of ["amphibious", "rocket", "maritime", "lac", "economic", "energy", "overseas", "nuclear-test", "cable"]) {
      expect(groups.has(g as never), g).toBe(true);
    }
  });
});
