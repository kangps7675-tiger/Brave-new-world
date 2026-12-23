/**
 * 목록을 읽는 자리에서 아직 번역이 없는 문서의 **제목만** 그 자리에서 채운다.
 *
 * 본 경로는 워커(`workers/cron-ingest/src/officialDocsIngest.ts`의 `translatePending`)다. 저장할 때
 * 제목·요약을 네 칸 모두 번역해 DB에 넣는다. 이 보조 경로가 필요한 이유는 두 가지다.
 *  - 워커가 30분 간격으로 20건씩 처리하므로, 방금 들어온 문서는 다음 실행 전까지 원문 제목으로 보인다.
 *  - 2026-12-08 이전에는 DeepL·Google 키가 없어 gtx만 남았고 워커에서 gtx가 막혀 `title_ko`가 빈 채로
 *    `translate_tries`만 올랐다. 그렇게 남은 문서도 화면에서는 한국어 제목으로 보여야 한다.
 *
 * 지키는 선
 *  - 키가 없거나 `OFFICIAL_DOCS_READ_TRANSLATE=false`면 아무것도 하지 않는다(원문 제목 유지, 지어내지 않음).
 *  - 한 요청에서 채우는 문서 수를 작게 제한한다(목록 응답이 늦어지지 않게).
 *  - 제목만 채운다. 요약은 워커가 채운다(여기서 요약까지 부르면 호출이 두 배가 되고 응답이 늦어진다).
 *  - 저장이 실패해도 응답은 그대로 나간다(번역은 화면용으로만 쓰고, 저장은 다음 기회에 다시 시도된다).
 */

import { translateWithGuard } from "@/lib/translateGuard";
import { normalizeKoMilitaryTerms, normalizeSourceMilitaryTerms } from "@/lib/militaryTerms";
import { isMostlyKorean } from "@/lib/koreanTranslate";
import { fixKoreanTranslation } from "@/lib/news/translationKoPostEdit";
import { looksEnglish, type Translator } from "./translate";

/** 목록 응답에서 제목을 채울 문서 수 상한 — 문서당 호출 1~2번이라 4건이면 응답 지연이 1~3초 안이다 */
export const READ_TRANSLATE_MAX = 4;

/** 제목 번역 요청의 User-Agent — 워커와 같은 이름을 쓴다 */
const TRANSLATE_UA = "ConflictViewBot/1.0 (official-docs title translation)";

type Env = Record<string, string | undefined>;

export type RowWithTitle = {
  id?: unknown;
  title?: unknown;
  titleKo?: unknown;
  titleEn?: unknown;
};

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/**
 * 이 문서의 제목 칸이 비어 있는가. 워커의 재시도 조건(`title_ko = '' OR title_en = ''`)과 같은 기준을 쓴다.
 * 제목이 이미 그 언어로 쓰여 있으면(영어 문서의 `title_en`) 번역이 아니라 원문이 그대로 들어가므로 비어 있지 않다.
 */
export function needsTitleTranslation(row: RowWithTitle): boolean {
  const title = text(row.title);
  if (!title) return false; // 제목이 없으면 번역할 것도 없다
  const ko = text(row.titleKo);
  const en = text(row.titleEn);
  return !ko || !en;
}

/** 위 조건에 맞는 문서를 목록 순서대로 `limit`건까지 고른다(최신 문서가 앞에 온다) */
export function rowsNeedingTitle<T extends RowWithTitle>(rows: readonly T[], limit = READ_TRANSLATE_MAX): T[] {
  return rows.filter(needsTitleTranslation).slice(0, Math.max(0, limit));
}

