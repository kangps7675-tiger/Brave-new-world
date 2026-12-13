/**
 * 육상(`/api/land-activity`)·5대양(`/api/naval-activity`) 목록의 제목을 화면 언어로 맞춘다.
 *
 * 왜 필요한가
 *  - 해상 보도·항행경보·공식 발표·텔레그램은 원문 언어가 제각각이다(중국어·러시아어·우크라이나어·영어).
 *    `buildNavalActivity`는 그 제목을 `titleKo`·`titleEn` 두 칸에 그대로 복사해 내려보냈다
 *    (`navalActivity.ts`의 `titleKo: title, titleEn: title`).
 *  - 육상 쪽은 GDELT·텔레그램 항목에 번역 제목이 아예 없어 한국어 화면에 러시아어·영어 제목이 그대로 나왔다.
 *  - 그래서 응답을 내보내기 직전, 화면에 보이는 제목만 골라 무료 번역으로 채운다.
 *
 * 지키는 선
 *  - **값이 드는 번역은 부르지 않는다.** `translateText`(koreanTranslate) → `translateWithProviders`를
 *    `paid` 없이 부르므로 Anthropic 경로는 타지 않는다. 공식 키(DeepL·Google)가 없는 배포에서는 gtx만 남는다.
 *  - 제목만 번역한다. 근거 인용(`evidenceQuote`)과 경보 원문은 손대지 않는다 — 인용은 인용대로 두어야 한다.
 *  - 번역이 실패하면 원문을 그대로 내보낸다. 지어내지 않는다.
 *  - 응답이 늦어지지 않게 시간 예산(기본 4초)과 동시성 상한을 둔다. 예산을 넘긴 제목은 다음 요청에서 채운다
 *    (`translateText`의 인메모리 캐시가 이미 옮긴 제목을 기억한다).
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import { translateText } from "@/lib/koreanTranslate";

/** 한 응답에서 제목을 번역할 최대 건수 — 목록 상한(400건)을 다 옮기면 응답이 끝나지 않는다 */
export const ACTIVITY_TITLE_MAX = 120;
/** 번역에 쓸 수 있는 시간. 넘으면 남은 제목은 원문 그대로 나간다 */
export const ACTIVITY_TITLE_BUDGET_MS = 3_000;
/** 동시에 띄우는 번역 요청 수 — gtx가 막히지 않을 만큼만 */
export const ACTIVITY_TITLE_CONCURRENCY = 8;
/** 제목 하나가 기다릴 최대 시간 */
export const ACTIVITY_TITLE_TIMEOUT_MS = 2_500;
/** 목표 언어 대비 다른 문자 비중이 이만큼이면 번역 대상으로 본다 */
const FOREIGN_SCRIPT_SHARE = 0.2;

