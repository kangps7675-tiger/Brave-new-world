import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  arePausedMapGlobePropsEqual,
  type PausedMapGlobeInnerProps,
} from "@/components/globe/pausedMapGlobePropsEqual";
import {
  changedPropKeys,
  isMapProbeOn,
  mapProbeReport,
  recordMapCompare,
  resetMapProbe,
} from "@/lib/mapRenderProbe";

const REF = { current: null };

function inner(mapProps: Record<string, unknown>, paused = false): PausedMapGlobeInnerProps {
  return {
    forwardedRef: REF as PausedMapGlobeInnerProps["forwardedRef"],
    interactionPaused: paused,
    mapProps: mapProps as PausedMapGlobeInnerProps["mapProps"],
  };
}

/** 테스트 환경이 node라 브라우저의 window를 흉내만 낸다. */
const fakeWindow: { __CV_MAP_PROBE__?: boolean } = {};

beforeEach(() => {
  fakeWindow.__CV_MAP_PROBE__ = undefined;
  vi.stubGlobal("window", fakeWindow);
  resetMapProbe();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("지도 다시 그리기 진단", () => {
  it("값이 달라진 키만 골라낸다", () => {
    const same = [1];
    expect(changedPropKeys({ a: same, b: () => 1 }, { a: same, b: () => 1 })).toEqual(["b"]);
    expect(changedPropKeys({ a: 1 }, { a: 1, c: 2 })).toEqual(["c"]);
  });

  it("켜지 않으면 아무것도 세지 않는다", () => {
    arePausedMapGlobePropsEqual(inner({ f: () => 1 }), inner({ f: () => 1 }));
    expect(isMapProbeOn()).toBe(false);
    expect(mapProbeReport().compares).toBe(0);
  });

  it("켜면 다시 그린 이유를 키별로 센다", () => {
    fakeWindow.__CV_MAP_PROBE__ = true;
    const stable = [1];
    arePausedMapGlobePropsEqual(inner({ s: stable, f: () => 1 }), inner({ s: stable, f: () => 1 }));
    arePausedMapGlobePropsEqual(inner({ s: stable, f: () => 1 }), inner({ s: stable, f: () => 1 }));
    const fn = () => 1;
    arePausedMapGlobePropsEqual(inner({ s: stable, f: fn }), inner({ s: stable, f: fn }));
    const report = mapProbeReport();
    expect(report.compares).toBe(3);
    expect(report.rerenders).toBe(2);
    expect(report.reasons).toEqual([{ reason: "f", count: 2 }]);
  });

  it("즉시 반영 속성과 얼림 변화는 따로 이름을 붙인다", () => {
    fakeWindow.__CV_MAP_PROBE__ = true;
    arePausedMapGlobePropsEqual(inner({ ultraLite: false }), inner({ ultraLite: true }));
    arePausedMapGlobePropsEqual(inner({ x: 1 }, true), inner({ x: 1 }, false));
    expect(mapProbeReport().reasons.map((r) => r.reason).sort()).toEqual([
      "(얼림 상태 바뀜)",
      "즉시 반영: ultraLite",
    ]);
  });

  it("진단을 켜도 판정 결과는 그대로다", () => {
    const a = inner({ f: () => 1 });
    const b = inner({ f: () => 1 });
    const off = arePausedMapGlobePropsEqual(a, b);
    fakeWindow.__CV_MAP_PROBE__ = true;
    expect(arePausedMapGlobePropsEqual(a, b)).toBe(off);
    expect(arePausedMapGlobePropsEqual(inner({ x: 1 }), inner({ x: 1 }))).toBe(true);
  });

  it("비교 기록은 다시 그리지 않은 횟수도 센다", () => {
    recordMapCompare(false, []);
    recordMapCompare(true, ["x"]);
    expect(mapProbeReport()).toMatchObject({ compares: 2, rerenders: 1 });
  });
});
