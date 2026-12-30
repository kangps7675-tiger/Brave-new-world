import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { translateDailyUsage } from "@/db/schema";
import type { AppDb } from "@/db/client";
import { configuredProviders, translateWithProviders } from "@/lib/translateProviders";
import type { TranslateProvider } from "@/lib/translateProviders";
import { readLlmCache, writeLlmCache } from "@/lib/llm/llmResultCache";
import { fixKoreanTranslation, isKnownMistranslation, isMeaningFlip } from "@/lib/news/translationKoPostEdit";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 번역 비용 방어선. 공식 번역 API(DeepL·Google)는 글자 수로 요금이 붙는데, 화면을 열 때마다 같은 기사를
 * 다시 번역하면 3일에 30만 원이 나갔다(2026-12). 여기서 세 가지를 막는다.
 *  1) 같은 글은 한 번만 번역한다: D1(`llm_result_cache`, 종류 translation)에 결과를 남겨 워커가 여럿이어도 재사용한다.
 *  2) 하루에 번역하는 글자 수에 상한을 둔다. 넘으면 번역하지 않고 원문을 그대로 돌려준다.
 *     사용량은 D1(`translate_daily_usage`, drizzle/0059)에서 원자적으로 센다 — 인스턴스가 여럿이어도
 *     한도를 함께 지킨다. 예전처럼 인메모리로 세고 30초마다 맞추면 그 사이 인스턴스 수만큼 초과했다.
 *  3) 요청 하나의 글자 수를 제한한다(라우트가 쓴다).
 *
 * 공식 키가 없어 비공식 gtx만 쓰는 배포는 요금이 없으므로 상한을 적용하지 않는다.
 * 공식 키가 있으면 상한에 걸리거나 공급자가 실패해도 gtx로 넘어가지 않고 원문을 둔다(`configuredProviders`).
 */

/** 글 하나의 상한. 기사 본문 발췌(800자)보다 넉넉하다 */
export const TRANSLATE_MAX_TEXT_CHARS = 1200;
/** 요청 하나의 글자 수 합 상한 */
export const TRANSLATE_MAX_REQUEST_CHARS = 12_000;
/** 하루 상한 기본값. 환경 변수 TRANSLATE_DAILY_CHAR_BUDGET 으로 바꾼다. 시작값이며 실측이 아니다 */
export const TRANSLATE_DEFAULT_DAILY_CHARS = 200_000;
/** 번역 결과를 남겨 두는 기간 */
const SHARED_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * 뜻이 뒤집혀 보류한 번역을 D1에 기억하는 기간. 이 동안 같은 글이 다시 들어오면(다른 인스턴스·다음 요청 포함)
 * 공급자를 부르지 않고 예산도 잡지 않는다. 규칙이 개선되면 하루 뒤에 다시 시도한다.
 */
export const HELD_FOR_FLIP_TTL_MS = 24 * 60 * 60 * 1000;
/** 보류 표시값 — 번역문이 아니라 「이 글은 뜻이 뒤집혀 내주지 않았다」는 표시만 남긴다 */
const HELD_FOR_FLIP_MARKER = "held-for-flip";
/** D1 저장소가 없거나 실패한 뒤 이만큼은 다시 붙여 보지 않는다 */
const UNAVAILABLE_RETRY_MS = 60_000;

type Env = Record<string, string | undefined>;

export function dailyCharBudget(env: Env = process.env): number {
  const raw = Number(env.TRANSLATE_DAILY_CHAR_BUDGET);
  return Number.isFinite(raw) && raw >= 0 && env.TRANSLATE_DAILY_CHAR_BUDGET?.trim() ? Math.floor(raw) : TRANSLATE_DEFAULT_DAILY_CHARS;
}

/** 요금이 드는 공급자가 첫째로 잡히는가. `paid: true` 면 값이 드는 Anthropic 도 후보에 들어간다 */
export function usesPaidProvider(env: Env = process.env, opts: { paid?: boolean } = {}): boolean {
  const first = configuredProviders(env, opts)[0];
  return first !== undefined && first !== "gtx";
}

/** 요금이 드는 공식 공급자가 첫째로 잡히는가 */
export function usesPaidTranslation(env: Env = process.env): boolean {
  return usesPaidProvider(env, { paid: false });
}

function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sharedTranslationKey(lang: LabelLanguage, text: string): Promise<string> {
  return `translation:${lang}:${await sha256Hex(text)}`;
}

