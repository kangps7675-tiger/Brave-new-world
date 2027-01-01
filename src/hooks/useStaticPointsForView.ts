"use client";

import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import type { StaticPoint } from "@/data/geoTypes";
import type { GlobeLodTier } from "@/lib/globeLod";
import { filterStaticPointsForView } from "@/lib/staticGlobe";
import {
  acquireSharedGeoDataWorkerClient,
  getSharedGeoDataWorkerClient,
  releaseSharedGeoDataWorkerClient,
} from "@/lib/workers/geoDataWorkerClient";

/**
 * 카메라가 바라보는 정적 레이어 점(공항·군사기지·자원…)을 고르는 훅.
 *
 * 「극도로 동적인 웹」 4대 기반 ② — 원래 `useGlobeStaticLayers`의 useMemo 안에서
 * 카메라가 움직일 때마다 메인 스레드가 수천 개 점을 동기로 훑었다.
 * 이제 그 계산을 Web Worker로 넘긴다:
 *
 *  · Worker를 쓸 수 있으면(브라우저 · 점 400개 이상): 워커가 답하게 두고
 *    **메인 스레드 계산을 건너뛴다**. 답이 오기 전까지는 직전 결과를 그대로 보여 줘
 *    드래그·줌 중에 화면이 비거나 튀지 않는다(stale-while-recompute).
 *  · 첫 렌더·SSR·Worker 미지원(테스트 node 환경 포함): 같은 순수 함수를
 *    메인 스레드에서 즉시 계산해 **첫 프레임이 100% 같다**.
 *  · 카메라가 빠르게 움직이면 이전 워커 요청은 `AbortSignal`로 취소한다.
 *  · 마지막 사용처가 언마운트되면 공용 워커를 `terminate()`한다.
 */

/** 이보다 적은 점은 워커 왕복 비용이 더 크다 — 메인 스레드에서 바로 계산 */
export const STATIC_POINTS_WORKER_MIN = 400;

type WorkerAnswer = { key: string; points: StaticPoint[] };

let datasetSeq = 0;

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function useStaticPointsForView(
  points: StaticPoint[],
  view: { lat: number; lng: number },
  tier: GlobeLodTier,
  radiusDeg: number,
): StaticPoint[] {
  // 이 훅 인스턴스의 데이터셋 id — 공용 워커 안에서 충돌하지 않게
  const datasetIdRef = useRef<string>("");
  if (!datasetIdRef.current) datasetIdRef.current = `static-points-${++datasetSeq}`;
  const datasetId = datasetIdRef.current;

  // points 배열 참조가 바뀌면(레이어 토글) 버전을 올려 캐시 키를 갈라 준다
  const pointsRef = useRef(points);
  const pointsVersionRef = useRef(0);
  if (pointsRef.current !== points) {
    pointsRef.current = points;
    pointsVersionRef.current += 1;
  }
  const key = `${pointsVersionRef.current}|${tier}|${radiusDeg}|${view.lat.toFixed(3)}|${view.lng.toFixed(3)}`;

  const canUseWorker =
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    points.length >= STATIC_POINTS_WORKER_MIN;

  const [answer, setAnswer] = useState<WorkerAnswer | null>(null);
  /** 워커가 한 번이라도 답했는가 — 답을 기다리는 동안 메인 스레드 계산을 건너뛴다 */
  const warmedRef = useRef(false);
  const lastGoodRef = useRef<StaticPoint[] | null>(null);

  const deferToWorker = canUseWorker && warmedRef.current;

  const syncPoints = useMemo(() => {
    if (deferToWorker) return null;
    return filterStaticPointsForView(points, view, tier, radiusDeg);
  }, [deferToWorker, points, view, tier, radiusDeg]);

  // 마운트 동안 공용 워커 참조를 잡아 두고, 마지막 훅이 내려가면 terminate한다.
  useEffect(() => {
    if (!canUseWorker) return undefined;
    acquireSharedGeoDataWorkerClient();
    return () => {
      releaseSharedGeoDataWorkerClient(datasetId);
    };
  }, [canUseWorker, datasetId]);

  // 카메라 질의 — 워커가 답하면 startTransition으로 반영한다(입력·드래그를 막지 않게)
  useEffect(() => {
    if (!canUseWorker) return undefined;
    const client = getSharedGeoDataWorkerClient();
    const ac = new AbortController();
    let alive = true;
    void (async () => {
      try {
        await client.setDataset(datasetId, points);
        const result = await client.staticPointsForView(
          datasetId,
          { lat: view.lat, lng: view.lng },
          tier,
          radiusDeg,
          { signal: ac.signal },
        );
        if (!alive || ac.signal.aborted) return;
        const next: WorkerAnswer = { key, points: result };
        warmedRef.current = true;
        startTransition(() => setAnswer(next));
      } catch (error) {
        if (!alive || isAbort(error)) return;
        // 워커가 답하지 못했다 → 다음 렌더부터 메인 스레드 계산으로 돌아간다
        warmedRef.current = false;
        setAnswer(null);
      }
    })();
    return () => {
      alive = false;
      ac.abort();
    };
    // key가 view·tier·radius·points 버전을 모두 담는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canUseWorker, datasetId, key]);

  let value: StaticPoint[];
  if (answer && answer.key === key) {
    value = answer.points;
  } else if (syncPoints !== null) {
    value = syncPoints;
  } else {
    // 워커가 답을 준비하는 동안 — 직전 결과를 그대로 보여 준다(빈 화면 깜빡임 0)
    value = lastGoodRef.current ?? [];
  }
  lastGoodRef.current = value;
  return value;
}
