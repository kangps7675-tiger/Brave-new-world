import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { CountryAxisDef } from "./types";

/**
 * 고르는 규칙 — 속보와 공식 문서를 나라 갈래에 맞춰 거른다.
 *
 * 속보에는 나라 칸이 없다. 전선(theater)과 제목·요약 글자만 있다. 그래서 두 가지로 가른다.
 *  1) 전선이 그 갈래의 전선인가
 *  2) 제목·요약에 그 나라 사정을 가리키는 낱말이 있는가 (호르무즈, 흑해, 희토류처럼 그 나라에서만 문제가 되는 말)
 * 둘 다 약하면 붙이지 않는다. 나라 이름 하나 걸렸다고 다 붙이면 그건 맥락이 아니라 잡음이다.
 */

/** 검색용 글자 — 제목(원문·번역)과 요약을 한 줄로 붙인다 */
export function newsHaystack(item: NewsStreamItem): string {
  return [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].join(" ").toLowerCase();
}

export function docHaystack(doc: PolledDoc): string {
  return [doc.title, doc.titleKo ?? "", doc.titleEn ?? "", doc.summary ?? "", doc.summaryKo ?? "", doc.tags ?? "", doc.agency ?? ""]
    .join(" ")
    .toLowerCase();
}

/** 문서가 무슨 얘기인지 — 꼬리표(tags)·발행처는 뺀다. 꼬리표는 넓게 달려서 그것만으로 붙이면 잡음이 된다 */
export function docTopicText(doc: PolledDoc): string {
  return [doc.title, doc.titleKo ?? "", doc.titleEn ?? "", doc.summary ?? "", doc.summaryKo ?? ""].join(" ").toLowerCase();
}

/**
 * 낱말 하나를 찾는 규칙.
 * 한글 낱말은 글자 그대로 찾는다. 영문 약칭은 낱말 경계로 찾는다.
 * `pla`를 그대로 찾으면 `plans`·`explain`에 걸려 엉뚱한 소식이 붙기 때문이다.
 */
const WORD_RULES = new Map<string, RegExp>();

function ruleFor(word: string): RegExp {
  const cached = WORD_RULES.get(word);
  if (cached) return cached;
  const ascii = /^[\x20-\x7e]+$/.test(word);
  const rule = ascii
    ? new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i")
    : new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  WORD_RULES.set(word, rule);
  return rule;
}

/** 글자에서 걸린 낱말만 — 같은 낱말은 한 번만 센다 */
export function hitsOf(text: string, words: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of words) {
    const w = raw.toLowerCase();
    if (!w || seen.has(w)) continue;
    if (ruleFor(w).test(text)) {
      seen.add(w);
      out.push(w);
    }
  }
  return out;
}

export type ScoredNews = { item: NewsStreamItem; score: number; hits: string[] };

/** 6시간 안의 소식에 1점 — 같은 사안이면 새것을 위로 올린다 */
const FRESH_BONUS_MS = 6 * 3_600_000;

/**
 * 한 갈래에 걸리는 소식 — 점수가 높은 순, 같으면 새것 순.
 * `global` 전선은 아무 데나 걸리므로 이 갈래 낱말이 두 개 이상 걸릴 때만 받는다.
 */
export function scoreAxisNews(
  items: readonly NewsStreamItem[],
  axis: CountryAxisDef,
  now: number,
): ScoredNews[] {
  const out: ScoredNews[] = [];
  for (const item of items) {
    const inAxis = axis.theaters.includes(item.theater);
    if (!inAxis && item.theater !== "global") continue;
    const text = newsHaystack(item);
    const hits = hitsOf(text, axis.words);
    // 전선만 같고 그 나라 사정을 가리키는 낱말이 없는 소식은 붙이지 않는다
    if (hits.length === 0) continue;
    if (!inAxis && hits.length < 2) continue;
    const at = Date.parse(item.pubDate);
    const score = (inAxis ? 2 : 0) + Math.min(hits.length, 5) * 2 + (Number.isFinite(at) && now - at < FRESH_BONUS_MS ? 1 : 0);
    if (score < 3) continue;
    out.push({ item, score, hits });
  }
  return out.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return Date.parse(b.item.pubDate) - Date.parse(a.item.pubDate);
  });
}

export type ScoredDoc = { doc: PolledDoc; score: number; own: boolean };

/** 같은 문서인지 가리는 열쇠 — 주소의 대소문자만 다른 사본(대만 국방부 /En/·/en/)은 한 건으로 본다 */
export function docKey(doc: PolledDoc): string {
  const url = (doc.url || "").trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");
  if (url) return url;
  return `${doc.issuerId}:${doc.title.trim().toLowerCase()}`;
}


/**
 * 한 갈래에 붙는 공식 문서 — 자국 발표를 먼저, 그다음 새것.
 * 단서가 하나도 없으면 붙이지 않는다(발행처가 목록에 있다는 것만으로는 모자라다).
 */
export function scoreAxisDocs(
  docs: readonly PolledDoc[],
  axis: CountryAxisDef,
  ownIssuer: string | null,
): ScoredDoc[] {
  const out: ScoredDoc[] = [];
  for (const doc of docs) {
    const text = docTopicText(doc);
    const own = Boolean(ownIssuer) && doc.issuerId === ownIssuer;
    const issuerInList = axis.doc.issuers.includes(doc.issuerId);
    const topicalHits = hitsOf(text, axis.doc.words);
    const anyHits = hitsOf(text, axis.words);
    // 문서 자체가 그 갈래 얘기여야 한다. 발행처가 목록에 있다는 것만으로는 붙이지 않는다.
    if (anyHits.length === 0 && topicalHits.length === 0) continue;
    // 그 갈래 당사자(발행처 목록)가 아니면 단서가 둘 이상이어야 한다 — 한 낱말로 붙이면 잡음이 된다
    if (!issuerInList && !own && topicalHits.length < 2) continue;
    const score = (topicalHits.length > 0 ? 2 : 0) + Math.min(topicalHits.length + anyHits.length, 3) + (own ? 3 : 0) + (issuerInList ? 1 : 0);
    out.push({ doc, score, own });
  }
  return out.sort((a, b) => {
    if (a.own !== b.own) return a.own ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return Date.parse(b.doc.publishedAt ?? "") - Date.parse(a.doc.publishedAt ?? "");
  });
}
