import { describe, expect, it } from "vitest";
import { carrierStaleAfterMs, isCarrierSnapshotStale } from "@/lib/usCarriers/freshness";

const NOW = Date.parse("2026-12-09T00:00:00.000Z");

describe("isCarrierSnapshotStale", () => {
  it("스냅샷이 없거나 읽을 수 없으면 갱신한다", () => {
    expect(isCarrierSnapshotStale(null, NOW)).toBe(true);
    expect(isCarrierSnapshotStale(undefined, NOW)).toBe(true);
    expect(isCarrierSnapshotStale("어제", NOW)).toBe(true);
  });

  it("12시간이 지나면 오래된 것으로 본다", () => {
    expect(isCarrierSnapshotStale("2026-12-08T18:00:00.000Z", NOW)).toBe(false);
    expect(isCarrierSnapshotStale("2026-11-09T00:00:00.000Z", NOW)).toBe(true);
  });

  it("환경변수로 기준 시간을 바꾼다", () => {
    expect(carrierStaleAfterMs("6")).toBe(6 * 3600_000);
    expect(carrierStaleAfterMs("0")).toBe(12 * 3600_000);
    expect(carrierStaleAfterMs("abc")).toBe(12 * 3600_000);
  });
});
