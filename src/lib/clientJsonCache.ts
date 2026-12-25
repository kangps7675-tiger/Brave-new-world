/**
 * 브라우저에서 같은 GET 주소를 여러 훅·컴포넌트가 부를 때 실제 요청은 한 번만 보내는 공유 캐시.
 *
 * 2026-12-25 실서버 첫 화면 기록에서 `/api/navarea`·`/api/energy-anomalies`·`/api/bgp-routing`·
 * `/api/treasury-auctions` 같은 주소가 한 시점에 두 번씩 나갔다. 훅마다 자기 모듈 안에
 * `cachedJson`(키 이름이 서로 달라 서로의 값을 못 봄)이나 맨 `fetch`를 따로 두었기 때문이다.
 * 캐시 키를 주소 하나로 맞추고, 진행 중 요청 합치기와 짧은 TTL을 한 곳에서 맡는다.
 *
 *  - TTL을 주지 않으면(ttlMs 0) 진행 중인 같은 요청만 합치고 응답은 기억하지 않는다.
 *  - 실패(HTTP 오류·예외·`{ ok: false }`)는 기억하지 않는다 — 다음 호출이 다시 시도한다.
 *  - 응답의 `ok: false`는 상류 실패 표시라 성공으로 기억하지 않되, 호출부에는 그대로 돌려준다.
 *  - 같은 주소에 TTL이 다른 호출이 섞이면 마지막 응답 시각부터 각자 TTL을 잰다. 짧은 TTL로
 *    새로 받은 값은 긴 TTL 호출도 함께 쓴다. 데이터 신선도가 필요한 폴러는 자기 주기보다
 *    짧은 TTL을 준다.
 */

export type ClientJsonCacheOptions = {
  /** 성공 응답을 이 주소로 다시 쓸 수 있는 시간(ms). 0이면 진행 중 요청만 합친다 */
  ttlMs?: number;
  /** fetch에 넘길 옵션. 기본은 `{ cache: "no-store" }` */
  init?: RequestInit;
  /** 테스트에서 갈아 끼울 fetch */
  fetchImpl?: typeof fetch;
};

type CacheEntry = { at: number; value: unknown };

/** 이 수를 넘으면 가장 먼저 넣은 주소부터 버린다 — 좌표별 AIS·지진 주소처럼 키가 많은 호출이 쌓여도 메모리를 묶는다 */
const MAX_ENTRIES = 300;

const entries = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

function remember(url: string, entry: CacheEntry): void {
  entries.delete(url);
  entries.set(url, entry);
  if (entries.size <= MAX_ENTRIES) return;
  const oldest = entries.keys().next().value;
  if (oldest !== undefined) entries.delete(oldest);
}

function isReusable(ttlMs: number, entry: CacheEntry | undefined, now: number): boolean {
  if (!entry || ttlMs <= 0) return false;
  return now - entry.at < ttlMs;
}

function shouldRemember(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value !== "object") return true;
  return (value as { ok?: unknown }).ok !== false;
}

/** 같은 주소의 GET JSON을 공유 캐시·진행 중 요청 합치기로 읽는다. 실패하면 null */
export function fetchClientJson<T>(
  url: string,
  options: ClientJsonCacheOptions = {},
): Promise<T | null> {
  const ttlMs = options.ttlMs ?? 0;
  const now = Date.now();
  const hit = entries.get(url);
  if (hit && isReusable(ttlMs, hit, now)) {
    return Promise.resolve(hit.value as T);
  }
  if (hit && ttlMs > 0 && now - hit.at >= ttlMs) {
    entries.delete(url);
  }

  const running = inflight.get(url);
  if (running) return running as Promise<T | null>;

  const fetchImpl = options.fetchImpl ?? fetch;
  const init = options.init ?? { cache: "no-store" };
  const promise = (async (): Promise<unknown> => {
    try {
      const res = await fetchImpl(url, init);
      if (!res.ok) return null;
      const value: unknown = await res.json();
      if (shouldRemember(value)) remember(url, { at: Date.now(), value });
      return value ?? null;
    } catch {
      return null;
    }
  })().finally(() => {
    if (inflight.get(url) === promise) inflight.delete(url);
  });
  inflight.set(url, promise);
  return promise as Promise<T | null>;
}

/** 테스트 전용 — 기억한 응답과 진행 중 요청 표시를 비운다 */
export function __resetClientJsonCacheForTests(): void {
  entries.clear();
  inflight.clear();
}
