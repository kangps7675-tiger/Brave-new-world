import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_STRATEGIC_POSTURE_SEEDS,
  balticInfraSeeds,
  chinaOsintFacilitySeeds,
  russiaOsintFacilitySeeds,
} from "@/data/strategicFormations";
import {
  RUSSIA_OSINT_PLACES,
  russiaOsintHaversineKm,
} from "@/data/russiaOsintPlaces";
import { STRATEGIC_NUCLEAR_SITES } from "@/data/strategicNuclearSites";
import { BALTIC_INFRA_SEGMENTS } from "@/data/russiaBalticInfra";

const russiaSeeds = russiaOsintFacilitySeeds();
const seedById = (id: string) => ALL_STRATEGIC_POSTURE_SEEDS.find((s) => s.id === id);

describe("러시아 전략 거점 — 지구본 「전략 거점」 레이어(중국과 같은 CRINK 시설 스타)", () => {
  it("중국처럼 러시아 군사·전략 거점을 facility-crink 스타 시드로 올린다", () => {
    expect(russiaSeeds.length).toBeGreaterThanOrEqual(30);
    for (const seed of russiaSeeds) {
      expect(seed.id.startsWith("fac-ru-")).toBe(true);
      expect(seed.variant).toBe("facility-crink");
      expect(Number.isFinite(seed.lat)).toBe(true);
      expect(Number.isFinite(seed.lng)).toBe(true);
      expect(seed.nameKo.length).toBeGreaterThan(0);
      expect(seed.nameEn.length).toBeGreaterThan(0);
      expect(seed.descKo.length).toBeGreaterThan(0);
      // 호버 카드의 카테고리·출처 줄
      expect(seed.kindKo).toBeTruthy();
      expect(seed.kindEn).toBeTruthy();
      expect(seed.sourceUrl).toMatch(/^https:\/\//);
    }
    for (const id of [
      "fac-ru-plesetsk", // ICBM·우주 시험장
      "fac-ru-dombarovsky", // ICBM 기지
      "fac-ru-engels-2", // 전략폭격기
      "fac-ru-olenya", // 전략폭격기(콜라)
      "fac-ru-gadzhiyevo", // SSBN 기지
      "fac-ru-vilyuchinsk", // 태평양함대 SSBN
      "fac-ru-vostochny", // 우주발사장
      "fac-ru-severodvinsk", // 핵잠 조선소
      "fac-ru-tula", // 방공·포탄
      "fac-ru-kaliningrad", // 발트함대
      "fac-ru-nagurskoye", // 북극 전진기지
      "fac-ru-khmeimim", // 시리아 공군기지
      "fac-ru-tartus", // 타르투스 해군 보급기지
    ]) {
      expect(seedById(id), id).toBeDefined();
    }
  });

  it("산업 거점(원유·LNG 수출항·가스프롬 본사 같은 energy-trade)은 군사 거점 레이어에 넣지 않는다", () => {
    const energyIds = RUSSIA_OSINT_PLACES.filter((p) => p.group === "energy-trade").map(
      (p) => `fac-${p.id}`,
    );
    expect(energyIds.length).toBeGreaterThan(0);
    for (const id of energyIds) expect(seedById(id), id).toBeUndefined();
    expect(seedById("fac-ru-ust-luga")).toBeUndefined();
    expect(seedById("fac-ru-sabetta")).toBeUndefined();
    expect(seedById("fac-ru-gazprom-lakhta")).toBeUndefined();
  });

  it("이미 별이 있는 세베로모르스크·블라디보스토크는 중복 스타를 만들지 않는다", () => {
    expect(seedById("fac-severomorsk")).toBeDefined();
    expect(seedById("fac-vladivostok")).toBeDefined();
    expect(seedById("fac-ru-severomorsk")).toBeUndefined();
    expect(seedById("fac-ru-vladivostok")).toBeUndefined();

    const within = (lat: number, lng: number, km: number) =>
      ALL_STRATEGIC_POSTURE_SEEDS.filter((s) => russiaOsintHaversineKm(lat, lng, s.lat, s.lng) < km);
    expect(within(69.0667, 33.4167, 5)).toHaveLength(1);
    expect(within(43.115, 131.8853, 5)).toHaveLength(1);
  });

  it("중복 핀이 겹치지 않는다 — 모든 전략 거점 시드가 서로 2.5km 이상 떨어져 있다", () => {
    let min = { km: Infinity, a: "", b: "" };
    for (let i = 0; i < ALL_STRATEGIC_POSTURE_SEEDS.length; i += 1) {
      for (let j = i + 1; j < ALL_STRATEGIC_POSTURE_SEEDS.length; j += 1) {
        const a = ALL_STRATEGIC_POSTURE_SEEDS[i]!;
        const b = ALL_STRATEGIC_POSTURE_SEEDS[j]!;
        const km = russiaOsintHaversineKm(a.lat, a.lng, b.lat, b.lng);
        if (km < min.km) min = { km, a: a.id, b: b.id };
      }
    }
    expect(min.km, `${min.a} ↔ ${min.b}`).toBeGreaterThanOrEqual(2.5);
  });

  it("군사기지 데이터셋(military-bases.json)의 기지와 겹치는 좌표가 없다", () => {
    const raw = JSON.parse(
      readFileSync(join(__dirname, "..", "..", "public/data/lite/military-bases.json"), "utf8"),
    ) as Array<{ i: string; la: number; ln: number }>;
    expect(raw.length).toBeGreaterThan(100);
    let min = { km: Infinity, a: "", b: "" };
    for (const seed of russiaSeeds) {
      for (const base of raw) {
        const km = russiaOsintHaversineKm(seed.lat, seed.lng, base.la, base.ln);
        if (km < min.km) min = { km, a: seed.id, b: base.i };
      }
    }
    expect(min.km, `${min.a} ↔ ${min.b}`).toBeGreaterThanOrEqual(10);
  });

  it("발트해 해저 인프라 손상 지점 6곳을 거점과 구분되는 infra-crink 마커로 올린다", () => {
    const seeds = balticInfraSeeds();
    expect(seeds).toHaveLength(BALTIC_INFRA_SEGMENTS.length);
    expect(seeds).toHaveLength(6);
    for (const seed of seeds) {
      expect(seed.id.startsWith("infra-")).toBe(true);
      expect(seed.variant).toBe("infra-crink");
      expect(seed.kindKo).toMatch(/\d{4}-\d{2}-\d{2}$/);
      expect(seed.sourceUrl).toMatch(/^https:\/\//);
      expect(seedById(seed.id)).toBeDefined();
    }
    expect(seedById("infra-nord-stream-1")).toBeDefined();
    expect(seedById("infra-estlink-2")).toBeDefined();
    // 거점(별)과 같은 변형이 아니어야 「CRINK측 거점」으로 잘못 읽히지 않는다
    expect(seeds.every((s) => s.variant !== "facility-crink")).toBe(true);
  });

  it("중국 거점에도 호버 카드용 분류(kind)가 붙는다", () => {
    const china = chinaOsintFacilitySeeds();
    expect(china.length).toBeGreaterThan(30);
    for (const seed of china) {
      expect(seed.kindKo).toBeTruthy();
      expect(seed.kindEn).toBeTruthy();
    }
  });

  it("시드 id는 전부 다르고 좌표는 유효하다", () => {
    const ids = ALL_STRATEGIC_POSTURE_SEEDS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of ALL_STRATEGIC_POSTURE_SEEDS) {
      expect(Number.isFinite(s.lat)).toBe(true);
      expect(Number.isFinite(s.lng)).toBe(true);
      expect(Math.abs(s.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(s.lng)).toBeLessThanOrEqual(180);
    }
  });
});

describe("서방 전략기지 파란 별", () => {
  it("검은 별(전략 핵시설)과 같은 자리(2.5km 안)에 파란 별을 겹쳐 두지 않는다", () => {
    const blue = ALL_STRATEGIC_POSTURE_SEEDS.filter((s) => s.variant === "facility-allied");
    expect(blue.length).toBeGreaterThanOrEqual(30);
    const dup = blue.filter((b) =>
      STRATEGIC_NUCLEAR_SITES.some(
        (n) => russiaOsintHaversineKm(b.lat, b.lng, n.lat, n.lng) <= 2.5,
      ),
    );
    expect(dup.map((d) => d.id)).toEqual([]);
  });
});
