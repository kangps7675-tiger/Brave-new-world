/**
 * 중앙 실시간 스트림 버스 — 「극도로 동적인 웹」 4대 기반 ③.
 *
 * ── 왜 ────────────────────────────────────────────────────────────
 * 화면 곳곳이 같은 API(`/api/stock-tickers` 등)를 제각각 폴링하면
 *  · 같은 응답을 여러 번 받아 서버·CDN 비용이 배로 들고,
 *  · 같은 순간 여러 타이머가 울려 메인 스레드가 튄다.
 * 이 버스는 **채널(URL)당 폴러 하나**만 돌리고, 구독자 모두에게 결과를
 * 브로드캐스트한다.
 *
 * ── 보장 ───────────────────────────────────────────────────────────
 *  · 채널별 1회 fetch — 진행 중 요청이 있으면 새 요청 없이 그 약속을 나눠 쓴다(dedupe).
 *  · 구독자 0명 → 타이머 즉시 해제(+진행 중 요청 취소). 채널은 데이터만 기억한다.
 *  · 숨은 탭(`document.hidden`) → 자동 일시정지, 돌아오면 즉시 1회 확인 후 재개.
 *  · 실패 시 지수 백오프(interval × 2^n, 상한 maxBackoffMs).
 *  · ETag(`If-None-Match` → 304) 또는 본문 서명(해시)이 그대로면 **구독자에게 알리지 않는다**
 *    → 구독 컴포넌트 리렌더 0회. 바뀐 경우에만 version이 오르고 한 번 알린다.
 *  · 서버 인프라(Cloudflare·Vercel 라우트/캐시)는 건드리지 않는 순수 클라이언트 계층이다.
 *  · 타이머는 `visibleInterval`(가시성 게이트)을 그대로 쓴다.
 */

import { visibleInterval } from "@/lib/visibleInterval";

export type StreamStatus = "idle" | "ready" | "error";

export type StreamSnapshot<T> = {
  data: T | null;
  status: StreamStatus;
  /** 데이터가 실제로 바뀐 횟수 — 미변경 폴링에서는 오르지 않는다 */
  version: number;
  /** 마지막으로 데이터가 바뀐 시각(ms) */
  changedAt: number | null;
  /** 마지막으로 응답을 확인한 시각(ms) — 안 바뀐 폴링에서도 갱신 */
  checkedAt: number | null;
  error: string | null;
};

export const IDLE_STREAM_SNAPSHOT: StreamSnapshot<never> = Object.freeze({
  data: null,
  status: "idle",
  version: 0,
  changedAt: null,
  checkedAt: null,
  error: null,
});

export type StreamFetcher = (
  url: string,
  init: { signal: AbortSignal; headers: Record<string, string>; cache: RequestCache },
) => Promise<Response>;

export type StreamScheduler = {
  /** 주기 실행 시작 — cleanup을 돌려준다. 숨은 탭 정지는 구현이 맡는다 */
  start(fn: () => void, intervalMs: number): () => void;
  isHidden(): boolean;
};

/** 브라우저 기본 스케줄러 — visibleInterval이 숨은 탭 정지·복귀 즉시 확인을 맡는다 */
const browserScheduler: StreamScheduler = {
  start(fn, intervalMs) {
    if (typeof window === "undefined" || typeof document === "undefined") return () => undefined;
    return visibleInterval(fn, intervalMs, { immediateOnResume: true, resumeJitterMs: 0 });
  },
  isHidden() {
    return typeof document !== "undefined" && document.hidden === true;
  },
};

export type StreamChannelConfig = {
  id: string;
  url: string;
  intervalMs: number;
  /** 실패 백오프 상한 (기본 8 × intervalMs) */
  maxBackoffMs?: number;
  /** 요청 하나의 제한 시간 (기본 20초) */
  requestTimeoutMs?: number;
  headers?: Record<string, string>;
  /** 테스트 주입 */
  fetcher?: StreamFetcher;
  scheduler?: StreamScheduler;
  now?: () => number;
  /** 본문 지문 — 기본은 djb2 해시. ETag가 있으면 ETag를 쓴다 */
  signature?: (rawText: string) => string;
};

export type StreamChannel<T> = {
  readonly id: string;
  readonly url: string;
  subscribe(listener: () => void): () => void;
  getSnapshot(): StreamSnapshot<T>;
  /** 즉시 한 번 확인(진행 중 요청이 있으면 그 약속을 돌려준다) */
  refresh(): Promise<StreamSnapshot<T>>;
  subscriberCount(): number;
  dispose(): void;
};

export type StreamActivity = {
  channelId: string;
  version: number;
  changedAt: number;
};

