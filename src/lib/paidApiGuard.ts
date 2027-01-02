/**
 * 유료 API 일일 호출 상한 가드 (D1).
 *
 * 트래픽이 몰리면 방문자 수만큼 유료 원천 호출이 늘어 비용이 선형으로 커진다.
 * 원천별로 UTC 일자 호출 수를 서버리스 인스턴스가 함께 쓰는 저장소(D1)에 세고,
 * 상한에 닿으면 upstream 을 부르지 않는다.
 *
 * 지키는 선
 *  - 카운터는 D1(`paid_api_daily_usage`, drizzle/0058)에 둔다. 인메모리 카운터만으로는
 *    인스턴스 수만큼 한도가 늘어난다.
 *  - 증가는 upstream 요청을 보내기 **직전**에 한다. 실패해도 호출은 나갔을 수 있으므로 되돌리지 않는다.
 *    D1의 `ON CONFLICT ... DO UPDATE ... WHERE calls < cap` 으로 한 번에 세므로 동시 요청에서도
 *    상한을 넘기지 않는다.
 *  - 저장소가 없거나 실패하면 이 인스턴스 메모리 카운터로 센다(2026-12-24). 인스턴스마다 따로 세므로
 *    정확한 합계는 아니지만, 저장소 장애 중에도 인스턴스당 하루 상한을 넘기지 않는다. 열어 두면 장애가
 *    크레딧 폭주로 번진다. 경고 로그는 남긴다.
 *  - 상한은 `PAID_API_DAILY_CAP_<SOURCE>` 환경변수로 덮어쓴다.
 *
 * 원천 이름과 기본 상한
 *  - adsb          : ADS-B Exchange (RapidAPI · gateway)    25회/일 (전 세계 군용기 조회)
 *  - marinetraffic : MarineTraffic AIS exportvessels        2,000회/일
 *  - datalastic    : Datalastic (해역 날씨 · 선박)          1,000회/일
 *  - opensky       : The OpenSky Network (OAuth 크레딧)       600회/일
 *
 * ADS-B 유료 상한을 25회로 조인 이유(2026-12-19):
 *  - 방문자 수만큼 유료 ADS-B 호출이 나가면 RapidAPI 월 플랜(1만 회)이 하루아침에 바닥난다.
 *  - 크론이 5분마다 전 세계 군용기를 받아 월 8,928회를 쓴다(2027-01-02). 웹 몫 하루 25회(월 775회)를 더해도 월 1만 안이다.
 *  - 상한에 닿아도 무료 adsb.lol · OpenSky · D1 스냅샷이 실시간 항적을 계속 내려준다.
 *
 * 이 가드는 트래픽 경로(src/app/api)에서 부르는 몫만 센다. 크론 워커의 고정 호출은
 * 기존 예산 장치(adsbMilRapid 월 9,000회, Datalastic 월 크레딧, adsb.lol 하루 500회)가 맡는다.
 */

import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { paidApiDailyUsage } from "@/db/schema";

export type PaidApiSource = "adsb" | "marinetraffic" | "datalastic" | "opensky";

export const PAID_API_SOURCES: readonly PaidApiSource[] = [
  "adsb",
  "marinetraffic",
  "datalastic",
  "opensky",
];

/**
 * 원천별 하루 호출 상한 기본값.
 * 상한에 닿으면 그 날 남은 시간 동안은 유료 upstream 을 부르지 않고 캐시·무료 폴백으로 버틴다.
 */
export const PAID_API_DEFAULT_DAILY_CAPS: Record<PaidApiSource, number> = {
  adsb: 25,
  marinetraffic: 2_000,
  datalastic: 1_000,
  opensky: 600,
};

/** 환경변수 덮어쓰기 이름 — PAID_API_DAILY_CAP_<SOURCE> */
export const PAID_API_CAP_ENV: Record<PaidApiSource, string> = {
  adsb: "PAID_API_DAILY_CAP_ADSB",
  marinetraffic: "PAID_API_DAILY_CAP_MARINETRAFFIC",
  datalastic: "PAID_API_DAILY_CAP_DATALASTIC",
  opensky: "PAID_API_DAILY_CAP_OPENSKY",
};