export async function readSharedTranslation(lang: LabelLanguage, text: string): Promise<string | null> {
  const hit = await readLlmCache<string>("translation", await sharedTranslationKey(lang, text));
  return typeof hit?.value === "string" && hit.value ? hit.value : null;
}

export async function writeSharedTranslation(lang: LabelLanguage, text: string, out: string): Promise<void> {
  await writeLlmCache("translation", await sharedTranslationKey(lang, text), out, { ttlMs: SHARED_TTL_MS });
}

/**
 * 뜻이 뒤집혀 보류한 글의 D1 키. 번역문 키(`translation:`)와 접두사를 나눠 섞이지 않게 한다 —
 * 번역문이 아니므로 읽을 때도 보류 표시(HELD_FOR_FLIP_MARKER)인지 확인한다.
 */
export async function sharedHeldForFlipKey(lang: LabelLanguage, text: string): Promise<string> {
  return `translation-held:${lang}:${await sha256Hex(text)}`;
}

/** D1 공용 캐시에 이 글의 번역 보류가 남아 있는가 */
export async function readSharedHeldForFlip(lang: LabelLanguage, text: string): Promise<boolean> {
  if (lang !== "ko") return false;
  const hit = await readLlmCache<string>("translation", await sharedHeldForFlipKey(lang, text));
  return hit?.value === HELD_FOR_FLIP_MARKER;
}

/** 뜻이 뒤집힌 번역 보류를 D1에 남긴다(네거티브 캐시). 번역문은 저장하지 않는다 */
export async function writeSharedHeldForFlip(lang: LabelLanguage, text: string): Promise<void> {
  if (lang !== "ko") return;
  await writeLlmCache("translation", await sharedHeldForFlipKey(lang, text), HELD_FOR_FLIP_MARKER, { ttlMs: HELD_FOR_FLIP_TTL_MS });
}

/* ──────────────── 서버 번역 공통 길목 — D1 캐시 · 동시 요청 합치기 · 하루 글자 수 상한 ──────────────── */

/** 길목을 지난 번역 결과. provider 가 cache 면 D1 에 있던 글이다 */
export type GuardedTranslateResult = { text: string; provider: TranslateProvider | "cache" };

export type GuardedTranslateOptions = {
  text: string;
  target: LabelLanguage;
  userAgent: string;
  env?: Env;
  fetchImpl?: typeof fetch;
  /** 값이 드는 Anthropic 까지 허용할지. 결과를 D1·DB에 저장하는 서버 경로만 켠다 */
  paid?: boolean;
  now?: number;
};

/**
 * 같은 글을 지금 다른 요청이 번역 중이면 그 약속을 나눠 쓴다.
 * 공식 문서 제목(translateOnRead)·인물 발언(translateRecords)·화면 번역(koreanTranslate)이
 * 서로 다른 길로 들어와도 이 지도 하나를 지난다 — 동시에 500명이 같은 제목을 열어도 공급자는 한 번만 불린다.
 */
const sharedInFlight = new Map<string, Promise<GuardedTranslateResult | null>>();

/**
 * 뜻이 뒤집혀 내주지 않은 원문(한국어 목표) — 뉴스 번역이 이 글을 「번역 보류」로 표시할 수 있게 남긴다.
 * 19차 점검: 길목이 뒤집힌 번역을 막자 데스크까지 뒤집힌 제목이 가지 않아 `translationHeld`가 한 번도 붙지 않았다.
 */
const heldForFlip = new Set<string>();
const HELD_FOR_FLIP_MAX = 2000;

export function isTranslationHeldForFlip(text: string): boolean {
  return heldForFlip.has(text.trim());
}

function rememberHeldForFlip(text: string): void {
  if (heldForFlip.size >= HELD_FOR_FLIP_MAX) heldForFlip.clear();
  heldForFlip.add(text);
}

/**
 * 서버에서 번역을 부르는 모든 길이 지나야 하는 길목.
 *  1) D1 30일 공용 캐시(같은 글은 어느 인스턴스에서도 다시 번역하지 않는다)
 *  2) 뜻이 뒤집혀 보류한 글은 D1에 24시간 네거티브 캐시로 기억한다(공급자 호출 0회 · 예산 차감 0자)
 *  3) 진행 중인 같은 글의 약속 공유(동시 유료 호출 합치기)
 *  4) 요금이 드는 공급자면 D1 원자적 하루 글자 수 상한 예약 — 넘으면 부르지 않고 null
 *  5) 공식 API 결과는 D1 에 남긴다(gtx 결과는 남기지 않는다 — 키를 넣은 뒤에도 계속 쓰이면 안 된다)
 *
 * 상한에 막히거나 공급자가 실패하면 null. 부르는 쪽이 원문을 그대로 둔다.
 */