/** 서버 키로 도는 번역기. 키가 없으면 null — 부르는 쪽은 원문을 그대로 둔다. */
export function serverDocTranslator(env: Env = process.env, fetchImpl: typeof fetch = fetch): Translator | null {
  if ((env.OFFICIAL_DOCS_READ_TRANSLATE ?? "").trim().toLowerCase() === "false") return null;
  if (!env.ANTHROPIC_API_KEY?.trim() && !env.DEEPL_API_KEY?.trim() && !env.GOOGLE_TRANSLATE_API_KEY?.trim()) return null;
  // 결과를 DB에 저장하니 한 문서에 한 번만 돈다 — 그래서 유료 번역(Anthropic)을 허용한다.
  // 다만 화면 번역과 같은 길목(translateWithGuard)을 지난다: D1 30일 캐시 · 동시 요청 합치기 ·
  // 하루 글자 수 상한(TRANSLATE_DAILY_CHAR_BUDGET). 이 길을 벗어나면 목록을 여는 트래픽만큼 유료 호출이 샌다.
  return async (source, target) => {
    // 우크라이나어 약어(БпЛА·КАБ)는 번역 전에 풀어 쓰고, 번역 뒤 남은 약어는 한국어 용어로 바꾼다
    const text = target === "ko" ? normalizeSourceMilitaryTerms(source) : source;
    const res = await translateWithGuard({
      text,
      target,
      env,
      fetchImpl,
      userAgent: TRANSLATE_UA,
      paid: true,
    });
    if (!res?.text) return null;
    if (target === "ko") return normalizeKoMilitaryTerms(fixKoreanTranslation(source, res.text));
    return res.text;
  };
}

/** 화면 언어에 이미 맞는 제목인가 — 맞으면 번역 호출을 아낀다 */
function alreadyInLanguage(title: string, target: "ko" | "en"): boolean {
  return target === "ko" ? isMostlyKorean(title) : looksEnglish(title);
}

export type TitleTranslation = { titleKo: string; titleEn: string };

/**
 * 목록 한 벌에서 제목이 빈 문서 몇 건을 그 자리에서 번역해 **행을 바꿔** 돌려준다.
 * `save`가 있으면 번역 결과를 DB에 남긴다(다음 요청부터는 번역이 있는 행으로 읽힌다).
 * 번역이 실패한 문서는 원래 행 그대로 둔다 — 빈 제목으로 덮어쓰지 않는다.
 */
export async function translateTitlesOnRead<T extends RowWithTitle>(
  rows: readonly T[],
  opts: {
    translator: Translator | null;
    limit?: number;
    save?: (id: string, t: TitleTranslation) => Promise<void> | void;
    log?: (message: string) => void;
  },
): Promise<T[]> {
  const { translator } = opts;
  if (!translator) return [...rows];
  const targets = rowsNeedingTitle(rows, opts.limit ?? READ_TRANSLATE_MAX);
  if (targets.length === 0) return [...rows];

  const filled = new Map<string, TitleTranslation>();
  await Promise.all(
    targets.map(async (row) => {
      const id = text(row.id);
      const title = text(row.title);
      try {
        const next: TitleTranslation = {
          titleKo: text(row.titleKo),
          titleEn: text(row.titleEn),
        };
        if (!next.titleKo && !alreadyInLanguage(title, "ko")) {
          const ko = await translator(title, "ko");
          if (ko && isMostlyKorean(ko)) next.titleKo = ko;
        } else if (!next.titleKo) {
          next.titleKo = title;
        }
        if (!next.titleEn) {
          if (alreadyInLanguage(title, "en")) next.titleEn = title;
          else {
            const en = await translator(title, "en");
            if (en) next.titleEn = en;
          }
        }
        // 제목 번역이 하나도 안 붙었으면 저장하지 않는다(다음 요청에서 다시 시도)
        if (!next.titleKo && !next.titleEn) return;
        const before = { ko: text(row.titleKo), en: text(row.titleEn) };
        if (next.titleKo === before.ko && next.titleEn === before.en) return;
        filled.set(id, next);
        if (opts.save && id) await opts.save(id, next);
      } catch (e) {
        opts.log?.(`제목 번역 실패(${id || "id 없음"}): ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
  );
  if (filled.size === 0) return [...rows];
  return rows.map((row) => {
    const next = filled.get(text(row.id));
    return next ? { ...row, ...next } : row;
  });
}
