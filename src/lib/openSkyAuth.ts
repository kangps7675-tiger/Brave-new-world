const OPENSKY_TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";

const TOKEN_REFRESH_MARGIN_MS = 30_000;
/**
 * 토큰 발급이 네트워크로 실패하면 잠시 건너뛴다.
 *
 * 클라우드 회선에서 auth.opensky-network.org 가 막히면 토큰 요청 하나가 8초를 잡아먹고
 * 그 뒤 데이터 요청도 같이 죽는다. 요청마다 8초를 다시 버리지 않도록 실패를 기억한다.
 */
export const TOKEN_NETWORK_COOLDOWN_MS = 5 * 60_000;

export type OpenSkyCredentials = { clientId: string; clientSecret: string };

type CachedToken = { accessToken: string; expiresAt: number; key: string };
type OpenSkyTokenResponse = { access_token?: string; expires_in?: number };

let cachedToken: CachedToken | null = null;
let pendingToken: { key: string; promise: Promise<string | null> } | null = null;
/** 토큰 엔드포인트에 닿지 못한 시각(epoch ms) — 이 시각까지는 OAuth 를 건너뛴다 */
let tokenUnreachableUntil = 0;

/** 마지막 토큰 요청이 어떻게 끝났는지 — 데이터 요청이 죽었을 때 토큰 단계 탓인지 가르는 단서 */
let lastTokenNote: string | null = null;

/** 마지막 토큰 요청의 실패 이유. 성공했으면 null */
export function lastOpenSkyTokenNote(): string | null {
  return lastTokenNote;
}

/** 연결 오류에서 `ENOTFOUND`·`UND_ERR_CONNECT_TIMEOUT` 같은 원인 코드를 뽑는다 */
export function describeFetchError(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const cause = (error as Error & { cause?: unknown }).cause;
  const code =
    cause && typeof cause === "object" && "code" in cause
      ? String((cause as { code?: unknown }).code)
      : null;
  return code ? `${error.name}/${code}` : error.name;
}

/** Vercel/Next 처럼 환경변수에서 읽는 경우. 크론 워커는 값을 직접 넘긴다(바인딩). */
export function openSkyCredentialsFromEnv(): OpenSkyCredentials | null {
  const clientId = process.env.OPENSKY_CLIENT_ID?.trim();
  const clientSecret = process.env.OPENSKY_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function credentials(override?: OpenSkyCredentials | null): OpenSkyCredentials | null {
  if (override) {
    return override.clientId.trim() && override.clientSecret.trim()
      ? { clientId: override.clientId.trim(), clientSecret: override.clientSecret.trim() }
      : null;
  }
  return openSkyCredentialsFromEnv();
}

async function requestToken(
  forceRefresh: boolean,
  override?: OpenSkyCredentials | null,
): Promise<string | null> {
  const auth = credentials(override);
  if (!auth) return null;
  const key = auth.clientId;
  const now = Date.now();
  if (!forceRefresh && cachedToken?.key === key && cachedToken.expiresAt > now) {
    return cachedToken.accessToken;
  }
  if (!forceRefresh && pendingToken?.key === key) return pendingToken.promise;
  // 최근에 토큰 서버에 닿지 못했다면 이번에는 부르지 않는다 — 익명 경로로 바로 넘어간다.
  if (!forceRefresh && tokenUnreachableUntil > now) return null;

  const request = (async () => {
    let response: Response;
    try {
      response = await fetch(OPENSKY_TOKEN_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: auth.clientId,
          client_secret: auth.clientSecret,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
    } catch (error) {
      tokenUnreachableUntil = Date.now() + TOKEN_NETWORK_COOLDOWN_MS;
      lastTokenNote = `token ${describeFetchError(error)}`;
      throw error;
    }
    if (!response.ok) {
      lastTokenNote = `token http ${response.status}`;
      throw new Error(`OpenSky OAuth HTTP ${response.status}`);
    }
    const payload = (await response.json()) as OpenSkyTokenResponse;
    if (!payload.access_token) throw new Error("OpenSky OAuth response missing access_token");
    const lifetimeMs = Math.max(60, payload.expires_in ?? 1_800) * 1_000;
    lastTokenNote = null;
    cachedToken = {
      accessToken: payload.access_token,
      expiresAt: Date.now() + lifetimeMs - TOKEN_REFRESH_MARGIN_MS,
      key,
    };
    return payload.access_token;
  })();

  pendingToken = { key, promise: request };
  try {
    return await request;
  } finally {
    if (pendingToken?.promise === request) pendingToken = null;
  }
}

export type OpenSkyFetchResult = { response: Response; authenticated: boolean };

/**
 * Fetch OpenSky with a cached OAuth token, retrying once when the token expires.
 *
 * `credentialsOverride` 가 있으면 환경변수 대신 그 값을 쓴다 — Cloudflare Worker 는
 * `process.env` 가 비어 있어 바인딩(secret)을 직접 넘겨야 한다.
 */
export async function fetchOpenSky(
  url: string,
  init: RequestInit = {},
  credentialsOverride?: OpenSkyCredentials | null,
): Promise<OpenSkyFetchResult> {
  let token: string | null = null;
  try {
    token = await requestToken(false, credentialsOverride);
  } catch {
    // Keep the public anonymous endpoint available if OAuth is temporarily down.
  }

  const send = (accessToken: string | null) => {
    const headers = new Headers(init.headers);
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    return fetch(url, { ...init, headers });
  };

  let response = await send(token);
  if (token && response.status === 401) {
    cachedToken = null;
    try {
      token = await requestToken(true, credentialsOverride);
    } catch {
      token = null;
    }
    response = await send(token);
  }
  return { response, authenticated: Boolean(token) };
}

export function resetOpenSkyAuthForTests() {
  cachedToken = null;
  pendingToken = null;
  tokenUnreachableUntil = 0;
  lastTokenNote = null;
}
