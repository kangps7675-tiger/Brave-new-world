import { describe, expect, it } from "vitest";
import { isTelegramSnapshotStale, newestAlertAt, TELEGRAM_SHARED_MAX_AGE_MS } from "@/lib/telegramAlertFreshness";

const NOW = Date.parse("2026-12-12T04:00:00Z");
const at = (iso: string) => ({ receivedAt: iso });

describe("isTelegramSnapshotStale", () => {
  it("비었으면 오래된 것으로 본다", () => {
    expect(isTelegramSnapshotStale([], NOW)).toBe(true);
  });

  it("시각을 못 읽는 사본도 오래된 것으로 본다", () => {
    expect(isTelegramSnapshotStale([{ receivedAt: "not-a-date" }], NOW)).toBe(true);
  });

  it("몇 시간 안의 사본은 그대로 쓴다", () => {
    expect(isTelegramSnapshotStale([at("2026-12-12T02:10:00Z")], NOW)).toBe(false);
  });

  it("하루 지난 사본은 새 피드를 가리지 않게 버린다", () => {
    expect(isTelegramSnapshotStale([at("2026-12-05T05:45:50Z")], NOW)).toBe(true);
  });

  it("창 경계에서는 아직 신선하다", () => {
    const edge = new Date(NOW - TELEGRAM_SHARED_MAX_AGE_MS + 1000).toISOString();
    expect(isTelegramSnapshotStale([at(edge)], NOW)).toBe(false);
  });
});

describe("newestAlertAt", () => {
  it("가장 최근 시각을 고른다", () => {
    expect(newestAlertAt([at("2026-12-01T00:00:00Z"), at("2026-12-11T00:00:00Z")])).toBe(
      Date.parse("2026-12-11T00:00:00Z"),
    );
  });
});
