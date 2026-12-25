import { GRID_TYPES, type GridShard, type GridType } from "./grid";

/**
 * 지구본에 찍는 VIINA 최근 사건 점.
 *
 * 월별 격자(`grid.ts`)에서 자료가 닿은 마지막 날부터 거꾸로 3일(72시간)을 뽑는다.
 * VIINA의 날짜는 보도일이라 시각은 모르고 하루 단위다. 그래서 "72시간"은 마지막 날 포함 3일이다.
 * 위치가 주·군 단위로 뭉개진 사건(precise가 아님)은 한 점에 쌓여 보이므로 뺀다.
 * 화면 렌더링 전용이다(`viinaPolicy.ts`). 이 목록을 공개 API로 내보내지 않는다.
 */

export const VIINA_DOT_WINDOW_DAYS = 3;
/** 한 번에 내려보내는 점 상한(시작값). 넘으면 최신·기사 많은 순으로 남긴다. */
export const VIINA_DOT_MAX = 1500;

export type ViinaDot = {
  lat: number;
  lng: number;
  /** 0 = 자료가 닿은 마지막 날, 1 = 하루 전, 2 = 이틀 전 */
  age: number;
  day: string;
  types: GridType[];
  reports: number;
};

export type ViinaRecentDots = {
  /** 자료가 닿은 마지막 날(YYYY-MM-DD). 점이 하나도 없으면 null */
  latestDay: string | null;
  /** 창에 든 날짜들(최신이 앞) */
  days: string[];
  dots: ViinaDot[];
  /** 상한에 걸려 버려진 점이 있는지 */
  truncated: boolean;
};

const dayKey = (month: string, day: number) => `${month}-${String(day).padStart(2, "0")}`;

function addDays(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

export function recentViinaDots(
  shards: readonly GridShard[],
  options: { windowDays?: number; max?: number } = {},
): ViinaRecentDots {
  const windowDays = options.windowDays ?? VIINA_DOT_WINDOW_DAYS;
  const max = options.max ?? VIINA_DOT_MAX;

  let latest: string | null = null;
  for (const shard of shards) {
    for (const r of shard.rows) {
      if (!r.precise || r.mask === 0) continue;
      const d = dayKey(shard.month, r.day);
      if (latest == null || d > latest) latest = d;
    }
  }
  if (latest == null) return { latestDay: null, days: [], dots: [], truncated: false };

  const days = Array.from({ length: windowDays }, (_, i) => addDays(latest as string, -i));
  const ageOf = new Map(days.map((d, i) => [d, i]));
  const dots: ViinaDot[] = [];
  for (const shard of shards) {
    for (const r of shard.rows) {
      if (!r.precise || r.mask === 0) continue;
      const d = dayKey(shard.month, r.day);
      const age = ageOf.get(d);
      if (age == null) continue;
      const types = GRID_TYPES.filter((_, i) => (r.mask & (1 << i)) !== 0);
      dots.push({ lat: r.lat, lng: r.lng, age, day: d, types, reports: r.reports });
    }
  }
  dots.sort((a, b) => a.age - b.age || b.reports - a.reports);
  const truncated = dots.length > max;
  return { latestDay: latest, days, dots: truncated ? dots.slice(0, max) : dots, truncated };
}
