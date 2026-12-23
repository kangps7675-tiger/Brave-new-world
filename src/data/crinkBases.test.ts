import { describe, expect, it } from "vitest";
import {
  CRINK_BASES,
  CRINK_BASE_KIND_LABEL,
  CRINK_COUNTRY_META,
  crinkBaseById,
} from "@/data/crinkBases";

describe("CRINK 공개 핵심 기지 시드", () => {
  it("필수 4개국(중·러·이·북) 기지가 모두 있다", () => {
    const countries = new Set(CRINK_BASES.map((b) => b.country));
    expect(countries).toEqual(new Set(["CN", "RU", "IR", "KP"]));
    expect(CRINK_BASES.length).toBeGreaterThanOrEqual(12);
  });

  it("강필성 님이 확정한 핵심 기지가 이름으로 들어 있다", () => {
    const picked = [
      "ru-severomorsk",
      "ru-vladivostok",
      "ru-engels",
      "ru-sevastopol",
      "cn-yulin",
      "cn-yuchi",
      "cn-zhanjiang",
      "cn-fuzhou-airbase",
      "cn-jinjiang-airbase",
      "ir-bandar-abbas",
      "ir-bushehr",
      "ir-natanz",
      "kp-sinpo",
      "kp-wonsan",
    ];
    for (const id of picked) expect(crinkBaseById(id), id).toBeDefined();
  });

  it("id는 유일하고 좌표는 유한하며 범위 안이다", () => {
    const ids = new Set<string>();
    for (const b of CRINK_BASES) {
      expect(ids.has(b.id), b.id).toBe(false);
      ids.add(b.id);
      expect(Number.isFinite(b.lat), b.id).toBe(true);
      expect(Number.isFinite(b.lng), b.id).toBe(true);
      expect(Math.abs(b.lat), b.id).toBeLessThanOrEqual(85);
      expect(Math.abs(b.lng), b.id).toBeLessThanOrEqual(180);
      expect(b.precisionKm, b.id).toBeGreaterThan(0);
    }
  });

  it("유형은 naval · airbase · strategic 셋 중 하나다", () => {
    for (const b of CRINK_BASES) {
      expect(Object.keys(CRINK_BASE_KIND_LABEL), b.id).toContain(b.kind);
    }
  });

  it("모든 기지에 https 출처 URL · 출처 이름 · 좌표 출처 · asOf가 있다", () => {
    for (const b of CRINK_BASES) {
      expect(b.sourceUrl, b.id).toMatch(/^https:\/\//);
      expect(b.source.trim().length, b.id).toBeGreaterThan(3);
      expect(b.coordSource.trim().length, b.id).toBeGreaterThan(3);
      expect(b.asOf, b.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(b.noteKo.trim().length, b.id).toBeGreaterThan(5);
      expect(b.noteEn.trim().length, b.id).toBeGreaterThan(5);
      expect(b.aliases.length, b.id).toBeGreaterThan(0);
    }
  });

  it("국가별 다크 팔레트 — 중 칠흑 · 러 버건디 · 이란 다크 올리브 · 북한 다크 애시", () => {
    expect(CRINK_COUNTRY_META.CN.fill).toBe("#09090b");
    expect(CRINK_COUNTRY_META.RU.fill).toBe("#6b111c");
    expect(CRINK_COUNTRY_META.IR.fill).toBe("#3f4a1f");
    expect(CRINK_COUNTRY_META.KP.fill).toBe("#2f3238");
    for (const meta of Object.values(CRINK_COUNTRY_META)) {
      expect(meta.fill).toMatch(/^#[0-9a-f]{6}$/);
      expect(meta.outline).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("중국 위츠·위린, 러시아 세바스토폴 좌표는 공개 문서 좌표와 맞는다", () => {
    // Wikipedia — Yuchi Naval Base 35°43′25″N 119°59′48″E
    const yuchi = crinkBaseById("cn-yuchi")!;
    expect(yuchi.lat).toBeCloseTo(35.72361, 4);
    expect(yuchi.lng).toBeCloseTo(119.99667, 4);
    // Wikipedia — Yulin Naval Base 18°13′31″N 109°31′45″E
    const yulin = crinkBaseById("cn-yulin")!;
    expect(yulin.lat).toBeCloseTo(18.22528, 4);
    expect(yulin.lng).toBeCloseTo(109.52917, 4);
    // Wikipedia — Sevastopol Naval Base 44°36′28″N 33°31′48″E
    const sev = crinkBaseById("ru-sevastopol")!;
    expect(sev.lat).toBeCloseTo(44.60778, 4);
    expect(sev.lng).toBeCloseTo(33.53, 4);
  });
});
