/**
 * VIINA 사건 점 재생 — 사흘치 점을 오래된 날부터 하루씩 터뜨려 보여 준다.
 *
 * 계산만 한다(점마다 언제 터지는지, 지금 시각의 지도 페인트 식, 지금이 며칠째인지).
 * 지도에 칠하는 일은 `ViinaReplayController`가 한다.
 *
 * 말하는 범위: VIINA의 날짜는 보도일이라 하루 안의 순서를 모른다. 같은 날의 점은 그 날 구간 안에서
 * 위치로 정한 고정 난수 순서로 터진다. 재생이 보여 주는 것은 날짜 순서와 하루치 규모까지다.
 */

export const REPLAY_DAY_MS = 2_600;
/** 마지막 날이 끝난 뒤 잠깐 머무는 시간 */
export const REPLAY_TAIL_MS = 700;
/** 날마다 구간 앞쪽에 비워 두는 시간. 날이 바뀐 것이 읽히게 한다 */
const DAY_LEAD_MS = 400;
/** 점 하나가 터지며 커졌다 가라앉는 시간 */
export const REPLAY_POP_MS = 520;
/** 큰 점 둘레로 번지는 링의 수명 */
export const REPLAY_RING_MS = 900;
/** 날마다 링을 달 점의 수(기사 많은 순) */
export const REPLAY_RING_PER_DAY = 60;

export const REPLAY_BASE_RADIUS: ReadonlyArray<readonly [number, number]> = [
  [2, 1.4],
  [5, 2.6],
  [8, 4.2],
  [12, 6.5],
];

/** 위치에서 0~1 사이 고정 난수를 뽑는다. 서버·브라우저·재생 회차가 모두 같다 */
export function replaySeed(lat: number, lng: number): number {
  const x = Math.sin(lat * 12.9898 + lng * 78.233) * 43_758.5453;
  return x - Math.floor(x);
}

/** 재생 시작에서 이 점이 터지기까지의 시간(ms). age 0이 가장 새 날이고 가장 늦게 터진다 */
export function replayRevealMs(age: number, windowDays: number, seed: number): number {
  const dayStart = Math.max(0, windowDays - 1 - age) * REPLAY_DAY_MS;
  return Math.round(dayStart + DAY_LEAD_MS + seed * (REPLAY_DAY_MS - DAY_LEAD_MS - 900));
}

export function replayTotalMs(windowDays: number): number {
  return Math.max(1, windowDays) * REPLAY_DAY_MS + REPLAY_TAIL_MS;
}

/** 지금이 오래된 날부터 몇 번째 날인가(0부터). 끝났으면 null */
export function replayDayIndexAt(elapsedMs: number, windowDays: number): number | null {
  if (!(elapsedMs >= 0) || elapsedMs >= replayTotalMs(windowDays)) return null;
  return Math.min(windowDays - 1, Math.floor(elapsedMs / REPLAY_DAY_MS));
}

function addDays(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

/** 재생 중인 날짜(YYYY-MM-DD). dayIndex 0이 가장 오래된 날이다 */
export function replayDayLabel(latestDay: string, windowDays: number, dayIndex: number): string {
  return addDays(latestDay, -(windowDays - 1 - dayIndex));
}

type Expr = unknown[];

const dtExpr = (t: number): Expr => ["-", Math.round(t), ["get", "rt"]];

/** 터지는 순간 커졌다가 가라앉는 배율. 터지기 전에는 0 */
function popExpr(t: number, reduced: boolean): Expr | number {
  if (reduced) return ["case", ["<", dtExpr(t), 0], 0, 1];
  return ["case", ["<", dtExpr(t), 0], 0, ["<", dtExpr(t), REPLAY_POP_MS], ["interpolate", ["linear"], dtExpr(t), 0, 4.2, REPLAY_POP_MS, 1], 1];
}

/** 지금 시각 t에서 점 레이어에 칠할 페인트. 터지기 전 점은 안 보이고, 터진 직후 흰색으로 커진다 */
export function replayDotPaint(t: number, options: { reduced?: boolean } = {}) {
  const reduced = options.reduced === true;
  const pop = popExpr(t, reduced);
  return {
    "circle-radius": ["interpolate", ["linear"], ["zoom"], ...REPLAY_BASE_RADIUS.flatMap(([z, r]) => [z, ["*", r, pop]])],
    "circle-opacity": ["case", ["<", dtExpr(t), 0], 0, ["get", "opacity"]],
    "circle-color": reduced
      ? ["get", "color"]
      : ["case", ["all", [">=", dtExpr(t), 0], ["<", dtExpr(t), 420]], "#ffffff", ["get", "color"]],
  };
}

/** 큰 점 둘레로 번지는 링의 페인트 */
export function replayRingPaint(t: number) {
  return {
    "circle-radius": ["case", ["<", dtExpr(t), 0], 0, ["interpolate", ["linear"], dtExpr(t), 0, 4, REPLAY_RING_MS, 34]],
    "circle-stroke-opacity": [
      "case",
      ["<", dtExpr(t), 0],
      0,
      ["<", dtExpr(t), REPLAY_RING_MS],
      ["*", 0.9, ["-", 1, ["/", dtExpr(t), REPLAY_RING_MS]]],
      0,
    ],
  };
}

/** 콜아웃 글은 그 점이 터진 뒤에만 보인다 */
export function replayCalloutPaint(t: number) {
  return { "text-opacity": ["case", ["<", dtExpr(t), 0], 0, 1] };
}
