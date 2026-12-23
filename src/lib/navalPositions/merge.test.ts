import { describe, expect, it } from "vitest";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import { mergeForeignCarrierOverrides } from "./merge";

const NOW = Date.parse("2026-12-23T03:00:00Z");

const VALID_GB = {
  shipId: "gb-r08",
  status: "deployed",
  lat: 49.9,
  lng: -2.2,
  locationKo: "서부 해협 기동",
  locationEn: "Western Channel",
  statusLabelKo: "작전·배치(공개 확인)",
  statusLabelEn: "Deployed (public confirmation)",
  noteKo: "자동 확인 · HMS Queen Elizabeth departs",
  asOf: "2026-12-23",
  evidenceUrl: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-departs",
  sourceTier: "tier1_official",
};

describe("시드 + D1 오버라이드 병합", () => {
  it("오버라이드가 없으면 시드 12척을 그대로 복사해 돌려준다", () => {
    const result = mergeForeignCarrierOverrides(FOREIGN_CARRIERS_SEED, [], NOW);
    expect(result.carriers).toHaveLength(12);
    expect(result.appliedIds).toEqual([]);
    expect(result.rejected).toEqual([]);
    expect(result.carriers).not.toBe(FOREIGN_CARRIERS_SEED);
    expect(result.carriers[0]).not.toBe(FOREIGN_CARRIERS_SEED[0]);
  });

  it("검증을 통과한 행만 시드를 덮어쓴다 — 좌표·상태·해역·기준일·출처가 바뀐다", () => {
    const before = FOREIGN_CARRIERS_SEED.find((c) => c.id === "gb-r08")!;
    const result = mergeForeignCarrierOverrides(FOREIGN_CARRIERS_SEED, [VALID_GB], NOW);
    expect(result.appliedIds).toEqual(["gb-r08"]);
    const after = result.carriers.find((c) => c.id === "gb-r08")!;
    expect(after.lat).toBe(49.9);
    expect(after.lng).toBe(-2.2);
    expect(after.status).toBe("deployed");
    expect(after.location).toBe("서부 해협 기동");
    expect(after.notes).toBe("자동 확인 · HMS Queen Elizabeth departs");
    expect(after.asOf).toBe("2026-12-23");
    expect(after.evidenceUrl).toBe(VALID_GB.evidenceUrl);
    expect(after.foreign.asOf).toBe("2026-12-23");
    expect(after.foreign.evidenceUrl).toBe(VALID_GB.evidenceUrl);
    expect(after.foreign.locationEn).toBe("Western Channel");
    expect(after.foreign.statusLabelKo).toBe("작전·배치(공개 확인)");
    expect(after.foreign.statusLabelEn).toBe("Deployed (public confirmation)");
    // 시드 원본은 변형되지 않는다
    expect(before.lat).toBe(50.8);
    expect(before.status).toBe("home");
    // 다른 함정은 그대로다
    expect(result.carriers.find((c) => c.id === "cn-cv-16")!.lat).toBe(35.7236);
  });

  it("note_ko가 비면 시드 메모를 유지한다", () => {
    const result = mergeForeignCarrierOverrides(
      FOREIGN_CARRIERS_SEED,
      [{ ...VALID_GB, noteKo: "" }],
      NOW,
    );
    const after = result.carriers.find((c) => c.id === "gb-r08")!;
    const seed = FOREIGN_CARRIERS_SEED.find((c) => c.id === "gb-r08")!;
    expect(after.notes).toBe(seed.notes);
    expect(result.appliedIds).toEqual(["gb-r08"]);
  });

  it("3요소를 하나라도 빠뜨린 행은 시드를 덮어쓰지 않고 사유를 남긴다", () => {
    const cases: Array<{ label: string; row: Record<string, unknown>; reason: string }> = [
      { label: "http URL", row: { ...VALID_GB, evidenceUrl: "http://www.royalnavy.mod.uk/x" }, reason: "evidence_url_not_https" },
      { label: "asOf 누락", row: { ...VALID_GB, asOf: "" }, reason: "invalid_as_of" },
      { label: "(0,0) 좌표", row: { ...VALID_GB, lat: 0, lng: 0 }, reason: "invalid_coordinates" },
      { label: "미검증 URL", row: { ...VALID_GB, evidenceUrl: "https://example.com/blog/1" }, reason: "unverified_source" },
    ];
    for (const { label, row, reason } of cases) {
      const result = mergeForeignCarrierOverrides(FOREIGN_CARRIERS_SEED, [row], NOW);
      expect(result.appliedIds, label).toEqual([]);
      expect(result.rejected[0]?.reasons, label).toContain(reason);
      const carrier = result.carriers.find((c) => c.id === "gb-r08")!;
      const seed = FOREIGN_CARRIERS_SEED.find((c) => c.id === "gb-r08")!;
      expect(carrier.lat, label).toBe(seed.lat);
      expect(carrier.lng, label).toBe(seed.lng);
      expect(carrier.asOf, label).toBe(seed.asOf);
    }
  });

  it("시드보다 오래된 확인일은 반영하지 않는다", () => {
    const result = mergeForeignCarrierOverrides(
      FOREIGN_CARRIERS_SEED,
      [{ ...VALID_GB, asOf: "2026-12-01" }],
      NOW,
    );
    expect(result.appliedIds).toEqual([]);
    expect(result.rejected[0]?.reasons).toContain("older_than_seed");
  });

  it("모르는 함정 id 행은 무시하고 사유를 남긴다", () => {
    const result = mergeForeignCarrierOverrides(
      FOREIGN_CARRIERS_SEED,
      [{ ...VALID_GB, shipId: "xx-01" }],
      NOW,
    );
    expect(result.appliedIds).toEqual([]);
    expect(result.rejected).toEqual([{ shipId: "xx-01", reasons: ["unknown_ship"] }]);
  });

  it("같은 함정에 행이 여러 개면 asOf가 가장 최신인 행이 이긴다", () => {
    const newer = {
      ...VALID_GB,
      lat: 48.5,
      lng: -5.0,
      locationKo: "비스케이만 접근",
      locationEn: "Approaching Biscay",
      asOf: "2026-12-23",
    };
    const older = { ...VALID_GB, lat: 50.1, lng: -1.2, asOf: "2026-12-22" };
    const result = mergeForeignCarrierOverrides(
      FOREIGN_CARRIERS_SEED,
      [older, newer],
      NOW,
    );
    expect(result.appliedIds).toEqual(["gb-r08"]);
    const after = result.carriers.find((c) => c.id === "gb-r08")!;
    expect(after.lat).toBe(48.5);
    expect(after.location).toBe("비스케이만 접근");
  });
});
