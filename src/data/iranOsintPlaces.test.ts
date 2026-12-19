import { describe, expect, it } from "vitest";
import { CRINK_PLACES, resolveCrinkPlace } from "./crinkPlaceGazetteer";
import {
  IRAN_CRINK_DEDUPE_IDS,
  IRAN_NUCLEAR_PLACE_IDS,
  IRAN_OSINT_GROUPS,
  IRAN_OSINT_PLACES,
  haversineKm,
  inIranOsintBbox,
  iranOsintPlaceById,
  iranOsintPlacesAt,
  resolveIranOsintPlaceText,
} from "./iranOsintPlaces";

describe("iranOsintPlaces", () => {
  it("20곳 이상의 실제 좌표 거점이 있고 id가 겹치지 않는다", () => {
    expect(IRAN_OSINT_PLACES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(IRAN_OSINT_PLACES.map((p) => p.id)).size).toBe(IRAN_OSINT_PLACES.length);
    for (const p of IRAN_OSINT_PLACES) {
      expect(Number.isFinite(p.lat), p.id).toBe(true);
      expect(Number.isFinite(p.lng), p.id).toBe(true);
      expect(p.lat).toBeGreaterThan(0);
      expect(p.lat).toBeLessThan(45);
      expect(p.lng).toBeGreaterThan(30);
      expect(p.lng).toBeLessThan(125);
      expect(p.aliases.length, p.id).toBeGreaterThan(0);
      expect(IRAN_OSINT_GROUPS).toContain(p.group);
    }
  });

  it("요구된 축의 핵심 거점이 모두 들어 있다", () => {
    const ids = new Set(IRAN_OSINT_PLACES.map((p) => p.id));
    for (const id of [
      "ir-natanz",
      "ir-fordow",
      "ir-isfahan",
      "ir-arak",
      "ir-bushehr",
      "ir-parchin",
      "ir-tehran-research-reactor",
      "ir-kharg",
      "ir-bandar-abbas",
      "ir-jask",
      "ir-lavan",
      "ir-kish",
      "ir-abadan",
      "ir-shiraz",
      "ir-kermanshah",
      "ir-khorramabad",
      "ir-shahroud",
      "ir-semnan",
      "ir-chabahar",
      "ir-mashhad",
      "ir-tabriz",
      "ir-al-bukamal",
      "ir-jurf-al-sakhr",
      "ir-babylon",
      "ir-hodeidah",
      "ir-sanaa",
      "ir-dahieh",
      "ir-bekaa",
      "ir-tehran-airdef",
      "ir-isfahan-airdef",
      "ir-bushehr-airdef",
      "ir-my-sts-east",
      "ir-cn-dongying",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("나탄즈·포르도·이스파한·부셰르 좌표가 실제 시설 위치와 맞는다", () => {
    expect(iranOsintPlaceById("ir-natanz")?.lat).toBeCloseTo(33.725, 2);
    expect(iranOsintPlaceById("ir-natanz")?.lng).toBeCloseTo(51.725, 2);
    expect(iranOsintPlaceById("ir-fordow")?.lat).toBeCloseTo(34.885, 2);
    expect(iranOsintPlaceById("ir-fordow")?.lng).toBeCloseTo(50.993, 2);
    expect(iranOsintPlaceById("ir-isfahan")?.lat).toBeCloseTo(32.574, 2);
    expect(iranOsintPlaceById("ir-isfahan")?.lng).toBeCloseTo(51.826, 2);
    expect(iranOsintPlaceById("ir-bushehr")?.lat).toBeCloseTo(28.83, 2);
    expect(iranOsintPlaceById("ir-bushehr")?.lng).toBeCloseTo(50.886, 2);
  });

  it("텍스트에서 거점을 찾는다", () => {
    expect(resolveIranOsintPlaceText("Strike near Natanz enrichment site")?.id).toBe("ir-natanz");
    expect(resolveIranOsintPlaceText("Tanker loading at Kharg Island terminal")?.id).toBe("ir-kharg");
    expect(resolveIranOsintPlaceText("IRGC base in Kermanshah hit")?.id).toBe("ir-kermanshah");
    expect(resolveIranOsintPlaceText("Houthi drone attack on Hodeidah port")?.id).toBe("ir-hodeidah");
    expect(resolveIranOsintPlaceText("Malaysia STS transfer off Terengganu")?.id).toBe("ir-my-sts-east");
    expect(resolveIranOsintPlaceText("No matching place here")).toBeNull();
  });

  it("좌표 반경 안의 거점을 가까운 순으로 돌려준다", () => {
    const hits = iranOsintPlacesAt(29.25, 50.32);
    expect(hits[0]?.place.id).toBe("ir-kharg");
    expect(hits[0]!.km).toBeLessThan(5);
    expect(iranOsintPlacesAt(NaN, NaN)).toEqual([]);
  });

  it("해역 경계 상자 안을 잡는다", () => {
    const sts = iranOsintPlaceById("ir-my-sts-east")!;
    expect(inIranOsintBbox(sts, 5.0, 103.6)).toBe(true);
    expect(inIranOsintBbox(sts, 30.0, 51.0)).toBe(false);
    const redsea = iranOsintPlaceById("ir-redsea")!;
    expect(inIranOsintBbox(redsea, 20.0, 38.5)).toBe(true);
  });

  it("핵시설 목록과 거리 계산이 동작한다", () => {
    for (const id of IRAN_NUCLEAR_PLACE_IDS) expect(iranOsintPlaceById(id), id).toBeTruthy();
    expect(haversineKm(33.725, 51.725, 34.885, 50.993)).toBeGreaterThan(100);
  });

  it("CRINK 장소 사전에 중복 없이 합쳐진다", () => {
    const ids = CRINK_PLACES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    // 기존 4곳은 원래 id만 남고 ir-* 중복은 들어가지 않는다
    for (const dup of IRAN_CRINK_DEDUPE_IDS) expect(ids).not.toContain(dup);
    expect(ids).toContain("natanz");
    expect(ids).toContain("ir-kharg");
    expect(ids).toContain("ir-parchin");
    expect(ids).toContain("ir-tehran-airdef");
    expect(resolveCrinkPlace("Strike on Kharg Island oil terminal", "IRN")?.placeId).toBe("ir-kharg");
    expect(resolveCrinkPlace("Attack near Parchin military complex", "IRN")?.placeId).toBe("ir-parchin");
    expect(resolveCrinkPlace("Missile base in Kermanshah", "IRN")?.placeId).toBe("ir-kermanshah");
  });
});
