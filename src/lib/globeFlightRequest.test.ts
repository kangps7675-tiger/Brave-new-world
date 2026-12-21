import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  hasPendingGlobeFlight,
  requestGlobeFlight,
  resetGlobeFlightRequest,
  subscribeGlobeFlight,
  takePendingGlobeFlight,
} from "@/lib/globeFlightRequest";

/**
 * 소개 막 → 지구본 우편함 한 칸.
 * 요청은 한 번 쓰면 사라지고(같은 자리로 두 번 날아가지 않게), 준비 전에 온 요청은
 * 꺼내 갈 수 있어야 한다(눌렀는데 안 움직이는 회귀).
 */
describe("지구본 이동 요청", () => {
  beforeEach(() => resetGlobeFlightRequest());

  it("요청을 남기면 꺼내 갈 수 있고, 꺼내면 사라진다", () => {
    const sent = requestGlobeFlight({ lat: 26.58, lng: 56.25 });
    expect(sent).toEqual({ lat: 26.58, lng: 56.25, altitude: 0.6 });
    expect(hasPendingGlobeFlight()).toBe(true);

    expect(takePendingGlobeFlight()).toEqual({ lat: 26.58, lng: 56.25, altitude: 0.6 });
    expect(hasPendingGlobeFlight()).toBe(false);
    expect(takePendingGlobeFlight()).toBeNull();
  });

  it("구독자에게 바로 알린다", () => {
    const seen = vi.fn();
    const unsubscribe = subscribeGlobeFlight(seen);
    requestGlobeFlight({ lat: 12.61, lng: 43.35, altitude: 0.45 });

    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith({ lat: 12.61, lng: 43.35, altitude: 0.45 });

    unsubscribe();
    requestGlobeFlight({ lat: 2.5, lng: 101.5 });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("지구본이 받지 않는 좌표는 아예 남기지 않는다", () => {
    expect(requestGlobeFlight({ lat: 91, lng: 0 })).toBeNull();
    expect(requestGlobeFlight({ lat: 0, lng: 181 })).toBeNull();
    expect(requestGlobeFlight({ lat: Number.NaN, lng: 10 })).toBeNull();
    expect(hasPendingGlobeFlight()).toBe(false);
  });

  it("고도는 지구본 범위로 자르고, 없으면 기본 고도", () => {
    expect(requestGlobeFlight({ lat: 1, lng: 1, altitude: 0.01 })?.altitude).toBe(0.05);
    expect(requestGlobeFlight({ lat: 1, lng: 1, altitude: 9 })?.altitude).toBe(4);
    expect(requestGlobeFlight({ lat: 1, lng: 1 })?.altitude).toBe(0.6);
  });

  it("pulse를 요청한 곳만 적색 작전 파동 표시를 함께 싣는다", () => {
    expect(requestGlobeFlight({ lat: 20, lng: 38 })).toEqual({ lat: 20, lng: 38, altitude: 0.6 });
    expect(requestGlobeFlight({ lat: 20, lng: 38, pulse: true })).toEqual({
      lat: 20,
      lng: 38,
      altitude: 0.6,
      pulse: true,
    });
  });
});
