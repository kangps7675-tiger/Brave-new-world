/**
 * Web Worker 본체 — DOM을 모르는 순수 처리기.
 *
 * `src/workers/geoDataWorker.ts`(워커 엔트리)와 단위 테스트가 같은 함수를 부른다.
 * 데이터셋은 여기(`GeoDatasetStore`)에 보관되고, 좌표 필터링은 메인 스레드와
 * 같은 `filterStaticPointsForView`를 그대로 재사용해 결과가 100% 같다.
 */

import type { StaticPoint } from "@/data/geoTypes";
import { filterStaticPointsForView } from "@/lib/staticGlobe";
import {
  aggregateByKindInTimeWindow,
  clusterPointsOnGrid,
  type GeoPointLike,
} from "@/lib/workers/geoAggregation";
import type { GeoWorkerRequest, GeoWorkerResponse } from "@/lib/workers/geoDataWorkerProtocol";

export type GeoDatasetStore = Map<string, StaticPoint[]>;

export function createGeoDatasetStore(): GeoDatasetStore {
  return new Map();
}

function toGeoPoints(points: readonly StaticPoint[]): GeoPointLike[] {
  return points as unknown as GeoPointLike[];
}

export function handleGeoWorkerRequest(
  request: GeoWorkerRequest,
  store: GeoDatasetStore,
): GeoWorkerResponse {
  const id = typeof request?.id === "number" ? request.id : -1;
  try {
    switch (request?.type) {
      case "setData": {
        const points = Array.isArray(request.points) ? request.points : [];
        store.set(request.datasetId, points);
        return { id, ok: true, result: { count: points.length } };
      }
      case "clear": {
        const cleared = store.delete(request.datasetId);
        return { id, ok: true, result: { cleared } };
      }
      case "staticPointsForView": {
        const points = store.get(request.datasetId);
        if (!points) return { id, ok: false, error: "unknown dataset" };
        const result = filterStaticPointsForView(
          points,
          request.view,
          request.tier,
          request.radiusDeg,
        );
        return { id, ok: true, result };
      }
      case "gridCluster": {
        const points = store.get(request.datasetId);
        if (!points) return { id, ok: false, error: "unknown dataset" };
        return { id, ok: true, result: clusterPointsOnGrid(toGeoPoints(points), request.cellDeg) };
      }
      case "timeWindowAggregate": {
        const points = store.get(request.datasetId);
        if (!points) return { id, ok: false, error: "unknown dataset" };
        return {
          id,
          ok: true,
          result: aggregateByKindInTimeWindow(toGeoPoints(points), {
            now: request.now,
            windowMs: request.windowMs,
          }),
        };
      }
      default:
        return { id, ok: false, error: "unknown request type" };
    }
  } catch (error) {
    return {
      id,
      ok: false,
      error: error instanceof Error ? error.message : "geo worker failed",
    };
  }
}
