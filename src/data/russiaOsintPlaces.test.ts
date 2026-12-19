import { describe, expect, it } from "vitest";
import { ENERGY_FACILITIES } from "@/data/energyFacilities";
import {
  RUSSIA_OSINT_GROUP_LABEL,
  RUSSIA_OSINT_PLACES,
  nearestRussiaOsintPlace,
  resolveRussiaOsintPlace,
  resolveRussiaOsintPlaces,
  russiaOsintHaversineKm,
  russiaOsintPlaceById,
  russiaOsintPlacesNear,
  type RussiaOsintGroup,
} from "./russiaOsintPlaces";

describe("russiaOsintPlaces", () => {
  it("id가 겹치지 않고 좌표가 유효 범위 안이다", () => {
    const ids = RUSSIA_OSINT_PLACES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of RUSSIA_OSINT_PLACES) {
      expect(Number.isFinite(p.lat), p.id).toBe(true);
      expect(Number.isFinite(p.lng), p.id).toBe(true);
      expect(p.lat, p.id).toBeGreaterThanOrEqual(-90);
      expect(p.lat, p.id).toBeLessThanOrEqual(90);
      expect(p.lng, p.id).toBeGreaterThanOrEqual(-180);
      expect(p.lng, p.id).toBeLessThanOrEqual(180);
      expect(p.watchKm, p.id).toBeGreaterThan(0);
      expect(p.precisionKm, p.id).toBeGreaterThan(0);
      expect(p.sourceUrl, p.id).toMatch(/^https?:\/\//);
      expect(p.aliases.length, p.id).toBeGreaterThan(0);
    }
  });

  it("러시아 본토 거점이 25곳 넘고 모든 묶음이 채워져 있다", () => {
    const overseas = new Set<RussiaOsintGroup>(["africa-syria"]);
    const home = RUSSIA_OSINT_PLACES.filter((p) => !overseas.has(p.group));
    expect(home.length).toBeGreaterThanOrEqual(25);
    const groups = new Set(RUSSIA_OSINT_PLACES.map((p) => p.group));
    for (const group of Object.keys(RUSSIA_OSINT_GROUP_LABEL) as RussiaOsintGroup[]) {
      expect(groups.has(group), group).toBe(true);
    }
  });

  it("브리프가 요구한 핵심 거점이 빠짐없이 있다", () => {
    const ids = new Set(RUSSIA_OSINT_PLACES.map((p) => p.id));
    for (const id of [
      "ru-severomorsk",
      "ru-gadzhiyevo",
      "ru-murmansk",
      "ru-olenya",
      "ru-plesetsk",
      "ru-kapustin-yar",
      "ru-vostochny",
      "ru-dombarovsky",
      "ru-engels-2",
      "ru-alabuga",
      "ru-uralvagonzavod",
      "ru-tula",
      "ru-izhevsk",
      "ru-sarov",
      "ru-severodvinsk",
      "ru-vladivostok",
      "ru-petropavlovsk",
      "ru-vilyuchinsk",
      "ru-yuzhno-sakhalinsk",
      "ru-iturup-burevestnik",
      "ru-ust-luga",
      "ru-primorsk",
      "ru-sabetta",
      "ru-ura-guba-lng",
      "ru-novorossiysk",
      "ru-astrakhan",
      "ru-kaliningrad",
      "ru-novaya-zemlya",
      "ru-nagurskoye",
      "ru-kotelny-temp",
      "ru-tiksi",
      "ru-atomflot",
      "ru-tartus",
      "ru-khmeimim",
      "ru-mali-bamako",
      "ru-niger-niamey",
      "ru-burkina-ouagadougou",
      "ru-car-bangui",
      "ru-libya-benghazi",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("표기 별칭이 서로 겹치지 않는다", () => {
    const owner = new Map<string, string>();
    for (const p of RUSSIA_OSINT_PLACES) {
      for (const alias of p.aliases) {
        const key = alias.trim().toLowerCase();
        const prev = owner.get(key);
        if (prev && prev !== p.id) throw new Error(`alias "${alias}" overlaps ${prev} and ${p.id}`);
        owner.set(key, p.id);
      }
    }
  });

  it("기존 energyFacilities.ts 시설과 같은 곳은 energyFacilityId로 가리키고 좌표가 가깝다", () => {
    const facilityById = new Map(ENERGY_FACILITIES.map((f) => [f.id, f]));
    for (const p of RUSSIA_OSINT_PLACES) {
      if (!p.energyFacilityId) continue;
      const facility = facilityById.get(p.energyFacilityId);
      expect(facility, `${p.id} → ${p.energyFacilityId}`).toBeTruthy();
      const km = russiaOsintHaversineKm(p.lat, p.lng, facility!.lat, facility!.lng);
      expect(km, `${p.id} vs ${p.energyFacilityId}`).toBeLessThan(10);
    }
    // 기존 시설과 겹치는 이름으로 새 항목을 또 만들지 않는다
    const ust = RUSSIA_OSINT_PLACES.find((p) => p.id === "ru-ust-luga");
    expect(ust?.energyFacilityId).toBe("ru-ust-luga");
  });

  it("별칭으로 거점을 찾는다", () => {
    expect(resolveRussiaOsintPlace("Alabuga drone factory hit by drones")?.id).toBe("ru-alabuga");
    expect(resolveRussiaOsintPlace("Novaya Zemlya shallow quake")?.id).toBe("ru-novaya-zemlya");
    expect(resolveRussiaOsintPlace("Ust-Luga oil terminal")?.id).toBe("ru-ust-luga");
    expect(resolveRussiaOsintPlace("Tartus naval base")?.id).toBe("ru-tartus");
    expect(resolveRussiaOsintPlace("Nagurskoye air base")?.id).toBe("ru-nagurskoye");
    expect(resolveRussiaOsintPlace("Kotelny Island")?.id).toBe("ru-kotelny-temp");
    expect(resolveRussiaOsintPlace("nothing to see here")).toBeNull();
  });

  it("텍스트에서 여러 거점을 중복 없이 고른다", () => {
    const hits = resolveRussiaOsintPlaces("Drone attacks on Alabuga and Uralvagonzavod plants", 3);
    const ids = hits.map((p) => p.id);
    expect(ids).toContain("ru-alabuga");
    expect(ids).toContain("ru-uralvagonzavod");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("좌표 주변 거점을 가까운 순으로 찾는다", () => {
    const hit = nearestRussiaOsintPlace(57.92, 60.1, 200);
    expect(hit?.place.id).toBe("ru-uralvagonzavod");
    expect(hit!.km).toBeLessThan(10);
    const near = russiaOsintPlacesNear(69.07, 33.42, 40);
    expect(near.length).toBeGreaterThan(0);
    expect(near[0].place.id).toBe("ru-severomorsk");
    for (let i = 1; i < near.length; i += 1) {
      expect(near[i].km).toBeGreaterThanOrEqual(near[i - 1].km);
    }
    expect(russiaOsintPlaceById("ru-plesetsk")?.nameEn).toContain("Plesetsk");
    expect(nearestRussiaOsintPlace(NaN, NaN)).toBeNull();
  });

  it("모든 거점의 좌표가 서로 1km 넘게 떨어져 있다", () => {
    for (let i = 0; i < RUSSIA_OSINT_PLACES.length; i += 1) {
      for (let j = i + 1; j < RUSSIA_OSINT_PLACES.length; j += 1) {
        const a = RUSSIA_OSINT_PLACES[i];
        const b = RUSSIA_OSINT_PLACES[j];
        const km = russiaOsintHaversineKm(a.lat, a.lng, b.lat, b.lng);
        expect(km, `${a.id} vs ${b.id}`).toBeGreaterThan(1);
      }
    }
  });
});
