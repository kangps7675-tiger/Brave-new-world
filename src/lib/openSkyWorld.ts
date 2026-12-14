/**
 * OpenSky **전 세계** 민항 스냅숏 1회 조회.
 *
 * 왜 이게 전 세계 층의 기본인가:
 *  - adsb.lol 은 반경 250NM 상한이라 원을 아무리 돌려도 지구를 못 덮는다(호출 한도도 하루 500회).
 *  - OpenSky `/states/all` 은 한 번에 전 세계를 준다(익명 4크레딧, 인증 시 4,000/일).
 *  - 이미 앱의 전역 조회가 같은 엔드포인트를 쓰고 있어 표기·파싱 규칙도 하나로 유지된다.
 *
 * 자격증명 없이 먼저 부른다. OpenSky 는 익명 조회도 열려 있는데, OAuth 토큰 왕복은
 * 망에 따라 수 초를 잡아먹고(일부 클라우드 egress 에서는 그 사이 전세계 응답이 잘린다)
 * 실제로 이 앱의 운영 로그는 계속 `timeout` 이었다. 익명 요청 한 번이면 토큰 왕복이 없다.
 * 익명이 거절(401/403)되거나 한도(429)에 걸릴 때만 자격증명을 붙여 다시 부른다.
 *
 * 여기는 순수 HTTP/파싱만 둔다 — Vercel(환경변수)과 크론 워커(바인딩)가 같은 함수를 쓴다.
 */

import type { MilitaryAircraft } from "../data/geoTypes";
// 크론 워커도 이 모듈을 그대로 번들한다 — `@/` 대신 상대 경로를 써야 워커 tsconfig 에서도 풀린다.
import { fetchOpenSky, type OpenSkyCredentials } from "./openSkyAuth";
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
};

type AttemptResult = Omit<OpenSkyWorldResult, "authenticated">;

const EMPTY: AttemptResult = {
  aircraft: [],
  states: 0,
  status: null,
  rateLimitRemaining: null,
  error: null,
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
      return { ...EMPTY, states, status: response.status, rateLimitRemaining, error: "empty" };
    }
    return { aircraft, states, status: response.status, rateLimitRemaining, error: null };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ...EMPTY, error: aborted ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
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

  const anonymous = await attemptOpenSkyWorldwide(null, attemptOptions);
  if (!anonymous.error) return { ...anonymous, authenticated: false };

  // 익명이 거절·한도면 자격증명으로 한 번 더. 그 밖(타임아웃·네트워크)은 같은 망 문제라
  // 한 번 더 불러도 결과가 같다 — 시간만 버린다.
  const retryWithCredentials =
    credentials != null && (anonymous.status === 401 || anonymous.status === 403 || anonymous.status === 429);
  if (retryWithCredentials) {
    const authenticated = await attemptOpenSkyWorldwide(credentials, attemptOptions);
    if (!authenticated.error) return { ...authenticated, authenticated: true };
    // 둘 다 실패 — 자격증명 쪽 이유를 남긴다(익명 거절은 대개 같은 사유다).
    return { ...authenticated, authenticated: true };
  }
  return { ...anonymous, authenticated: false };
}
