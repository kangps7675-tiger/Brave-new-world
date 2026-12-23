import { SUBJECTS, hasVariant } from "@/lib/polymarket/keywords";
import { pickLiveMarket, resolveKalshiPrice, kalshiEventUrl, parseCents, type KalshiV2Event } from "@/lib/kalshi/parse";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";

/**
 * Polymarket과 Kalshi에서 같은 질문을 가리키는 마켓을 찾아 확률 차이(%p)를 낸다.
 *
 * 두 시장은 같은 사안을 서로 다른 문장으로 묻는다. 그래서 짝은 세 가지를 모두 통과할 때만 맺는다.
 * 1) 마감이 같은 시점이다 (12일 안). 「12월 31일까지」와 「3월 1일 전」은 다른 질문이다.
 * 2) 질문의 낱말이 실제로 겹친다. 어순·복수·나라 형용사만 다듬고 나머지는 그대로 본다.
 * 3) 주체와 숫자·부정이 어긋나지 않는다. 이란과 러시아, 73달러와 81달러는 다른 질문이다.
 *
 * 셋 중 하나라도 걸리면 짝을 맺지 않는다. 짝이 없는 마켓은 그냥 각자 목록에 남는다.
 * 틀린 짝은 「괴리 15%p」라는 없는 신호를 만들어 내므로, 못 찾는 쪽이 낫다.
 */

const STOPWORDS = new Set([
  "will",
  "would",
  "the",
  "a",
  "an",
  "of",
  "to",
  "in",
  "on",
  "by",
  "be",
  "is",
  "are",
  "was",
  "were",
  "before",
  "after",
  "than",
  "at",
  "for",
  "and",
  "or",
  "from",
  "with",
  "this",
  "that",
  "year",
  "day",
  "end",
  "next",
  "his",
  "her",
  "its",
  "their",
  "it",
  "as",
  "have",
  "has",
  "any",
  "there",
]);

/** 나라 형용사를 나라 이름으로 되돌린다 — iranian과 Iran은 같은 주체다 */
const ADJECTIVE_TO_NOUN: Readonly<Record<string, string>> = {
  iranian: "iran",
  russian: "russia",
  israeli: "israel",
  chinese: "china",
  taiwanese: "taiwan",
  ukrainian: "ukraine",
  venezuelan: "venezuela",
  japanese: "japan",
  indian: "india",
  pakistani: "pakistan",
  mexican: "mexico",
  canadian: "canada",
  cuban: "cuba",
  brazilian: "brazil",
  syrian: "syria",
  yemeni: "yemen",
  iraqi: "iraq",
  lebanese: "lebanon",
  egyptian: "egypt",
  palestinian: "palestine",
  afghan: "afghanistan",
  german: "germany",
  french: "france",
  british: "uk",
  european: "europe",
  korean: "korea",
  turkish: "turkiye",
};

const MONTHS =
  "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";

const NEGATIONS = ["not", "never", "fail", "zero", "cancel", "without", "lose", "loses"];

/**
 * 날짜·서수·연도를 걷어낸 소문자 문장.
 * 「by December 31, 2026」과 「before Jan 1, 2027」은 마감 칸에서 이미 비교하므로
 * 여기서는 질문의 내용만 남긴다.
 */
