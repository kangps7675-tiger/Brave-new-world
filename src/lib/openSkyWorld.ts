/**
 * OpenSky **전 세계** 민항 스냅숏 1회 조회.
 *
 * 왜 이게 전 세계 층의 기본인가:
 *  - adsb.lol 은 반경 250NM 상한이라 원을 아무리 돌려도 지구를 못 덮는다(호출 한도도 하루 500회).
 *  - OpenSky `/states/all` 은 한 번에 전 세계를 준다(익명 4크레딧, 인증 시 4,000/일).
 *  - 이미 앱의 전역 조회가 같은 엔드포인트를 쓰고 있어 표기·파싱 규칙도 하나로 유지된다.
 *
 * 자격증명이 있으면 **먼저** OAuth 로 부른다. 예전에는 익명을 먼저 부르고 401·403·429 일 때만
 * 자격증명으로 다시 쐈는데, 그 순서에는 두 가지 손해가 있었다:
 *  - 익명은 요청당 25초를 기다린 뒤에야 거절당한다 — 사용자는 그 동안 빈 지구본을 본다.
 *  - 익명이 **타임아웃·네트워크 오류**로 죽으면 자격증명 재시도 조건에 걸리지 않아
 *    (401·403·429 만 해당) 설정해 둔 OAuth 키가 아예 쓰이지 않았다. 운영 로그의
 *    `openskyNote: network` 가 그 상태다 — 익명이 막히고 OAuth 는 시도조차 안 됐다.
 *
 * 그래서 지금은 자격증명이 있으면 OAuth 가 1순위, 익명은 거절(401·403·429)당했을 때의
 * 보루다. 네트워크 오류 뒤에는 익명으로 한 번 더 부르지 않는다 — 같은 망이 끊긴 것이라
 * 25초를 또 버릴 뿐이다(워커·라우트 모두 이 함수 하나를 쓴다).
 *
 * 여기는 순수 HTTP·파싱만 둔다 — Vercel(환경변수)과 크론 워커(바인딩)가 같은 함수를 쓴다.
 */

import type { MilitaryAircraft } from "../data/geoTypes";
// 크론 워커도 이 모듈을 그대로 번들한다 — `@/` 대신 상대 경로를 써야 워커 tsconfig 에서도 풀린다.
import {
  describeFetchError,
  fetchOpenSky,
  lastOpenSkyTokenNote,
  type OpenSkyCredentials,
} from "./openSkyAuth";
import { openSkyWorldwideUrl, parseOpenSkyTraffic } from "./openSkyTraffic";

/** 전세계 응답은 1만 대 남짓·수 MB 라 짧게 끊으면 늘 타임아웃이다(라이브에서 18초로는 못 받았다). */
export const OPENSKY_WORLD_TIMEOUT_MS = 25_000;
/** 전역뷰에서 대양·남반구가 비지 않게 셀을 촘촘히 */
export const OPENSKY_WORLD_CELL_DEG = 5;
export const OPENSKY_WORLD_PER_CELL = 30;

export type OpenSkyWorldResult = {
  aircraft: MilitaryAircraft[];
  /** 응답에 들어 있던 원본 state 수 (얇히기 전) */
  states: number;
  status: number | null;
  /** OAuth 자격증명으로 받았는가 (익명이면 false) */
  authenticated: boolean;
  /** OpenSky 가 알려 준 남은 크레딧 헤더 (없으면 null) */
  rateLimitRemaining: string | null;
  /** 실패 이유 — 성공하면 null. 응답 본문에 그대로 실어 운영에서 원인을 본다. */
  error: string | null;
  /** 연결이 죽었을 때의 원인 코드와 토큰 단계 메모 — 타임아웃인지 DNS인지 토큰인지 운영에서 가른다 */
  detail?: string | null;
};

type AttemptResult = Omit<OpenSkyWorldResult, "authenticated"> & {
  /** 이 시도에 OAuth 토큰이 실제로 실렸는가 */
  authenticated: boolean;
};

