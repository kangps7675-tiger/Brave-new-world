import { beforeEach, describe, expect, it } from "vitest";
import { resetGlobeFxForTest, getFxEvents } from "./bus";
import { GLOBE_FX_MAX_PER_BATCH, emitGlobeFxArrivals, fxEventFromItem, fxSeverityOf, fxVerdictOf } from "./arrivals";
import type { StackItem } from "@/lib/incidentStack/build";

const item = (id: string, extra: Partial<StackItem> = {}): StackItem =>
  ({ id, source: "rss", at: 1_800_000_000_000, title: "Drone strike hits port", place: "x", lat: 46.4, lng: 30.7, sea: null, ...extra }) as StackItem;

describe("도착 어댑터", () => {
  beforeEach(() => resetGlobeFxForTest());

  it("제목 심각도를 연출 세기 1~3으로 옮긴다", () => {
    expect([fxSeverityOf(0), fxSeverityOf(1), fxSeverityOf(2), fxSeverityOf(3), fxSeverityOf(4)]).toEqual([1, 1, 2, 3, 3]);
  });
  it("판정은 네 값만 옮기고 나머지는 null", () => {
    expect(fxVerdictOf({ flameVerdict: "confirmed" })).toBe("confirmed");
    expect(fxVerdictOf({ flameVerdict: undefined })).toBeNull();
  });
  it("좌표가 없는 카드는 사건으로 만들지 않는다", () => {
    expect(fxEventFromItem(item("a", { lat: NaN }), 1)).toBeNull();
    expect(fxEventFromItem(item("b", { lat: 0, lng: 0 }), 1)).toBeNull();
  });
  it("도착 시각은 카드 발행 시각이 아니라 지금으로 잡는다", () => {
    expect(fxEventFromItem(item("a", { at: 5 }), 999)!.at).toBe(999);
  });
  it("한 묶음에서 최신 6건까지만 보낸다", () => {
    const items = Array.from({ length: 10 }, (_, i) => item(`x${i}`, { at: i }));
    expect(emitGlobeFxArrivals(items, 1_800_000_000_000)).toBe(GLOBE_FX_MAX_PER_BATCH);
    expect(getFxEvents().map((e) => e.id)).toContain("x9");
    expect(getFxEvents().map((e) => e.id)).not.toContain("x0");
  });
});
