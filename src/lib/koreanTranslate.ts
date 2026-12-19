import type { LabelLanguage } from "@/lib/layerPrefs";
import { translateWithProviders } from "@/lib/translateProviders";
import {
  readSharedTranslation,
  reserveTranslateBudget,
  usesPaidTranslation,
  writeSharedTranslation,
} from "@/lib/translateGuard";
import { fixKoreanTranslation } from "@/lib/news/translationKoPostEdit";
import { hasCyrillicMilitaryTerm, normalizeKoMilitaryTerms, normalizeSourceMilitaryTerms } from "@/lib/militaryTerms";

const translationCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 3000;
/**
 * 같은 문장을 동시에 여러 곳이 요청하면 하나의 약속을 나눠 쓴다.
 *
 * 번역 결과 캐시(메모리·D1)는 번역이 끝난 뒤에야 채워진다. 그 전에 들어온 동시 요청(2~5개)은
 * 각자 캐시를 비껴가 유료 공급자를 병렬로 부르고, 늦게 끝난 응답은 버려지면서 그만큼 요금이 나갔다.
 * 키는 (목표 언어, 정규화한 원문) — 같은 문장이면 어느 컴포넌트·라우트에서 불렀든 하나의 약속을 나눠 쓴다.
 */
const inFlight = new Map<string, Promise<string | null>>();
/** 브라우저 배치 번역이 동시에 같은 글을 보내지 않도록 (목표 언어, 원문)별 진행 중 약속 */
const batchInFlight = new Map<string, Promise<string>>();

/**
 * 목표 언어로 이미 쓰여 번역기가 할 일이 없는 글인가. 맞으면 그대로 돌려줄 값을, 아니면 null.
 * 이미 한국어인 글도 약어만 남아 있을 수 있다("제트 UAV") — 번역 없이 군사 용어만 고친다.
 */
function alreadyInTargetLanguage(text: string, trimmed: string, targetLang: LabelLanguage): string | null {
  if (targetLang === "ko" && isMostlyKorean(trimmed)) return normalizeKoMilitaryTerms(text);
  if (targetLang === "en" && isMostlyEnglish(trimmed)) return text;
  return null;
}

export function isKoreanTranslationEnabled(): boolean {
  // 한글 UI 뉴스·등불·RSS 번역은 항상 켠다 (env로 끄지 않음).
  return true;
}

export function isTranslationEnabled(): boolean {
  return isKoreanTranslationEnabled();
}

/** 이미 한글이 주를 이루면 재번역하지 않음 */
export function isMostlyKorean(text: string): boolean {
  const compact = text.replace(/\s+/g, "");
  if (!compact) return true;
  const hangul = (compact.match(/[\uAC00-\uD7AF\u1100-\u11FF]/g) || []).length;
  const latin = (compact.match(/[a-zA-Z]/g) || []).length;
  const hangulRatio = hangul / compact.length;
  const latinRatio = latin / compact.length;
  // 영문이 절반 가까이이면 한글로 보지 않음 (혼용 제목도 번역 대상)
  if (latinRatio >= 0.45) return false;
  return hangulRatio >= 0.28;
}

/** 이미 영문(Latin)이 주를 이루면 재번역하지 않음 */
export function isMostlyEnglish(text: string): boolean {
  const compact = text.replace(/\s+/g, "");
  if (!compact) return true;
  const latin = (compact.match(/[a-zA-Z]/g) || []).length;
  return latin / compact.length >= 0.45;
}

/**
 * 봇 신원 — **브라우저로 위장하지 말 것.**
 *
 * 이전 값은 `Mozilla/5.0 (compatible; StraitDesk/1.0)` 이었다. 브라우저 UA 위장은
 * 단순 약관 위반과 달리 "우회 의도"로 읽혀 분쟁 시 불리하게 평가된다.
 * 자동화 트래픽임을 정직하게 밝히고, 차단당하면 정식 API로 옮기는 게 맞는 순서다.
 *
 * @see docs/copyright-audit-2026-08-01.md — R-2
 */
const TRANSLATE_USER_AGENT = "ConflictViewBot/1.0 (+https://github.com/kangps7675-tiger/Strait-Desk)";

/**
 * ⚠️ `translate_a/single?client=gtx` 는 **공개 API가 아니라 웹 UI 내부 엔드포인트**다.
 *    Google 서비스 약관은 자동화 수단을 통한 접근을 금지한다.
 *    유료화·트래픽 확대 전에 Cloud Translation API 또는 DeepL API로 전환할 것.
 *
 *    또한 이 경로로 **뉴스 제목·본문 스니펫이 제3자에게 전송**된다.
 *    rssParser 의 스니펫 상한(220자)이 이 노출량의 상한이기도 하다.
 *
 * @see docs/commercial-licensing.md — "Google Translate 비공식"
 */
