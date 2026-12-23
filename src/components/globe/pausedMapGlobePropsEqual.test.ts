import { describe, expect, it } from "vitest";
import {
  arePausedMapGlobePropsEqual,
  type PausedMapGlobeInnerProps,
} from "@/components/globe/pausedMapGlobePropsEqual";

const noop = () => {};
const EMPTY_POINTS: unknown[] = [];
const POINTS_WITH_ONE: unknown[] = [{ id: "new" }];
const REF = { current: null };

const BASE_MAP_PROPS = {
  basemapMode: "terrain",
  ultraLite: false,
  showCityLabels: true,
  showClouds: false,
  showCelestial: true,
  mapStyleUrl: "https://example.test/style.json",
  pointsData: EMPTY_POINTS,
  onPointHover: noop,
  onGlobeMouseMove: noop,
};

function makeProps(
  overrides: {
    interactionPaused?: boolean;
    mapProps?: Record<string, unknown>;
    forwardedRef?: unknown;
  } = {},
): PausedMapGlobeInnerProps {
  return {
    forwardedRef: (overrides.forwardedRef ?? REF) as PausedMapGlobeInnerProps["forwardedRef"],
    interactionPaused: overrides.interactionPaused ?? false,
    mapProps: (overrides.mapProps ?? BASE_MAP_PROPS) as PausedMapGlobeInnerProps["mapProps"],
  };
}

describe("PausedMapGlobeView memo 판정", () => {
  it("지도와 무관한 상태 변화(같은 값, 새 객체)에서는 다시 그리지 않는다", () => {
    const base = makeProps();
    const sameValues = makeProps({ mapProps: { ...BASE_MAP_PROPS } });
    expect(arePausedMapGlobePropsEqual(base, sameValues)).toBe(true);
  });

  it("mapProps 값이 하나라도 바뀌면 다시 그린다", () => {
    const base = makeProps();
    const changed = makeProps({
      mapProps: { ...BASE_MAP_PROPS, pointsData: POINTS_WITH_ONE },
    });
    expect(arePausedMapGlobePropsEqual(base, changed)).toBe(false);
  });

  it("매 렌더 새로 만든 콜백 참조도 변화로 본다(호출부에서 useCallback으로 안정화해야 하는 이유)", () => {
    const base = makeProps();
    const newCallback = makeProps({
      mapProps: { ...BASE_MAP_PROPS, onPointHover: () => {} },
    });
    expect(arePausedMapGlobePropsEqual(base, newCallback)).toBe(false);
  });

  it("ref가 바뀌면 다시 그린다", () => {
    const base = makeProps();
    const newRef = makeProps({ forwardedRef: { current: null } });
    expect(arePausedMapGlobePropsEqual(base, newRef)).toBe(false);
  });

  it("얼려 있는 동안에는 props가 바뀌어도 그리지 않는다(GeoJSON 재빌드 차단)", () => {
    const paused = makeProps({ interactionPaused: true });
    const pausedChanged = makeProps({
      interactionPaused: true,
      mapProps: { ...BASE_MAP_PROPS, pointsData: POINTS_WITH_ONE },
    });
    expect(arePausedMapGlobePropsEqual(paused, pausedChanged)).toBe(true);
  });

  it("basemapMode·ultraLite·showCityLabels·showClouds·mapStyleUrl은 얼려 있어도 즉시 반영한다", () => {
    const paused = makeProps({ interactionPaused: true });
    for (const [key, value] of [
      ["basemapMode", "satellite"],
      ["ultraLite", true],
      ["showCityLabels", false],
      ["showClouds", true],
      ["showCelestial", false],
      ["mapStyleUrl", "https://example.test/other.json"],
    ] as const) {
      const next = makeProps({
        interactionPaused: true,
        mapProps: { ...BASE_MAP_PROPS, [key]: value },
      });
      expect(arePausedMapGlobePropsEqual(paused, next), key).toBe(false);
    }
  });

  it("얼림이 풀리는 순간은 한 번 다시 그린다 — 얼려 있는 동안 바뀐 props가 그때 내려간다", () => {
    const paused = makeProps({ interactionPaused: true });
    const unpausedSame = makeProps({ interactionPaused: false });
    expect(arePausedMapGlobePropsEqual(paused, unpausedSame)).toBe(false);
  });

  it("얼림이 시작되는 순간도 원래대로 한 번 그린다", () => {
    const before = makeProps({ interactionPaused: false });
    const after = makeProps({ interactionPaused: true });
    expect(arePausedMapGlobePropsEqual(before, after)).toBe(false);
  });

  it("밤 경계·야경 토글도 얼려 있는 동안 그대로 반영한다", () => {
    const paused = makeProps({ interactionPaused: true });
    const next = makeProps({
      interactionPaused: true,
      mapProps: { ...BASE_MAP_PROPS, showNightSide: false },
    });
    expect(arePausedMapGlobePropsEqual(paused, next)).toBe(false);
  });
});
