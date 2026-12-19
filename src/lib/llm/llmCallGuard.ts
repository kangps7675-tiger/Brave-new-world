/**
 * 서버 키 Claude 호출의 마지막 잠금장치.
 *
 * 화면에서 버튼 하나를 누를 때 서버 키(ANTHROPIC_API_KEY)로 Claude 를 부르는 보고서가 있다.
 * 한 번 만든 글은 D1(llm_result_cache)에 남겨 다시 사 오지 않게 해 두었지만, 그 앞단에는
 * 두 가지 틈이 남아 있었다.
 *  1) 캐시가 아직 비어 있는 순간에 같은 요청이 수백 개 들어오면, 모두 "캐시 없음"을 보고
 *     각자 Claude 를 부른다. 그 한 초에 수백 번 과금된다.
 *  2) 하루 전체로 볼 때 몇 번까지 써도 되는지 상한이 없었다. 새 사안·새 문서가 계속 들어오면
 *     트래픽이 몰린 날 크레딧이 그대로 빠져나간다.
 *
 * 여기서 둘을 막는다.
 *  - withLlmSingleFlight(key, task): 프로세스 안에서 같은 키의 생성 중 약속을 하나만 두고,
 *    뒤에 온 요청은 그 약속을 나눠 쓴다(500명이 같은 초에 눌러도 Claude 호출은 1번).
 *  - reserveLlmDailyCall(): D1(`llm_daily_usage`, drizzle/0060)의 카운터를 원자적으로 1 늘리고,
 *    하루 상한(LLM_DAILY_CAP, 기본 100회)에 닿으면 false. 호출부는 규칙 폴백을 돌려준다.
 *    저장소가 없거나 실패하면 이 인스턴스 메모리 카운터로 막는다(fail-closed — 열어 두면
 *    저장소 장애 중에 크레딧이 그대로 나간다).
 *
 * Claude 를 부르는 세 보고서 경로(deep-report/brief, dossier-claims, official-docs/brief)가 이 길목을 지난다.
 */

import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { llmDailyUsage } from "@/db/schema";
import type { AppDb } from "@/db/client";

type Env = Record<string, string | undefined>;

/** 하루 전체 Claude 호출 상한 기본값. 환경 변수 LLM_DAILY_CAP 으로 바꾼다 */
export const LLM_DEFAULT_DAILY_CALLS = 100;

/** D1 저장소가 없거나 실패한 뒤 이만큼은 다시 붙여 보지 않는다 */
const UNAVAILABLE_RETRY_MS = 60_000;

export function llmDailyCallCap(env: Env = process.env): number {
  const raw = env.LLM_DAILY_CAP;
  if (raw == null || String(raw).trim() === "") return LLM_DEFAULT_DAILY_CALLS;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : LLM_DEFAULT_DAILY_CALLS;
}

function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/* ───────────────────────── 동시 요청 합치기 (single-flight) ───────────────────────── */

const inFlight = new Map<string, Promise<unknown>>();

/**
 * 같은 키의 작업이 이미 진행 중이면 그 약속을 그대로 돌려준다.
 * 작업이 끝나면(성공·실패 모두) 지도에서 지워 다음 요청은 새로 시작한다.
 */
