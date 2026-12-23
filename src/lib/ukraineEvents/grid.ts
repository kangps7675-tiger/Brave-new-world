import { haversineKm } from "@/lib/conflictEvents/geo";

/**
 * 조사 파일의 사건 근거로 쓰는 VIINA 월별 격자.
 *
 * 만드는 곳: `scripts/viina-events/build_ukraine_event_maps.py`(하루 한 번, R2 `viina/ukraine-events/grid/YYYY-MM.json`).
 * 정책(`viinaPolicy.ts`): 이 파일은 공개 주소가 없고 서버만 읽는다. 조사 파일에 저장하는 것은 개수와 거리 같은 집계뿐이고
 * 사건 목록은 어디에도 싣지 않는다.
 *
 * 이 파일은 순수 함수만 둔다.
 */

/** 파이썬 GRID_TYPES와 같은 순서(비트 자리). 바꾸면 양쪽을 같이 바꾼다. */
export const GRID_TYPES = [
  "airstrike",
  "artillery",
  "aad",
  "uav",
  "armor",
  "firefight",
  "ied",
  "raid",
  "occupy",
  "control",
  "retreat",
  "property",
  "hospital",
  "civcas",
  "milcas",
] as const;
export type GridType = (typeof GRID_TYPES)[number];

export const GRID_TYPE_KO: Record<GridType, string> = {
  airstrike: "공습",
  artillery: "포격",
  aad: "방공",
  uav: "드론",
  armor: "기갑",
  firefight: "교전",
  ied: "급조폭발물",
  raid: "습격",
  occupy: "점령",
  control: "통제권 변동",
  retreat: "후퇴",
  property: "재산 피해",
  hospital: "병원 관련",
  civcas: "민간인 사상 언급",
  milcas: "군인 사상 언급",
};

export const GRID_R2_PREFIX = "viina/ukraine-events/grid/";
export const gridShardKey = (month: string) => `${GRID_R2_PREFIX}${month}.json`;

type Row = { day: number; lat: number; lng: number; mask: number; reports: number; precise: boolean };
export type GridShard = { month: string; rows: Row[] };

export function parseGridShard(raw: unknown): GridShard | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as { v?: unknown; month?: unknown; types?: unknown; rows?: unknown };
  if (o.v !== 1 || typeof o.month !== "string" || !/^\d{4}-\d{2}$/.test(o.month) || !Array.isArray(o.rows)) return null;
  // 비트 자리가 달라졌으면 읽지 않는다(틀린 유형을 붙이느니 근거를 비운다)
  if (!Array.isArray(o.types) || o.types.length !== GRID_TYPES.length || o.types.some((t, i) => t !== GRID_TYPES[i])) return null;
  const rows: Row[] = [];
  for (const r of o.rows) {
    if (!Array.isArray(r) || r.length < 6) continue;
    const [day, lat, lng, mask, reports, precise] = r.map(Number);
    if (![day, lat, lng, mask, reports].every(Number.isFinite)) continue;
    rows.push({ day, lat: lat / 100, lng: lng / 100, mask, reports: Math.max(1, reports), precise: precise === 1 });
  }
  return { month: o.month, rows };
}

