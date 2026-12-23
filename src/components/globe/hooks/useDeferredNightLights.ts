"use client";

/**
 * 전 세계 야경 GeoJSON 소스를 첫 페인트 뒤 유휴 시간에 한 파일씩 붙이는 훅.
 *
 * `enabled`가 켜진 뒤(지도 로드 + 밤 경계 표시) 파일을 붙일 때마다 `startTransition`으로
 * 상태를 갱신해 Source·Layer 마운트를 낮은 우선순위로 돌린다. 반환값은 지금까지 붙인
 * 소스 키 목록이며, 호출부는 아직 목록에 없는 키의 `<Source>`를 렌더하지 않는다.
 * 한 번 붙인 키는 기억하므로 밤 경계를 껐다 켜도 다시 불러오지 않는다.
 */

import { startTransition, useEffect, useRef, useState } from "react";
import {
  orderNightLightsForDeferredLoad,
  scheduleNightLightsStages,
} from "@/lib/nightLightsDeferredLoad";
import type { NightLightsSourceKey } from "@/lib/nightLightsGlobal";

export function useDeferredNightLights(
  enabled: boolean,
  keys: readonly NightLightsSourceKey[],
): readonly NightLightsSourceKey[] {
  const [mountedKeys, setMountedKeys] = useState<readonly NightLightsSourceKey[]>([]);
  const mountedRef = useRef<Set<NightLightsSourceKey>>(new Set());

  useEffect(() => {
    if (!enabled) return;
    const pending = orderNightLightsForDeferredLoad(
      keys.filter((key) => !mountedRef.current.has(key)),
    );
    if (pending.length === 0) return;

    return scheduleNightLightsStages(pending, (key) => {
      if (mountedRef.current.has(key)) return;
      mountedRef.current.add(key);
      startTransition(() => {
        setMountedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
      });
    });
  }, [enabled, keys]);

  return mountedKeys;
}
