/**
 * 지리 집계 Web Worker 클라이언트 — 「극도로 동적인 웹」 4대 기반 ②의 메인 스레드 쪽.
 *
 * ── 동작 ───────────────────────────────────────────────────────────
 *  · Worker가 있으면: 데이터셋은 `setData`로 한 번만 보내고, 카메라 질의는
 *    가벼운 메시지만 주고받는다. 응답은 id로 짝지어 돌려준다.
 *  · Worker 미지원(SSR·구형 브라우저) · 생성 실패 · 워커 오류 · 요청 타임아웃:
 *    **같은 순수 함수를 메인 스레드에서 즉시 실행**해 결과를 돌려준다(결과 동일).
 *  · 요청 취소(`AbortSignal`) · 타임아웃 · `dispose()`(언마운트) 시
 *    대기 약속을 정리하고 `worker.terminate()`로 워커를 내린다 — 남는 타이머 0.
 */

import type { StaticPoint } from "@/data/geoTypes";
import type { GlobeLodTier } from "@/lib/globeLod";
import type { GeoKindCount, GeoGridCell } from "@/lib/workers/geoAggregation";
import { filterStaticPointsForView } from "@/lib/staticGlobe";
import {
  aggregateByKindInTimeWindow,
  clusterPointsOnGrid,
  type GeoPointLike,
} from "@/lib/workers/geoAggregation";
import type {
  GeoViewState,
  GeoWorkerRequest,
  GeoWorkerResponse,
} from "@/lib/workers/geoDataWorkerProtocol";

export type GeoWorkerLike = {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onmessageerror?: ((event: unknown) => void) | null;
};

export type GeoWorkerClientOptions = {
  createWorker?: () => GeoWorkerLike | null;
  /** 요청 하나의 제한 시간(기본 3초) — 넘기면 메인 스레드 폴백 */
  timeoutMs?: number;
};

export type GeoQueryOptions = { signal?: AbortSignal };

export type GeoWorkerClient = {
  readonly mode: "worker" | "main-thread";
  isWorkerActive(): boolean;
  setDataset(datasetId: string, points: StaticPoint[]): Promise<void>;
  staticPointsForView(
    datasetId: string,
    view: GeoViewState,
    tier: GlobeLodTier,
    radiusDeg: number,
    opts?: GeoQueryOptions,
  ): Promise<StaticPoint[]>;
  gridCluster(datasetId: string, cellDeg: number, opts?: GeoQueryOptions): Promise<GeoGridCell[]>;
  timeWindowAggregate(
    datasetId: string,
    opts: { now: number; windowMs: number },
    q?: GeoQueryOptions,
  ): Promise<GeoKindCount[]>;
  /** 데이터셋 하나를 내린다(워커 메시지도 정리) */
  releaseDataset(datasetId: string): void;
  /** 워커 종료(언마운트) — 대기 중 약속은 AbortError로 거절 */
  dispose(): void;
};

function defaultCreateWorker(): GeoWorkerLike | null {
  if (typeof Worker === "undefined") return null;
  try {
    return new Worker(new URL("../../workers/geoDataWorker.ts", import.meta.url)) as unknown as GeoWorkerLike;
  } catch {
    return null;
  }
}

function abortError(): Error {
  const err = new Error("aborted");
  err.name = "AbortError";
  return err;
}

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  /** 워커가 실패하면 이 함수의 결과로 대신 답한다 */
  fallback: () => unknown;
  timer: ReturnType<typeof setTimeout> | null;
  cleanupSignal: (() => void) | null;
};

