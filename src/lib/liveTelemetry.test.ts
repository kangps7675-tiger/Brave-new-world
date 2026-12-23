import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  activeChannels,
  formatLiveAge,
  formatLiveCount,
  getLiveTelemetryState,
  isLivePulseActive,
  LIVE_PULSE_MS,
  recordLivePacket,
  resetLiveTelemetry,
  subscribeLiveTelemetry,
} from "./liveTelemetry";

describe("실시간 수신 기록", () => {
  beforeEach(() => {
    resetLiveTelemetry();
  });

  it("응답이 온 채널에만 시각을 적고, 나머지는 비워 둔다", () => {
    recordLivePacket("ais", 1_000);
    const state = getLiveTelemetryState();
    expect(state.lastPacketAt.ais).toBe(1_000);
    expect(state.lastPacketAt.adsb).toBeNull();
    expect(state.lastPacketAt.poly).toBeNull();
  });

  it("같은 시각을 다시 적으면 구독자를 깨우지 않는다", () => {
    const listener = vi.fn();
    subscribeLiveTelemetry(listener);
    recordLivePacket("firms", 5_000);
    recordLivePacket("firms", 5_000);
    expect(listener).toHaveBeenCalledTimes(1);
    resetLiveTelemetry();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("채널끼리 시각을 덮어쓰지 않는다", () => {
    recordLivePacket("adsb", 10);
    recordLivePacket("news", 20);
    recordLivePacket("adsb", 30);
    const state = getLiveTelemetryState();
    expect(state.lastPacketAt.adsb).toBe(30);
    expect(state.lastPacketAt.news).toBe(20);
  });

  it("숫자가 아닌 시각은 적지 않는다", () => {
    recordLivePacket("ais", 100);
    recordLivePacket("ais", Number.NaN);
    expect(getLiveTelemetryState().lastPacketAt.ais).toBe(100);
  });

  it("한 번도 못 받은 채널은 살아 있는 채널이 아니다", () => {
    recordLivePacket("firms", 1_000);
    expect(activeChannels(getLiveTelemetryState())).toEqual(["firms"]);
  });
});

describe("점이 번지는 창", () => {
  it("응답 직후 1.2초 동안만 깜빡인다", () => {
    expect(isLivePulseActive(1_000, 1_000)).toBe(true);
    expect(isLivePulseActive(1_000, 1_000 + LIVE_PULSE_MS - 1)).toBe(true);
    expect(isLivePulseActive(1_000, 1_000 + LIVE_PULSE_MS)).toBe(false);
  });

  it("못 받았거나 시계가 거꾸로 가면 깜빡이지 않는다", () => {
    expect(isLivePulseActive(null, 1_000)).toBe(false);
    expect(isLivePulseActive(2_000, 1_000)).toBe(false);
    expect(isLivePulseActive(Number.NaN, 1_000)).toBe(false);
  });
});

describe("수신 뒤 흐른 시간", () => {
  it("2초 안은 방금, 그 뒤는 초·분·시간으로 읽는다", () => {
    expect(formatLiveAge(1_000, 1_500, "ko")).toBe("방금");
    expect(formatLiveAge(1_000, 1_500, "en")).toBe("just now");
    expect(formatLiveAge(1_000, 5_000, "ko")).toBe("4초 전");
    expect(formatLiveAge(1_000, 5_000, "en")).toBe("4s ago");
    expect(formatLiveAge(1_000, 1_000 + 2 * 60_000, "ko")).toBe("2분 전");
    expect(formatLiveAge(1_000, 1_000 + 3 * 3_600_000, "en")).toBe("3h ago");
  });

  it("못 받았으면 시간을 말하지 않는다", () => {
    expect(formatLiveAge(null, 1_000, "ko")).toBeNull();
  });

  it("시계가 거꾸로 가도 음수를 내보내지 않는다", () => {
    expect(formatLiveAge(9_000, 1_000, "ko")).toBe("방금");
  });
});

describe("수량 표기", () => {
  it("받은 개수를 그대로 적는다", () => {
    expect(formatLiveCount(128)).toBe("128");
    expect(formatLiveCount(3_412)).toBe("3412");
  });

  it("0과 없음은 숫자로 쓰지 않는다", () => {
    expect(formatLiveCount(0)).toBe("—");
    expect(formatLiveCount(null)).toBe("—");
    expect(formatLiveCount(undefined)).toBe("—");
    expect(formatLiveCount(Number.NaN)).toBe("—");
  });
});
