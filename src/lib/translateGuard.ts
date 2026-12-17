import { configuredProviders } from "@/lib/translateProviders";
import { readLlmCache, writeLlmCache } from "@/lib/llm/llmResultCache";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 번역 비용 방어선. 공식 번역 API(DeepL·Google)는 글자 수로 요금이 붙는데, 화면을 열 때마다 같은 기사를
 * 다시 번역하면 3일에 30만 원이 나갔다(2026-12). 여기서 세 가지를 막는다.
 *  1) 같은 글은 한 번만 번역한다: D1(`llm_result_cache`, 종류 translation)에 결과를 남겨 워커가 여럿이어도 재사용한다.
 *  2) 하루에 번역하는 글자 수에 상한을 둔다. 넘으면 번역하지 않고 원문을 그대로 돌려준다.
 *  3) 요청 하나의 글자 수를 제한한다(라우트가 쓴다).
 *
 * 공식 키가 없어 비공식 gtx만 쓰는 배포는 요금이 없으므로 상한을 적용하지 않는다.
 */

/** 글 하나의 상한. 기사 본문 발췌(800자)보다 넉넉하다 */
export const TRANSLATE_MAX_TEXT_CHARS = 1200;
/** 요청 하나의 글자 수 합 상한 */
export const TRANSLATE_MAX_REQUEST_CHARS = 12_000;
/** 하루 상한 기본값. 환경 변수 TRANSLATE_DAILY_CHAR_BUDGET 으로 바꾼다. 시작값이며 실측이 아니다 */
export const TRANSLATE_DEFAULT_DAILY_CHARS = 200_000;
/** 번역 결과를 남겨 두는 기간 */
const SHARED_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** D1에 쌓인 사용량을 다시 읽는 간격 */
const BUDGET_SYNC_MS = 30_000;

type Env = Record<string, string | undefined>;

export function dailyCharBudget(env: Env = process.env): number {
  const raw = Number(env.TRANSLATE_DAILY_CHAR_BUDGET);
  return Number.isFinite(raw) && raw >= 0 && env.TRANSLATE_DAILY_CHAR_BUDGET?.trim() ? Math.floor(raw) : TRANSLATE_DEFAULT_DAILY_CHARS;
}

/** 요금이 드는 공식 공급자가 첫째로 잡히는가 */
export function usesPaidTranslation(env: Env = process.env): boolean {
  return configuredProviders(env)[0] !== "gtx";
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

type Usage = { day: string; used: number; syncedAt: number };
let usage: Usage = { day: "", used: 0, syncedAt: 0 };

/**
 * 오늘 번역할 글자 수를 `chars`만큼 잡는다. 상한을 넘으면 false.
 * 사용량은 인스턴스 메모리에 세고, 30초마다 D1 값과 맞춘다. 인스턴스끼리 동시에 쓰면 조금 덜 세므로
 * 상한은 정확한 한도가 아니라 폭주를 막는 안전망이다.
 */
export async function reserveTranslateBudget(chars: number, now: number = Date.now(), env: Env = process.env): Promise<boolean> {
  const day = dayKey(now);
  if (usage.day !== day) usage = { day, used: 0, syncedAt: 0 };
  const key = `translation-budget:${day}`;
  if (now - usage.syncedAt > BUDGET_SYNC_MS) {
    usage.syncedAt = now;
    const remote = await readLlmCache<{ used?: number }>("translation", key, now);
    const used = Number(remote?.value?.used);
    if (Number.isFinite(used) && used > usage.used) usage.used = used;
  }
  if (usage.used + chars > dailyCharBudget(env)) return false;
  usage.used += chars;
  // 쓰기는 동기화 때와 같은 간격으로만 한다. 호출마다 쓰면 D1 쓰기가 번역 건수만큼 는다
  if (usage.syncedAt === now) {
    await writeLlmCache("translation", key, { used: usage.used }, { ttlMs: 2 * 24 * 60 * 60 * 1000, now });
  }
  return true;
}

export function usedTranslateChars(): number {
  return usage.used;
}

export function resetTranslateGuardForTests(): void {
  usage = { day: "", used: 0, syncedAt: 0 };
}