export function createGeoDataWorkerClient(options: GeoWorkerClientOptions = {}): GeoWorkerClient {
  const timeoutMs =
    Number.isFinite(options.timeoutMs) && (options.timeoutMs ?? 0) > 0 ? options.timeoutMs! : 3_000;
  const createWorker = options.createWorker ?? defaultCreateWorker;

  let worker: GeoWorkerLike | null = null;
  let workerBroken = false;
  let disposed = false;
  let nextId = 1;
  const pending = new Map<number, Pending>();
  /** 폴백 계산용 원본 데이터셋 — 배열 복사 없이 참조만 쥔다 */
  const datasets = new Map<string, StaticPoint[]>();
  /** 데이터셋별 「워커에 올라갔는가」 약속 */
  const ready = new Map<string, Promise<void>>();
  const readyPoints = new Map<string, StaticPoint[]>();

  const ensureWorker = (): GeoWorkerLike | null => {
    if (disposed || workerBroken) return null;
    if (worker) return worker;
    try {
      worker = createWorker();
    } catch {
      worker = null;
    }
    if (!worker) {
      workerBroken = true;
      return null;
    }
    worker.onmessage = (event: { data: unknown }) => {
      const response = event.data as GeoWorkerResponse | null;
      if (!response || typeof response.id !== "number") return;
      const entry = pending.get(response.id);
      if (!entry) return;
      pending.delete(response.id);
      settleEntry(entry, response);
    };
    worker.onerror = () => {
      // 워커가 죽었다 — 대기 중 요청을 전부 메인 스레드 결과로 답하고 내린다.
      fallbackAllPending();
    };
    if ("onmessageerror" in worker) {
      worker.onmessageerror = () => fallbackAllPending();
    }
    return worker;
  };

  const clearEntry = (entry: Pending) => {
    if (entry.timer != null) clearTimeout(entry.timer);
    entry.timer = null;
    if (entry.cleanupSignal) entry.cleanupSignal();
    entry.cleanupSignal = null;
  };

  const settleEntry = (entry: Pending, response: GeoWorkerResponse) => {
    clearEntry(entry);
    if (response.ok) {
      entry.resolve(response.result);
      return;
    }
    // 워커가 이 요청만 거절한 경우 — 같은 계산을 메인 스레드에서 한다.
    try {
      entry.resolve(entry.fallback());
    } catch (error) {
      entry.reject(error);
    }
  };

  const fallbackAllPending = () => {
    if (worker) {
      try {
        worker.terminate();
      } catch {
        /* ignore */
      }
    }
    worker = null;
    workerBroken = true;
    const entries = [...pending.values()];
    pending.clear();
    for (const entry of entries) {
      clearEntry(entry);
      try {
        entry.resolve(entry.fallback());
      } catch (error) {
        entry.reject(error);
      }
    }
  };

  const post = <T>(
    build: (id: number) => GeoWorkerRequest,
    fallback: () => T,
    opts?: GeoQueryOptions,
  ): Promise<T> => {
    if (disposed) return Promise.reject(abortError());
    if (opts?.signal?.aborted) return Promise.reject(abortError());
    const w = ensureWorker();
    if (!w) {
      try {
        return Promise.resolve(fallback());
      } catch (error) {
        return Promise.reject(error);
      }
    }
    const id = nextId++;
    return new Promise<T>((resolve, reject) => {
      const entry: Pending = {
        resolve: resolve as (v: unknown) => void,
        reject,
        fallback,
        timer: null,
        cleanupSignal: null,
      };
      if (opts?.signal) {
        const signal = opts.signal;
        const onAbort = () => {
          if (!pending.delete(id)) return;
          clearEntry(entry);
          reject(abortError());
        };
        signal.addEventListener("abort", onAbort, { once: true });
        entry.cleanupSignal = () => signal.removeEventListener("abort", onAbort);
      }
      entry.timer = setTimeout(() => {
        if (!pending.has(id)) return;
        // 한 요청이 타임아웃이면 워커를 못 믿는다 — 내리고 전부 폴백으로 답한다.
        fallbackAllPending();
      }, timeoutMs);
      pending.set(id, entry);
      try {
        w.postMessage(build(id));
      } catch {
        pending.delete(id);
        clearEntry(entry);
        workerBroken = true;
        try {
          resolve(fallback());
        } catch (error) {
          reject(error);
        }
      }
    });
  };

  const requireDataset = (datasetId: string): StaticPoint[] => {
    const points = datasets.get(datasetId);
    if (!points) throw new Error(`unknown dataset: ${datasetId}`);
    return points;
  };

  return {
    get mode() {
      return worker && !workerBroken ? "worker" : "main-thread";
    },
    isWorkerActive: () => Boolean(worker && !workerBroken),

    async setDataset(datasetId, points) {
      if (disposed) return;
      const list = Array.isArray(points) ? points : [];
      datasets.set(datasetId, list);
      if (readyPoints.get(datasetId) === list) return ready.get(datasetId) ?? Promise.resolve();
      readyPoints.set(datasetId, list);
      const w = ensureWorker();
      if (!w) {
        ready.set(datasetId, Promise.resolve());
        return;
      }
      const promise = post<void>(
        (id) => ({ id, type: "setData", datasetId, points: list }),
        () => undefined,
      ).then(() => undefined);
      ready.set(datasetId, promise);
      await promise;
    },

    async staticPointsForView(datasetId, view, tier, radiusDeg, q) {
      const wait = ready.get(datasetId);
      if (wait) await wait;
      return post<StaticPoint[]>(
        (id) => ({ id, type: "staticPointsForView", datasetId, view, tier, radiusDeg }),
        () => filterStaticPointsForView(requireDataset(datasetId), view, tier, radiusDeg),
        q,
      );
    },

    async gridCluster(datasetId, cellDeg, q) {
      const wait = ready.get(datasetId);
      if (wait) await wait;
      return post<GeoGridCell[]>(
        (id) => ({ id, type: "gridCluster", datasetId, cellDeg }),
        () => clusterPointsOnGrid(requireDataset(datasetId) as unknown as GeoPointLike[], cellDeg),
        q,
      );
    },

    async timeWindowAggregate(datasetId, opts, q) {
      const wait = ready.get(datasetId);
      if (wait) await wait;
      return post<GeoKindCount[]>(
        (id) => ({ id, type: "timeWindowAggregate", datasetId, now: opts.now, windowMs: opts.windowMs }),
        () =>
          aggregateByKindInTimeWindow(requireDataset(datasetId) as unknown as GeoPointLike[], {
            now: opts.now,
            windowMs: opts.windowMs,
          }),
        q,
      );
    },

    releaseDataset(datasetId) {
      datasets.delete(datasetId);
      ready.delete(datasetId);
      readyPoints.delete(datasetId);
      if (worker && !workerBroken && !disposed) {
        try {
          worker.postMessage({ id: nextId++, type: "clear", datasetId });
        } catch {
          /* 워커가 이미 죽었으면 무시 */
        }
      }
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      const entries = [...pending.values()];
      pending.clear();
      for (const entry of entries) {
        clearEntry(entry);
        entry.reject(abortError());
      }
      if (worker) {
        try {
          worker.terminate();
        } catch {
          /* ignore */
        }
      }
      worker = null;
    },
  };
}

