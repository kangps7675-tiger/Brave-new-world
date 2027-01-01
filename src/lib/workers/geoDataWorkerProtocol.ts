/**
 * Web Worker 요청/응답 프로토콜 — 메인 스레드 클라이언트와 워커가 함께 쓴다.
 *
 * 데이터셋은 한 번만 워커로 보내고(`setData`), 카메라가 움직일 때는
 * 가벼운 질의(`staticPointsForView` · `gridCluster` · `timeWindowAggregate`)만 보낸다.
 * 좌표 배열 전체를 매 프레임 복제하지 않게 하려는 설계다.
 */

import type { StaticPoint } from "@/data/geoTypes";
import type { GlobeLodTier } from "@/lib/globeLod";
import type { GeoKindCount, GeoGridCell } from "@/lib/workers/geoAggregation";

export type GeoViewState = { lat: number; lng: number };

export type GeoWorkerRequest =
  | { id: number; type: "setData"; datasetId: string; points: StaticPoint[] }
  | {
      id: number;
      type: "staticPointsForView";
      datasetId: string;
      view: GeoViewState;
      tier: GlobeLodTier;
      radiusDeg: number;
    }
  | { id: number; type: "gridCluster"; datasetId: string; cellDeg: number }
  | { id: number; type: "timeWindowAggregate"; datasetId: string; now: number; windowMs: number }
  | { id: number; type: "clear"; datasetId: string };

export type GeoWorkerResultByType = {
  setData: { count: number };
  staticPointsForView: StaticPoint[];
  gridCluster: GeoGridCell[];
  timeWindowAggregate: GeoKindCount[];
  clear: { cleared: boolean };
};

export type GeoWorkerResponse =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string };