const activityListeners = new Set<(activity: StreamActivity) => void>();

/**
 * 버스 전체 활동 구독 — 어느 채널이든 **새 데이터가 들어온 순간** 불린다.
 * 구독자 수를 늘리지 않으므로 이 리스너 때문에 폴링이 살아나지는 않는다.
 */
export function subscribeStreamActivity(listener: (activity: StreamActivity) => void): () => void {
  activityListeners.add(listener);
  return () => {
    activityListeners.delete(listener);
  };
}

function emitStreamActivity(activity: StreamActivity): void {
  for (const listener of [...activityListeners]) {
    try {
      listener(activity);
    } catch {
      /* 한 리스너의 오류가 버스를 멈추지 않게 */
    }
  }
}

/** 본문 지문 — 같은 JSON이면 같은 값. 암호학적 용도가 아니다. */
export function streamSignature(rawText: string): string {
  let hash = 5381;
  for (let i = 0; i < rawText.length; i += 1) {
    hash = ((hash << 5) + hash + rawText.charCodeAt(i)) | 0;
  }
  const text = rawText.trim();
  return `${hash >>> 0}:${text.length}`;
}

function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "AbortError";
  }
  return error instanceof Error && error.name === "AbortError";
}

const DEFAULT_FETCHER: StreamFetcher = (url, init) => fetch(url, init);