export const PAID_API_LABELS: Record<PaidApiSource, { ko: string; en: string }> = {
  adsb: { ko: "ADS-B Exchange", en: "ADS-B Exchange" },
  marinetraffic: { ko: "MarineTraffic AIS", en: "MarineTraffic AIS" },
  datalastic: { ko: "Datalastic", en: "Datalastic" },
  opensky: { ko: "OpenSky", en: "OpenSky" },
};

/** UTC 일자 키 — 상한은 매일 UTC 00:00에 새로 시작한다 */
export function utcDayKey(now: Date | number = new Date()): string {
  const date = typeof now === "number" ? new Date(now) : now;
  return date.toISOString().slice(0, 10);
}

/** 이 원천의 오늘 상한 — 환경변수가 양의 정수면 그 값, 아니면 기본값 */
export function dailyCapFor(
  source: PaidApiSource,
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env[PAID_API_CAP_ENV[source]];
  if (raw != null && String(raw).trim() !== "") {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
  }
  return PAID_API_DEFAULT_DAILY_CAPS[source];
}

export type PaidApiReserveResult = { allowed: boolean; calls: number; cappedAt: string | null };

export type PaidApiDayRow = { source: string; calls: number; cappedAt: string | null };

/** 저장소 — 테스트가 갈아 끼울 수 있게 좁게 잡는다 */
export type PaidApiStore = {
  /** 호출 수를 원자적으로 1 늘린다. 상한에 닿아 못 늘렸으면 allowed:false 와 현재 값 */
  reserve(input: {
    source: PaidApiSource;
    day: string;
    cap: number;
    nowIso: string;
  }): Promise<PaidApiReserveResult>;
  /** 호출 수를 늘리지 않고 그 날의 원천별 상태를 읽는다(상한 표시용) */
  readDay(day: string): Promise<PaidApiDayRow[]>;
};

export type PaidApiGuardDecision =
  | {
      allowed: true;
      capped: false;
      source: PaidApiSource;
      day: string;
      calls: number;
      cap: number;
      /** d1 = 실제로 셌다, unavailable = 저장소를 못 써서 이 인스턴스 메모리로 셌다 */
      storage: "d1" | "unavailable";
    }
  | {
      allowed: false;
      capped: true;
      source: PaidApiSource;
      day: string;
      calls: number;
      cap: number;
      storage: "d1" | "unavailable";
    };

export type PaidApiSourceStatus = {
  source: PaidApiSource;
  nameKo: string;
  nameEn: string;
  calls: number;
  cap: number;
  capped: boolean;
  cappedAt: string | null;
};

export type PaidApiGuardStatus = {
  day: string;
  sources: PaidApiSourceStatus[];
  cappedCount: number;
};

const UNAVAILABLE_RETRY_MS = 60_000;

/** 저장소를 못 쓸 때 이 인스턴스 안에서만 세는 카운터 — 원천·일자별 */
const memoryUsage = new Map<string, number>();

function reserveInMemory(
  source: PaidApiSource,
  day: string,
  cap: number,
): PaidApiGuardDecision {
  for (const key of memoryUsage.keys()) {
    if (!key.endsWith(`|${day}`)) memoryUsage.delete(key);
  }
  const key = `${source}|${day}`;
  const used = memoryUsage.get(key) ?? 0;
  if (cap <= 0 || used + 1 > cap) {
    return { allowed: false, capped: true, source, day, calls: used, cap, storage: "unavailable" };
  }
  memoryUsage.set(key, used + 1);
  return { allowed: true, capped: false, source, day, calls: used + 1, cap, storage: "unavailable" };
}

let storeOverride: PaidApiStore | null = null;
let unavailableUntil = 0;
const warned = new Set<string>();