export function normalizeQuestion(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[\$€£]/g, " ")
    .replace(new RegExp(`\\b(?:${MONTHS})[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, "g"), " ")
    .replace(/\b\d{1,2}(?:st|nd|rd|th)\b/g, " ")
    .replace(/\b20\d\d\b/g, " ");
}

function stem(word: string): string {
  const known = ADJECTIVE_TO_NOUN[word];
  if (known) return known;
  for (const suffix of ["ies", "es", "s", "ing", "ed", "e"]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 4) {
      return word.slice(0, -suffix.length) + (suffix === "ies" ? "y" : "");
    }
  }
  return word;
}

/** 질문을 비교할 낱말로 쪼갠다 */
export function questionTokens(text: string): string[] {
  const normalized = normalizeQuestion(text).replace(/[^a-z0-9 ]/g, " ");
  const out: string[] = [];
  for (const raw of normalized.split(/\s+/)) {
    if (!raw || raw.length < 2) continue;
    if (STOPWORDS.has(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

/** 두 질문의 낱말 유사도 (Dice). 0~1 */
export function questionSimilarity(a: string, b: string): number {
  const left = new Set(questionTokens(a));
  const right = new Set(questionTokens(b));
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return (2 * shared) / (left.size + right.size);
}

/** 질문에 나온 주체 id — 사전(SUBJECTS)의 표기를 그대로 쓴다 */
export function geoEntityIds(text: string): string[] {
  const lower = text.toLowerCase();
  const ids: string[] = [];
  for (const subject of SUBJECTS) {
    if (subject.variants.some((variant) => hasVariant(lower, variant))) ids.push(subject.id);
  }
  return ids;
}

/** 날짜를 걷어낸 문장에서 뽑은 숫자 — 73, 4.5, 10% 같은 조건값 */
export function numericTokens(text: string): string[] {
  const normalized = normalizeQuestion(text);
  const out: string[] = [];
  for (const match of normalized.match(/\d[\d,]*\.?\d*/g) ?? []) {
    const clean = match.replace(/,/g, "").replace(/\.$/, "");
    if (clean) out.push(clean);
  }
  return out;
}

function hasNegation(text: string): boolean {
  const lower = normalizeQuestion(text);
  return NEGATIONS.some((word) => hasVariant(lower, word));
}

/**
 * 주체가 어긋나는지. 한쪽만 주체를 말하는 경우도 어긋난 것으로 본다.
 * 둘 다 사전에 없는 이름(예: 인물 이름)만 쓰면 판단하지 않고 통과시킨다 — 낱말 유사도가 본다.
 */
export function entitiesConflict(a: string, b: string): boolean {
  const left = geoEntityIds(a);
  const right = geoEntityIds(b);
  if (left.length === 0 || right.length === 0) return false;
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  const leftInRight = left.every((id) => rightSet.has(id));
  const rightInLeft = right.every((id) => leftSet.has(id));
  return !(leftInRight || rightInLeft);
}

/** 조건값이 어긋나는지 — 양쪽에 숫자가 있을 때만 본다 */
export function numbersConflict(a: string, b: string): boolean {
  const left = numericTokens(a);
  const right = numericTokens(b);
  if (left.length === 0 || right.length === 0) return false;
  const rightSet = new Set(right);
  return !left.some((value) => rightSet.has(value));
}

export const MATCH_MIN_SIMILARITY = 0.6;
export const MATCH_MAX_DEADLINE_GAP_DAYS = 12;

type Candidate = {
  event: KalshiV2Event;
  ticker: string;
  question: string;
  subtitle: string | null;
  probability: number;
  closeTime: string | null;
  url: string;
};

/** 받아 온 사건들의 살아 있는 마켓 전부 — 짝은 사건 대표가 아니라 마감이 같은 칸끼리 맺는다 */
export function spreadCandidates(events: KalshiV2Event[]): Candidate[] {
  const out: Candidate[] = [];
  for (const event of events) {
    const eventTicker = (event.event_ticker ?? "").trim();
    for (const market of event.markets ?? []) {
      if (market.status !== "active" || market.mve_collection_ticker) continue;
      const ticker = market.ticker?.trim();
      const question = market.title?.trim();
      if (!ticker || !question) continue;
      const resolved = resolveKalshiPrice(market);
      if (resolved.probability == null) continue;
      out.push({
        event,
        ticker,
        question,
        subtitle: market.yes_sub_title?.trim() || null,
        probability: resolved.probability,
        closeTime: market.close_time?.trim() || null,
        url: kalshiEventUrl(event.series_ticker ?? null, eventTicker || ticker),
      });
    }
  }
  return out;
}

function deadlineGapDays(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const left = Date.parse(a);
  const right = Date.parse(b);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null;
  return Math.abs(left - right) / 86_400_000;
}

/**
 * Polymarket 마켓 하나에 붙는 Kalshi 마켓을 고른다.
 * 사건 제목과 마켓 제목 중 더 비슷한 쪽을 쓴다 — Kalshi는 마켓 제목에 조건 설명을
 * 길게 넣는 경우가 있어(`Will the 7-day moving average of transit calls …`) 사건 제목이 낫다.
 */
export function findKalshiCounterpart(
  polymarket: { question: string; endDate: string | null },
  candidates: Candidate[],
): { candidate: Candidate; similarity: number; gapDays: number } | null {
  if (!polymarket.endDate) return null;
  let best: { candidate: Candidate; similarity: number; gapDays: number } | null = null;
  for (const candidate of candidates) {
    const gap = deadlineGapDays(polymarket.endDate, candidate.closeTime);
    if (gap == null || gap > MATCH_MAX_DEADLINE_GAP_DAYS) continue;
    const eventTitle = candidate.event.title ?? "";
    const similarity = Math.max(
      questionSimilarity(polymarket.question, eventTitle),
      questionSimilarity(polymarket.question, candidate.question),
    );
    if (similarity < MATCH_MIN_SIMILARITY) continue;
    if (entitiesConflict(polymarket.question, `${eventTitle} ${candidate.question}`)) continue;
    if (numbersConflict(polymarket.question, `${eventTitle} ${candidate.question}`)) continue;
    if (hasNegation(polymarket.question) !== hasNegation(candidate.question)) continue;
    if (!best || similarity > best.similarity || (similarity === best.similarity && gap < best.gapDays)) {
      best = { candidate, similarity, gapDays: gap };
    }
  }
  return best;
}

/**
 * 목록 전체의 짝을 만든다.
 *
 * Kalshi 마켓 하나에는 Polymarket 마켓 하나만 붙는다(양쪽 다 유사도가 가장 높은 쪽).
 * 같은 Kalshi 마켓에 두 줄이 붙으면 화면에서 같은 숫자가 두 번 나와 혼란스럽다.
 */
export type PolymarketMatchInput = {
  id: string;
  question: string;
  probability: number;
  endDate: string | null;
};

export function matchPolymarketToKalshi(
  polymarketMarkets: PolymarketMatchInput[],
  events: KalshiV2Event[],
  snapshot?: { polymarketAsOf?: string | null; kalshiAsOf?: string | null },
): KalshiSpreadMatch[] {
  const candidates = spreadCandidates(events);
  if (candidates.length === 0) return [];

  const bestByKalshi = new Map<string, { pm: PolymarketMatchInput; hit: NonNullable<ReturnType<typeof findKalshiCounterpart>> }>();
  const bestByPolymarket = new Map<string, { pm: PolymarketMatchInput; hit: NonNullable<ReturnType<typeof findKalshiCounterpart>> }>();

  for (const market of polymarketMarkets) {
    if (!Number.isFinite(market.probability)) continue;
    const hit = findKalshiCounterpart({ question: market.question, endDate: market.endDate }, candidates);
    if (!hit) continue;

    const previousForPm = bestByPolymarket.get(market.id);
    if (!previousForPm || hit.similarity > previousForPm.hit.similarity) {
      bestByPolymarket.set(market.id, { pm: market, hit });
    }
    const previousForKalshi = bestByKalshi.get(hit.candidate.ticker);
    if (!previousForKalshi || hit.similarity > previousForKalshi.hit.similarity) {
      bestByKalshi.set(hit.candidate.ticker, { pm: market, hit });
    }
  }

  const out: KalshiSpreadMatch[] = [];
  for (const [polymarketId, entry] of bestByPolymarket) {
    // 이 Kalshi 마켓에서 이겼는지, 그리고 이 Polymarket 마켓이 이 Kalshi 마켓의 최선인지
    if (bestByKalshi.get(entry.hit.candidate.ticker)?.pm.id !== polymarketId) continue;
    const { pm, hit } = entry;
    out.push({
      polymarketId,
      polymarketQuestion: pm.question,
      polymarketEndDate: pm.endDate,
      polymarketProbability: pm.probability,
      kalshiTicker: hit.candidate.ticker,
      kalshiEventTicker: (hit.candidate.event.event_ticker ?? "").trim(),
      kalshiQuestion: hit.candidate.question,
      kalshiSubtitle: hit.candidate.subtitle,
      kalshiCloseTime: hit.candidate.closeTime,
      kalshiProbability: hit.candidate.probability,
      spreadPp: spreadPoints(pm.probability, hit.candidate.probability),
      polymarketAsOf: snapshot?.polymarketAsOf ?? null,
      kalshiAsOf: snapshot?.kalshiAsOf ?? null,
      url: hit.candidate.url,
      basis: {
        similarity: Number(hit.similarity.toFixed(2)),
        deadlineGapDays: Number(hit.gapDays.toFixed(1)),
      },
    });
  }
  out.sort((a, b) => Math.abs(b.spreadPp) - Math.abs(a.spreadPp));
  return out;
}

/** (Polymarket − Kalshi) × 100 → %p. 0.0으로 떨어지는 잔차는 그대로 0으로 둔다 */
export function spreadPoints(polymarket: number, kalshi: number): number {
  const value = (polymarket - kalshi) * 100;
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(1));
}

/** 화면·테스트에서 쓰는 배지 문구 */
export function formatSpreadPoints(spreadPp: number): string {
  if (!Number.isFinite(spreadPp)) return "—";
  if (Math.abs(spreadPp) < 0.05) return "0.0%p";
  return `${spreadPp > 0 ? "+" : ""}${spreadPp.toFixed(1).replace(/\.0$/, "")}%p`;
}

/** v2 응답에서 확률을 읽지 못한 마켓 수 — 응답 신뢰도를 화면에 적기 위해 센다 */
export function countUnpricedMarkets(events: KalshiV2Event[]): number {
  let count = 0;
  for (const event of events) {
    for (const market of event.markets ?? []) {
      if (market.status !== "active") continue;
      if (resolveKalshiPrice(market).probability == null) count += 1;
    }
  }
  return count;
}

/** 사건의 대표 마켓 확률 (테스트·검증용) */
export function representativePrice(event: KalshiV2Event): number | null {
  const row = pickLiveMarket(event);
  return row ? row.probability : null;
}

/** v2 마켓의 호가를 그대로 읽는다 (검증 로그·테스트용) */
export function marketBook(market: { yes_bid_dollars?: string | number | null; yes_ask_dollars?: string | number | null }) {
  return { bid: parseCents(market.yes_bid_dollars), ask: parseCents(market.yes_ask_dollars) };
}
