import { describe, expect, it } from "vitest";
import { LAST_VISIT_KEY, MAX_COUNT, MIN_GAP_MS, newSince, readLastVisit, writeLastVisit } from "./lastVisit";

const NOW = 1_000_000_000_000;
const HOUR = 3_600_000;

describe("지난번 이후 새 사건", () => {
  const items = [{ at: NOW - HOUR }, { at: NOW - 5 * HOUR }, { at: NOW - 30 * HOUR }];

  it("기준선 이후 들어온 것만 센다", () => {
    expect(newSince(items, NOW - 6 * HOUR, NOW)).toMatchObject({ count: 2, capped: false });
  });
  it("첫 방문이거나 간격이 짧거나 새 사건이 없으면 null", () => {
    expect(newSince(items, null, NOW)).toBeNull();
    expect(newSince(items, NOW - MIN_GAP_MS + 1, NOW)).toBeNull();
    expect(newSince(items, NOW - 1, NOW)).toBeNull();
    expect(newSince([{ at: NOW - 40 * HOUR }], NOW - 2 * HOUR, NOW)).toBeNull();
  });
  it("숫자는 상한을 둔다", () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ at: NOW - i * 1000 }));
    expect(newSince(many, NOW - 2 * HOUR, NOW)).toMatchObject({ count: MAX_COUNT, capped: true });
  });
  it("저장소를 못 써도 던지지 않는다", () => {
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(readLastVisit(broken)).toBeNull();
    expect(() => writeLastVisit(broken, NOW)).not.toThrow();
    expect(readLastVisit(null)).toBeNull();
  });
  it("저장한 값을 다시 읽는다", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    writeLastVisit(store, NOW);
    expect(mem.has(LAST_VISIT_KEY)).toBe(true);
    expect(readLastVisit(store)).toBe(NOW);
  });
});
