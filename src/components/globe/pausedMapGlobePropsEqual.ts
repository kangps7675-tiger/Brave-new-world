import type { Ref } from "react";
import type { MapGlobeView } from "@/components/MapGlobeView";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { changedPropKeys, isMapProbeOn, recordMapCompare } from "@/lib/mapRenderProbe";
import { shallowPropsEqual } from "@/lib/shallowPropsEqual";

export type PausedMapGlobeInnerProps = {
  forwardedRef: Ref<MapGlobeMethods>;
  interactionPaused: boolean;
  mapProps: React.ComponentProps<typeof MapGlobeView>;
};

/**
 * 레이어 패널이 열려 있어도 **즉시** 반영해야 하는 props.
 * 얼린 동안에도 베이스맵 모드·경량 모드·도시 라벨·스타일 URL·구름 토글은 바뀐 그대로 보여야 한다.
 */
export const PAUSED_MAP_GLOBE_IMMEDIATE_PROPS = [
  "basemapMode",
  "ultraLite",
  "showCityLabels",
  "showClouds",
  "showCelestial",
  "showNightSide",
  "showStrikeFlash",
  "mapStyleUrl",
] as const;

/**
 * `PausedMapGlobeView`의 memo 판정.
 *
 * - ref가 바뀌면 다시 그린다(명령형 핸들 대상이 바뀌었다).
 * - 즉시 반영 props가 바뀌면 다시 그린다(패널 열림 여부와 무관).
 * - 얼려 있는 동안(양쪽 다 true)은 props가 바뀌어도 그리지 않는다 — GeoJSON 재빌드로
 *   메인 스레드가 멈추는 걸 막는 원래 규칙 그대로다.
 * - 얼림이 풀리는 순간(prev true → next false)은 **한 번** 다시 그린다. 얼려 있는 동안
 *   바뀐 props가 여기서 처음으로 지도에 내려간다.
 * - 그 밖에는 mapProps를 얕게 비교해 같으면 건너뛴다. 대시보드의 사이드바·호버·알림 같은
 *   지도와 무관한 상태 변화로 4,750줄짜리 MapGlobeView가 통째로 다시 그려지던 것을 막는다.
 */
export function arePausedMapGlobePropsEqual(
  prev: PausedMapGlobeInnerProps,
  next: PausedMapGlobeInnerProps,
): boolean {
  const equal = comparePausedMapGlobeProps(prev, next);
  if (isMapProbeOn()) recordMapCompare(!equal, equal ? [] : explainMapRerender(prev, next));
  return equal;
}

/** 다시 그리기로 정한 이유. 진단 도구만 쓰고 판정에는 관여하지 않는다. */
function explainMapRerender(
  prev: PausedMapGlobeInnerProps,
  next: PausedMapGlobeInnerProps,
): string[] {
  if (prev.forwardedRef !== next.forwardedRef) return ["(ref)"];
  const immediate = PAUSED_MAP_GLOBE_IMMEDIATE_PROPS.filter(
    (key) => !Object.is(prev.mapProps[key], next.mapProps[key]),
  );
  if (immediate.length > 0) return immediate.map((key) => `즉시 반영: ${key}`);
  if (prev.interactionPaused !== next.interactionPaused) return ["(얼림 상태 바뀜)"];
  return changedPropKeys(prev.mapProps, next.mapProps);
}

function comparePausedMapGlobeProps(
  prev: PausedMapGlobeInnerProps,
  next: PausedMapGlobeInnerProps,
): boolean {
  if (prev.forwardedRef !== next.forwardedRef) return false;
  for (const key of PAUSED_MAP_GLOBE_IMMEDIATE_PROPS) {
    if (!Object.is(prev.mapProps[key], next.mapProps[key])) return false;
  }
  if (prev.interactionPaused || next.interactionPaused) {
    return prev.interactionPaused && next.interactionPaused;
  }
  return shallowPropsEqual(prev.mapProps, next.mapProps);
}