/**
 * 가드를 켤지 정한다.
 * - PAID_API_GUARD=on/off 로 강제할 수 있다(테스트·로컬).
 * - 지정이 없으면 프로덕션(Workers 바인딩)이거나 HTTP D1 자격 증명이 다 있을 때만 켠다.
 *   next dev 에서는 wrangler 프록시를 띄우게 되므로 건드리지 않는다.
 */
export function isPaidApiGuardEnabled(): boolean {
  const flag = process.env.PAID_API_GUARD?.trim().toLowerCase();
  if (flag === "off" || flag === "false" || flag === "0") return false;
  if (flag === "on" || flag === "true" || flag === "1") return true;
  if (process.env.NODE_ENV === "production") return true;
  return Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() &&
      process.env.CLOUDFLARE_D1_DATABASE_ID?.trim() &&
      process.env.CLOUDFLARE_D1_API_TOKEN?.trim(),
  );
}

function warnOnce(scope: string, error: unknown): void {
  if (warned.has(scope)) return;
  warned.add(scope);
  const message = error instanceof Error ? error.message : String(error);
  console.warn(
    JSON.stringify({ route: "paid-api-guard", level: "warn", scope, message }),
  );
}

function drizzleStore(): PaidApiStore {
  return {
    async reserve(input) {
      const db = await getDb();
      const where = and(
        eq(paidApiDailyUsage.source, input.source),
        eq(paidApiDailyUsage.day, input.day),
      );

      if (input.cap <= 0) {
        const rows = await db
          .select({ calls: paidApiDailyUsage.calls, cappedAt: paidApiDailyUsage.cappedAt })
          .from(paidApiDailyUsage)
          .where(where)
          .limit(1);
        return {
          allowed: false,
          calls: rows[0]?.calls ?? 0,
          cappedAt: rows[0]?.cappedAt ?? null,
        };
      }

      // 첫 호출은 INSERT, 이후는 calls < cap 일 때만 UPDATE — D1 이 행 단위로 직렬화하므로 원자적이다.
      const inserted = await db
        .insert(paidApiDailyUsage)
        .values({
          source: input.source,
          day: input.day,
          calls: 1,
          cappedAt: input.cap <= 1 ? input.nowIso : null,
          updatedAt: input.nowIso,
        })
        .onConflictDoUpdate({
          target: [paidApiDailyUsage.source, paidApiDailyUsage.day],
          set: {
            calls: sql`${paidApiDailyUsage.calls} + 1`,
            cappedAt: sql`CASE WHEN ${paidApiDailyUsage.calls} + 1 >= ${input.cap} THEN COALESCE(${paidApiDailyUsage.cappedAt}, ${input.nowIso}) ELSE ${paidApiDailyUsage.cappedAt} END`,
            updatedAt: input.nowIso,
          },
          setWhere: sql`${paidApiDailyUsage.calls} < ${input.cap}`,
        })
        .returning({ calls: paidApiDailyUsage.calls, cappedAt: paidApiDailyUsage.cappedAt });

      if (inserted.length > 0) {
        const row = inserted[0]!;
        return { allowed: row.calls <= input.cap, calls: row.calls, cappedAt: row.cappedAt };
      }

      // 상한에 닿아 갱신이 건너뛰어졌다 — 현재 값을 읽고, 처음 닿은 시각을 남긴다
      const rows = await db
        .select({ calls: paidApiDailyUsage.calls, cappedAt: paidApiDailyUsage.cappedAt })
        .from(paidApiDailyUsage)
        .where(where)
        .limit(1);
      const calls = rows[0]?.calls ?? input.cap;
      let cappedAt = rows[0]?.cappedAt ?? null;
      if (!cappedAt) {
        cappedAt = input.nowIso;
        await db.update(paidApiDailyUsage).set({ cappedAt }).where(where);
      }
      return { allowed: false, calls, cappedAt };
    },

    async readDay(day) {
      const db = await getDb();
      const rows = await db
        .select({
          source: paidApiDailyUsage.source,
          calls: paidApiDailyUsage.calls,
          cappedAt: paidApiDailyUsage.cappedAt,
        })
        .from(paidApiDailyUsage)
        .where(eq(paidApiDailyUsage.day, day));
      return rows;
    },
  };
}

