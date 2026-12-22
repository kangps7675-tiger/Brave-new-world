import type { LabelLanguage } from "@/lib/layerPrefs";
import { translateWithGuard } from "@/lib/translateGuard";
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

/**
 * 브라우저 번역 디스패처 — 단건(translateText)이든 배치(translateTextsBatch)든
 * 모든 클라이언트 호출이 이 큐 하나를 지난다.
 *
 *  - 진행 중 같은 글(목표 언어, 원문)은 하나의 약속을 나눠 쓴다.
 *  - 같은 순간 여러 컴포넌트가 보낸 글은 40ms 창 안에서 한 요청(최대 40개·8,000자)으로 합친다.
 *    진입 시 패널 20여 개가 각자 배치를 쏘아 `/api/translate-text`가 23~31회 나가던 호출을
 *    몇 번으로 줄인다 — 같은 IP 분당 30회 제한(429)에도 닿지 않는다.
 *  - 결과는 메모리 캐시(translationCache)와 짧은 세션 캐시(sessionStorage, 6시간)에 남는다.
 */
const pendingClientTexts = new Map<string, PendingClientText>();
const clientInFlight = new Map<string, Promise<string>>();
let clientFlushTimer: ReturnType<typeof setTimeout> | null = null;
const CLIENT_BATCH_DELAY_MS = 40;
const CLIENT_BATCH_MAX_ITEMS = 40;
const CLIENT_BATCH_MAX_CHARS = 8_000;

const SESSION_TRANSLATION_KEY = "vg:translate-session:v1";
const SESSION_TRANSLATION_TTL_MS = 6 * 60 * 60 * 1000;
const SESSION_TRANSLATION_MAX_ENTRIES = 400;
const SESSION_TRANSLATION_MAX_TEXT_CHARS = 600;
let sessionCacheLoaded = false;
let sessionPersistTimer: ReturnType<typeof setTimeout> | null = null;
const sessionEntries = new Map<string, string>();

type PendingClientText = {
  key: string;
  lang: LabelLanguage;
  text: string;
  promise: Promise<string>;
  resolve: (value: string) => void;
};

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
  // D1 30일 캐시 → 동시 요청 합치기 → 유료 공급자면 하루 글자 수 상한 → 공급자 호출을 한 길목으로 지난다.
  // 상한에 막히면 원문을 그대로 돌려준다.
  const result = await translateWithGuard({ text, target: targetLang, userAgent: TRANSLATE_USER_AGENT });
  return result?.text ?? text;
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
  // 브라우저: 단건·배치 모두 하나의 디스패처로 — 같은 글은 한 번만, 동시에 온 글은 한 요청으로 합친다.
  ensureSessionCacheLoaded();
  const out = texts.slice();
  const tasks: Promise<void>[] = [];
  texts.forEach((t, i) => {
    const trimmed = t.trim();
    if (!trimmed) return;
    const already = alreadyInTargetLanguage(t, trimmed, targetLang);
    if (already != null) {
      out[i] = already;
      return;
    }
    tasks.push(
      requestClientTranslation(trimmed, targetLang).then((done) => {
        out[i] = done;
      }),
    );
  });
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
  if (typeof window !== "undefined") rememberSessionTranslation(key, value, true);
}

