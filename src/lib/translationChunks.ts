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
