/**
 * setPaintProperty 호출 앞에 두는 캐시.
 *
 * 지도는 paint 속성을 한 번 바꿀 때마다 전체를 다시 그린다. 이동이 끝날 때와
 * 1분마다 도는 야경 불빛 갱신처럼 이전 적용값과 같은 값을 다시 넣는 자리를 막는다.
 */

import { stableStringify } from "@/lib/pollingDedupe";

export type PaintCache = Map<string, string>;

type PaintTarget = {
  setPaintProperty: (layerId: string, name: string, value: unknown) => unknown;
};

function paintKey(layerId: string, prop: string): string {
  return `${layerId}\u0000${prop}`;
}

export function clearPaintCacheForLayer(cache: PaintCache, layerId: string): void {
  const prefix = `${layerId}\u0000`;
  for (const key of Array.from(cache.keys())) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

/**
 * 이전에 넣은 값과 내용이 같으면 건너뛴다.
 * 레이어가 다시 만들어지면 호출 쪽에서 clearPaintCacheForLayer로 캐시를 지운다.
 */
export function setPaintPropertyIfChanged(
  map: PaintTarget,
  cache: PaintCache,
  layerId: string,
  prop: string,
  value: unknown,
): boolean {
  const key = paintKey(layerId, prop);
  const encoded = stableStringify(value);
  if (cache.get(key) === encoded) return false;
  map.setPaintProperty(layerId, prop, value);
  cache.set(key, encoded);
  return true;
}
