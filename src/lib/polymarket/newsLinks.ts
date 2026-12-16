import { isActionId, matchMarketSignal, resolveMarketKeywords } from "@/lib/polymarket/keywords";
import type { PolymarketMarket, PolymarketTopic } from "@/lib/polymarket/types";

/**
 * 속보 한 건 ↔ 지금 목록에 올라와 있는 예측 마켓 연결.
 *
 * 두 화면이 같은 규칙을 쓴다.
 *  - 수신함(LiveFlashDesk): 마켓과 붙은 속보에 「POLYMARKET 42%」 딱지를 달고 위로 올린다.
 *  - 보고서 창(PolymarketFocusModal): 그 마켓에 붙은 속보를 본문에 그대로 붙인다.
 *
 * 붙일지는 근거 API와 같은 함수(`matchMarketSignal`)가 정한다. 다만 근거 화면은 «이 마켓의
 * 보도 흐름»을 세는 자리라 주체만 걸려도 넓혀 세지만, 수신함 딱지는 «이 속보가 이 마켓을
 * 움직인다»고 말하는 자리다. 그래서 두 가지를 더 본다.
 *
 *  1. 주체는 마켓 **질문에 나온** 주체여야 한다. 태그로 딸려온 나라(미국·이스라엘)까지
 *     주체로 치면 미국 얘기가 나오는 모든 기사가 이란 마켓에 붙는다.
 *  2. 질문의 행위어가 기사에 실제로 걸려야 한다. 행위어가 없는 마켓(교환·방류처럼 사람
 *     이름만 있는 질문)은 «주체 둘이 겹치면 붙는» 규칙이라 우크라이나 기사 아무거나
 *     붙는다 — 딱지에는 쓰지 않는다.
 *
 * 순수 함수만 둔다(네트워크·저장소·React 없음).
 */

/** 연결에 필요한 만큼만 담은 뉴스 한 건 */
export type NewsLinkItem = {
  id: string;
  /** 제목·본문·영어 원문을 모두 합친 매칭 글 (`flashMatchText`·`newsItemMatchText`) */
  text: string;
  /** epoch ms */
  at: number;
};

export type NewsMarketLink = {
  itemId: string;
  marketId: string;
  /** 마켓 질문 — 딱지의 title과 보고서 줄에 쓴다 */
  question: string;
  /** 마켓 페이지 주소 */
  url: string;
  /** 0~1 */
  probability: number;
  change24h: number | null;
  topic: PolymarketTopic;
  /** 실제로 걸린 핵심어 id — 왜 붙었는지 화면이 그대로 보여 줄 수 있게 */
  matched: string[];
  entity: "subject" | "region";
};

/** 이 시간보다 오래된 속보에는 딱지를 달지 않는다 — 지난 기사에 지금 확률을 붙이면 거짓말이 된다 */
export const LINK_WINDOW_HOURS = 48;

export type MarketSignal = {
  ids: string[];
  subjectIds: string[];
  /** 이 마켓의 나라 하나 — 질문이 다루는 주체 */
  entityIds: string[];
  actionIds: string[];
  topic: PolymarketTopic;
};

export type PreparedMarket = {
  market: PolymarketMarket;
  signal: MarketSignal;
};

/** `prepareMarket`이 실제로 읽는 칸 — 목록 한 건이 아니어도 이 세 칸만 있으면 풀 수 있다 */
export type MarketQuestion = Pick<PolymarketMarket, "question" | "eventTitle" | "tags">;

/**
 * 사안이 아니라 배경인 행위어 — 이것만 걸린 기사에는 딱지를 달지 않는다.
 * 「Trump out as President of Russia」 마켓에 «트럼프가 F-35를 팔기로 했다» 기사가 붙는 것은
 * 기사 어딘가에 `president`가 있어서다. 직함은 사안이 아니다.
 */
const BACKGROUND_ACTIONS = new Set([
  "president",
  "prime-minister",
  "general-secretary",
  "head-of-state",
  "leader",
  "election",
]);

/**
 * 마켓 하나를 매칭 가능한 모양으로 한 번만 풀어 둔다.
 * 질문·사건 제목·태그에서 핵심어를 뽑는 일은 목록을 만들 때 서버가 한 것과 같은 함수다.
 */
export function prepareMarket<M extends MarketQuestion>(market: M): { market: M; signal: MarketSignal } {
  const kw = resolveMarketKeywords([market.question, market.eventTitle, market.tags]);
  const entityIds = kw.primarySubjectId ? [kw.primarySubjectId] : kw.questionSubjectIds;
  return {
    market,
    signal: {
      ids: kw.ids,
      subjectIds: kw.subjectIds,
      entityIds,
      actionIds: kw.actionIds,
      topic: kw.topic,
    },
  };
}

