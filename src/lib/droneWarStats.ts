/**
 * 드론 공격 — 개전일(2022-02-24) 기준 년·월·일·시간 집계.
 *
 * 화면의 드론 탭은 두 가지를 나눠 보여 준다.
 *  - 발사(폭격): 우크라이나로 날아온 장거리 공격 드론을 몇 대 띄웠는지.
 *      2022-09-28(샤헤드 첫 투입) ~ 2026-11-07  ua-air-defense-tracker.org CSV
 *        (우크라이나 공군 발표를 날짜별로 모아 둔 자료. 발사·격추·피격 지점 수)
 *      2026-11-08 ~ 지금                        mapa.ua 공습 1회당 드론 수
 *  - 격추: 우크라이나 총참모부가 매일 발표하는 전선 전체 UAV 격추 수(russianwarship.rip).
 *
 * 두 수치는 재는 대상이 다르다. 발사는 러시아가 우크라이나 쪽으로 띄운 장거리 공격
 * 드론(샤헤드·게란 계열)이고, 격추는 전선 전체에서 떨어진 모든 무인기다. 그래서 한
 * 그래프에 섞지 않고 모드 두 개로 나눈다.
 *
 * 없는 숫자는 만들지 않는다. 발표가 없는 날은 null 로 두고, 화면은 그 자리를 비운다.
 */

import uavKillsSeed from "./data/droneUavKills.json";

export const WAR_START_DATE = "2022-02-24";
/** 샤헤드가 처음 쓰인 밤. 이전에는 발사 기록 자체가 없다. */
export const AIRDEF_FIRST_NIGHT = "2022-09-28";

export const AIRDEF_CSV_URL = "https://ua-air-defense-tracker.org/data/missile_attacks_daily.csv";
export const MAPA_ATTACKS_URL = "https://mapa.ua/api/v1/attacks";
export const RW_STATS_URL = "https://russianwarship.rip/api/v2/statistics";
export const RW_LATEST_URL = "https://russianwarship.rip/api/v2/statistics/latest";
/** russianwarship.rip 은 한 번에 50건까지만 준다 */
export const RW_PAGE_MAX = 50;

export const UA_HEADER = "conflict-view/0.2 (+https://conflict-view.vercel.app)";

/** 발사 수의 출처. `mapa-site` 는 공식 발표가 없어 사이트가 모은 드론 수로 채운 날. */
export type LaunchSource = "airdef" | "mapa" | "mapa-site" | "mixed";

export type DroneDay = {
  /** 공습이 끝난 날 (YYYY-MM-DD). 밤 공습은 다음 날 아침으로 묶는다. */
  day: string;
  warDay: number | null;
  /** 장거리 공격 드론 발사 수 — 발표가 없으면 null */
  launched: number | null;
  /** 같은 밤 격추 수(공군 발표) */
  launchedDestroyed: number | null;
  /** 피격 지점 수 */
  hitLocations: number | null;
  launchSource: LaunchSource | null;
  /** 총참모부 전선 전체 UAV 격추 (그날 증가분) */
  uavKills: number | null;
  /** 그날까지의 격추 누계 (참고용 — 없으면 null) */
  uavTotal?: number | null;
};

export type WarPoint = {
  /** "2022" | "2022-09" | "2026-12-08" */
  bucket: string;
  launched: number | null;
  launchedDestroyed: number | null;
  hitLocations: number | null;
  uavKills: number | null;
  source: LaunchSource | null;
  /** 기간 안에 발표가 없는 날이 섞여 있으면 true */
  partial?: boolean;
};

export type DroneHour = {
  /** UTC 정시 (YYYY-MM-DDTHH:00Z) */
  hour: string;
  startedAttacks: number;
  launched: number | null;
  launchedDestroyed: number | null;
  hitLocations: number | null;
  /** 그 시간에 늘어난 총참모부 UAV 격추 누계 */
  uavKills: number | null;
  source: LaunchSource | null;
};

export type DroneWarPayload = {
  available: boolean;
  reason?: string;
  warStartDate: string;
  launchFirstNight: string;
  /** CSV 발사 기록이 끝나는 밤 (그 뒤는 mapa.ua) */
  airdefLastNight: string | null;
  /** 값이 있는 마지막 날 */
  latestDay: string | null;
  autoRecordEnabled: boolean;
  yearly: WarPoint[];
  monthly: WarPoint[];
  daily: WarPoint[];
  hourly: DroneHour[];
  dailyFrom: string | null;
  hourlyFrom: string | null;
  partial: boolean;
  db: { dailyRows: number; hourlyRows: number; latestHour: string | null };
  fetchedAt: string;
};

