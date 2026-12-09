import type { FeedItem } from "./feed";

/**
 * 심층 보고서의 인용. 주석만 다는 것이 아니라 근거 문장을 본문에 그대로 따온다.
 * 지어낸 문장이 인용으로 들어가지 못하게, 인용은 피드가 준 요약 글의 문장 그대로여야 하고
 * 본문에 넣기 전에 verifyQuote로 한 번 더 확인한다.
 *
 * 길이는 한두 문장, 45단어 안으로 묶는다. 길게 옮기지 않고 출처 링크로 보낸다.
 */
export const QUOTE_MIN_WORDS = 8;
export const QUOTE_MAX_WORDS = 45;
export const QUOTES_PER_ITEM = 2;

export type Citation = {
  /** 본문 인용절 뒤에 붙는 주석 번호. 보고서를 만들 때 매긴다 */
  n?: number;
  quote: string;
  source: string;
  title: string;
  url: string;
  /** ISO 시각 */
  publishedAt: string;
};

function words(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 요약 글에서 그대로 따올 만한 문장. 너무 짧거나 길거나, 말줄임으로 끊긴 문장은 뺀다 */
export function extractQuotes(item: Pick<FeedItem, "excerpt">, max = QUOTES_PER_ITEM): string[] {
  const sentences = item.excerpt.split(/(?<=[.!?])\s+(?=[A-Z“"‘'])/);
  const picked: string[] = [];
  for (const sentence of sentences) {
    const s = squash(sentence);
    const n = words(s);
    if (n < QUOTE_MIN_WORDS || n > QUOTE_MAX_WORDS) continue;
    if (/…$|\.\.\.$/.test(s)) continue;
    if (!/[.!?”"]$/.test(s)) continue;
    picked.push(s);
    if (picked.length >= max) break;
  }
  return picked;
}

/** 이 문장이 정말 그 글의 요약에 있는 문장인가. 공백 차이만 무시하고 한 글자도 다르면 거절한다 */
export function verifyQuote(quote: string, item: Pick<FeedItem, "excerpt">): boolean {
  const q = squash(quote);
  if (!q || words(q) < QUOTE_MIN_WORDS || words(q) > QUOTE_MAX_WORDS) return false;
  return squash(item.excerpt).includes(q);
}

export function toCitation(item: FeedItem, quote: string): Citation {
  return { quote, source: item.source, title: item.title, url: item.url, publishedAt: item.at };
}

/** 본문 한 줄 — 「"인용" [1]」. 주석 번호는 보고서를 만들 때 붙인다 */
export function renderQuote(citation: Citation): string {
  return `“${citation.quote}”${citation.n ? ` [${citation.n}]` : ""}`;
}

/** 주석 한 줄 — 「[1] 기관, 제목, 날짜, 링크」 */
export function renderFootnote(citation: Citation): string {
  const date = citation.publishedAt.slice(0, 10);
  return `[${citation.n ?? "?"}] ${citation.source}, “${citation.title}”, ${date}. ${citation.url}`;
}