/** 브라우저에서는 CORS·약관 이슈로 서버 프록시만 사용 */
async function fetchTranslationViaApi(
  text: string,
  targetLang: LabelLanguage,
): Promise<string> {
  const res = await fetch("/api/translate-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texts: [text], lang: targetLang }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return text;
  const data = (await res.json()) as { translations?: unknown };
  const first = Array.isArray(data.translations) ? data.translations[0] : null;
  return typeof first === "string" && first.trim() ? first.trim() : text;
}

async function fetchTranslationDirect(
  text: string,
  targetLang: LabelLanguage,
): Promise<string> {
  // 같은 글은 D1에 남은 번역을 쓴다. 워커 인스턴스가 달라도 요금이 한 번만 나간다.
  const shared = await readSharedTranslation(targetLang, text);
  if (shared) return shared;

  // 요금이 드는 공식 API는 하루 글자 수 상한을 넘으면 부르지 않고 원문을 돌려준다.
  const paid = usesPaidTranslation();
  if (paid && !(await reserveTranslateBudget(text.length))) return text;

  // 공식 API 키가 있으면 DeepL → Google Cloud 순, 없거나 실패하면 비공식 gtx. (translateProviders.ts)
  const result = await translateWithProviders(text, targetLang, {
    userAgent: TRANSLATE_USER_AGENT,
  });
  if (!result) return text;
  // gtx 결과는 공식 API보다 낮은 품질이라 남겨 두면 키를 넣은 뒤에도 계속 쓰인다. 공식 결과만 저장한다.
  if (result.provider !== "gtx") await writeSharedTranslation(targetLang, text, result.text);
  return result.text;
}

async function fetchTranslation(text: string, targetLang: LabelLanguage): Promise<string> {
  if (typeof window !== "undefined") {
    return fetchTranslationViaApi(text, targetLang);
  }
  return fetchTranslationDirect(text, targetLang);
}

/** 클라이언트 배치 번역 — useLocalizedTextMap 등 */
export async function translateTextsBatch(
  texts: string[],
  targetLang: LabelLanguage,
): Promise<string[]> {
  if (texts.length === 0) return [];
  if (!isTranslationEnabled()) return texts;
  if (typeof window === "undefined") {
    // 서버: 같은 글은 한 번만 번역하고, 이미 목표 언어인 글은 translateText 를 부르지 않는다.
    const out = texts.slice();
    const pending = new Map<string, number[]>();
    texts.forEach((t, i) => {
      const trimmed = t.trim();
      if (!trimmed) return;
      const already = alreadyInTargetLanguage(t, trimmed, targetLang);
      if (already != null) {
        out[i] = already;
        return;
      }
      const slots = pending.get(trimmed);
      if (slots) slots.push(i);
      else pending.set(trimmed, [i]);
    });
    const unique = [...pending.keys()];
    const done = await mapPool(unique, (source) => translateText(source, targetLang), 6);
    unique.forEach((source, j) => {
      for (const i of pending.get(source)!) out[i] = done[j]!;
    });
    return out;
  }
  // 브라우저: 이미 받은 번역·이미 목표 언어인 글은 보내지 않고, 같은 글은 한 번만 보낸다.
  // 다른 화면이 같은 글을 번역하는 중이면 그 약속을 기다린다(요청이 겹쳐 두 번 과금되지 않게).
  const out = texts.slice();
  const pending = new Map<string, number[]>();
  const waiting: Array<{ index: number; promise: Promise<string> }> = [];
  texts.forEach((t, i) => {
    const trimmed = t.trim();
    if (!trimmed) return;
    const already = alreadyInTargetLanguage(t, trimmed, targetLang);
    if (already != null) {
      out[i] = already;
      return;
    }
    const key = cacheKey(trimmed, targetLang);
    const hit = translationCache.get(key);
    if (hit) {
      out[i] = hit;
      return;
    }
    const running = batchInFlight.get(key);
    if (running) {
      waiting.push({ index: i, promise: running });
      return;
    }
    const slots = pending.get(trimmed);
    if (slots) slots.push(i);
    else pending.set(trimmed, [i]);
  });
  const unique = [...pending.keys()];
  if (unique.length === 0 && waiting.length === 0) return out;

  const tasks: Promise<void>[] = [];
  if (unique.length > 0) {
    const registered = new Map<string, Promise<string>>();
    const resolvers = new Map<string, (value: string) => void>();
    for (const source of unique) {
      const key = cacheKey(source, targetLang);
      let resolve!: (value: string) => void;
      const promise = new Promise<string>((r) => {
        resolve = r;
      });
      registered.set(key, promise);
      resolvers.set(key, resolve);
      batchInFlight.set(key, promise);
    }
    tasks.push(
      (async () => {
        const settled = new Set<string>();
        const settle = (source: string, value: string) => {
          const key = cacheKey(source, targetLang);
          if (settled.has(key)) return;
          settled.add(key);
          resolvers.get(key)!(value);
        };
        try {
          const res = await fetch("/api/translate-text", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ texts: unique, lang: targetLang }),
            cache: "no-store",
            signal: AbortSignal.timeout(20_000),
          });
          if (res.ok) {
            const data = (await res.json()) as { translations?: unknown };
            const list = data.translations;
            if (Array.isArray(list) && list.length === unique.length) {
              unique.forEach((source, j) => {
                const t: unknown = list[j];
                const done = typeof t === "string" && t.trim() ? t.trim() : source;
                // 원문이 그대로 돌아온 건 실패로 보고 담지 않는다(다음에 다시 시도)
                if (done !== source) rememberTranslation(cacheKey(source, targetLang), done);
                for (const i of pending.get(source)!) out[i] = done;
                settle(source, done);
              });
            }
          }
        } catch {
          /* 실패한 글은 원문 그대로 — 기다리던 쪽도 원문을 받는다 */
        } finally {
          for (const source of unique) {
            settle(source, source);
            const key = cacheKey(source, targetLang);
            if (batchInFlight.get(key) === registered.get(key)) batchInFlight.delete(key);
          }
        }
      })(),
    );
  }
  for (const { index, promise } of waiting) {
    tasks.push(promise.then((done) => void (out[index] = done)));
  }
  await Promise.all(tasks);
  return out;
}

