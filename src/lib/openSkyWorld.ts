/**
 * OpenSky **전 세계** 민항 스냅숏 1회 조회.
 *
 * 왜 이게 전 세계 층의 기본인가:
 *  - adsb.lol 은 반경 250NM 상한이라 원을 아무리 돌려도 지구를 못 덮는다(호출 한도도 하루 500회).
 *  - OpenSky `/states/all` 은 한 번에 전 세계를 준다(인증 시 4크레딧, 4,000/일 → 10분 주기면 576/일).
 *  - 이미 앱의 전역 조회가 같은 엔드포인트를 쓰고 있어 표기·파싱 규칙도 하나로 유지된다.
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
  /** OpenSky 가 알려 준 남은 크레딧 헤더 (없으면 null) */
  rateLimitRemaining: string | null;
  /** 실패 이유 — 성공하면 null. 응답 본문에 그대로 실어 운영에서 원인을 본다. */
  error: string | null;
};

export async function fetchOpenSkyWorldwideCivil(options: {
  credentials?: OpenSkyCredentials | null;
  max: number;
  timeoutMs?: number;
  cellDeg?: number;
  perCell?: number;
}): Promise<OpenSkyWorldResult> {
  const max = Math.max(1, Math.floor(options.max));
  if (!options.credentials?.clientId || !options.credentials.clientSecret) {
    return {
      aircraft: [],
      states: 0,
      status: null,
      rateLimitRemaining: null,
      error: "no-credentials",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    Math.max(5_000, options.timeoutMs ?? OPENSKY_WORLD_TIMEOUT_MS),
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
      options.credentials,
    );
    if (!response.ok) {
      return {
        aircraft: [],
        states: 0,
        status: response.status,
        rateLimitRemaining: response.headers.get("X-Rate-Limit-Remaining"),
        error: `http ${response.status}`,
      };
    }
    if (!authenticated) {
      return {
        aircraft: [],
        states: 0,
        status: response.status,
        rateLimitRemaining: response.headers.get("X-Rate-Limit-Remaining"),
        error: "unauthenticated",
      };
    }
    const payload = (await response.json()) as { states?: unknown; time?: number };
    const states = Array.isArray(payload.states) ? payload.states.length : 0;
    const rateLimitRemaining = response.headers.get("X-Rate-Limit-Remaining");
    const aircraft = parseOpenSkyTraffic(payload.states, {
      time: payload.time,
      max,
      thin: true,
      thinCellDeg: options.cellDeg ?? OPENSKY_WORLD_CELL_DEG,
      thinPerCell: options.perCell ?? OPENSKY_WORLD_PER_CELL,
    });
    if (aircraft.length === 0) {
      return { aircraft: [], states, status: response.status, rateLimitRemaining, error: "empty" };
    }
    return { aircraft, states, status: response.status, rateLimitRemaining, error: null };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return {
      aircraft: [],
      states: 0,
      status: null,
      rateLimitRemaining: null,
      error: aborted ? "timeout" : "network",
    };
  } finally {
    clearTimeout(timer);
  }
}