/** 지연 생성 공용 클라이언트 — 처음 쓰는 순간 워커를 만든다(SSR에서는 안 만든다). */
let sharedClient: GeoWorkerClient | null = null;

export function getSharedGeoDataWorkerClient(): GeoWorkerClient {
  if (!sharedClient) sharedClient = createGeoDataWorkerClient();
  return sharedClient;
}

/** @internal tests */
export function resetSharedGeoDataWorkerClient(): void {
  sharedClient?.dispose();
  sharedClient = null;
  sharedRefs = 0;
}

/** @internal tests */
export function getSharedGeoDataWorkerClientIfAny(): GeoWorkerClient | null {
  return sharedClient;
}

let sharedRefs = 0;

/**
 * 공용 클라이언트 참조 세기 — 여러 훅이 함께 써도 마지막 훅이 언마운트될 때
 * 한 번만 terminate한다(먼저 내려가는 훅이 다른 훅의 워커를 죽이지 않게).
 */
export function acquireSharedGeoDataWorkerClient(): GeoWorkerClient {
  sharedRefs += 1;
  return getSharedGeoDataWorkerClient();
}

export function releaseSharedGeoDataWorkerClient(datasetId?: string): void {
  if (sharedRefs > 0) sharedRefs -= 1;
  if (sharedRefs > 0) return;
  if (datasetId && sharedClient) sharedClient.releaseDataset(datasetId);
  resetSharedGeoDataWorkerClient();
}
