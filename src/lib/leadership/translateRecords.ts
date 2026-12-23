import { translateWithGuard } from "@/lib/translateGuard";
import { isMostlyEnglish, isMostlyKorean, mapPool } from "@/lib/koreanTranslate";
import { fixKoreanTranslation } from "@/lib/news/translationKoPostEdit";
import { normalizeKoMilitaryTerms } from "@/lib/militaryTerms";
import type { PersonRecord } from "./attribution";

/**
 * 이름 검색으로 찾은 기사 제목·발췌를 화면 언어로 옮긴다.
 *
 * 화면이 한국어면 영어·중국어·러시아어·일본어 기사도 한국어로, 영어면 비영어 기사를 영어로 옮긴다.
 * 지어내지 않는다. 번역 공급자(DeepL → Google Cloud → gtx, 화면 요청이라 값이 드는 Anthropic은 쓰지 않는다)가 답하지 못하면
 * 원문을 그대로 두고 번역 칸을 비운다. 화면은 그때 원문 제목을 보여주고, 브라우저 번역으로 한 번 더 시도한다.
 * 한 사람을 열 때마다 같은 제목을 다시 번역하지 않도록 프로세스 안에 기억하고, 그 바깥은 화면 번역과 같은
 * 길목(translateWithGuard — D1 30일 캐시 · 동시 요청 합치기 · 하루 글자 수 상한)을 지난다.
 */
const USER_AGENT = "ConflictViewBot/1.0 (leadership statement translation)";
const MAX_CACHE = 4000;
const cache = new Map<string, string>();

type Target = "ko" | "en";

/** 이미 그 언어로 읽히는가. 맞으면 번역 호출을 아낀다 */
function alreadyInLanguage(text: string, lang: Target): boolean {
  return lang === "ko" ? isMostlyKorean(text) : isMostlyEnglish(text);
}

async function translate(text: string, lang: Target, deadline: number): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed || alreadyInLanguage(trimmed, lang)) return null;
  const key = `${lang}:${trimmed}`;
  const remembered = cache.get(key);
  if (remembered) return remembered;
  if (Date.now() > deadline) return null;
  try {
    const res = await translateWithGuard({ text: trimmed, target: lang, userAgent: USER_AGENT });
    if (!res?.text) return null;
    const out = lang === "ko" ? normalizeKoMilitaryTerms(fixKoreanTranslation(trimmed, res.text)) : res.text;
    cache.set(key, out);
    if (cache.size > MAX_CACHE) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * 목록 한 벌을 화면 언어로 옮긴 사본을 돌려준다. 원본은 건드리지 않는다.
 * `budgetMs`를 넘기면 남은 항목은 원문 그대로 둔다 — 응답이 번역을 기다리다 늦어지지 않게.
 * 번역을 못 붙인 항목은 빈 칸이 아니라 원문 그대로 나가고, 화면이 브라우저 번역으로 한 번 더 시도한다.
 */
export async function translateRecords(
  records: readonly PersonRecord[],
  lang: Target,
  opts: { budgetMs?: number } = {},
): Promise<PersonRecord[]> {
  if (records.length === 0) return [...records];
  const deadline = Date.now() + (opts.budgetMs ?? 8_000);
  return mapPool(
    [...records],
    async (row) => {
      const [translatedTitle, translatedSummary] = await Promise.all([
        translate(row.title, lang, deadline),
        row.summary ? translate(row.summary, lang, deadline) : Promise.resolve(null),
      ]);
      if (!translatedTitle && !translatedSummary) return row;
      return {
        ...row,
        ...(translatedTitle ? { translatedTitle } : {}),
        ...(translatedSummary ? { translatedSummary } : {}),
        translatedLang: lang,
      };
    },
    4,
  );
}
