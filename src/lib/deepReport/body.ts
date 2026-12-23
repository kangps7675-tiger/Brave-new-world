import { plainText } from "./feed";

/**
 * 글 본문 읽기 — 분석을 위해서만 읽는다. 메일에는 짧은 인용과 링크만 싣고 본문은 되돌려 주지 않는다.
 * 본문이 열리지 않거나(차단·유료·스크립트로만 그려지는 페이지) 문단이 너무 적으면 「본문 없음」으로 처리하고,
 * 그 글은 요약만 읽은 글로 남긴다. 읽은 척하지 않는다.
 */
export const MIN_BODY_WORDS = 250;
export const MAX_BODY_WORDS = 8000;

const NOISE_BLOCKS = /<(script|style|noscript|nav|header|footer|aside|form|figure|svg|iframe|button)\b[\s\S]*?<\/\1>/gi;
const NOISE_PARAGRAPH =
  /(^|\b)(cookie|subscribe|sign up|newsletter|follow us|share this|related (articles|content|reading)|all rights reserved|privacy policy|advertisement|read more|donate|©)/i;

export type ArticleBody = { paragraphs: string[]; words: number };

function words(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** 본문 영역(<article>, 없으면 <main>, 없으면 전체)의 문단만 모은다 */
export function extractBody(html: string): ArticleBody {
  const cleaned = html.replace(NOISE_BLOCKS, " ");
  const region =
    /<article\b[\s\S]*?<\/article>/i.exec(cleaned)?.[0] ?? /<main\b[\s\S]*?<\/main>/i.exec(cleaned)?.[0] ?? cleaned;
  const paragraphs: string[] = [];
  let total = 0;
  for (const m of region.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = plainText(m[1]!);
    const n = words(text);
    if (n < 8 || NOISE_PARAGRAPH.test(text)) continue;
    if (total + n > MAX_BODY_WORDS) break;
    paragraphs.push(text);
    total += n;
  }
  return { paragraphs, words: total };
}

/** 분석에 쓸 만큼 읽혔는가 */
export function hasUsableBody(body: ArticleBody): boolean {
  return body.words >= MIN_BODY_WORDS;
}
