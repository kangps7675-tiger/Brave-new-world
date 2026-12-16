/**
 * 부팅 직후 굵은 레이어 커밋을 프레임 단위로 벌린다.
 *
 * 로딩 화면이 걷히는 순간에는 수신함 목록·도크·지구본 레이어가 같은 프레임에
 * 몰린다. 그 위에 ADS-B(수백 기)·AIS(수백 척)·민항기 같은 응답이 같은 틱에
 * 도착하면, GeoJSON을 만들고 지도 소스를 갈아 끼우는 일이 한 커밋에 겹친다.
 *
 * 여기서 하는 일은 하나다 — **각 레이어의 첫 커밋만** 조금씩 늦춰 서로 다른
 * 프레임에 앉힌다. 두 번째 폴링부터는 그대로 즉시 반영한다(최신 위치가 늦게
 * 뜨면 안 된다).
 */

/** 레이어 사이 간격(ms) */
export const LIVE_LAYER_STAGGER_STEP_MS = 140;
/** 첫 커밋을 늦추는 상한(ms) — 이보다 뒤로 밀지 않는다 */
export const LIVE_LAYER_STAGGER_MAX_MS = 900;

/** 첫 커밋 순서 — 가벼운 것부터, 큰 지도 갱신은 뒤로 */
export const LIVE_LAYER_ORDER = [
  "carriers",
  "disguised",
  "mil",
  "civ",
  "ais",
  "telegram",
  "firms",
] as const;

export type LiveLayerKey = (typeof LIVE_LAYER_ORDER)[number];

/** 그 레이어의 첫 커밋을 몇 ms 뒤로 미룰지 */
export function liveLayerStaggerDelay(
  key: LiveLayerKey,
  step: number = LIVE_LAYER_STAGGER_STEP_MS,
  max: number = LIVE_LAYER_STAGGER_MAX_MS,
): number {
  const index = LIVE_LAYER_ORDER.indexOf(key);
  if (index < 0) return 0;
  const gap = Math.max(0, step);
  return Math.min(Math.max(0, max), index * gap);
}

export type CommitScheduler = (run: () => void, delayMs: number) => void;

const defaultSchedule: CommitScheduler = (run, delayMs) => {
  if (typeof window === "undefined") {
    run();
    return;
  }
  window.setTimeout(run, Math.max(0, delayMs));
};

/**
 * 한 레이어의 첫 커밋만 미루는 문. 두 번째부터는 그대로 통과시킨다.
 * 스케줄러를 주입할 수 있어 타이머 없이 시험할 수 있다.
 */
export function createFirstCommitGate(
  key: LiveLayerKey,
  schedule: CommitScheduler = defaultSchedule,
  step: number = LIVE_LAYER_STAGGER_STEP_MS,
  max: number = LIVE_LAYER_STAGGER_MAX_MS,
): (commit: () => void) => void {
  let used = false;
  const delay = liveLayerStaggerDelay(key, step, max);
  return (commit) => {
    if (used) {
      commit();
      return;
    }
    used = true;
    if (delay <= 0) {
      schedule(commit, 0);
      return;
    }
    schedule(commit, delay);
  };
}