/** 브라우저 sessionStorage — 탭을 새로 열거나 랜딩→터미널로 이동해도 같은 글을 다시 번역하지 않는다 */
function browserSessionStorage(): Storage | null {
  try {
    if (typeof window === "undefined" || typeof sessionStorage === "undefined") return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

function ensureSessionCacheLoaded(): void {
  if (sessionCacheLoaded) return;
  sessionCacheLoaded = true;
  const storage = browserSessionStorage();
  if (!storage) return;
  try {
    const raw = storage.getItem(SESSION_TRANSLATION_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { at?: unknown; entries?: unknown };
    const at = typeof parsed.at === "number" ? parsed.at : 0;
    if (Date.now() - at > SESSION_TRANSLATION_TTL_MS) {
      storage.removeItem(SESSION_TRANSLATION_KEY);
      return;
    }
    if (!Array.isArray(parsed.entries)) return;
    for (const row of parsed.entries) {
      if (!Array.isArray(row) || row.length !== 2) continue;
      const [key, value] = row;
      if (typeof key !== "string" || typeof value !== "string" || !key || !value) continue;
      sessionEntries.set(key, value);
      if (!translationCache.has(key)) translationCache.set(key, value);
    }
  } catch {
    /* 저장소 접근 불가·깨진 값은 무시 — 번역은 그대로 동작한다 */
  }
}

function rememberSessionTranslation(key: string, value: string, persist: boolean): void {
  if (!browserSessionStorage()) return;
  ensureSessionCacheLoaded();
  const source = key.slice(key.indexOf(":") + 1);
  if (source.length > SESSION_TRANSLATION_MAX_TEXT_CHARS || value === source) return;
  sessionEntries.delete(key);
  sessionEntries.set(key, value);
  while (sessionEntries.size > SESSION_TRANSLATION_MAX_ENTRIES) {
    const oldest = sessionEntries.keys().next().value;
    if (oldest) sessionEntries.delete(oldest);
  }
  if (persist) scheduleSessionPersist();
}

function scheduleSessionPersist(): void {
  if (sessionPersistTimer != null) return;
  sessionPersistTimer = setTimeout(() => {
    sessionPersistTimer = null;
    const storage = browserSessionStorage();
    if (!storage) return;
    try {
      storage.setItem(
        SESSION_TRANSLATION_KEY,
        JSON.stringify({ at: Date.now(), entries: [...sessionEntries.entries()] }),
      );
    } catch {
      /* 용량 초과·프라이빗 모드는 무시 */
    }
  }, 150);
}

/** 클라이언트 공용 번역 요청 — 캐시 → 진행 중 → 대기 큐 순으로 한 글은 한 번만 나간다 */
function requestClientTranslation(text: string, targetLang: LabelLanguage): Promise<string> {
  const key = cacheKey(text, targetLang);
  ensureSessionCacheLoaded();
  const cached = translationCache.get(key);
  if (cached != null) return Promise.resolve(cached);
  const running = clientInFlight.get(key);
  if (running) return running;
  const queued = pendingClientTexts.get(key);
  if (queued) return queued.promise;
  let resolve!: (value: string) => void;
  const promise = new Promise<string>((r) => {
    resolve = r;
  });
  pendingClientTexts.set(key, { key, lang: targetLang, text, promise, resolve });
  if (clientFlushTimer == null) {
    clientFlushTimer = setTimeout(() => {
      clientFlushTimer = null;
      flushClientTranslationQueue();
    }, CLIENT_BATCH_DELAY_MS);
  }
  return promise;
}

function flushClientTranslationQueue(): void {
  if (pendingClientTexts.size === 0) return;
  const entries = [...pendingClientTexts.values()];
  pendingClientTexts.clear();
  const byLang = new Map<LabelLanguage, PendingClientText[]>();
  for (const entry of entries) {
    const list = byLang.get(entry.lang);
    if (list) list.push(entry);
    else byLang.set(entry.lang, [entry]);
  }
  for (const [lang, list] of byLang) {
    for (const batch of chunkClientBatch(list)) {
      void sendClientTranslationBatch(batch, lang);
    }
  }
}

function chunkClientBatch(entries: PendingClientText[]): PendingClientText[][] {
  const out: PendingClientText[][] = [];
  let cur: PendingClientText[] = [];
  let chars = 0;
  for (const entry of entries) {
    if (
      cur.length > 0 &&
      (cur.length >= CLIENT_BATCH_MAX_ITEMS || chars + entry.text.length > CLIENT_BATCH_MAX_CHARS)
    ) {
      out.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(entry);
    chars += entry.text.length;
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

async function sendClientTranslationBatch(batch: PendingClientText[], lang: LabelLanguage): Promise<void> {
  for (const item of batch) clientInFlight.set(item.key, item.promise);
  let results: string[] | null = null;
  try {
    const res = await fetch("/api/translate-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: batch.map((item) => item.text), lang }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) {
      const data = (await res.json()) as { translations?: unknown };
      const list = data.translations;
      if (Array.isArray(list) && list.length === batch.length) {
        results = batch.map((item, j) => {
          const t: unknown = list[j];
          const done = typeof t === "string" && t.trim() ? t.trim() : item.text;
          // 원문이 그대로 돌아온 건 실패로 보고 담지 않는다(다음에 다시 시도)
          if (done !== item.text) rememberTranslation(item.key, done);
          return done;
        });
      }
    }
  } catch {
    /* 실패한 글은 원문 그대로 — 기다리던 쪽도 원문을 받는다 */
  } finally {
    for (const item of batch) {
      if (clientInFlight.get(item.key) === item.promise) clientInFlight.delete(item.key);
    }
  }
  batch.forEach((item, j) => {
    item.resolve(results ? results[j]! : item.text);
  });
}

/** 테스트용: 세션 캐시는 남기고 메모리(모듈 상태)만 새로고침 전처럼 비운다 */
export function __resetTranslationMemoryOnlyForTests(): void {
  translationCache.clear();
  inFlight.clear();
  pendingClientTexts.clear();
  clientInFlight.clear();
  if (clientFlushTimer != null) {
    clearTimeout(clientFlushTimer);
    clientFlushTimer = null;
  }
  sessionEntries.clear();
  sessionCacheLoaded = false;
}

/** 테스트용: 메모리 캐시를 비운다 */
export function __clearTranslationCacheForTests(): void {
  translationCache.clear();
  inFlight.clear();
  pendingClientTexts.clear();
  clientInFlight.clear();
  if (clientFlushTimer != null) {
    clearTimeout(clientFlushTimer);
    clientFlushTimer = null;
  }
  if (sessionPersistTimer != null) {
    clearTimeout(sessionPersistTimer);
    sessionPersistTimer = null;
  }
  sessionEntries.clear();
  sessionCacheLoaded = false;
  const storage = browserSessionStorage();
  if (storage) {
    try {
      storage.removeItem(SESSION_TRANSLATION_KEY);
    } catch {
      /* 무시 */
    }
  }
}

async function translateToTarget(text: string, targetLang: LabelLanguage): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed || !isTranslationEnabled()) return text;
  // 이미 목표 언어로 쓰인 글은 공급자를 부르지 않는다(한국어는 약어만 고친다)
  const already = alreadyInTargetLanguage(text, trimmed, targetLang);
  if (already != null) return already;

  // 브라우저 단건 번역도 배치와 같은 큐를 지난다 — 같은 글은 한 번만, 동시에 온 글은 한 요청으로
  if (typeof window !== "undefined") {
    return requestClientTranslation(trimmed, targetLang);
  }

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
