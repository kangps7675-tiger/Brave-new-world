import { useRef } from "react";
import { changedPropKeys, isMapProbeOn, recordParamChange } from "@/lib/mapRenderProbe";

/**
 * 진단용. 지도 진단(`window.__CV_MAP_PROBE__`)이 켜져 있을 때만, 이 렌더에서 값이 바뀐 입력의 이름을
 * `memo:<라벨>.<이름>`으로 세어 `params` 표에 올린다. 꺼져 있으면 아무것도 읽지 않는다.
 * 입력 묶음은 함수로 받아서 꺼져 있을 때는 객체도 만들지 않는다.
 */
export function useDepsProbe(label: string, read: () => Record<string, unknown>): void {
  const prev = useRef<Record<string, unknown> | null>(null);
  if (!isMapProbeOn()) {
    prev.current = null;
    return;
  }
  const next = read();
  if (prev.current) {
    recordParamChange(changedPropKeys(prev.current, next).map((k) => `memo:${label}.${k}`));
  }
  prev.current = next;
}
