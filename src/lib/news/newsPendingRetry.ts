/**
 * 속보 화면이 「모으는 중」(pending) 응답을 받은 뒤 어떻게 다시 물을지.
 *
 * 몇 초 간격으로 다시 묻다가, 연달아 두 번 「모으는 중」이면 `live=1`로 바꿔 빌드가
 * 끝날 때까지 기다려 받는다. 서버 쪽 빌드가 멈춰 있어도 화면이 뼈대만 세운 채로
 * 남지 않게 하려는 장치다(2026-12-12 무한 대기).
 */

/** 「모으는 중」이 이만큼 이어지면 다음 요청은 live로 보낸다. */
export const NEWS_PENDING_LIVE_AFTER = 2;

/**
 * @param pendingCount 지금까지 연달아 받은 「모으는 중」 응답 수
 */
export function shouldFetchNewsLive(pendingCount: number): boolean {
  return pendingCount >= NEWS_PENDING_LIVE_AFTER;
}

/** 「모으는 중」을 받은 뒤 다시 묻기까지 기다리는 시간(속보 패널과 같다) */
export const NEWS_PENDING_RETRY_MS = 4_000;

/** `/api/news-stream?...` 주소에 `live=1`을 붙인다. */
export function withNewsLiveParam(path: string): string {
  if (/[?&]live=1(?:&|$)/.test(path)) return path;
  return `${path}${path.includes("?") ? "&" : "?"}live=1`;
}

function waitFor(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * 한 번만 받아 그리는 화면(랜딩 사건 카드, 한국·국가·인물 브리핑 등)이 쓰는 받기 함수.
 *
 * `/api/news-stream`이 「모으는 중」을 돌려주면 몇 초 뒤 다시 묻고, 두 번 이어지면
 * `live=1`로 빌드가 끝날 때까지 기다려 받는다. 그래서 빈 사본을 실제 「소식 없음」으로
 * 그리지 않는다. 응답이 실패하면 HTTP 상태를 담은 오류를 던진다.
 */
export async function fetchSettledNewsStream<T extends { pending?: boolean }>(
  path: string,
  options: {
    signal?: AbortSignal | null;
    init?: RequestInit;
    retryMs?: number;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<T> {
  const doFetch = options.fetchImpl ?? fetch;
  const retryMs = options.retryMs ?? NEWS_PENDING_RETRY_MS;
  let pendingCount = 0;
  for (;;) {
    const live = shouldFetchNewsLive(pendingCount);
    const res = await doFetch(live ? withNewsLiveParam(path) : path, {
      cache: "no-store",
      ...options.init,
      signal: options.signal ?? options.init?.signal ?? null,
    });
    if (!res.ok) throw new Error(String(res.status));
    const payload = (await res.json()) as T;
    // live 응답은 빌드가 끝난 뒤에 오므로 여기서 멈춘다
    if (!payload?.pending || live) return payload;
    pendingCount += 1;
    await waitFor(retryMs, options.signal ?? options.init?.signal);
  }
}
