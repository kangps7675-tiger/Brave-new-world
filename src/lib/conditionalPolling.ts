/**
 * 조건부 폴링 — 마지막 응답의 ETag를 `If-None-Match`로 보내고,
 * 바뀐 게 없으면(304 또는 같은 ETag의 200) JSON을 읽지 않고 건너뛴다.
 *
 * 이 함수는 상태를 들고 있지 않는다 — 호출하는 훅이 `etag` ref를 넘긴다.
 * 요청 주소만으로 전역 기억을 두면, 훅이 다시 마운트돼 상태가 비었을 때
 * 304만 받고 빈 화면이 남는다.
 *
 * 200을 받았는데 ETag가 이전 것과 같으면(엣지·프록시가 304 대신 원본을 준 경우)
 * 본문도 읽지 않고 취소한다.
 */

export type ConditionalJsonOutcome<T> =
  | { changed: false; etag: string | null }
  | { changed: true; data: T; etag: string | null };

export type ConditionalJsonInit = {
  /** 지난 응답의 ETag — 있으면 If-None-Match로 보낸다 */
  etag?: string | null;
  signal?: AbortSignal;
  headers?: Record<string, string>;
};

export async function fetchJsonIfChanged<T>(
  url: string,
  init: ConditionalJsonInit = {},
): Promise<ConditionalJsonOutcome<T>> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  const known = init.etag ?? null;
  if (known) headers["If-None-Match"] = known;

  const res = await fetch(url, { cache: "no-store", headers, signal: init.signal });

  if (res.status === 304) {
    return { changed: false, etag: known ?? res.headers.get("etag") };
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const etag = res.headers.get("etag");
  if (known && etag && etag === known) {
    // 304 대신 같은 지문의 200이 온 경우 — 본문을 파싱하지 않고 버린다
    try {
      await res.body?.cancel();
    } catch {
      /* 취소 실패는 무시 — 다음 폴링에서 다시 본다 */
    }
    return { changed: false, etag };
  }

  const data = (await res.json()) as T;
  return { changed: true, data, etag: etag ?? null };
}
