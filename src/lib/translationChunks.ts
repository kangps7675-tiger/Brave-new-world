/**
 * 긴 글을 번역 요청 글자 상한(`TRANSLATE_MAX_TEXT_CHARS` 1,200자) 안의 문장 덩어리로 나눈다.
 * A4 원문 발췌(OfficialRecordA4Modal)와 싱크탱크 분석 본문(deepReport/thinkTankTranslation)이
 * 같은 규칙을 쓴다. 계약 문단처럼 긴 글도 전문이 번역되도록 문장 경계에서 자른다. 합치면 원문과 같아진다.
 */
export function splitTranslationChunks(text: string, max = 1100): string[] {
  const clean = (text ?? "").trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];
  const sentences = clean.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());
  const chunks: string[] = [];
  let cur = "";
  for (const sentence of sentences) {
    if (sentence.length > max) {
      if (cur) {
        chunks.push(cur);
        cur = "";
      }
      let rest = sentence;
      while (rest.length > max) {
        let cut = rest.lastIndexOf(" ", max);
        if (cut < max * 0.5) cut = max;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) cur = rest;
      continue;
    }
    if (cur && cur.length + 1 + sentence.length > max) {
      chunks.push(cur);
      cur = sentence;
    } else {
      cur = cur ? `${cur} ${sentence}` : sentence;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/** 번역 요청 한 번에 보내는 항목 수 상한 — `/api/translate-text`가 받는 개수(40)보다 작게 둔다 */
export const TRANSLATION_BATCH_MAX_ITEMS = 20;
/** 번역 요청 한 번에 보내는 글자 수 상한 — 4,000자를 넘기지 않는다 */
export const TRANSLATION_BATCH_MAX_CHARS = 4_000;

/**
 * 번역할 글 덩어리를 요청 한 벌로 묶는다. 항목 수와 글자 수 두 상한을 함께 지켜
 * 긴 공식 원문 전문(최대 24,000자)도 4,000자/호출 한도를 넘지 않고 나눠 보낼 수 있다.
 * 한 덩어리가 상한보다 길어도 버리지 않고 단독 한 벌로 보낸다(호출측이 더 자를 수 있게).
 */
export function groupTranslationBatches<T extends { text: string }>(
  items: readonly T[],
  opts: { maxItems?: number; maxChars?: number } = {},
): T[][] {
  const maxItems = Math.max(1, opts.maxItems ?? TRANSLATION_BATCH_MAX_ITEMS);
  const maxChars = Math.max(1, opts.maxChars ?? TRANSLATION_BATCH_MAX_CHARS);
  const out: T[][] = [];
  let cur: T[] = [];
  let chars = 0;
  for (const item of items) {
    const len = item.text.trim().length;
    if (cur.length > 0 && (cur.length >= maxItems || chars + len > maxChars)) {
      out.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(item);
    chars += len;
  }
  if (cur.length > 0) out.push(cur);
  return out;
}