function cacheKey(text: string, targetLang: LabelLanguage): string {
  return `${targetLang}:${text}`;
}

function rememberTranslation(key: string, value: string): void {
  translationCache.set(key, value);
  if (translationCache.size > MAX_CACHE_ENTRIES) {
    const oldest = translationCache.keys().next().value;
    if (oldest) translationCache.delete(oldest);
  }
}

/** 테스트용: 메모리 캐시를 비운다 */
export function __clearTranslationCacheForTests(): void {
  translationCache.clear();
  inFlight.clear();
  batchInFlight.clear();
}

async function translateToTarget(text: string, targetLang: LabelLanguage): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed || !isTranslationEnabled()) return text;
  // 이미 목표 언어로 쓰인 글은 공급자를 부르지 않는다(한국어는 약어만 고친다)
  const already = alreadyInTargetLanguage(text, trimmed, targetLang);
  if (already != null) return already;

  // 우크라이나어·러시아어 약어는 번역 전에 풀어 쓴다 — 번역기가 "КАБи"를 지명 KAB으로 오역하지 않게
  const source = targetLang === "ko" && hasCyrillicMilitaryTerm(trimmed) ? normalizeSourceMilitaryTerms(trimmed) : trimmed;
  const key = cacheKey(source, targetLang);
  const cached = translationCache.get(key);
  if (cached) return cached;

  // 같은 문장을 지금 다른 곳이 번역 중이면 그 결과를 나눠 쓴다 — 병렬 유료 호출을 막는다
  const running = inFlight.get(key);
  if (running) return (await running) ?? text;

  const task = (async (): Promise<string | null> => {
    try {
      const raw = await fetchTranslation(source, targetLang);
      // 실패해서 원문이 그대로 돌아온 경우는 캐시하지 않는다 (다음 요청에서 다시 시도)
      if (raw === source) return null;
      // 기계 번역이 반복해서 틀리는 낱말은 원문과 대조해 바로잡는다(outlets→매장 등)
      const fixed = targetLang === "ko" ? fixKoreanTranslation(source, raw) : raw;
      // 한국어 문장에 남은 우크라이나어·라틴 약어를 군사 용어로 바꾼다(БпЛА·UAV·KAB)
      const result = targetLang === "ko" ? normalizeKoMilitaryTerms(fixed) : fixed;
      rememberTranslation(key, result);
      return result;
    } catch {
      return null;
    }
  })();
  inFlight.set(key, task);
  try {
    return (await task) ?? text;
  } finally {
    if (inFlight.get(key) === task) inFlight.delete(key);
  }
}

export async function translateTextToKorean(text: string): Promise<string> {
  return translateToTarget(text, "ko");
}

export async function translateTextToEnglish(text: string): Promise<string> {
  return translateToTarget(text, "en");
}

export async function translateText(text: string, targetLang: LabelLanguage): Promise<string> {
  return translateToTarget(text, targetLang);
}

export async function mapPool<T, R>(
  items: T[],
  worker: (item: T) => Promise<R>,
  concurrency: number,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  async function run() {
    while (index < items.length) {
      const current = index++;
      results[current] = await worker(items[current]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => run()),
  );
  return results;
}