export async function translateWithGuard(opts: GuardedTranslateOptions): Promise<GuardedTranslateResult | null> {
  const text = opts.text.trim();
  if (!text) return null;
  const key = `${opts.target}:${opts.paid ? "paid" : "std"}:${text}`;
  const running = sharedInFlight.get(key);
  if (running) return running;

  const task = (async (): Promise<GuardedTranslateResult | null> => {
    const env = opts.env ?? process.env;
    // 목표가 한국어면 번역 공급자(DeepL·Google·gtx)가 남긴 대역투를 원문과 대조해 바로잡는다.
    // 예전에 D1 캐시에 들어간 번역문도 읽을 때 같은 교정을 거친다.
    const polish = (out: string): string => (opts.target === "ko" ? fixKoreanTranslation(text, out) : out);
    const shared = await readSharedTranslation(opts.target, text);
    // 알려진 오역(courts → 법원)으로 남은 캐시는 쓰지 않고 다시 번역한다
    if (shared && !(opts.target === "ko" && isKnownMistranslation(text, shared))) {
      guardStats.cache += 1;
      return { text: polish(shared), provider: "cache" };
    }

    // 뜻이 뒤집혀 보류한 글은 다시 번역하지 않는다 — 이 인스턴스가 기억했거나 D1 공용 캐시(다른 인스턴스·이전 요청)에
    // 남아 있으면 공급자도 부르지 않고 예산도 잡지 않는다. D1에서 읽은 보류는 인메모리에도 되살린다.
    if (opts.target === "ko") {
      if (heldForFlip.has(text) || (await readSharedHeldForFlip(opts.target, text))) {
        rememberHeldForFlip(text);
        return null;
      }
    }

    if (usesPaidProvider(env, { paid: opts.paid })) {
      const allowed = await reserveTranslateBudget(text.length, opts.now, env);
      if (!allowed) {
        guardStats.budgetDenied += 1;
        return null;
      }
    }

    const result = await translateWithProviders(text, opts.target, {
      env,
      fetchImpl: opts.fetchImpl,
      userAgent: opts.userAgent,
      paid: opts.paid,
    });
    if (!result) {
      guardStats.providerFailed += 1;
      return null;
    }
    guardStats.translated += 1;
    const polished = { ...result, text: polish(result.text) };
    // 다시 번역해도 뜻이 뒤집히면(부정이 빠짐·오르내림이 거꾸로) 내주지도 남기지도 않는다 — 부르는 쪽이 원문을 둔다.
    // 화면 번역(클라이언트 재번역)이 편집 데스크가 버린 오역을 다시 띄우던 길을 막는다(18차 점검)
    if (opts.target === "ko" && isMeaningFlip(text, polished.text)) {
      guardStats.providerFailed += 1;
      rememberHeldForFlip(text);
      // 보류 판정도 gtx 결과는 남기지 않는다 — 키를 넣은 뒤에도 gtx 판정으로 막히면 안 된다.
      // 공식 공급자 결과만 D1에 보류로 기억해, 다른 인스턴스의 같은 요청이 다시 과금되지 않게 한다.
      if (result.provider !== "gtx") await writeSharedHeldForFlip(opts.target, text);
      return null;
    }
    // gtx 결과는 공식 API보다 낮은 품질이라 남겨 두면 키를 넣은 뒤에도 계속 쓰인다. 공식 결과만 저장한다.
    if (result.provider !== "gtx") await writeSharedTranslation(opts.target, text, polished.text);
    return polished;
  })();

  sharedInFlight.set(key, task);
  try {
    return await task;
  } finally {
    if (sharedInFlight.get(key) === task) sharedInFlight.delete(key);
  }
}

/* ───────────────────────── 하루 글자 수 상한 (D1 원자적 카운터) ───────────────────────── */

/** 원자적 예약 한 번의 결과 */
export type TranslateBudgetReserveResult = { allowed: boolean; usedChars: number; cappedAt: string | null };

export type TranslateBudgetReserveInput = {
  /** UTC YYYY-MM-DD */
  day: string;
  /** 이번에 예약할 글자 수 */
  chars: number;
  /** 오늘 상한 */
  cap: number;
  /** 예약 시각 (UTC ISO) */
  nowIso: string;
};