/**
 * 글 하나가 이 신호에 «사안으로서» 걸리는가 — 걸리면 실제로 맞은 핵심어를 돌려준다.
 *
 * `bestMarketForNewsText`의 판정 그 자체다. 한 마켓만 놓고 볼 때(위쪽 배너의 원인 속보)도
 * 같은 문턱을 쓰도록 밖으로 꺼냈다 — 여기서 느슨해지면 수신함에서는 딱지가 없는 기사가
 * 배너에서는 원인으로 적힌다.
 */
export function issueMatchOf(
  text: string,
  signal: MarketSignal,
): { matched: string[]; entity: "subject" | "region" } | null {
  // 행위어가 없는 질문은 딱지 대상이 아니다(위 설명 2번)
  if (signal.actionIds.length === 0) return null;
  if (signal.entityIds.length === 0) return null;
  const check = matchMarketSignal(text, signal);
  if (!check.ok || !check.issue || check.entity == null) return null;
  // 걸린 행위어가 직함뿐이면 사안이 아니다(위 설명 2번)
  const eventIds = check.matched.filter((id) => isActionId(id) && !BACKGROUND_ACTIONS.has(id));
  if (eventIds.length === 0) return null;
  return { matched: check.matched, entity: check.entity };
}

/**
 * 글 하나에 가장 잘 맞는 마켓.
 *
 * 여럿이 걸리면 걸린 핵심어가 많은 쪽, 같으면 거래가 큰 쪽, 그것도 같으면 id 순 —
 * 같은 입력에 늘 같은 답이 나오게 한다.
 */
export function bestMarketForNewsText(
  text: string,
  markets: readonly PreparedMarket[],
): { market: PolymarketMarket; matched: string[]; entity: "subject" | "region" } | null {
  if (!text.trim()) return null;
  let best: {
    market: PolymarketMarket;
    matched: string[];
    entity: "subject" | "region";
    score: number;
    volume: number;
  } | null = null;

  for (const entry of markets) {
    const check = issueMatchOf(text, entry.signal);
    if (!check) continue;
    const score = check.matched.length * 10 + (check.entity === "subject" ? 5 : 0);
    const volume = entry.market.volume24h ?? 0;
    if (
      !best ||
      score > best.score ||
      (score === best.score && volume > best.volume) ||
      (score === best.score && volume === best.volume && entry.market.id < best.market.id)
    ) {
      best = { market: entry.market, matched: check.matched, entity: check.entity, score, volume };
    }
  }

  return best ? { market: best.market, matched: best.matched, entity: best.entity } : null;
}

/**
 * 속보 목록 전체를 한 번에 연결한다.
 *
 * @param items 속보들 (최신순이든 아니든 상관없다)
 * @param markets 지금 목록에 올라와 있는 마켓
 * @param now 기준 시각
 * @param options.windowHours 이보다 오래된 속보는 건너뛴다
 * @param options.limit 연결을 시도할 최대 건수(최신순으로 자른다)
 */
export function linkNewsToMarkets(
  items: readonly NewsLinkItem[],
  markets: readonly PolymarketMarket[],
  now: number,
  options: { windowHours?: number; limit?: number } = {},
): Map<string, NewsMarketLink> {
  const windowHours = options.windowHours ?? LINK_WINDOW_HOURS;
  const since = now - windowHours * 3_600_000;
  const limit = options.limit ?? 60;
  const out = new Map<string, NewsMarketLink>();
  if (markets.length === 0) return out;

  const fresh = items
    .filter((item) => Number.isFinite(item.at) && item.at >= since && item.at <= now + 3_600_000)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);

  const prepared = markets.map(prepareMarket);

  for (const item of fresh) {
    const hit = bestMarketForNewsText(item.text, prepared);
    if (!hit) continue;
    out.set(item.id, {
      itemId: item.id,
      marketId: hit.market.id,
      question: hit.market.question,
      url: hit.market.url,
      probability: hit.market.probability,
      change24h: hit.market.change24h,
      topic: hit.market.topic,
      matched: hit.matched,
      entity: hit.entity,
    });
  }
  return out;
}

/**
 * 이 마켓에 붙는 속보만 골라낸다 — 보고서 창이 쓴다.
 * 이미 계산해 둔 연결 지도가 있으면 그대로 걸러 쓴다.
 */
export function linksForMarket(
  links: ReadonlyMap<string, NewsMarketLink>,
  marketId: string,
): NewsMarketLink[] {
  return [...links.values()].filter((link) => link.marketId === marketId);
}
