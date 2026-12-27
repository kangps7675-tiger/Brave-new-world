"use client";

/**
 * 인프라 선 레이어(케이블·파이프라인). 화면에 아무것도 그리지 않고 지도 소스·레이어만 붙인다.
 *
 * 다시 그려지지 않게 하려는 규칙:
 * - props는 원시값(문자열·불리언)뿐이다. 객체·함수를 받지 않으므로 부모가 렌더마다 새 값을 만들 수 없다.
 * - 데이터는 `loadStaticLines`가 주소당 한 번만 받는다. 상태에 담지 않는다.
 * - 켜고 끄는 일은 `visible` effect가 `visibility`만 바꾼다. 소스와 레이어는 다시 만들지 않는다.
 * - react-map-gl의 `<Source>`·`<Layer>`를 쓰지 않는다. 그 둘은 부모 렌더마다 스타일과 비교한다.
 */

import { memo, useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
  createStaticLineController,
  loadStaticLines,
  type StaticLineController,
  type StaticLineMap,
} from "@/lib/staticLineLayer";

export type StaticLineLayerProps = {
  /** 소스·레이어 이름의 접두어. 지도 안에서 유일해야 한다. */
  layerId: string;
  /** `StaticLineRecord[]`를 담은 JSON 주소. */
  url: string;
  visible: boolean;
  color: string;
  glowColor?: string;
};

export const StaticLineLayer = memo(function StaticLineLayer({
  layerId,
  url,
  visible,
  color,
  glowColor,
}: StaticLineLayerProps) {
  const { current: ref } = useMap();
  const controllerRef = useRef<StaticLineController | null>(null);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  // 처음 켜질 때 한 번 받는다. 꺼져 있는 동안에는 요청하지 않는다.
  const everVisible = useRef(false);
  if (visible) everVisible.current = true;
  const shouldLoad = everVisible.current;

  useEffect(() => {
    if (!shouldLoad) return;
    const map = ref?.getMap();
    if (!map) return;
    let cancelled = false;
    void loadStaticLines(url)
      .then((fc) => {
        if (cancelled) return;
        controllerRef.current = createStaticLineController(
          map as unknown as StaticLineMap,
          layerId,
          fc,
          { color, glowColor },
          visibleRef.current,
        );
      })
      .catch(() => {
        // 못 받으면 선만 없다. 다음에 켜질 때 다시 시도한다(실패는 캐시에 남지 않는다).
      });
    return () => {
      cancelled = true;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, [shouldLoad, ref, url, layerId, color, glowColor]);

  useEffect(() => {
    controllerRef.current?.setVisible(visible);
  }, [visible]);

  return null;
});
