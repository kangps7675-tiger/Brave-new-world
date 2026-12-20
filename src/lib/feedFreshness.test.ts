import { describe, expect, it } from "vitest";
import {
  computeFeedFreshness,
  describeFeedMeta,
  describeObservationTime,
  formatUtcShort,
  newestIso,
} from "@/lib/feedFreshness";

const NOW = Date.parse("2026-12-20T06:00:00Z");

describe("computeFeedFreshness", () => {
  it("receivedAt은 요청 시각이 아니라 실제 수집 시각(최신 ingestedAt)이다", () => {
    const result = computeFeedFreshness({
      snapshotTimes: ["2026-12-18T02:00:00Z", "2026-12-18T09:53:00Z"],
      observationTimes: ["2026-12-17T23:00:00Z", "2026-12-18T09:50:00Z"],
      freshWindowMs: 25 * 60_000,
      nowMs: NOW,
    });
    expect(result.receivedAt).toBe("2026-12-18T09:53:00Z");
    expect(result.asOf).toBe("2026-12-18T09:50:00Z");
    expect(result.stale).toBe(true);
  });

  it("신선 창 안이면 stale=false, 위치 시각이 없으면 수집 시각으로 대신한다", () => {
    const result = computeFeedFreshness({
      snapshotTimes: ["2026-12-20T05:50:00Z"],
      observationTimes: [null, "not-a-date"],
      freshWindowMs: 25 * 60_000,
      nowMs: NOW,
    });
    expect(result.stale).toBe(false);
    expect(result.asOf).toBe("2026-12-20T05:50:00Z");
  });

  it("시각을 해석할 수 없으면 모른다 = stale", () => {
    const result = computeFeedFreshness({
      snapshotTimes: [null, undefined],
      observationTimes: [],
      freshWindowMs: 25 * 60_000,
      nowMs: NOW,
    });
    expect(result).toEqual({ receivedAt: null, asOf: null, stale: true });
  });

  it("수집은 방금 했어도 위치 시각이 창 밖이면 stale", () => {
    const result = computeFeedFreshness({
      snapshotTimes: ["2026-12-20T05:55:00Z"],
      observationTimes: ["2026-12-18T01:00:00Z"],
      freshWindowMs: 25 * 60_000,
      nowMs: NOW,
    });
    expect(result.stale).toBe(true);
    expect(result.asOf).toBe("2026-12-18T01:00:00Z");
  });
});

describe("표시 도우미", () => {
  it("newestIso는 해석 가능한 값 중 가장 늦은 것", () => {
    expect(newestIso([null, "bad", "2026-12-18T01:00:00Z", "2026-12-19T01:00:00Z"])).toBe(
      "2026-12-19T01:00:00Z",
    );
    expect(newestIso([null, undefined])).toBeNull();
  });

  it("위치 시각이 오래되면 지연(스테일) 문구를 붙인다", () => {
    const text = describeObservationTime("2026-12-18T01:00:00Z", "ko", {
      nowMs: NOW,
      label: "위치",
    });
    expect(text).toContain("12-18 01:00 UTC");
    expect(text).toContain("지연(스테일)");
    expect(formatUtcShort("2026-12-20T05:52:00Z", NOW)).toBe("12-20 05:52 UTC");
  });

  it("데모 시드는 실시간이 아니라고 말한다", () => {
    expect(describeFeedMeta({ demo: true, stale: true }, "ko")).toBe("데모 시드(실시간 아님)");
    expect(describeFeedMeta({ demo: true }, "en")).toBe("demo seed (not live)");
  });

  it("메타가 stale이면 시각 문구에 스테일을 붙이고, 시각이 없어도 모른다고 말한다", () => {
    expect(describeFeedMeta({ asOf: "2026-12-18T01:00:00Z", stale: true }, "ko", { nowMs: NOW })).toContain(
      "스테일",
    );
    expect(describeFeedMeta({ stale: true }, "ko")).toBe("시각 미확인 · 스테일");
    expect(describeFeedMeta(null, "ko")).toBeNull();
  });
});
