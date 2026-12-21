/**
 * 전 세계 야경 GeoJSON 5개 파일(합계 약 17.4MB)의 «유휴 시간 분산 로드» 스케줄러.
 *
 * 초기 부팅 직후 첫 페인트·지도 로드가 끝난 뒤 `requestIdleCallback`(미지원 브라우저는
 * 짧은 setTimeout)으로 시작해, 파일 하나를 붙일 때마다 한 박자씩 쉬어 간다.
 * MapLibre 의 GeoJSON 소스는 URL 을 받으면 메인 스레드에서 JSON.parse 로 자료를 만들기
 * 때문에, 다섯 파일을 한꺼번에 요청하면 파싱이 한 덩어리로 몰려 긴 멈춤(longtask)이 된다.
 *
 * React 상태 갱신은 호출부(`useDeferredNightLights`)에서 `startTransition`으로 낮은
 * 우선순위로 넣는다. 이 모듈은 타이머·순서·취소만 순수하게 다룬다.
 */

import { runWhenIdle } from "@/lib/deferIdle";
import {
  NIGHT_LIGHTS_DEFERRED_ORDER,
  type NightLightsSourceKey,
} from "@/lib/nightLightsGlobal";

/** 첫 파일을 붙이기 전 유휴 대기 상한(ms). 부팅이 계속 바쁘면 이 시점에는 시작한다. */
export const NIGHT_LIGHTS_DEFERRED_FIRST_TIMEOUT_MS = 700;
/** 다음 파일을 붙이기 전 유휴 대기 상한(ms). 파일 사이 간격을 만든다. */
export const NIGHT_LIGHTS_DEFERRED_STEP_TIMEOUT_MS = 350;

export type NightLightsIdleScheduler = (task: () => void, timeoutMs: number) => () => void;

/**
 * 처음 보이는 줌이 낮은 파일부터 차례로 정렬한다(`NIGHT_LIGHTS_DEFERRED_ORDER`).
 * 목록에 없는 키는 뒤에 원래 순서대로 둔다.
 */
export function orderNightLightsForDeferredLoad(
  keys: readonly NightLightsSourceKey[],
): NightLightsSourceKey[] {
  const rank = new Map<NightLightsSourceKey, number>(
    NIGHT_LIGHTS_DEFERRED_ORDER.map((key, index) => [key, index]),
  );
  const fallback = NIGHT_LIGHTS_DEFERRED_ORDER.length;
  return keys
    .map((key, index) => ({ key, index }))
    .sort((a, b) => {
      const diff = (rank.get(a.key) ?? fallback) - (rank.get(b.key) ?? fallback);
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map((entry) => entry.key);
}

export type ScheduleNightLightsOptions = {
  firstTimeoutMs?: number;
  stepTimeoutMs?: number;
  /** 테스트에서 타이머 대신 끼워 넣는 스케줄러 */
  schedule?: NightLightsIdleScheduler;
};

/**
 * 키를 하나 붙일 때마다 `mount(key)`를 부르고, 남은 키가 있으면 유휴 시간을 기다려 다음 키로 넘어간다.
 * 반환한 함수는 아직 붙이지 않은 키의 예약을 취소한다(이미 붙인 키는 건드리지 않는다).
 */
export function scheduleNightLightsStages(
  keys: readonly NightLightsSourceKey[],
  mount: (key: NightLightsSourceKey) => void,
  options?: ScheduleNightLightsOptions,
): () => void {
  const schedule: NightLightsIdleScheduler = options?.schedule ?? runWhenIdle;
  const firstTimeoutMs = options?.firstTimeoutMs ?? NIGHT_LIGHTS_DEFERRED_FIRST_TIMEOUT_MS;
  const stepTimeoutMs = options?.stepTimeoutMs ?? NIGHT_LIGHTS_DEFERRED_STEP_TIMEOUT_MS;
  const queue = [...keys];
  let cancelled = false;
  let cancelScheduled: (() => void) | null = null;

  const step = () => {
    if (cancelled) return;
    const key = queue.shift();
    if (key === undefined) return;
    mount(key);
    if (cancelled || queue.length === 0) return;
    cancelScheduled = schedule(step, stepTimeoutMs);
  };

  if (queue.length > 0) cancelScheduled = schedule(step, firstTimeoutMs);

  return () => {
    cancelled = true;
    cancelScheduled?.();
    cancelScheduled = null;
  };
}