const HANGUL = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;
/** 라틴 문자가 아닌 글자 — 한글·키릴·그리스·히브리·아랍·데바나가리·태국·가나·한자 */
const NON_LATIN_LETTER =
  /[\u0370-\u03FF\u0400-\u052F\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/g;
const ANY_LETTER = /\p{L}/u;

/**
 * 이 제목을 목표 언어로 옮겨야 하는가.
 *
 * - 한국어 요청: 한글이 한 자도 없으면 옮긴다(영어·중국어·러시아어·일본어 제목).
 *   숫자·기호만 있는 제목은 옮길 것이 없으니 그대로 둔다.
 * - 영어 요청: 한글·한자·키릴 같은 비라틴 글자가 20%를 넘으면 옮긴다.
 *   "Taiwan 台灣海峽"처럼 라틴 문자가 섞여 있어도 절반 넘게 외국 문자면 옮기는 쪽이 읽기 낫다.
 */
export function needsActivityTitleTranslation(title: string, target: LabelLanguage): boolean {
  const text = title.trim();
  if (!text) return false;
  if (target === "ko") {
    if (HANGUL.test(text)) return false;
    return ANY_LETTER.test(text);
  }
  const other = (text.match(NON_LATIN_LETTER) ?? []).length;
  if (other === 0) return false;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return other / (other + latin) >= FOREIGN_SCRIPT_SHARE;
}

/** 번역 결과가 목표 언어로 읽히는가 — 실패(원문 그대로 돌아옴)와 구분한다 */
export function isUsableActivityTitle(source: string, out: string, target: LabelLanguage): boolean {
  const text = out.trim();
  if (!text) return false;
  if (text === source.trim()) return false;
  return target === "ko" ? HANGUL.test(text) : /[A-Za-z]/.test(text) && !HANGUL.test(text);
}

export type ActivityLocalizeStats = {
  /** 번역이 필요하다고 본 제목 수(중복 제목은 하나로 묶은 뒤) */
  candidates: number;
  /** 실제로 번역을 부른 수 */
  attempted: number;
  /** 번역이 붙은 제목 수 */
  translated: number;
  /** 시간 예산에 걸려 다음 요청으로 미룬 수 */
  deferred: number;
};

type TitleJob<T> = { text: string; items: T[] };

export type ActivityLocalizeOptions = {
  max?: number;
  concurrency?: number;
  budgetMs?: number;
  timeoutMs?: number;
  /** 테스트·다른 경로에서 갈아 끼우는 번역기. 기본은 무료 번역 사슬(translateText) */
  translate?: (text: string, target: LabelLanguage) => Promise<string>;
  now?: () => number;
};

/**
 * 목록에서 화면에 보이는 제목을 목표 언어로 채운다.
 *
 * `read`는 지금 그 항목의 목표 언어 제목, `write`는 번역 결과를 그 항목에 넣는 함수다.
 * 항목을 새로 만들지 않고 그 자리에서 고친다 — 응답 조립이 끝난 뒤에 부르기 때문이다.
 *
 * 같은 제목이 여러 항목에 있으면 번역은 한 번만 부르고 결과를 모두에게 붙인다.
 */
export async function localizeActivityTitles<T>(
  items: readonly T[],
  target: LabelLanguage,
  spec: {
    read: (item: T) => string | null | undefined;
    write: (item: T, title: string) => void;
  },
  opts: ActivityLocalizeOptions = {},
): Promise<ActivityLocalizeStats> {
  const max = Math.max(0, opts.max ?? ACTIVITY_TITLE_MAX);
  const budgetMs = Math.max(0, opts.budgetMs ?? ACTIVITY_TITLE_BUDGET_MS);
  const concurrency = Math.max(1, opts.concurrency ?? ACTIVITY_TITLE_CONCURRENCY);
  const timeoutMs = Math.max(200, opts.timeoutMs ?? ACTIVITY_TITLE_TIMEOUT_MS);
  const translate = opts.translate ?? translateText;
  const now = opts.now ?? Date.now;

  const jobs: TitleJob<T>[] = [];
  const index = new Map<string, TitleJob<T>>();
  for (const item of items) {
    if (jobs.length >= max) break;
    const raw = (spec.read(item) ?? "").trim();
    if (!needsActivityTitleTranslation(raw, target)) continue;
    const existing = index.get(raw);
    if (existing) {
      existing.items.push(item);
      continue;
    }
    const job: TitleJob<T> = { text: raw, items: [item] };
    index.set(raw, job);
    jobs.push(job);
  }

  const stats: ActivityLocalizeStats = {
    candidates: jobs.length,
    attempted: 0,
    translated: 0,
    deferred: 0,
  };
  if (jobs.length === 0) return stats;
  if (budgetMs === 0) {
    stats.deferred = jobs.length;
    return stats;
  }

  const deadline = now() + budgetMs;
  let cursor = 0;

  async function worker(): Promise<void> {
    for (;;) {
      if (now() >= deadline) return;
      const job = jobs[cursor];
      if (!job) return;
      cursor += 1;
      stats.attempted += 1;
      try {
        const out = await withTimeout(translate(job.text, target), timeoutMs);
        if (!isUsableActivityTitle(job.text, out, target)) continue;
        const title = out.trim();
        for (const item of job.items) spec.write(item, title);
        stats.translated += 1;
      } catch {
        /* 원문 유지 — 다음 요청에서 다시 시도한다 */
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, () => worker()));
  stats.deferred = jobs.length - stats.attempted;
  return stats;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("activity title translation timed out")), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * 해상 활동 항목의 제목 한 칸을 화면 언어로 채운다.
 * 항행경보·항모처럼 이미 한국어·영어로 조립한 제목은 `needsActivityTitleTranslation`이 걸러 낸다.
 */
export async function localizeNavalTitles<T extends { titleKo: string; titleEn: string }>(
  items: readonly T[],
  lang: LabelLanguage,
  opts: ActivityLocalizeOptions = {},
): Promise<ActivityLocalizeStats> {
  return localizeActivityTitles(
    items,
    lang,
    {
      read: (item) => (lang === "en" ? item.titleEn : item.titleKo),
      write: (item, title) => {
        if (lang === "en") item.titleEn = title;
        else item.titleKo = title;
      },
    },
    opts,
  );
}

/**
 * 요약(근거 인용)을 번역해 두는 출처 — 보도·훈련·공식 발표.
 * 항행경보·항모의 근거 문장은 경보 원문 그 자체라 건드리지 않는다.
 */
const QUOTE_SOURCE_TYPES = new Set(["naval-news", "military-exercise", "official-doc"]);
/** 한 응답에서 번역할 요약 수 — 제목보다 뒤에 돌므로 작게 둔다 */
export const ACTIVITY_QUOTE_MAX = 30;
/** 요약 번역에 쓸 시간 — 제목 번역 뒤 남은 시간에만 돈다 */
export const ACTIVITY_QUOTE_BUDGET_MS = 1_000;

/**
 * 해상 활동의 근거 인용(보도 요약)을 화면 언어로 옮겨 `quoteKo`·`quoteEn`에 남긴다.
 * 원문(`evidenceQuote`)은 인용으로 두고, 화면은 번역을 따로 보여 준다.
 */
export async function localizeQuoteSummaries<
  T extends {
    sourceType: string;
    evidenceQuote: string | null;
    quoteKo?: string | null;
    quoteEn?: string | null;
  },
>(items: readonly T[], lang: LabelLanguage, opts: ActivityLocalizeOptions = {}): Promise<ActivityLocalizeStats> {
  return localizeActivityTitles(
    items,
    lang,
    {
      read: (item) => {
        if (!QUOTE_SOURCE_TYPES.has(item.sourceType)) return null;
        return (lang === "en" ? item.quoteEn : item.quoteKo) ?? item.evidenceQuote;
      },
      write: (item, text) => {
        if (lang === "en") item.quoteEn = text;
        else item.quoteKo = text;
      },
    },
    { max: ACTIVITY_QUOTE_MAX, budgetMs: ACTIVITY_QUOTE_BUDGET_MS, ...opts },
  );
}

/**
 * 육상 활동 항목의 제목. 지금 화면 언어로 보일 제목이 외국어면 번역해 그 칸에 넣는다.
 * `titleKo`·`titleEn`이 비어 있으면 원문(`title`)이 그 칸의 값이 된다 — 뉴스처럼 원문이 영어인 자료가 그렇다.
 */
export async function localizeLandTitles<
  T extends { title: string; titleKo?: string | null; titleEn?: string | null },
>(
  items: readonly T[],
  lang: LabelLanguage,
  opts: ActivityLocalizeOptions = {},
): Promise<ActivityLocalizeStats> {
  return localizeActivityTitles(
    items,
    lang,
    {
      read: (item) => (lang === "en" ? (item.titleEn ?? item.title) : (item.titleKo ?? item.title)),
      write: (item, title) => {
        if (lang === "en") item.titleEn = title;
        else item.titleKo = title;
      },
    },
    opts,
  );
}
