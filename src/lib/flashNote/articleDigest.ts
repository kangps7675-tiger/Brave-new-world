/**
 * 속보 본문 → 줄 요약 (2027-01-02, 필성 「규칙요약으로」).
 * 모델·번역·네트워크 호출이 없다. 받아 둔 본문에서 문장을 고르고 자를 뿐이다.
 *  - 관측: 본문 앞 문장 최대 3개(원문 순서 그대로, 다시 쓰지 않는다)
 *  - 주장: 따옴표 안 발언 최대 2개, 15낱말(한국어는 15어절) 이하로 자른다
 * 본문이 짧거나 없으면 줄을 만들지 않는다(지어내지 않는다).
 */

export type ArticleDigest = {
  /** 본문 앞쪽 문장 — 원문 순서 */
  points: string[];
  /** 따옴표 안 발언 — 15낱말 이하 */
  quotes: string[];
};

export const DIGEST_MAX_POINTS = 3;
export const DIGEST_MAX_QUOTES = 2;
export const DIGEST_QUOTE_MAX_WORDS = 15;
const MIN_SENTENCE_CHARS = 12;
const MAX_POINT_CHARS = 200;

/** 문장 끝(마침표·물음표·느낌표·「다.」) 뒤 공백에서 나눈다. 숫자 소수점·약어는 나누지 않는다. */
export function splitSentences(text: string): string[] {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return [];
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < flat.length; i++) {
    const ch = flat[i];
    if (ch !== "." && ch !== "?" && ch !== "!" && ch !== "。") continue;
    const next = flat[i + 1];
    if (next !== undefined && next !== " " && next !== "\"" && next !== "”" && next !== "」") continue;
    // 3.5 같은 소수·U.S. 같은 약어는 건너뛴다
    if (ch === "." && /\d$/.test(flat.slice(Math.max(0, i - 1), i)) && /^\d/.test(flat.slice(i + 1, i + 2))) continue;
    if (ch === "." && /(?:^|[\s(])(?:[A-Z]|Mr|Mrs|Dr|St|No|vs|U\.S|U\.K)$/.test(flat.slice(0, i))) continue;
    const end = next === "\"" || next === "”" || next === "」" ? i + 2 : i + 1;
    out.push(flat.slice(start, end).trim());
    start = end;
  }
  const tail = flat.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function clipWords(text: string, maxWords: number): string {
  const words = text.split(" ").filter(Boolean);
  if (words.length <= maxWords) return text;
  return `${words.slice(0, maxWords).join(" ")}…`;
}

const QUOTE_RE = /[“"「『]([^”"」』]{12,400})[”"」』]/g;

export function summarizeArticleBody(rawBody: string | null | undefined): ArticleDigest {
  const body = (rawBody ?? "").replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
  if (body.length < MIN_SENTENCE_CHARS * 2) return { points: [], quotes: [] };

  const points: string[] = [];
  for (const sentence of splitSentences(body)) {
    if (sentence.length < MIN_SENTENCE_CHARS) continue;
    if (points.includes(sentence)) continue;
    points.push(sentence.length > MAX_POINT_CHARS ? `${sentence.slice(0, MAX_POINT_CHARS - 1).trimEnd()}…` : sentence);
    if (points.length >= DIGEST_MAX_POINTS) break;
  }

  const quotes: string[] = [];
  for (const m of body.matchAll(QUOTE_RE)) {
    const inner = (m[1] ?? "").trim();
    if (!inner) continue;
    const cut = clipWords(inner, DIGEST_QUOTE_MAX_WORDS);
    if (quotes.includes(cut)) continue;
    quotes.push(cut);
    if (quotes.length >= DIGEST_MAX_QUOTES) break;
  }
  return { points, quotes };
}
