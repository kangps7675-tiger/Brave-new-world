/**
 * R2에 보관한 원본 파일(PDF)을 **Workers 바인딩이 없는 런타임**에서 읽는 길.
 *
 * 원래 이 파일들은 cron 워커가 R2(`DATA_BUCKET`)에 넣고, Workers(OpenNext)에서는
 * `env.DATA_BUCKET.get(key)` 바인딩으로 바로 꺼낸다. 그런데 본진 UI는 Vercel에서 돌고
 * Vercel에는 바인딩이 없어서, 지금까지 `fileAvailable: true`인 문서도 전부 404였다.
 *
 * 그래서 바인딩이 없을 때는 Cloudflare REST API의 R2 객체 조회를 쓴다.
 *   GET https://api.cloudflare.com/client/v4/accounts/{account}/r2/buckets/{bucket}/objects/{key}
 * (https://developers.cloudflare.com/api/resources/r2/subresources/buckets/subresources/objects/methods/get/)
 *
 * 필요한 환경변수
 *  - `CLOUDFLARE_ACCOUNT_ID` — D1 HTTP 폴백과 같은 계정 id
 *  - 버킷 이름 — `CLOUDFLARE_R2_BUCKET` 또는 `R2_DATA_BUCKET`, 없으면 wrangler.jsonc의 기본값
 *  - 토큰 — `CLOUDFLARE_R2_API_TOKEN` → `CLOUDFLARE_D1_API_TOKEN` → `CLOUDFLARE_API_TOKEN` 순
 *
 * ⚠️ R2 객체 조회는 토큰에 `Workers R2 Storage Read` 계열 권한이 있어야 한다(위 문서의
 * Accepted token permissions). D1만 권한을 준 토큰으로는 403이 오고, 그때 이 폴백은
 * 실패한다 — Vercel에는 R2 읽기 권한 토큰을 따로 넣어야 한다. 권한이 없을 때를 조용히
 * 넘기지 않고 오류로 돌려주는 이유가 그것이다(호출측이 로그를 남긴다).
 */

/** wrangler.jsonc `r2_buckets[0].bucket_name`과 같은 값 */
export const DEFAULT_R2_BUCKET = "conflict-view-data";

/** 토큰을 찾는 순서. 앞에 있는 것이 이기고, 어느 것을 썼는지 로그에 남긴다. */
export const R2_TOKEN_ENVS = ["CLOUDFLARE_R2_API_TOKEN", "CLOUDFLARE_D1_API_TOKEN", "CLOUDFLARE_API_TOKEN"] as const;

export type R2RestConfig = {
  accountId: string;
  bucketName: string;
  apiToken: string;
  /** 어느 환경변수의 토큰을 썼는지(값은 담지 않는다 — 로그용) */
  tokenEnv: string;
};

type EnvLike = Record<string, string | undefined>;

function firstSet(env: EnvLike, names: readonly string[]): { value: string; name: string } | null {
  for (const name of names) {
    const value = env[name]?.trim();
    if (value) return { value, name };
  }
  return null;
}

/** 계정 id와 토큰이 둘 다 있어야 켜진다. 없으면 null(호출측이 404 + 로그). */
export function r2RestConfig(env: EnvLike = process.env): R2RestConfig | null {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  if (!accountId) return null;
  const token = firstSet(env, R2_TOKEN_ENVS);
  if (!token) return null;
  const bucket = firstSet(env, ["CLOUDFLARE_R2_BUCKET", "R2_DATA_BUCKET"]);
  return {
    accountId,
    bucketName: bucket?.value ?? DEFAULT_R2_BUCKET,
    apiToken: token.value,
    tokenEnv: token.name,
  };
}

/**
 * 객체 키 → URL 경로. Cloudflare 문서상 키 안의 `/`는 **문자 그대로** 보내야 하고
 * (`%2F` 금지), 나머지 예약 문자만 퍼센트 인코딩한다.
 */
export function r2ObjectPath(key: string): string {
  return key.split("/").map((segment) => encodeURIComponent(segment)).join("/");
}

export function r2ObjectUrl(config: R2RestConfig, key: string): string {
  const account = encodeURIComponent(config.accountId);
  const bucket = encodeURIComponent(config.bucketName);
  return `https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${bucket}/objects/${r2ObjectPath(key)}`;
}

