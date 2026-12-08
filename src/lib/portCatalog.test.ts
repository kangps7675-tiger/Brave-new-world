import { describe, expect, it } from "vitest";
import { PORTS, portById, searchPorts } from "./portCatalog";
import { SEA_NODES } from "./seaRoutes";

describe("port catalog", () => {
  it("주요 항구가 100개 이상이고 id가 겹치지 않는다", () => {
    expect(PORTS.length).toBeGreaterThanOrEqual(100);
    const ids = new Set(PORTS.map((p) => p.id));
    expect(ids.size).toBe(PORTS.length);
  });

  it("모든 항구의 길목 노드가 항로망에 있다", () => {
    const nodes = new Set(SEA_NODES.map((n) => n.id));
    const missing = PORTS.filter((p) => !nodes.has(p.gateway)).map((p) => `${p.id}:${p.gateway}`);
    expect(missing).toEqual([]);
  });

  it("좌표가 실제 범위 안이다", () => {
    for (const p of PORTS) {
      expect(Math.abs(p.lat)).toBeLessThan(90);
      expect(Math.abs(p.lng)).toBeLessThanOrEqual(180);
    }
  });

  it("한글·영문·별칭으로 찾는다", () => {
    expect(searchPorts("울산")[0]?.id).toBe("ulsan");
    expect(searchPorts("Ulsan")[0]?.id).toBe("ulsan");
    expect(searchPorts("부산")[0]?.id).toBe("busan");
    expect(searchPorts("busan")[0]?.id).toBe("busan");
    expect(searchPorts("싱가포르")[0]?.id).toBe("singapore");
    expect(searchPorts("Singapore")[0]?.id).toBe("singapore");
    expect(searchPorts("로테르담")[0]?.id).toBe("rotterdam");
    expect(searchPorts("Rotterdam")[0]?.id).toBe("rotterdam");
    expect(searchPorts("Ras Tanura")[0]?.id).toBe("ras-tanura");
    expect(searchPorts("Houston")[0]?.id).toBe("houston");
    expect(searchPorts("휴스턴")[0]?.id).toBe("houston");
    expect(searchPorts("Ulsan Port")[0]?.id).toBe("ulsan");
  });

  it("국가명으로도 찾고, 빈 검색은 큰 항구를 보여 준다", () => {
    const korea = searchPorts("한국", 8).map((p) => p.countryEn);
    expect(korea.length).toBeGreaterThan(0);
    expect(korea.every((c) => c === "South Korea")).toBe(true);
    expect(searchPorts("", 5).length).toBe(5);
  });

  it("id로 바로 찾는다", () => {
    expect(portById("busan")?.en).toBe("Busan");
    expect(portById("nope")).toBeUndefined();
  });
});
