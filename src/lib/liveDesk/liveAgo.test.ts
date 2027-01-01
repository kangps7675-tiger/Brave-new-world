import { describe, expect, it } from "vitest";
import { formatLiveAgo, subscribeLiveAgoTick } from "./liveAgo";

describe("formatLiveAgo", () => {
  const at = 1_000_000;
  it("5초 안은 방금, 1분 안은 초 단위", () => {
    expect(formatLiveAgo(at, at + 3_000, false)).toBe("방금");
    expect(formatLiveAgo(at, at + 12_000, false)).toBe("12초 전");
    expect(formatLiveAgo(at, at + 59_000, true)).toBe("59s ago");
  });
  it("1분부터 분·시간·일 단위", () => {
    expect(formatLiveAgo(at, at + 60_000, false)).toBe("1분 전");
    expect(formatLiveAgo(at, at + 3 * 3_600_000, false)).toBe("3시간 전");
    expect(formatLiveAgo(at, at + 72 * 3_600_000, true)).toBe("3d ago");
  });
  it("미래 시각은 방금으로 둔다", () => {
    expect(formatLiveAgo(at + 5_000, at, false)).toBe("방금");
  });
});

describe("subscribeLiveAgoTick", () => {
  it("해제하면 시계가 멈춘다(구독 수 0이면 타이머 없음)", () => {
    const off = subscribeLiveAgoTick(() => undefined);
    expect(typeof off).toBe("function");
    off();
    off();
  });
});