export type R2ObjectRead =
  | {
      kind: "object";
      /** 200(전체) 또는 206(부분 — 브라우저 PDF 뷰어의 Range 요청) */
      status: number;
      /** metadataOnly로 읽었으면 null */
      body: ReadableStream<Uint8Array> | null;
      contentLength: string | null;
      contentRange: string | null;
    }
  | { kind: "missing" }
  | { kind: "error"; status: number; message: string };

export type ReadR2Options = {
  /** 브라우저가 보낸 Range 헤더를 그대로 넘긴다(모바일 PDF 뷰어가 부분 요청을 쓴다) */
  range?: string | null;
  /** 파일을 받지 않고 있는지만 확인(HEAD 응답용). 본문은 즉시 버린다. */
  metadataOnly?: boolean;
  /**
   * 이 시간(ms) 안에 응답 머리와 본문까지 다 못 받으면 끊는다. 없으면 시한 없이 기다린다.
   * 시한이 없던 때는 Cloudflare 응답이 멈추면 Vercel 함수가 300초를 다 채우고 끊겼다(2027-01-02).
   * 같은 신호가 본문 스트림에도 걸리므로, 본문을 나중에 읽어도 이 시한 안에서만 읽힌다.
   */
  timeoutMs?: number;
  /** 테스트용 주입 */
  fetchImpl?: typeof fetch;
};

function isAbortError(e: unknown): boolean {
  const name = e && typeof e === "object" && "name" in e ? (e as { name?: unknown }).name : undefined;
  return name === "AbortError" || name === "TimeoutError";
}

async function cancelBody(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    /* 이미 닫힌 스트림 */
  }
}

/** Cloudflare 오류 응답에서 사람이 읽을 문구만 뽑는다(토큰은 응답에 없다). */
async function errorMessageOf(res: Response): Promise<string> {
  let text = "";
  try {
    text = await res.text();
  } catch {
    return "";
  }
  try {
    const json = JSON.parse(text) as { errors?: Array<{ code?: number; message?: string }> };
    const msg = (json.errors ?? [])
      .map((e) => [e.code, e.message].filter((v) => v !== undefined && v !== "").join(" "))
      .filter(Boolean)
      .join("; ");
    if (msg) return msg;
  } catch {
    /* JSON이 아니면 아래에서 잘라 쓴다 */
  }
  return text.trim().slice(0, 200);
}

/** R2 객체 하나를 읽는다. 404는 missing, 그 밖의 실패는 error로 갈라 호출측이 다르게 다루게 한다. */
export async function readR2Object(
  config: R2RestConfig,
  key: string,
  options: ReadR2Options = {},
): Promise<R2ObjectRead> {
  const doFetch = options.fetchImpl ?? fetch;
  const headers = new Headers({
    Authorization: `Bearer ${config.apiToken}`,
    Accept: "application/octet-stream",
  });
  if (options.range) headers.set("Range", options.range);

  // AbortSignal.timeout은 unref 타이머라 테스트 러너에서 안 울릴 수 있어 setTimeout으로 건다(저장소 다른 곳과 같은 꼴).
  // 본문을 다 읽을 때까지 살아 있어야 하므로 본문을 넘길 때는 타이머를 지우지 않는다(끝난 요청을 끊는 건 해가 없다).
  const controller = options.timeoutMs !== undefined && options.timeoutMs > 0 ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), options.timeoutMs) : undefined;
  const done = () => {
    if (timer !== undefined) clearTimeout(timer);
  };

  let res: Response;
  try {
    res = await doFetch(r2ObjectUrl(config, key), {
      method: "GET",
      headers,
      cache: "no-store",
      signal: controller?.signal,
    });
  } catch (e) {
    done();
    if (controller?.signal.aborted || isAbortError(e)) {
      return { kind: "error", status: 0, message: `timeout after ${options.timeoutMs}ms` };
    }
    return { kind: "error", status: 0, message: e instanceof Error ? e.message : String(e) };
  }

  if (res.status === 404) {
    done();
    await cancelBody(res);
    return { kind: "missing" };
  }
  if (!res.ok) {
    const message = await errorMessageOf(res);
    done();
    return { kind: "error", status: res.status, message };
  }

  const read: R2ObjectRead = {
    kind: "object",
    status: res.status,
    body: options.metadataOnly ? null : res.body,
    contentLength: res.headers.get("content-length"),
    contentRange: res.headers.get("content-range"),
  };
  if (options.metadataOnly) {
    done();
    await cancelBody(res);
  }
  return read;
}
