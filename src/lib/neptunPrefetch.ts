"use client";

import type { NeptunPayload } from "@/lib/neptun";

let cache: NeptunPayload | null = null;
let cacheAt = 0;
let inflight: Promise<NeptunPayload | null> | null = null;

export function readNeptunCache(): NeptunPayload | null {
  return cache;
}

/** REST 응답으로 캐시 갱신 — 빈 alerts도 그대로 저장해 해제 잔상을 막는다. */
export function writeNeptunCache(payload: NeptunPayload | null) {
  cache = payload;
  cacheAt = payload ? Date.now() : 0;
}

export function clearNeptunCache() {
  cache = null;
  cacheAt = 0;
}

/**
 * @param options.maxAgeMs 0(기본)이면 매번 새로 받는다. 경보 해제를 놓치면 안 되는
 *   주기 확인(`refreshRest`)은 그대로 0으로 부르고, 부팅 직후 겹치는 미리 받기에만
 *   짧은 재사용 시간을 준다.
 */
export function prefetchNeptun(options: { maxAgeMs?: number } = {}): Promise<NeptunPayload | null> {
  const maxAgeMs = options.maxAgeMs ?? 0;
  if (cache && maxAgeMs > 0 && Date.now() - cacheAt < maxAgeMs) return Promise.resolve(cache);
  if (inflight) return inflight;

  inflight = fetch("/api/neptun", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) return null;
      const isStub = res.headers.get("X-Neptun-Stub") === "true";
      const payload = (await res.json()) as NeptunPayload;
      const next: NeptunPayload = {
        ...payload,
        live: isStub ? false : payload.live,
        stub: isStub || payload.stub,
        alerts: payload.alerts ?? { raions: [], oblasts: [] },
      };
      cache = next;
      cacheAt = Date.now();
      return cache;
    })
    .catch(() => null)
    .finally(() => {
      inflight = null;
    });

  return inflight;
}
