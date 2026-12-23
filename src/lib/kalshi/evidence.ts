import {
  buildPressAxis,
  countMarketEvidence,
  officialDocsFor,
} from "@/lib/polymarket/evidence";
import { resolveMarketKeywords } from "@/lib/polymarket/keywords";
import type { NewsTheater } from "@/lib/news/types";
import type { EvidenceContext } from "@/lib/polymarket/types";
import type { KalshiMarket, KalshiMarketEvidence } from "@/lib/kalshi/types";

/**
 * Kalshi 마켓 하나에 붙는 근거.
 *
 * Polymarket과 같은 근거 엔진을 그대로 쓴다 — 같은 뉴스 묶음(`loadEvidenceContext`)과
 * 같은 매칭 함수(`matchMarketSignal`·`officialDocsFor`)다. 다른 것은 질문에서 핵심어를
 * 뽑는 재료뿐이다. Polymarket은 사건 태그를 주지만 Kalshi는 주지 않아서, 질문·사건 제목·
 * 부제·갈래를 재료로 쓴다.
 *
 * 0건이면 0건이라고 둔다. 근거를 못 읽은 것(`null`)과 «붙을 기사가 없음»(`0`)을 섞지 않는다.
 */

export type KalshiEvidence = KalshiMarketEvidence;

export type KalshiEvidenceInput = {
  keywordIds: string[];
  subjectIds: string[];
  entityIds: string[];
  actionIds: string[];
  theater: NewsTheater | null;
  topic: KalshiMarket["topic"];
  question: string;
};

/** 마켓에서 근거 매칭에 필요한 재료를 뽑는다 */
export function kalshiEvidenceInput(market: KalshiMarket): KalshiEvidenceInput {
  const kw = resolveMarketKeywords([market.question, market.eventTitle, market.subtitle, market.category]);
  return {
    keywordIds: kw.ids,
    subjectIds: kw.subjectIds,
    // 질문에 실제로 나온 주체 — 사건 제목에만 있는 나라까지 주체로 치지 않는다
    entityIds: kw.questionSubjectIds.length > 0 ? kw.questionSubjectIds : kw.subjectIds,
    actionIds: kw.actionIds,
    theater: kw.theater,
    topic: market.topic,
    question: market.question,
  };
}

const PRESS_ITEMS = 3;
const DOC_ITEMS = 2;

/**
 * 마켓 하나의 근거를 만든다. 뉴스·공식문서를 둘 다 못 읽었으면 null
 * (화면은 「근거 못 받음」과 「0건」을 다르게 적는다).
 */
export function buildKalshiEvidence(
  market: KalshiMarket,
  ctx: EvidenceContext,
  now: number,
): KalshiEvidence | null {
  const input = kalshiEvidenceInput(market);
  const counts = countMarketEvidence(
    {
      keywordIds: input.keywordIds,
      subjectIds: input.subjectIds,
      entityIds: input.entityIds,
      theater: input.theater,
      question: input.question,
      topic: input.topic,
    },
    ctx,
    now,
  );
  if (counts == null) return null;

  const press = buildPressAxis(
    {
      id: market.ticker,
      question: market.question,
      keywordIds: input.keywordIds,
      subjectIds: input.subjectIds,
      entityIds: input.entityIds,
      actionIds: input.actionIds,
      theater: input.theater,
      endDate: market.closeTime,
      topic: input.topic,
    },
    ctx,
    now,
  );

  const docs = officialDocsFor(
    {
      question: market.question,
      keywordIds: input.keywordIds,
      subjectIds: input.subjectIds,
      entityIds: input.entityIds,
      topic: input.topic,
    },
    ctx.docs,
    now,
  )
    .slice(0, DOC_ITEMS)
    .map((doc) => ({
      title: doc.title,
      titleKo: doc.titleKo,
      url: doc.url,
      publishedAt: doc.publishedAt,
      issuerId: doc.issuerId,
    }));

  const items = (press.items ?? press.samples).slice(0, PRESS_ITEMS).map((item) => ({
    title: item.title,
    titleKo: item.titleKo,
    source: item.source,
    url: item.url,
    at: item.at,
  }));

  return {
    news: counts.news,
    official: counts.official,
    total: counts.news + counts.official,
    press: items,
    docs,
    match: press.match ?? (items.length > 0 ? "strict" : "none"),
  };
}

/** 목록 전체에 근거를 붙인다. 한 건도 못 읽었으면 각 마켓의 evidence가 null로 남는다. */
export function attachKalshiEvidence(
  markets: KalshiMarket[],
  ctx: EvidenceContext,
  now: number,
): KalshiMarket[] {
  return markets.map((market) => ({ ...market, evidence: buildKalshiEvidence(market, ctx, now) }));
}

/**
 * 목록·상세가 쓰는 근거 한 줄 — 「속보 12 · 문서 3」.
 * 0건은 0건이라고, 아예 못 읽었으면 못 읽었다고 적는다.
 */
export function kalshiEvidenceLabel(market: KalshiMarket, en: boolean): string {
  if (!market.evidence) return en ? "Evidence unavailable" : "근거 못 받음";
  const { news, official, match } = market.evidence;
  const base = `${en ? "News" : "속보"} ${news} · ${en ? "Docs" : "문서"} ${official}`;
  return match === "fallback" ? `${base} (${en ? "widened" : "넓혀 셈"})` : base;
}