export function createStreamChannel<T>(config: StreamChannelConfig): StreamChannel<T> {
  if (!config || typeof config.id !== "string" || !config.id) {
    throw new Error("streamBus: channel id is required");
  }
  const intervalMs = Number.isFinite(config.intervalMs) && config.intervalMs > 0 ? config.intervalMs : 30_000;
  const maxBackoffMs = config.maxBackoffMs ?? intervalMs * 8;
  const requestTimeoutMs = config.requestTimeoutMs ?? 20_000;
  const fetcher = config.fetcher ?? DEFAULT_FETCHER;
  const scheduler = config.scheduler ?? browserScheduler;
  const now = config.now ?? (() => Date.now());
  const signatureOf = config.signature ?? streamSignature;

  const listeners = new Set<() => void>();
  let snapshot: StreamSnapshot<T> = IDLE_STREAM_SNAPSHOT as StreamSnapshot<T>;
  let etag: string | null = null;
  let lastSignature: string | null = null;
  let inflight: Promise<StreamSnapshot<T>> | null = null;
  let abortCtrl: AbortController | null = null;
  let stopTimer: (() => void) | null = null;
  let failures = 0;
  let nextAllowedAt = 0;
  let disposed = false;

  const emit = () => {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        /* 구독자 하나의 오류가 다른 구독자·타이머를 막지 않게 */
      }
    }
  };

  const setSnapshot = (next: StreamSnapshot<T>, notify: boolean) => {
    snapshot = next;
    if (notify) emit();
  };

  const markError = (message: string, at: number) => {
    failures += 1;
    const backoff = Math.min(maxBackoffMs, intervalMs * 2 ** Math.min(failures - 1, 10));
    nextAllowedAt = now() + backoff;
    const changed = snapshot.status !== "error" || snapshot.error !== message;
    setSnapshot(
      {
        ...snapshot,
        status: "error",
        error: message,
        checkedAt: at,
      },
      changed,
    );
  };

  const markUnchanged = (at: number) => {
    failures = 0;
    nextAllowedAt = 0;
    // 데이터가 그대로면 구독자에게 알리지 않는다(리렌더 스킵).
    // 단, 직전이 오류였다면 회복을 알려야 한다.
    const recovered = snapshot.status === "error" || snapshot.error !== null;
    snapshot = { ...snapshot, status: "ready", error: null, checkedAt: at };
    if (recovered) emit();
  };

  const poll = (): Promise<StreamSnapshot<T>> => {
    if (disposed) return Promise.resolve(snapshot);
    if (inflight) return inflight;
    if (scheduler.isHidden()) return Promise.resolve(snapshot);
    const at = now();
    if (at < nextAllowedAt) return Promise.resolve(snapshot);

    const ac = new AbortController();
    abortCtrl = ac;
    let timeoutId: unknown = null;
    const hasTimeout = typeof setTimeout === "function" && requestTimeoutMs > 0;
    if (hasTimeout) {
      timeoutId = setTimeout(() => {
        try {
          ac.abort();
        } catch {
          /* ignore */
        }
      }, requestTimeoutMs);
      // Node 타이머가 테스트 프로세스를 붙잡지 않게
      const maybeUnref = timeoutId as unknown as { unref?: () => void };
      if (typeof maybeUnref?.unref === "function") maybeUnref.unref();
    }

    const headers: Record<string, string> = { accept: "application/json", ...(config.headers ?? {}) };
    if (etag) headers["If-None-Match"] = etag;
    /** 구독자가 모두 떠나 teardown이 부른 abort인가 — 그때는 오류로 세지 않는다 */
    const abortedByTeardown = () => inflight !== run;

    let run: Promise<StreamSnapshot<T>> | null = null;
    run = (async (): Promise<StreamSnapshot<T>> => {
      try {
        const res = await fetcher(config.url, { signal: ac.signal, headers, cache: "no-store" });
        if (res.status === 304) {
          markUnchanged(now());
          return snapshot;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bodyEtag = res.headers?.get?.("etag") ?? null;
        if (etag && bodyEtag && bodyEtag === etag) {
          // 304 대신 같은 지문의 200 — 본문을 읽지 않고 버린다
          try {
            await res.body?.cancel();
          } catch {
            /* ignore */
          }
          markUnchanged(now());
          return snapshot;
        }
        const rawText = await res.text();
        const sig = bodyEtag ?? signatureOf(rawText);
        if (lastSignature !== null && sig === lastSignature) {
          etag = bodyEtag ?? etag;
          markUnchanged(now());
          return snapshot;
        }
        let data: T;
        try {
          data = JSON.parse(rawText) as T;
        } catch {
          throw new Error("invalid JSON");
        }
        etag = bodyEtag;
        lastSignature = sig;
        failures = 0;
        nextAllowedAt = 0;
        const changedAt = now();
        const version = snapshot.version + 1;
        snapshot = {
          data,
          status: "ready",
          version,
          changedAt,
          checkedAt: changedAt,
          error: null,
        };
        emit();
        emitStreamActivity({ channelId: config.id, version, changedAt });
        return snapshot;
      } catch (error) {
        if (disposed || abortedByTeardown()) return snapshot;
        if (isAbortError(error) && ac.signal.aborted && listeners.size === 0) return snapshot;
        const message =
          error instanceof Error && error.name === "AbortError"
            ? "timeout"
            : error instanceof Error
              ? error.message
              : "fetch failed";
        markError(message, now());
        return snapshot;
      } finally {
        if (hasTimeout) clearTimeout(timeoutId as ReturnType<typeof setTimeout>);
        if (abortCtrl === ac) abortCtrl = null;
        // 그 사이 새 구독자가 새 요청을 띄웠으면 그것을 지우지 않는다
        if (inflight === run) inflight = null;
      }
    })();

    inflight = run;
    return run;
  };

  const startTimer = () => {
    if (stopTimer || disposed || listeners.size === 0) return;
    stopTimer = scheduler.start(() => {
      void poll();
    }, intervalMs);
  };

  const stopTimerNow = () => {
    if (!stopTimer) return;
    try {
      stopTimer();
    } finally {
      stopTimer = null;
    }
  };

  const teardown = () => {
    stopTimerNow();
    if (abortCtrl) {
      try {
        abortCtrl.abort();
      } catch {
        /* ignore */
      }
      abortCtrl = null;
    }
    inflight = null;
  };

  return {
    id: config.id,
    url: config.url,
    subscribe(listener) {
      if (disposed) return () => undefined;
      listeners.add(listener);
      if (listeners.size === 1) {
        // 첫 구독자 — 숨은 탭이 아니면 바로 한 번 확인하고 주기 타이머를 건다.
        if (!scheduler.isHidden()) void poll();
        startTimer();
      }
      return () => {
        if (!listeners.delete(listener)) return;
        if (listeners.size === 0) teardown();
      };
    },
    getSnapshot: () => snapshot,
    refresh: () => poll(),
    subscriberCount: () => listeners.size,
    dispose() {
      if (disposed) return;
      disposed = true;
      teardown();
      listeners.clear();
    },
  };
}

/* ── 앱 공용 채널 레지스트리 ─────────────────────────────────────── */

const registry = new Map<string, StreamChannel<unknown>>();

/** 같은 id의 채널은 하나만 — 여러 훅이 같은 URL을 구독하면 폴러가 하나로 모인다. */
export function getStreamChannel<T>(config: StreamChannelConfig): StreamChannel<T> {
  const existing = registry.get(config.id);
  if (existing) return existing as unknown as StreamChannel<T>;
  const created = createStreamChannel<T>(config);
  registry.set(config.id, created as unknown as StreamChannel<unknown>);
  return created;
}

/** @internal tests */
export function resetStreamBusForTests(): void {
  for (const channel of registry.values()) channel.dispose();
  registry.clear();
  activityListeners.clear();
}