/* ------------------------------------------------------------------ 날짜 */

export function dayMs(day: string): number {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const d = Number(day.slice(8, 10));
  return Date.UTC(y, m - 1, d);
}

export function dayOfMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  return dayOfMs(dayMs(day) + n * 86_400_000);
}

export function diffDays(a: string, b: string): number {
  return Math.round((dayMs(b) - dayMs(a)) / 86_400_000);
}

/** 개전일을 1일로 세는 전쟁 일수 */
export function warDayOf(day: string): number {
  return diffDays(WAR_START_DATE, day) + 1;
}

export function isDay(day: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(day);
}

export function hourKeyOf(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 13)}:00Z`;
}

/** UTC 정시를 한국 시각으로 옮긴 표기 (예: "12/08 15시") */
export function kstHourLabel(hour: string): string {
  const ms = Date.parse(hour);
  if (!Number.isFinite(ms)) return hour;
  const kst = new Date(ms + 9 * 3_600_000);
  const mm = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(kst.getUTCDate()).padStart(2, "0");
  return `${mm}/${dd} ${String(kst.getUTCHours()).padStart(2, "0")}시`;
}

/* -------------------------------------------------------------------- CSV */

/** 따옴표 안의 쉼표·줄바꿈을 지켜 가며 CSV를 나눈다. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * 장거리 공격 드론인가.
 *
 * 같은 자료에 정찰·전술 드론(오를란·ZALA·슈퍼캠·랜싯·몰니야 등)과 미사일이 함께
 * 들어 있는데, 그건 전선에서 떨어진 소형기라 '폭격'과 성격이 다르다. 여기서는
 * 러시아가 우크라이나 안쪽으로 띄운 공격 드론만 센다.
 */
export function isStrikeDrone(model: string): boolean {
  const m = model.trim().toLowerCase();
  if (!m) return false;
  return (
    m.includes("shahed") ||
    m.includes("geran") ||
    m.includes("mohajer") ||
    m.includes("banderol") ||
    m.includes("unknown uav")
  );
}

export type AirDefDay = {
  launched: number;
  /** 그 밤 공군이 밝힌 격추 수 — 한 행도 안 적혀 있으면 null */
  destroyed: number | null;
  /** 피격 지점 수 — 한 행도 안 적혀 있으면 null */
  hitLocations: number | null;
  rows: number;
};

function toNumber(raw: string | undefined): number {
  if (raw == null || raw === "") return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/**
 * ua-air-defense-tracker.org CSV — 행은 '한 공습 창 × 기종'이다.
 * 한 밤에 두 창(저녁·새벽)이 오므로 끝난 날(time_end)로 묶어 하루 두 번 세지 않게 한다.
 */
export function parseAirDefCsv(text: string): {
  days: Map<string, AirDefDay>;
  firstNight: string | null;
  lastNight: string | null;
} {
  const days = new Map<string, AirDefDay>();
  const rows = parseCsvRows(text);
  if (rows.length < 2) return { days, firstNight: null, lastNight: null };
  const head = rows[0].map((h) => h.trim());
  const at = (name: string) => head.indexOf(name);
  const iModel = at("model");
  const iStart = at("time_start");
  const iEnd = at("time_end");
  const iLaunched = at("launched");
  const iDestroyed = at("destroyed");
  const iHit = at("num_hit_location");
  if (iModel < 0 || iStart < 0) return { days, firstNight: null, lastNight: null };

  let first: string | null = null;
  let last: string | null = null;
  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row || row.length <= iModel) continue;
    if (!isStrikeDrone(row[iModel] ?? "")) continue;
    const endRaw = (iEnd >= 0 ? row[iEnd] : "") || "";
    const startRaw = row[iStart] ?? "";
    const day = (endRaw || startRaw).slice(0, 10);
    if (!isDay(day)) continue;
    const cur: AirDefDay =
      days.get(day) ?? { launched: 0, destroyed: null, hitLocations: null, rows: 0 };
    cur.launched += toNumber(iLaunched >= 0 ? row[iLaunched] : "");
    const destroyedRaw = iDestroyed >= 0 ? (row[iDestroyed] ?? "") : "";
    if (destroyedRaw !== "") cur.destroyed = (cur.destroyed ?? 0) + toNumber(destroyedRaw);
    const hitRaw = iHit >= 0 ? (row[iHit] ?? "") : "";
    if (hitRaw !== "") cur.hitLocations = (cur.hitLocations ?? 0) + toNumber(hitRaw);
    cur.rows += 1;
    days.set(day, cur);
    if (!first || day < first) first = day;
    if (!last || day > last) last = day;
  }
  return { days, firstNight: first, lastNight: last };
}

/* -------------------------------------------------------- russianwarship */

export type RwRecord = { date: string; inc: number; total: number };

export function parseRussianWarshipRecords(payload: unknown): RwRecord[] {
  if (!payload || typeof payload !== "object") return [];
  const data = (payload as { data?: unknown }).data;
  if (!data || typeof data !== "object") return [];
  const rows = Array.isArray((data as { records?: unknown }).records)
    ? ((data as { records: unknown[] }).records as Array<Record<string, unknown>>)
    : typeof (data as { date?: unknown }).date === "string"
      ? [data as Record<string, unknown>]
      : [];
  const out: RwRecord[] = [];
  for (const rec of rows) {
    if (!rec || typeof rec !== "object") continue;
    const date = typeof rec.date === "string" ? rec.date.slice(0, 10) : "";
    if (!isDay(date)) continue;
    const stats = (rec.stats ?? {}) as Record<string, unknown>;
    const inc = (rec.increase ?? {}) as Record<string, unknown>;
    const total = Number(stats.uav_systems);
    const incN = Number(inc.uav_systems);
    out.push({
      date,
      inc: Number.isFinite(incN) ? incN : 0,
      total: Number.isFinite(total) ? total : 0,
    });
  }
  return out;
}

/**
 * 미리 받아 둔 일일 격추 수(2026-12-09 스냅샷).
 * 첫 화면이 35페이지를 기다리지 않게 쓰는 씨앗값이고, 그 뒤 날짜는 실시간으로 받아 잇는다.
 */
export function readUavKillsSeed(): Map<string, number> {
  const out = new Map<string, number>();
  const seed = uavKillsSeed as { start: string; values: Array<number | null> };
  const startMs = dayMs(seed.start);
  seed.values.forEach((value, i) => {
    if (typeof value === "number") out.set(dayOfMs(startMs + i * 86_400_000), value);
  });
  return out;
}

export function uavKillsSeedEnd(): string | null {
  const seed = uavKillsSeed as { start: string; values: Array<number | null> };
  let last: string | null = null;
  const startMs = dayMs(seed.start);
  seed.values.forEach((value, i) => {
    if (typeof value === "number") last = dayOfMs(startMs + i * 86_400_000);
  });
  return last;
}

/* ------------------------------------------------------------------ mapa */

export type MapaNight = {
  /** 발표 기준 날짜 (아침) */
  day: string;
  startedAt: number | null;
  officialLaunched: number | null;
  officialShot: number | null;
  drones: number | null;
  launched: number | null;
  source: LaunchSource;
};

function maybeNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** mapa.ua 공습 목록 → 밤 단위 발사 수. 공식 발표가 없으면 사이트 집계로 채운다. */
export function parseMapaWarNights(payload: unknown): MapaNight[] {
  if (!payload || typeof payload !== "object") return [];
  const rows = (payload as { attacks?: unknown }).attacks;
  if (!Array.isArray(rows)) return [];
  const byDay = new Map<string, MapaNight>();
  for (const raw of rows as Array<Record<string, unknown>>) {
    if (!raw || typeof raw !== "object") continue;
    // 아직 진행 중인 공습은 밤 합계가 아니다 — 끝난 뒤에 센다
    if (raw.status === "active") continue;
    const title = typeof raw.title === "string" ? raw.title : "";
    const started = Number(raw.started_at);
    const fromTitle = /^(\d{4}-\d{2}-\d{2})/.exec(title);
    const day = fromTitle
      ? fromTitle[1]
      : Number.isFinite(started) && started > 0
        ? dayOfMs(started * 1000)
        : null;
    if (!day || !isDay(day)) continue;
    const officialLaunched = maybeNumber(raw.official_launched_total);
    const drones = maybeNumber(raw.total_drones);
    const launched = officialLaunched ?? drones;
    if (launched == null) continue;
    const night: MapaNight = {
      day,
      startedAt: Number.isFinite(started) && started > 0 ? started : null,
      officialLaunched,
      officialShot: maybeNumber(raw.official_shot_total),
      drones,
      launched,
      source: officialLaunched != null ? "mapa" : "mapa-site",
    };
    const prev = byDay.get(day);
    if (!prev) {
      byDay.set(day, night);
      continue;
    }
    // 같은 날 공습이 둘이면 더한다 — 하루치로 보여 주려면 합이 맞다
    byDay.set(day, {
      day,
      startedAt: prev.startedAt ?? night.startedAt,
      officialLaunched:
        prev.officialLaunched == null && night.officialLaunched == null
          ? null
          : (prev.officialLaunched ?? 0) + (night.officialLaunched ?? 0),
      officialShot:
        prev.officialShot == null && night.officialShot == null
          ? null
          : (prev.officialShot ?? 0) + (night.officialShot ?? 0),
      drones: (prev.drones ?? 0) + (night.drones ?? 0),
      launched: (prev.launched ?? 0) + (night.launched ?? 0),
      source: prev.source === "mapa-site" && night.source === "mapa-site" ? "mapa-site" : "mapa",
    });
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

/* --------------------------------------------------------------- 병합 */

/**
 * 세 출처를 하루 단위로 합친다.
 *  - 발사 수: CSV가 있는 밤은 CSV(공군 발표), 그 뒤는 mapa.ua
 *  - 격추 수: russianwarship.rip (총참모부, 전선 전체)
 */
export function buildDroneDays(input: {
  airdef?: Map<string, AirDefDay>;
  mapa?: MapaNight[];
  kills?: Map<string, number>;
  /** CSV가 덮은 마지막 밤 — 자료를 다시 받지 않았을 때 D1에 남은 값을 넘긴다 */
  airdefLast?: string | null;
}): Map<string, DroneDay> {
  const days = new Map<string, DroneDay>();
  const touch = (day: string): DroneDay => {
    const cur = days.get(day);
    if (cur) return cur;
    const fresh: DroneDay = {
      day,
      warDay: warDayOf(day),
      launched: null,
      launchedDestroyed: null,
      hitLocations: null,
      launchSource: null,
      uavKills: null,
    };
    days.set(day, fresh);
    return fresh;
  };

  for (const [day, stat] of input.airdef ?? []) {
    const d = touch(day);
    d.launched = stat.launched;
    d.launchedDestroyed = stat.destroyed;
    d.hitLocations = stat.hitLocations;
    d.launchSource = "airdef";
  }

  const airdefKeys = input.airdef ? [...input.airdef.keys()].sort() : [];
  const csvLast = airdefKeys.length > 0 ? airdefKeys[airdefKeys.length - 1] : null;
  const airdefLast = !csvLast || (input.airdefLast && input.airdefLast > csvLast)
    ? (input.airdefLast ?? csvLast)
    : csvLast;
  for (const night of input.mapa ?? []) {
    // CSV가 이미 덮은 밤은 CSV를 남긴다 — 두 출처를 한 점에 섞으면 기준이 흐려진다
    if (airdefLast && night.day <= airdefLast) continue;
    const d = touch(night.day);
    d.launched = night.launched;
    d.launchedDestroyed = night.officialShot;
    d.launchSource = night.source;
  }

  for (const [day, inc] of input.kills ?? []) {
    if (day < WAR_START_DATE) continue;
    touch(day).uavKills = inc;
  }

  return new Map([...days.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

/* ------------------------------------------------------------- 버킷 */

type Acc = {
  launched: number;
  launchedDays: number;
  destroyed: number;
  destroyedDays: number;
  hits: number;
  hitDays: number;
  kills: number;
  killDays: number;
  sources: Set<LaunchSource>;
  launchSpan: number;
  killSpan: number;
};

/**
 * 연·월·일 버킷. 값이 없는 날은 더하지 않고, 버킷 안에 빈 날이 섞였으면
 * partial 을 세운다(화면이 '일부 날짜 누락'을 밝힌다).
 */
export function bucketPoints(
  days: Map<string, DroneDay>,
  unit: "year" | "month" | "day",
  opts?: { fromDay?: string; toDay?: string },
): WarPoint[] {
  const keys = [...days.keys()].sort();
  if (keys.length === 0) return [];
  const first = opts?.fromDay ?? keys[0];
  const lastKey = keys[keys.length - 1];
  const last = opts?.toDay ?? lastKey;
  if (first > last) return [];

  // 발사·격추 각 계열이 '자료가 있어야 하는 구간'. 그 밖은 아직 발표 전이므로 빈 날로 세지 않는다.
  let launchCoveredFrom = "";
  let launchCoveredTo = "";
  let killCoveredFrom = "";
  let killCoveredTo = "";
  for (const key of keys) {
    const d = days.get(key)!;
    if (d.launched != null) {
      if (!launchCoveredFrom || key < launchCoveredFrom) launchCoveredFrom = key;
      if (key > launchCoveredTo) launchCoveredTo = key;
    }
    if (d.uavKills != null) {
      if (!killCoveredFrom || key < killCoveredFrom) killCoveredFrom = key;
      if (key > killCoveredTo) killCoveredTo = key;
    }
  }
  if (launchCoveredFrom && launchCoveredFrom < AIRDEF_FIRST_NIGHT) {
    launchCoveredFrom = AIRDEF_FIRST_NIGHT;
  }

  const groups = new Map<string, Acc>();
  for (let day = first; day <= last; day = addDays(day, 1)) {
    const key = unit === "year" ? day.slice(0, 4) : unit === "month" ? day.slice(0, 7) : day;
    let acc = groups.get(key);
    if (!acc) {
      acc = {
        launched: 0,
        launchedDays: 0,
        destroyed: 0,
        destroyedDays: 0,
        hits: 0,
        hitDays: 0,
        kills: 0,
        killDays: 0,
        sources: new Set(),
        launchSpan: 0,
        killSpan: 0,
      };
      groups.set(key, acc);
    }
    const stat = days.get(day);
    if (launchCoveredFrom && day >= launchCoveredFrom && day <= launchCoveredTo) acc.launchSpan += 1;
    if (killCoveredFrom && day >= killCoveredFrom && day <= killCoveredTo) acc.killSpan += 1;
    if (!stat) continue;
    if (stat.launched != null) {
      acc.launched += stat.launched;
      acc.launchedDays += 1;
      if (stat.launchSource) acc.sources.add(stat.launchSource);
    }
    if (stat.launchedDestroyed != null) {
      acc.destroyed += stat.launchedDestroyed;
      acc.destroyedDays += 1;
    }
    if (stat.hitLocations != null) {
      acc.hits += stat.hitLocations;
      acc.hitDays += 1;
    }
    if (stat.uavKills != null) {
      acc.kills += stat.uavKills;
      acc.killDays += 1;
    }
  }

  const out: WarPoint[] = [];
  for (const [key, acc] of groups) {
    const source: LaunchSource | null =
      acc.sources.size === 0
        ? null
        : acc.sources.size === 1
          ? [...acc.sources][0]
          : "mixed";
    // 발사 쪽 빈 날은 '공습이 없던 밤'일 수 있어 누락으로 세지 않는다.
    // 총참모부 격추는 매일 발표하므로, 빠진 날이 있으면 그때만 누락으로 밝힌다.
    const missingKills = acc.killSpan > 0 && acc.killDays < acc.killSpan;
    out.push({
      bucket: key,
      launched: acc.launchedDays === 0 ? null : acc.launched,
      launchedDestroyed: acc.destroyedDays === 0 ? null : acc.destroyed,
      hitLocations: acc.hitDays === 0 ? null : acc.hits,
      uavKills: acc.killDays === 0 ? null : acc.kills,
      source,
      partial: missingKills ? true : undefined,
    });
  }
  return out;
}

/** 시간 버킷 — 지금부터 count 시간 전까지 빈 시간도 자리를 지킨다. */
export function hourPoints(
  hours: Map<string, DroneHour>,
  count: number,
  nowMs: number,
): DroneHour[] {
  const end = Math.floor(nowMs / 3_600_000) * 3_600_000;
  const out: DroneHour[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const key = hourKeyOf(end - i * 3_600_000);
    out.push(
      hours.get(key) ?? {
        hour: key,
        startedAttacks: 0,
        launched: null,
        launchedDestroyed: null,
        hitLocations: null,
        uavKills: null,
        source: null,
      },
    );
  }
  return out;
}

/** mapa 공습 시작 시각을 시간 버킷으로 옮긴다 (최근 것만). */
export function hoursFromMapa(nights: MapaNight[], sinceMs: number): Map<string, DroneHour> {
  const out = new Map<string, DroneHour>();
  for (const night of nights) {
    if (night.startedAt == null) continue;
    const ms = night.startedAt * 1000;
    if (ms < sinceMs) continue;
    const key = hourKeyOf(ms);
    const cur: DroneHour =
      out.get(key) ??
      ({
        hour: key,
        startedAttacks: 0,
        launched: null,
        launchedDestroyed: null,
        hitLocations: null,
        uavKills: null,
        source: night.source,
      } satisfies DroneHour);
    cur.startedAttacks += 1;
    cur.launched = (cur.launched ?? 0) + (night.launched ?? 0);
    if (night.officialShot != null) {
      cur.launchedDestroyed = (cur.launchedDestroyed ?? 0) + night.officialShot;
    }
    out.set(key, cur);
  }
  return out;
}

/* ------------------------------------------------------------- 수집 */

async function getText(url: string, timeoutMs: number): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA_HEADER, Accept: "text/csv,application/json;q=0.9,*/*;q=0.5" },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export async function fetchAirDefDays(): Promise<ReturnType<typeof parseAirDefCsv> | null> {
  const text = await getText(AIRDEF_CSV_URL, 25_000);
  if (!text || text.length < 1_000) return null;
  return parseAirDefCsv(text);
}

/** russianwarship.rip 일정 구간 — 한 번에 50건씩 이어 받는다. 실패하면 받은 데까지. */
export async function fetchRussianWarshipRange(
  fromDay: string,
  toDay: string,
  opts?: { maxPages?: number },
): Promise<RwRecord[]> {
  const out: RwRecord[] = [];
  const maxPages = Math.max(1, opts?.maxPages ?? 40);
  let offset = 0;
  for (let page = 0; page < maxPages; page += 1) {
    const url = `${RW_STATS_URL}?date_from=${fromDay}&date_to=${toDay}&offset=${offset}&limit=${RW_PAGE_MAX}`;
    const text = await getText(url, 20_000);
    if (!text) break;
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      break;
    }
    const records = parseRussianWarshipRecords(parsed);
    if (records.length === 0) break;
    out.push(...records);
    offset += records.length;
    if (records.length < RW_PAGE_MAX) break;
  }
  return out;
}

export async function fetchRussianWarshipLatest(): Promise<RwRecord | null> {
  const text = await getText(RW_LATEST_URL, 20_000);
  if (!text) return null;
  try {
    const records = parseRussianWarshipRecords(JSON.parse(text) as unknown);
    return records[0] ?? null;
  } catch {
    return null;
  }
}

export async function fetchMapaAttacks(): Promise<unknown | null> {
  const text = await getText(MAPA_ATTACKS_URL, 20_000);
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/* --------------------------------------------------------- 페이로드 조립 */

export const DAILY_WINDOW = 180;
export const HOURLY_WINDOW = 48;

export function buildDroneWarPayload(input: {
  days: Map<string, DroneDay>;
  hours?: Map<string, DroneHour>;
  autoRecordEnabled?: boolean;
  db?: { dailyRows: number; hourlyRows: number; latestHour: string | null };
  airdefLastNight?: string | null;
  partial?: boolean;
  nowMs?: number;
}): DroneWarPayload {
  const nowMs = input.nowMs ?? Date.now();
  const all = input.days;
  const keys = [...all.keys()].sort();
  const latestDay = keys.length > 0 ? keys[keys.length - 1] : null;
  const dailyTo = latestDay ?? dayOfMs(nowMs);
  const dailyFrom = addDays(dailyTo, -(DAILY_WINDOW - 1));
  const daily = bucketPoints(all, "day", { fromDay: dailyFrom, toDay: dailyTo }).slice(
    -DAILY_WINDOW,
  );
  const hours = hourPoints(input.hours ?? new Map(), HOURLY_WINDOW, nowMs);
  return {
    available: keys.length > 0,
    warStartDate: WAR_START_DATE,
    launchFirstNight: AIRDEF_FIRST_NIGHT,
    airdefLastNight: input.airdefLastNight ?? null,
    latestDay,
    autoRecordEnabled: input.autoRecordEnabled ?? false,
    yearly: bucketPoints(all, "year", { fromDay: WAR_START_DATE, toDay: latestDay ?? undefined }),
    monthly: bucketPoints(all, "month", {
      fromDay: WAR_START_DATE,
      toDay: latestDay ?? undefined,
    }),
    daily,
    hourly: hours,
    dailyFrom,
    hourlyFrom: hours[0]?.hour ?? null,
    partial: input.partial ?? false,
    db: input.db ?? { dailyRows: 0, hourlyRows: 0, latestHour: null },
    fetchedAt: new Date(nowMs).toISOString(),
  };
}
