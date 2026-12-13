/**
 * 드론 공격 — 우크라이나 야간 공격 집계(mapa.ua).
 *
 * 이 소스는 한 번의 공습(밤)마다 두 가지 숫자를 준다.
 *  - `total_*`: 사이트가 모은 전체 수치(드론·미사일·폭탄 등)
 *  - `official_*`: 우크라이나 공군 발표(발사·격추). 값이 없는 밤이 많다.
 * 화면에서는 둘을 섞지 않는다. 공식 발표가 없는 밤을 0으로 그리면 거짓말이 된다.
 *
 * 전 세계 드론 공격(war-tracker.com)은 2026-12-09 확인 결과 X402 결제(402)를
 * 요구해 붙이지 않았다. 이 파일에는 그 판정만 남긴다.
 */

export type DroneNight = {
  /** YYYY-MM-DD (현지 표기 기준) */
  day: string;
  status: string | null;
  /** 우크라이나 공식 발표 — 없으면 null */
  launched: number | null;
  shotDown: number | null;
  /**
   * 사이트가 추적한 표적 묶음 수(`total_objects`). **탄 수 합계가 아니다** —
   * mapa.ua API 문서가 `/objects`의 `raw_count`를 "단위 확장 전 고유 그룹 수"라고 밝히고,
   * 실제 응답에서도 드론 619 + 미사일 32 + 유도폭탄 70인 밤의 값이 520이었다.
   * 사람에게 보여 주는 합계로 쓰지 않는다(유형별 total_drones·total_missiles·total_bombs를 쓴다).
   */
  totalObjects: number | null;
  drones: number | null;
  missiles: number | null;
  bombs: number | null;
};

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** `2026-12-08-08_2026-12-08-08` 같은 제목에서 날짜만 */
export function dayOfAttack(row: Record<string, unknown>): string | null {
  const title = typeof row.title === "string" ? row.title : "";
  const fromTitle = /^(\d{4}-\d{2}-\d{2})/.exec(title);
  if (fromTitle) return fromTitle[1];
  const started = num(row.started_at);
  if (started && started > 0) {
    const d = new Date(started * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
      d.getUTCDate(),
    ).padStart(2, "0")}`;
  }
  return null;
}

/**
 * mapa.ua 응답 파싱. 같은 날짜가 두 번 오면 공식 수치가 있는 쪽을 남긴다.
 * (같은 시작 시각을 서로 다른 날짜 제목으로 단 기록이 실제로 있다)
 */
export function parseMapaAttacks(payload: unknown): DroneNight[] {
  if (!payload || typeof payload !== "object") return [];
  const rows = (payload as { attacks?: unknown }).attacks;
  if (!Array.isArray(rows)) return [];

  const byDay = new Map<string, DroneNight>();
  for (const raw of rows as Array<Record<string, unknown>>) {
    if (!raw || typeof raw !== "object") continue;
    const day = dayOfAttack(raw);
    if (!day) continue;
    const night: DroneNight = {
      day,
      status: typeof raw.status === "string" ? raw.status : null,
      launched: num(raw.official_launched_total),
      shotDown: num(raw.official_shot_total),
      totalObjects: num(raw.total_objects),
      drones: num(raw.total_drones),
      missiles: num(raw.total_missiles),
      bombs: num(raw.total_bombs),
    };
    const prev = byDay.get(day);
    if (!prev) {
      byDay.set(day, night);
      continue;
    }
    // 공식 발표가 있는 기록을 먼저 남긴다. 같은 날 두 줄이 오는 사례가 실제로 있다.
    const prevScore = (prev.launched != null ? 1_000_000 : 0) + (prev.drones ?? 0);
    const nextScore = (night.launched != null ? 1_000_000 : 0) + (night.drones ?? 0);
    if (nextScore >= prevScore) byDay.set(day, night);
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

export type DroneSummary = {
  /** 공식 발표가 있는 밤 수 */
  nightsWithOfficial: number;
  /** 공식 발표 기준 합계 */
  officialLaunched: number;
  officialShotDown: number;
  /** 격추율(%) — 발표가 있는 밤만 */
  shootDownPct: number | null;
  /** 사이트 집계 기준 */
  nights: number;
  siteDrones: number;
  latest: DroneNight | null;
  firstDay: string | null;
  lastDay: string | null;
};

export function summarizeDroneNights(nights: DroneNight[]): DroneSummary {
  const official = nights.filter((n) => n.launched != null);
  const launched = official.reduce((s, n) => s + (n.launched ?? 0), 0);
  const shot = official.reduce((s, n) => s + (n.shotDown ?? 0), 0);
  const siteDrones = nights.reduce((s, n) => s + (n.drones ?? 0), 0);
  return {
    nightsWithOfficial: official.length,
    officialLaunched: launched,
    officialShotDown: shot,
    shootDownPct: launched > 0 ? Math.round((shot / launched) * 1000) / 10 : null,
    nights: nights.length,
    siteDrones,
    latest: nights.length > 0 ? nights[nights.length - 1] : null,
    firstDay: nights.length > 0 ? nights[0].day : null,
    lastDay: nights.length > 0 ? nights[nights.length - 1].day : null,
  };
}

export const MAPA_ATTACKS_URL = "https://mapa.ua/api/v1/attacks";
export const WAR_TRACKER_DRONE_URL =
  "https://war-tracker.com/api/v1/events?event_type=drone-attack&limit=200";

/**
 * war-tracker.com 전 세계 드론 공격 사건.
 *
 * 2026-12-09 확인: `HTTP 402 Payment Required` + x402(USDC) 결제 요구.
 * 무료 공개 API가 아니므로 호출해도 숫자를 얻을 수 없다. 혹시 무료로 열리면
 * 최소한으로만 받아 세고, 형식을 알 수 없으면 null을 줘서 화면이 '자료 없음'을
 * 보여 주게 한다(추측해서 채우지 않는다).
 */
export type WarTrackerResult =
  | { kind: "ok"; days: Array<{ day: string; events: number }>; total: number }
  | { kind: "payment"; status: number }
  | { kind: "unavailable"; status: number | null; reason: string };

export function parseWarTrackerEvents(payload: unknown): WarTrackerResult {
  if (!payload || typeof payload !== "object") {
    return { kind: "unavailable", status: 200, reason: "unknown_shape" };
  }
  const rows = (payload as { events?: unknown }).events;
  if (!Array.isArray(rows)) {
    return { kind: "unavailable", status: 200, reason: "unknown_shape" };
  }
  const byDay = new Map<string, number>();
  for (const row of rows as Array<Record<string, unknown>>) {
    const raw =
      row?.date ?? row?.occurred_at ?? row?.timestamp ?? row?.published_at ?? null;
    const s = String(raw ?? "");
    const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(s);
    if (!m) return { kind: "unavailable", status: 200, reason: "unknown_shape" };
    const day = `${m[1]}-${m[2]}-${m[3]}`;
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  const days = [...byDay.entries()]
    .map(([day, events]) => ({ day, events }))
    .sort((a, b) => (a.day < b.day ? -1 : 1));
  return { kind: "ok", days, total: rows.length };
}
