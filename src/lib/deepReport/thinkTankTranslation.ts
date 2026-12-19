import { isMostlyKorean, mapPool, translateText } from "@/lib/koreanTranslate";
import { splitTranslationChunks } from "@/lib/translationChunks";

/**
 * 싱크탱크 분석 본문의 한국어 번역 — 양피지 리더에서 사용자가 연 글 한 편만, 열 때만.
 *
 * 번역은 전부 `translateText`(koreanTranslate.ts)를 탄다. 그래서 같은 문단은 D1에 30일 남는
 * 번역 캐시(`llm_result_cache`, 종류 translation)에서 다시 꺼내 쓰고(요금 없음), 새 글만
 * 하루 글자 상한(D1 원자적 카운터, translateGuard.ts) 안에서 공급자에 보낸다.
 * 번역기는 글 하나에 `TRANSLATE_MAX_TEXT_CHARS`(1,200자)보다 긴 글을 받지 않으므로 문단을
 * 문장 덩어리로 먼저 나눠 보낸다(A4 원문 발췌와 같은 규칙).
 *
 * 지키는 선
 *  - 한 편에 번역하는 글자는 `THINKTANK_TRANSLATE_MAX_CHARS`까지. 긴 보고서 하나가 하루 예산을 다 쓰지 않게.
 *  - 덩어리 하나라도 번역이 안 되면 그 문단은 null — 반쪽 번역을 섞지 않고 원문을 그대로 보여 준다.
 *  - 없는 번역을 지어내지 않는다. 실패·상한 초과는 null과 상태로만 돌려준다.
 */

/** 한 편에서 번역하는 글자 수 상한(제목 제외) */
export const THINKTANK_TRANSLATE_MAX_CHARS = 36_000;
/** 문단을 나누는 덩어리 상한 — `/api/translate-text` 글 하나 상한(1,200자) 안쪽 */
export const THINKTANK_TRANSLATE_CHUNK_CHARS = 1100;
/** 리더가 넘겨주는 제목의 상한 — 제목은 짧다 */
export const THINKTANK_TRANSLATE_TITLE_MAX_CHARS = 400;

export type ThinkTankTranslationStatus = "ok" | "partial" | "failed";

export type ThinkTankTranslation = {
  lang: "ko";
  status: ThinkTankTranslationStatus;
  /** 번역된 제목. 번역이 없으면 null */
  title: string | null;
  /** 원문 문단과 1:1로 맞춘 번역. 번역이 없거나 상한 밖이면 null */
  paragraphs: Array<string | null>;
};

/** 덩어리 하나를 한국어로. 번역이 안 됐으면 null */
async function translateChunk(text: string): Promise<string | null> {
  const source = text.trim();
  if (!source) return null;
  if (isMostlyKorean(source)) return source;
  try {
    const out = await translateText(source, "ko");
    const trimmed = out.trim();
    // 원문이 그대로 돌아왔거나(상한 초과·공급자 실패) 한글이 없으면 번역이 아니다
    if (!trimmed || trimmed === source || !/[가-힣]/.test(trimmed)) return null;
    return trimmed;
  } catch {
    return null;
  }
}

type Work = { slot: "title" | "paragraph"; index: number; chunk: string };

/**
 * 제목과 문단을 한국어로 옮긴다. 원문 문단과 같은 길이의 배열을 돌려주므로
 * 부르는 쪽은 null 자리만 원문으로 채우면 된다.
 */
export async function translateThinkTankBody(input: {
  title?: string | null;
  paragraphs?: readonly string[] | null;
}): Promise<ThinkTankTranslation> {
  const title = (input.title ?? "").trim().slice(0, THINKTANK_TRANSLATE_TITLE_MAX_CHARS);
  const paragraphs = (input.paragraphs ?? []).map((p) => (typeof p === "string" ? p.trim() : ""));

  const work: Work[] = [];
  if (title && !isMostlyKorean(title)) {
    for (const chunk of splitTranslationChunks(title, THINKTANK_TRANSLATE_CHUNK_CHARS)) {
      work.push({ slot: "title", index: 0, chunk });
    }
  }

  // 상한 안의 앞 문단들만 번역한다 — 상한을 넘는 첫 문단부터는 전부 원문 그대로
  let budget = THINKTANK_TRANSLATE_MAX_CHARS;
  const planned = new Set<number>();
  for (let index = 0; index < paragraphs.length; index++) {
    const para = paragraphs[index]!;
    if (!para || isMostlyKorean(para)) continue;
    if (para.length > budget) break;
    budget -= para.length;
    planned.add(index);
    for (const chunk of splitTranslationChunks(para, THINKTANK_TRANSLATE_CHUNK_CHARS)) {
      work.push({ slot: "paragraph", index, chunk });
    }
  }

  const done = await mapPool(work, (item) => translateChunk(item.chunk), 6);

  const collect = (slot: Work["slot"], index: number): Array<string | null> =>
    work.flatMap((item, i) => (item.slot === slot && item.index === index ? [done[i] ?? null] : []));
  const complete = (parts: Array<string | null>): string | null =>
    parts.length > 0 && parts.every((p) => p != null) ? parts.join(" ") : null;

  const titleOut = title && !isMostlyKorean(title) ? complete(collect("title", 0)) : null;
  const paragraphsOut: Array<string | null> = paragraphs.map((para) => (para && isMostlyKorean(para) ? para : null));
  for (const index of planned) {
    paragraphsOut[index] = complete(collect("paragraph", index));
  }

  let needed = 0;
  let ready = 0;
  if (title && !isMostlyKorean(title)) {
    needed += 1;
    if (titleOut != null) ready += 1;
  }
  paragraphs.forEach((para, index) => {
    if (!para || isMostlyKorean(para)) return;
    needed += 1;
    if (paragraphsOut[index] != null) ready += 1;
  });

  const status: ThinkTankTranslationStatus =
    needed === 0
      ? title || paragraphs.some(Boolean)
        ? "ok"
        : "failed"
      : ready === needed
        ? "ok"
        : ready === 0
          ? "failed"
          : "partial";

  return { lang: "ko", status, title: titleOut, paragraphs: paragraphsOut };
}
