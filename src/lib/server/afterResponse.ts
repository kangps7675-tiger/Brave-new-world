/**
 * 응답을 보낸 뒤에도 끝까지 돌아야 하는 작업을 런타임에 맡긴다.
 *
 * Vercel 서버리스 함수와 Cloudflare Workers는 응답이 나가면 그 요청의 실행을 멈출 수
 * 있다. `void promise`로 던져 둔 RSS 수집·번역·D1 저장은 그 순간 얼어붙고, 같은
 * 인스턴스의 다음 요청은 얼어 있는 약속을 기다리게 된다(2026-12-12 속보 무한 대기).
 *
 * Next 14에는 `after()`가 없으므로 두 런타임이 전역에 걸어 두는 요청 컨텍스트에서
 * `waitUntil`을 꺼내 쓴다. 꺼내는 방식은 각 공식 패키지와 같다.
 * - Vercel: `@vercel/functions`의 `waitUntil` → `globalThis[Symbol.for("@vercel/request-context")].get().waitUntil`
 * - OpenNext Cloudflare: `getCloudflareContext()` → `globalThis[Symbol.for("__cloudflare-context__")].ctx.waitUntil`
 * 둘 다 없으면(next dev, 테스트) 프로세스가 살아 있으니 그냥 돌게 둔다.
 */

type WaitUntil = (promise: Promise<unknown>) => void;

const VERCEL_REQUEST_CONTEXT = Symbol.for("@vercel/request-context");
const CLOUDFLARE_CONTEXT = Symbol.for("__cloudflare-context__");

type VercelRequestContext = { get?: () => { waitUntil?: WaitUntil } | undefined };
type CloudflareContext = { ctx?: { waitUntil?: WaitUntil } };

/** 지금 요청에 붙은 `waitUntil`. 없으면 null. */
export function runtimeWaitUntil(): WaitUntil | null {
  const scope = globalThis as unknown as Record<symbol, unknown>;
  try {
    const vercel = (scope[VERCEL_REQUEST_CONTEXT] as VercelRequestContext | undefined)?.get?.();
    if (vercel && typeof vercel.waitUntil === "function") return vercel.waitUntil.bind(vercel);
  } catch {
    // 요청 밖에서 부르면 컨텍스트가 없을 수 있다
  }
  const ctx = (scope[CLOUDFLARE_CONTEXT] as CloudflareContext | undefined)?.ctx;
  if (ctx && typeof ctx.waitUntil === "function") return ctx.waitUntil.bind(ctx);
  return null;
}

/**
 * 작업이 응답 뒤에도 끝까지 돌게 붙잡아 둔다. 실패는 여기서 삼킨다.
 * 반환값은 원래 약속 그대로라 호출하는 쪽은 결과를 계속 기다릴 수 있다.
 */
export function keepAliveAfterResponse<T>(task: Promise<T>): Promise<T> {
  const settled = task.then(
    () => undefined,
    () => undefined,
  );
  const waitUntil = runtimeWaitUntil();
  if (waitUntil) {
    try {
      waitUntil(settled);
    } catch {
      // 컨텍스트가 이미 닫힌 경우. 작업 자체는 그대로 둔다
    }
  }
  return task;
}