export async function withLlmSingleFlight<T>(key: string, task: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key);
  if (running) return running as Promise<T>;
  const promise = task().finally(() => {
    if (inFlight.get(key) === promise) inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

/* ───────────────────────── 하루 호출 수 상한 (D1 원자적 카운터) ───────────────────────── */

export type LlmDailyReserveInput = {
  /** UTC YYYY-MM-DD */
  day: string;
  /** 오늘 상한 */
  cap: number;
  /** 예약 시각 (UTC ISO) */
  nowIso: string;
};

export type LlmDailyReserveResult = { allowed: boolean; calls: number; cappedAt: string | null };

/** 저장소 — 테스트가 갈아 끼울 수 있게 좁게 잡는다 */
export type LlmDailyStore = {
  /**
   * 그날 호출 수를 원자적으로 1 늘린다. 이미 상한에 닿았으면 늘리지 않고
   * allowed:false 와 현재 값을 돌려준다. 동시에 불려도 상한을 넘겨 허용하지 않는다.
   */
  reserve(input: LlmDailyReserveInput): Promise<LlmDailyReserveResult>;
};

/**
 * D1(`llm_daily_usage`)을 쓰는 저장소.
 * 증가는 INSERT … ON CONFLICT DO UPDATE … WHERE calls < cap 한 문장으로 한다.
 * D1 이 행 단위로 직렬화하므로 동시 요청이 몰려도 상한을 넘겨 허용하는 경우가 없다.
 */
export function createLlmDailyStore(db: AppDb): LlmDailyStore {
  return {
    async reserve({ day, cap, nowIso }) {
      if (cap <= 0) {
        const rows = await db
          .select({ calls: llmDailyUsage.calls, cappedAt: llmDailyUsage.cappedAt })
          .from(llmDailyUsage)
          .where(eq(llmDailyUsage.day, day))
          .limit(1);
        return {
          allowed: false,
          calls: rows[0]?.calls ?? 0,
          cappedAt: rows[0]?.cappedAt ?? null,
        };
      }

      const inserted = await db
        .insert(llmDailyUsage)
        .values({
          day,
          calls: 1,
          cappedAt: cap <= 1 ? nowIso : null,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: [llmDailyUsage.day],
          set: {
            calls: sql`${llmDailyUsage.calls} + 1`,
            cappedAt: sql`CASE WHEN ${llmDailyUsage.calls} + 1 >= ${cap} THEN COALESCE(${llmDailyUsage.cappedAt}, ${nowIso}) ELSE ${llmDailyUsage.cappedAt} END`,
            updatedAt: nowIso,
          },
          setWhere: sql`${llmDailyUsage.calls} < ${cap}`,
        })
        .returning({ calls: llmDailyUsage.calls, cappedAt: llmDailyUsage.cappedAt });

      if (inserted.length > 0) {
        const row = inserted[0]!;
        return { allowed: row.calls <= cap, calls: row.calls, cappedAt: row.cappedAt };
      }

      // 상한에 막혀 갱신이 건너뛰어졌다 — 현재 값을 읽고 처음 닿은 시각을 남긴다
      const rows = await db
        .select({ calls: llmDailyUsage.calls, cappedAt: llmDailyUsage.cappedAt })
        .from(llmDailyUsage)
        .where(eq(llmDailyUsage.day, day))
        .limit(1);
      const calls = rows[0]?.calls ?? cap;
      let cappedAt = rows[0]?.cappedAt ?? null;
      if (!cappedAt) {
        cappedAt = nowIso;
        await db.update(llmDailyUsage).set({ cappedAt, updatedAt: nowIso }).where(eq(llmDailyUsage.day, day));
      }
      return { allowed: false, calls, cappedAt };
    },
  };
}

let memoryUsage: { day: string; calls: number } = { day: "", calls: 0 };
let lastKnownCalls = 0;
let storeOverride: LlmDailyStore | null = null;
let unavailableUntil = 0;
const warned = new Set<string>();

/**
 * D1 카운터를 쓸 수 있는 환경인가.
 * - LLM_DAILY_GUARD_D1=on/off 로 강제할 수 있다(테스트·로컬).
 * - 지정이 없으면 프로덕션(Workers 바인딩)이거나 HTTP D1 자격 증명이 다 있을 때만 켠다.
 *   next dev 에서는 wrangler 프록시를 띄우게 되므로 건드리지 않는다.
 */
export function isLlmDailyGuardD1Enabled(): boolean {
  const flag = process.env.LLM_DAILY_GUARD_D1?.trim().toLowerCase();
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
  console.warn(JSON.stringify({ route: "llm-call-guard", level: "warn", scope, message }));
}

async function budgetStore(): Promise<LlmDailyStore | null> {
  if (storeOverride) return storeOverride;
  if (!isLlmDailyGuardD1Enabled()) return null;
  if (Date.now() < unavailableUntil) return null;
  try {
    return createLlmDailyStore(await getDb());
  } catch (error) {
    unavailableUntil = Date.now() + UNAVAILABLE_RETRY_MS;
    warnOnce("unavailable", error);
    return null;
  }
}

/** D1 없이 이 인스턴스 안에서만 세는 폴백(로컬·테스트·저장소 장애) — 상한을 넘기지 않는다 */
function reserveInMemory(day: string, cap: number): LlmDailyReserveResult {
  const used = memoryUsage.day === day ? memoryUsage.calls : 0;
  memoryUsage = { day, calls: used };
  if (cap <= 0 || used + 1 > cap) return { allowed: false, calls: used, cappedAt: null };
  memoryUsage = { day, calls: used + 1 };
  return { allowed: true, calls: used + 1, cappedAt: null };
}

/**
 * 오늘 Claude 호출 한 번을 잡는다. 상한에 닿았으면 false.
 * 상한은 "정확한 예산표"가 아니라 폭주를 막는 안전망이므로, 예약 뒤 호출이 실패해도 되돌리지 않는다.
 */
export async function reserveLlmDailyCall(
  now: number = Date.now(),
  env: Env = process.env,
): Promise<boolean> {
  const day = dayKey(now);
  const cap = llmDailyCallCap(env);
  const nowIso = new Date(now).toISOString();

  const target = await budgetStore();
  if (target) {
    try {
      const result = await target.reserve({ day, cap, nowIso });
      lastKnownCalls = result.calls;
      return result.allowed;
    } catch (error) {
      warnOnce("reserve", error);
      // 저장소 호출이 실패하면 이 인스턴스 메모리 카운터로 막는다
    }
  }

  const result = reserveInMemory(day, cap);
  lastKnownCalls = result.calls;
  return result.allowed;
}

export function usedLlmCalls(): number {
  return lastKnownCalls;
}

/** 테스트가 저장소를 갈아 끼우거나 되돌릴 때 */
export function __setLlmDailyStoreForTests(store: LlmDailyStore | null): void {
  storeOverride = store;
}

/** 테스트가 메모리 카운터·진행 중 지도·경고를 초기화할 때 */
export function resetLlmCallGuardForTests(): void {
  memoryUsage = { day: "", calls: 0 };
  lastKnownCalls = 0;
  storeOverride = null;
  unavailableUntil = 0;
  warned.clear();
  inFlight.clear();
}
