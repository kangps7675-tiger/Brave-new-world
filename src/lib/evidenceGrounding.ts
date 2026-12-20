/**
 * 검증된 본문·인용문 판별 — AI 요약·심층 보고서 입력에서 제목만 있는 자료를 거르는 공용 기준.
 *
 * 원칙
 *  - 인용문(quote)이나 발행처·피드 요약(summary)이 실질 내용 없이 비어 있으면 제목만 있는 자료로 본다.
 *  - 인용문이 제목을 그대로 되풀이하거나 제목의 낱말만 모은 수준이면 발췌로 치지 않는다.
 *  - 원문 URL은 http(s) 주소여야 한다. 스킴이 없거나 javascript: 같은 주소는 원문이 없는 것으로 본다.
 *  - 시장 가격·실물 지표처럼 서버가 직접 잰 값은 URL이 없어도 측정값이 실질 내용이면 근거로 본다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React 없음).
 */

/** 발췌문으로 인정할 최소 길이(공백 포함 글자 수) */
export const MIN_EXCERPT_CHARS = 20;

/** http(s) 원문 주소인가 — 호스트가 있어야 한다 */
export function isHttpUrl(value: string | null | undefined): value is string {
  if (typeof value !== "string") return false;
  return /^https?:\/\/[^\s/?#]+[^\s]*$/i.test(value.trim());
}

function normalizeWords(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** 발췌가 제목을 되풀이하거나 제목 낱말만 모은 수준인가 */
export function repeatsTitle(excerpt: string, title: string): boolean {
  const e = normalizeWords(excerpt);
  const t = normalizeWords(title);
  if (!e) return true;
  if (!t) return false;
  if (e === t) return true;
  const compactE = e.replace(/\s+/g, "");
  const compactT = t.replace(/\s+/g, "");
  if (compactE.length >= 6 && compactT.includes(compactE)) return true;
  const eWords = e.split(" ").filter(Boolean);
  const tWords = new Set(t.split(" ").filter(Boolean));
  return eWords.length > 0 && eWords.every((word) => tWords.has(word));
}

/** 본문 발췌로 인정할 만한 실질 내용이 있는가 */
export function isSubstantiveExcerpt(excerpt: string | null | undefined, title = ""): boolean {
  if (typeof excerpt !== "string") return false;
  const text = excerpt.replace(/\s+/g, " ").trim();
  if (text.length < MIN_EXCERPT_CHARS) return false;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters < MIN_EXCERPT_CHARS / 2) return false;
  if (title && repeatsTitle(text, title)) return false;
  return true;
}

export type VerifiedExcerptInput = {
  title: string;
  url?: string | null;
  quote?: string | null;
  summary?: string | null;
};

/** 원문 URL과 실질 발췌(인용문 또는 요약)를 함께 갖췄는가 — 제목만 있는 자료는 false */
export function hasVerifiedExcerpt(input: VerifiedExcerptInput): boolean {
  if (!isHttpUrl(input.url)) return false;
  return isSubstantiveExcerpt(input.quote, input.title) || isSubstantiveExcerpt(input.summary, input.title);
}
