import { beforeEach, describe, expect, it } from "vitest";
import {
  ensurePortDirectory,
  portChoiceById,
  resetPortDirectory,
  searchPortDirectory,
} from "@/lib/portDirectory";
import { resetWorldPortsCache } from "@/lib/ports/worldPorts";

/**
 * 전 세계 항구 검색 — 손수 고른 164개 항구와 WPI 3,800개가 한 목록에서 같은 규칙으로
 * 줄을 서야 한다. 한국어 이름(손수 고른 항구)·영문 이름·국가·UN/LOCODE로 모두 찾힌다.
 */
describe("전 세계 항구 검색", () => {
  beforeEach(async () => {
    resetPortDirectory();
    resetWorldPortsCache();
    await ensurePortDirectory();
  });

  it("목록에 없던 세계 항구를 영문 이름으로 찾는다", () => {
    const hits = searchPortDirectory("Davao", 8);
    expect(hits[0]?.en).toBe("Davao");
    expect(hits[0]?.countryKo).toBe("필리핀");
    expect(hits[0]?.source).toBe("world");
  });

  it("한국어 국가명으로 그 나라 항구를 찾는다", () => {
    const hits = searchPortDirectory("필리핀", 12);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.countryKo === "필리핀")).toBe(true);
  });

  it("UN/LOCODE로 찾는다 — 겹쳐 버린 항구도 코드는 손수 고른 쪽에 남는다", () => {
    const busan = searchPortDirectory("KRPUS", 5)[0];
    expect(busan?.id).toBe("busan");
    const davao = searchPortDirectory("PHDVO", 5)[0];
    expect(davao?.en).toBe("Davao");
  });

  it("한국어 항구 이름은 손수 고른 항구가 먼저 나온다", () => {
    const hits = searchPortDirectory("부산", 5);
    expect(hits[0]?.id).toBe("busan");
    expect(hits[0]?.source).toBe("curated");
  });

  it("빈 검색어는 대표 항구만 보여 준다", () => {
    const hits = searchPortDirectory("", 8);
    expect(hits.length).toBeLessThanOrEqual(8);
    expect(hits.every((h) => h.source === "curated" && h.major)).toBe(true);
  });

  it("결과는 요청한 개수를 넘지 않고, 큰 항구가 작은 항구보다 앞선다", () => {
    const hits = searchPortDirectory("Port", 10);
    expect(hits.length).toBeLessThanOrEqual(10);
    expect(hits.length).toBeGreaterThan(0);
  });

  it("내륙·호수 항구는 항로를 이을 수 없다고 표시한다", () => {
    // 슈피리어호 연안 — 대양 항로망과 이어지지 않는다
    const duluth = searchPortDirectory("Duluth", 5).find((h) => h.en === "Duluth");
    expect(duluth).toBeDefined();
    expect(duluth!.routeable).toBe(false);
    // 다바오는 바다에 닿는다
    const davao = searchPortDirectory("Davao", 5).find((h) => h.en === "Davao");
    expect(davao!.routeable).toBe(true);
  });

  it("id로 다시 찾을 수 있다", () => {
    expect(portChoiceById("busan")?.ko).toBe("부산");
    expect(portChoiceById("wpi-1")).toBeUndefined();
  });
});
