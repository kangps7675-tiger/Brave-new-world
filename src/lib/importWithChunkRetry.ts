import { reloadPreservingGlobeSession } from "@/lib/sessionAutoReload";

const CHUNK_RETRY_MAX = 2;
const CHUNK_RETRY_BASE_MS = 700;
const CHUNK_RELOAD_KEY = "straitdesk-chunk-reload-v1";

function isChunkLoadError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return /Loading chunk|ChunkLoadError|Failed to fetch dynamically imported module/i.test(
      String(err),
    );
  }
  return (
    err.name === "ChunkLoadError" ||
    /Loading chunk|Failed to fetch dynamically imported module/i.test(err.message)
  );
}

/**
 * next/dynamic loader용 — dev HMR·OneDrive .next 지연 시 ChunkLoadError 완화.
 */
export function importWithChunkRetry<T>(factory: () => Promise<T>): () => Promise<T> {
  return () => {
    const attempt = (retry: number): Promise<T> =>
      factory().catch((err: unknown) => {
        if (!isChunkLoadError(err)) throw err;

        if (retry < CHUNK_RETRY_MAX) {
          const delay = CHUNK_RETRY_BASE_MS * (retry + 1);
          return new Promise<void>((resolve) => window.setTimeout(resolve, delay)).then(() =>
            attempt(retry + 1),
          );
        }

        if (typeof window !== "undefined") {
          try {
            if (sessionStorage.getItem(CHUNK_RELOAD_KEY) !== "1") {
              sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
              // 청크 재시도 리로드도 쓰던 지구본 중이면 랜딩으로 튕기지 않는다(2026-12-20).
              reloadPreservingGlobeSession();
              return new Promise(() => {});
            }
          } catch {
            /* ignore */
          }
        }

        throw err;
      });

    return attempt(0);
  };
}
