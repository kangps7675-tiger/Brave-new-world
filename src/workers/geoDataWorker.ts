/// <reference lib="webworker" />

/**
 * 지리 집계 Web Worker 엔트리.
 *
 * 메시지 처리는 `geoDataWorkerCore.ts`가 하고, 이 파일은 워커의 `onmessage`를
 * 거기에 연결하는 얇은 껍데기다. Next(webpack)의 `new Worker(new URL(...))`로
 * 별도 청크가 되며, CSP의 `worker-src 'self' blob:` 안에서 돈다.
 */

import {
  createGeoDatasetStore,
  handleGeoWorkerRequest,
} from "@/lib/workers/geoDataWorkerCore";
import type { GeoWorkerRequest, GeoWorkerResponse } from "@/lib/workers/geoDataWorkerProtocol";

const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<GeoWorkerRequest>) => void) | null;
  postMessage: (message: GeoWorkerResponse) => void;
};

const store = createGeoDatasetStore();

ctx.onmessage = (event: MessageEvent<GeoWorkerRequest>) => {
  const response = handleGeoWorkerRequest(event.data, store);
  ctx.postMessage(response);
};