const EMPTY: AttemptResult = {
  aircraft: [],
  states: 0,
  status: null,
  rateLimitRemaining: null,
  error: null,
  authenticated: false,
};

async function attemptOpenSkyWorldwide(
  credentials: OpenSkyCredentials | null,
  options: { max: number; timeoutMs: number; cellDeg?: number; perCell?: number },
): Promise<AttemptResult> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    Math.max(5_000, options.timeoutMs),
  );
  try {
    const { response, authenticated } = await fetchOpenSky(
      openSkyWorldwideUrl(),
      {
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "User-Agent": "StraitDesk/1.0 OpenSky worldwide traffic",
        },
        signal: controller.signal,
      },
      credentials,
    );
    const rateLimitRemaining = response.headers.get("X-Rate-Limit-Remaining");
    if (!response.ok) {
      return {
        ...EMPTY,
        status: response.status,
        rateLimitRemaining,
        authenticated,
        error: `http ${response.status}${authenticated ? "" : " (anonymous)"}`,
      };
    }
    const payload = (await response.json()) as { states?: unknown; time?: number };
    const states = Array.isArray(payload.states) ? payload.states.length : 0;
    const aircraft = parseOpenSkyTraffic(payload.states, {
      time: payload.time,
      max: options.max,
      thin: true,
      thinCellDeg: options.cellDeg ?? OPENSKY_WORLD_CELL_DEG,
      thinPerCell: options.perCell ?? OPENSKY_WORLD_PER_CELL,
    });
    if (aircraft.length === 0) {
      return {
        ...EMPTY,
        states,
        status: response.status,
        rateLimitRemaining,
        authenticated,
        error: "empty",
      };
    }
    return { aircraft, states, status: response.status, rateLimitRemaining, authenticated, error: null };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return {
      ...EMPTY,
      // 연결이 끊긴 경우엔 토큰이 실렸는지 알 수 없다 — 설정 기준으로 남긴다(로그용).
      authenticated: credentials != null,
      error: aborted ? "timeout" : "network",
      detail: [describeFetchError(error), lastOpenSkyTokenNote()].filter(Boolean).join("; "),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 거절된 응답 상태 — 이때만 다른 자격으로 한 번 더 불러 볼 값이 있다 */
function worthAnotherIdentity(status: number | null): boolean {
  return status === 401 || status === 403 || status === 429;
}

export async function fetchOpenSkyWorldwideCivil(options: {
  credentials?: OpenSkyCredentials | null;
  max: number;
  timeoutMs?: number;
  cellDeg?: number;
  perCell?: number;
}): Promise<OpenSkyWorldResult> {
  const max = Math.max(1, Math.floor(options.max));
  const attemptOptions = {
    max,
    timeoutMs: Math.max(5_000, options.timeoutMs ?? OPENSKY_WORLD_TIMEOUT_MS),
    cellDeg: options.cellDeg,
    perCell: options.perCell,
  };
  const credentials =
    options.credentials?.clientId?.trim() && options.credentials.clientSecret?.trim()
      ? options.credentials
      : null;

  // 자격증명이 있으면 1순위. 토큰을 못 받아 익명으로 나간 경우(authenticated=false)는
  // 401 재시도 로직이 처리한다.
  if (credentials) {
    const authenticated = await attemptOpenSkyWorldwide(credentials, attemptOptions);
    if (!authenticated.error) return authenticated;
    if (!worthAnotherIdentity(authenticated.status)) {
      // 타임아웃·네트워크·빈 응답 — 자격을 바꿔도 같은 망이다.
      return authenticated;
    }
    const anonymous = await attemptOpenSkyWorldwide(null, attemptOptions);
    if (!anonymous.error) return { ...anonymous, authenticated: false };
    // 둘 다 거절 — 자격증명 쪽 이유를 남긴다(OAuth 키가 거절당한 것이 더 중요한 단서다).
    return authenticated;
  }

  const anonymous = await attemptOpenSkyWorldwide(null, attemptOptions);
  return { ...anonymous, authenticated: false };
}