/** 저장소 — 테스트가 갈아 끼울 수 있게 좁게 잡는다 */
export type TranslateBudgetStore = {
  /**
   * 그날 사용량에 `chars` 를 원자적으로 더한다. `used + chars` 가 상한을 넘으면 더하지 않고
   * allowed:false 와 현재 사용량을 돌려준다. 동시에 불려도 상한을 넘겨 허용하지 않는다.
   */
  reserve(input: TranslateBudgetReserveInput): Promise<TranslateBudgetReserveResult>;
};

/**
 * D1(`translate_daily_usage`)을 쓰는 저장소. 테스트가 가짜 D1(인메모리 SQLite)을 끼워
 * SQL 자체를 그대로 돌려 볼 수 있게 따로 내보낸다.
 *
 * 증가는 INSERT … ON CONFLICT DO UPDATE … WHERE used_chars + excluded.used_chars <= cap 한 문장으로
 * 한다. D1 이 행 단위로 직렬화하므로 동시 요청이 몰려도 상한을 넘겨 허용하는 경우가 없다.
 */
export function createTranslateBudgetStore(db: AppDb): TranslateBudgetStore {
  return {
    async reserve({ day, chars, cap, nowIso }) {
      if (cap <= 0 || chars > cap) {
        const rows = await db
          .select({ usedChars: translateDailyUsage.usedChars, cappedAt: translateDailyUsage.cappedAt })
          .from(translateDailyUsage)
          .where(eq(translateDailyUsage.day, day))
          .limit(1);
        return {
          allowed: false,
          usedChars: rows[0]?.usedChars ?? 0,
          cappedAt: rows[0]?.cappedAt ?? null,
        };
      }

      // 첫 요청은 INSERT, 이후는 used_chars + chars <= cap 일 때만 UPDATE — D1 이 행 단위로 직렬화하므로 원자적이다.
      const inserted = await db
        .insert(translateDailyUsage)
        .values({
          day,
          usedChars: chars,
          cappedAt: chars >= cap ? nowIso : null,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: [translateDailyUsage.day],
          set: {
            usedChars: sql`${translateDailyUsage.usedChars} + ${chars}`,
            cappedAt: sql`CASE WHEN ${translateDailyUsage.usedChars} + ${chars} >= ${cap} THEN COALESCE(${translateDailyUsage.cappedAt}, ${nowIso}) ELSE ${translateDailyUsage.cappedAt} END`,
            updatedAt: nowIso,
          },
          setWhere: sql`${translateDailyUsage.usedChars} + ${chars} <= ${cap}`,
        })
        .returning({ usedChars: translateDailyUsage.usedChars, cappedAt: translateDailyUsage.cappedAt });

      if (inserted.length > 0) {
        const row = inserted[0]!;
        return { allowed: true, usedChars: row.usedChars, cappedAt: row.cappedAt };
      }

      // 상한에 막혀 갱신이 건너뛰어졌다 — 현재 값을 읽고 처음 닿은 시각을 남긴다
      const rows = await db
        .select({ usedChars: translateDailyUsage.usedChars, cappedAt: translateDailyUsage.cappedAt })
        .from(translateDailyUsage)
        .where(eq(translateDailyUsage.day, day))
        .limit(1);
      const usedChars = rows[0]?.usedChars ?? 0;
      let cappedAt = rows[0]?.cappedAt ?? null;
      if (!cappedAt) {
        cappedAt = nowIso;
        await db
          .update(translateDailyUsage)
          .set({ cappedAt, updatedAt: nowIso })
          .where(eq(translateDailyUsage.day, day));
      }
      return { allowed: false, usedChars, cappedAt };
    },
  };
}

type Usage = { day: string; usedChars: number };
let memoryUsage: Usage = { day: "", usedChars: 0 };
let lastKnownUsage: Usage = { day: "", usedChars: 0 };
let storeOverride: TranslateBudgetStore | null = null;
let unavailableUntil = 0;
const warned = new Set<string>();

/**
 * D1 카운터를 쓸 수 있는 환경인가.
 * - TRANSLATE_BUDGET_D1=on/off 로 강제할 수 있다(테스트·로컬).
 * - 지정이 없으면 프로덕션(Workers 바인딩)이거나 HTTP D1 자격 증명이 다 있을 때만 켠다.
 *   next dev 에서는 wrangler 프록시를 띄우게 되므로 건드리지 않는다.
 */
