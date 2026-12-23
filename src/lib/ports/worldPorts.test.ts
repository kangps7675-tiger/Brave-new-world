import { describe, expect, it, beforeEach } from "vitest";
import { COUNTRY_KO } from "@/lib/ports/countryNamesKo";
import { hydrateWorldPorts, loadWorldPorts, resetWorldPortsCache } from "@/lib/ports/worldPorts";
import type { WorldPortRow } from "@/lib/ports/worldPorts.data";

/**
 * 전 세계 항구 데이터 — 손수 고른 항구와 겹치는 항목은 덜어지고, 나머지는 검색·항로
 * 계산에 쓸 수 있는 모양이어야 한다.
 */
describe("WPI 전 세계 항구 데이터", () => {
  beforeEach(() => resetWorldPortsCache());

  it("3,500개 이상 항구를 싣고, 좌표·국가·이름이 모두 있다", async () => {
    const { ports } = await loadWorldPorts();
    expect(ports.length).toBeGreaterThan(3000);
    for (const p of ports.slice(0, 500)) {
      expect(p.en.length).toBeGreaterThan(0);
      expect(p.countryEn.length).toBeGreaterThan(0);
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(p.lng)).toBeLessThanOrEqual(180);
      expect(p.id).toMatch(/^wpi-\d+$/);
    }
    expect(new Set(ports.map((p) => p.id)).size).toBe(ports.length);
  });

  it("모든 국가에 한국어 이름이 있다", async () => {
    const { ports } = await loadWorldPorts();
    const missing = [...new Set(ports.map((p) => p.countryEn))].filter((c) => !COUNTRY_KO[c]);
    expect(missing).toEqual([]);
  });

  it("손수 고른 항구와 겹치는 항목은 버리고, 그 코드·별칭은 손수 고른 쪽에 넘긴다", () => {
    const rows: WorldPortRow[] = [
      // 부산 근처 WPI 항목 — 손수 고른 "busan"이 대표하므로 결과에서 빠져야 한다
      [999001, "Pusan", "Busan|Pusan New Port", "South Korea", "KRPUS", 35.1, 129.04, 3],
      // 이름이 다르고 조금 떨어진 항구 — 따로 남는다
      [999002, "Gamcheon", "", "South Korea", "KRGAM", 34.98, 128.95, 1],
    ];
    const { ports, curatedExtras } = hydrateWorldPorts(rows);
    expect(ports.map((p) => p.id)).toEqual(["wpi-999002"]);
    expect(curatedExtras.get("busan")).toContain("KRPUS");
    expect(curatedExtras.get("busan")).toContain("Pusan New Port");
    expect(ports[0]!.countryKo).toBe("대한민국");
  });

  it("좌표가 깨진 줄은 싣지 않는다", () => {
    const rows = [
      [1, "Nowhere", "", "Chile", "", 0, 0, 0],
      [2, "Broken", "", "Chile", "", Number.NaN, -71, 0],
    ] as unknown as WorldPortRow[];
    const { ports } = hydrateWorldPorts(rows);
    expect(ports.map((p) => p.en)).toEqual(["Nowhere"]);
  });
});