async function store(): Promise<PaidApiStore | null> {
  if (storeOverride) return storeOverride;
  if (!isPaidApiGuardEnabled()) return null;
  if (Date.now() < unavailableUntil) return null;
  try {
    // 바인딩이 없으면 getDb 가 던진다 — 그때는 잠시 쉬고 fail-open 으로 간다
    await getDb();
  } catch (error) {
    unavailableUntil = Date.now() + UNAVAILABLE_RETRY_MS;
    warnOnce("unavailable", error);
    return null;
  }
  return drizzleStore();
}

/**
 * upstream 요청을 보내기 직전에 부른다.
 * 허용이면 그 자리에서 오늘 호출 수가 1 늘고, 상한에 닿았으면 allowed:false 다.
 * 저장소를 못 쓰면 이 인스턴스 메모리 카운터로 센다(상한을 넘기면 불허) + 경고 로그.
 */
export async function reservePaidApiCall(
  source: PaidApiSource,
  options: { now?: Date | number; cap?: number } = {},
): Promise<PaidApiGuardDecision> {
  const now = options.now != null ? new Date(options.now) : new Date();
  const day = utcDayKey(now);
  const cap = options.cap ?? dailyCapFor(source);
  const nowIso = now.toISOString();

  const target = await store();
  if (!target) {
    // 가드를 일부러 끈 환경(로컬·테스트)은 예전처럼 통과시킨다. 켜져 있는데 저장소가 죽은 때만 메모리로 센다.
    if (!isPaidApiGuardEnabled()) {
      return { allowed: true, capped: false, source, day, calls: 0, cap, storage: "unavailable" };
    }
    return reserveInMemory(source, day, cap);
  }

  try {
    const result = await target.reserve({ source, day, cap, nowIso });
    if (result.allowed) {
      return {
        allowed: true,
        capped: false,
        source,
        day,
        calls: result.calls,
        cap,
        storage: "d1",
      };
    }
    return {
      allowed: false,
      capped: true,
      source,
      day,
      calls: result.calls,
      cap,
      storage: "d1",
    };
  } catch (error) {
    warnOnce(`reserve:${source}`, error);
    return reserveInMemory(source, day, cap);
  }
}

/**
 * 오늘의 원천별 상태 — 호출 수를 늘리지 않는다. 파이프라인 상태줄이 상한 도달을 표시할 때 읽는다.
 * 가드가 꺼져 있거나 저장소를 못 읽으면 null.
 */
export async function readPaidApiGuardStatus(
  options: { now?: Date | number } = {},
): Promise<PaidApiGuardStatus | null> {
  const day = utcDayKey(options.now ?? new Date());
  const target = await store();
  if (!target) return null;
  try {
    const rows = await target.readDay(day);
    const bySource = new Map(rows.map((row) => [row.source, row]));
    const sources: PaidApiSourceStatus[] = PAID_API_SOURCES.map((source) => {
      const row = bySource.get(source);
      const cap = dailyCapFor(source);
      const calls = row?.calls ?? 0;
      return {
        source,
        nameKo: PAID_API_LABELS[source].ko,
        nameEn: PAID_API_LABELS[source].en,
        calls,
        cap,
        capped: calls >= cap,
        cappedAt: row?.cappedAt ?? null,
      };
    });
    return { day, sources, cappedCount: sources.filter((s) => s.capped).length };
  } catch (error) {
    warnOnce("status", error);
    return null;
  }
}

/** 테스트가 저장소를 갈아 끼우거나 되돌릴 때 */
export function __setPaidApiStoreForTests(store: PaidApiStore | null): void {
  storeOverride = store;
}

/** 테스트가 실패 기억·경고를 초기화할 때 */
export function __resetPaidApiGuardForTests(): void {
  storeOverride = null;
  unavailableUntil = 0;
  warned.clear();
  memoryUsage.clear();
}