export function isTranslateBudgetD1Enabled(): boolean {
  const flag = process.env.TRANSLATE_BUDGET_D1?.trim().toLowerCase();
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
  console.warn(JSON.stringify({ route: "translate-guard", level: "warn", scope, message }));
}

async function budgetStore(): Promise<TranslateBudgetStore | null> {
  if (storeOverride) return storeOverride;
  if (!isTranslateBudgetD1Enabled()) return null;
  if (Date.now() < unavailableUntil) return null;
  try {
    // 바인딩이 없으면 getDb 가 던진다 — 그때는 잠시 쉬고 메모리 카운터로 막는다
    return createTranslateBudgetStore(await getDb());
  } catch (error) {
    unavailableUntil = Date.now() + UNAVAILABLE_RETRY_MS;
    warnOnce("unavailable", error);
    return null;
  }
}

/** D1 없이 이 인스턴스 안에서만 세는 폴백(로컬·테스트·저장소 장애) */
function reserveInMemory(day: string, chars: number, cap: number): TranslateBudgetReserveResult {
  const used = memoryUsage.day === day ? memoryUsage.usedChars : 0;
  memoryUsage = { day, usedChars: used };
  if (cap <= 0 || used + chars > cap) return { allowed: false, usedChars: used, cappedAt: null };
  memoryUsage = { day, usedChars: used + chars };
  return { allowed: true, usedChars: used + chars, cappedAt: null };
}

/**
 * 오늘 번역할 글자 수를 `chars`만큼 잡는다. 상한을 넘으면 false.
 *
 * D1 카운터에 원자적으로 더해 인스턴스가 여럿이어도 한도를 함께 지킨다. 저장소를 못 쓰면
 * 이 인스턴스 메모리로만 세어 막는다(fail-open 하면 유료 요금이 그대로 나간다).
 * 상한은 "정확한 예산표"가 아니라 폭주를 막는 안전망이므로, 예약 뒤 공급자가 실패해도 되돌리지 않는다.
 */
export async function reserveTranslateBudget(chars: number, now: number = Date.now(), env: Env = process.env): Promise<boolean> {
  const day = dayKey(now);
  const cap = dailyCharBudget(env);
  const cost = Math.max(0, Math.ceil(chars));
  if (cost === 0) return true;

  const nowIso = new Date(now).toISOString();
  const target = await budgetStore();
  if (target) {
    try {
      const result = await target.reserve({ day, chars: cost, cap, nowIso });
      lastKnownUsage = { day, usedChars: result.usedChars };
      return result.allowed;
    } catch (error) {
      warnOnce("reserve", error);
      // 저장소 호출이 실패하면 이 인스턴스 메모리 카운터로 막는다
    }
  }

  const result = reserveInMemory(day, cost, cap);
  lastKnownUsage = { day, usedChars: result.usedChars };
  return result.allowed;
}

/**
 * 이 인스턴스가 뜬 뒤 번역 결과 집계 — 한국어 판 제목이 원문으로 나올 때, 하루 상한(budgetDenied)인지
 * 공급자 고장(providerFailed)인지 가른다(2026-12-23 11차 점검). 뉴스 사본의 `translation` 칸에 실린다.
 */
const guardStats = { cache: 0, translated: 0, budgetDenied: 0, providerFailed: 0, since: new Date().toISOString() };

export type TranslateGuardStats = typeof guardStats & { day: string; usedChars: number; cap: number; paid: boolean };

export function translateGuardStats(env: Env = process.env): TranslateGuardStats {
  return {
    ...guardStats,
    day: lastKnownUsage.day,
    usedChars: lastKnownUsage.usedChars,
    cap: dailyCharBudget(env),
    paid: usesPaidTranslation(env),
  };
}

export function usedTranslateChars(): number {
  return lastKnownUsage.usedChars;
}

export function resetTranslateGuardForTests(): void {
  Object.assign(guardStats, { cache: 0, translated: 0, budgetDenied: 0, providerFailed: 0 });
  memoryUsage = { day: "", usedChars: 0 };
  lastKnownUsage = { day: "", usedChars: 0 };
  storeOverride = null;
  unavailableUntil = 0;
  warned.clear();
  sharedInFlight.clear();
  heldForFlip.clear();
}

/** 테스트가 저장소를 갈아 끼우거나 되돌릴 때 */
export function __setTranslateBudgetStoreForTests(store: TranslateBudgetStore | null): void {
  storeOverride = store;
}