/** 사건 날짜(YYYY-MM-DD) 앞 beforeDays일부터 뒤 afterDays일까지 걸치는 달들(오름차순) */
export function gridMonthsFor(centerDay: string, beforeDays: number, afterDays: number): string[] {
  const t = Date.parse(`${centerDay}T00:00:00Z`);
  if (!Number.isFinite(t)) return [];
  const start = new Date(t - beforeDays * 86_400_000);
  const end = new Date(t + afterDays * 86_400_000);
  const out: string[] = [];
  let y = start.getUTCFullYear();
  let m = start.getUTCMonth();
  const endKey = end.getUTCFullYear() * 12 + end.getUTCMonth();
  while (y * 12 + m <= endKey) {
    out.push(`${y}-${String(m + 1).padStart(2, "0")}`);
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
  return out;
}

/** 사건 날짜 앞뒤로 보는 창. VIINA의 날짜는 보도일이라 사건 하루 전과 하루 뒤까지 본다 */
export const VIINA_WINDOW_BEFORE_DAYS = 1;
export const VIINA_WINDOW_AFTER_DAYS = 1;
/** 평소 수준을 재는 바로 앞 기간 */
export const VIINA_BASELINE_DAYS = 30;

export type ViinaNearby = {
  radiusKm: number;
  windowFrom: string;
  windowTo: string;
  events: number;
  reports: number;
  byType: Partial<Record<GridType, number>>;
  nearestKm: number | null;
  baselineFrom: string;
  baselineTo: string;
  /** 평소 하루 평균 사건 수(반경 안) */
  baselinePerDay: number | null;
};

const dayKey = (month: string, day: number) => `${month}-${String(day).padStart(2, "0")}`;

/**
 * 사건 지점 반경 안의 VIINA 사건을 센다. 위치 정밀도가 낮은(주·군 단위) 사건은 뺀다.
 * 집계만 돌려주고 사건 목록은 돌려주지 않는다.
 */
export function viinaNearby(
  shards: readonly GridShard[],
  args: { lat: number; lng: number; radiusKm: number; centerDay: string; baselineComplete?: boolean },
): ViinaNearby {
  const t = Date.parse(`${args.centerDay}T00:00:00Z`);
  const iso = (offset: number) => new Date(t + offset * 86_400_000).toISOString().slice(0, 10);
  const windowFrom = iso(-VIINA_WINDOW_BEFORE_DAYS);
  const windowTo = iso(VIINA_WINDOW_AFTER_DAYS);
  const baselineTo = iso(-VIINA_WINDOW_BEFORE_DAYS - 1);
  const baselineFrom = iso(-VIINA_WINDOW_BEFORE_DAYS - VIINA_BASELINE_DAYS);

  const byType: Partial<Record<GridType, number>> = {};
  let events = 0;
  let reports = 0;
  let nearest: number | null = null;
  let baselineEvents = 0;

  for (const shard of shards) {
    for (const r of shard.rows) {
      if (!r.precise) continue;
      const day = dayKey(shard.month, r.day);
      const inWindow = day >= windowFrom && day <= windowTo;
      const inBaseline = day >= baselineFrom && day <= baselineTo;
      if (!inWindow && !inBaseline) continue;
      // 격자 값(0.01도)으로 대략 걸러 낸 뒤에만 거리를 잰다
      if (Math.abs(r.lat - args.lat) > args.radiusKm / 100 + 0.02) continue;
      const km = haversineKm({ lat: args.lat, lng: args.lng }, { lat: r.lat, lng: r.lng });
      if (km > args.radiusKm) continue;
      if (inBaseline) baselineEvents += 1;
      if (!inWindow) continue;
      events += 1;
      reports += r.reports;
      nearest = nearest == null ? km : Math.min(nearest, km);
      GRID_TYPES.forEach((name, i) => {
        if (r.mask & (1 << i)) byType[name] = (byType[name] ?? 0) + 1;
      });
    }
  }

  return {
    radiusKm: args.radiusKm,
    windowFrom,
    windowTo,
    events,
    reports,
    byType,
    nearestKm: nearest == null ? null : Math.round(nearest * 10) / 10,
    baselineFrom,
    baselineTo,
    baselinePerDay: args.baselineComplete === false ? null : Math.round((baselineEvents / VIINA_BASELINE_DAYS) * 100) / 100,
  };
}

/** 조사 파일에 붙이는 한 줄(보이는 것)과 한계. 숫자는 집계 값 그대로 쓴다 */
export function viinaEvidenceText(n: ViinaNearby): { shows: string; limits: string } {
  const limitsBase =
    "VIINA는 언론 기사를 기계로 분류한 사건 자료라서 현장에서 잰 값이 아니고, 이 기사와 같은 보도를 다시 센 것일 수 있습니다. 건수가 교전의 강도나 피해 규모와 같지 않습니다.";
  if (n.events === 0) {
    return {
      shows: `VIINA에는 사건 지점 ${n.radiusKm}km 안에서 ${n.windowFrom}부터 ${n.windowTo}까지 보도된 사건이 없습니다.`,
      limits: `${limitsBase} 기록이 없다는 것은 아무 일도 없었다는 뜻이 아니라 이 자료에 잡힌 보도가 없다는 뜻입니다.`,
    };
  }
  const types = (Object.entries(n.byType) as Array<[GridType, number]>)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${GRID_TYPE_KO[name]} ${count}건`)
    .join(", ");
  const base =
    n.baselinePerDay == null
      ? "직전 평균은 앞 기간 자료가 없어 계산하지 못했습니다."
      : n.baselinePerDay > 0
      ? `직전 ${VIINA_BASELINE_DAYS}일은 같은 반경에서 하루 평균 ${n.baselinePerDay}건이었습니다.`
      : `직전 ${VIINA_BASELINE_DAYS}일은 같은 반경에서 보도된 사건이 없었습니다.`;
  return {
    shows: `VIINA는 사건 지점 ${n.radiusKm}km 안에서 ${n.windowFrom}부터 ${n.windowTo}까지 사건 ${n.events}건(기사 ${n.reports}건)을 기록했고, 가장 가까운 것은 ${n.nearestKm}km입니다.${types ? ` 유형: ${types}.` : ""} ${base}`,
    limits: limitsBase,
  };
}
