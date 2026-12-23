/**
 * 위쪽 배너의 두 줄 — «무슨 일이 있었나»(지정학)와 «시장이 어떻게 반응했나»(예측시장)를 한 줄씩.
 *
 * 이 서비스의 값은 두 사실을 나란히 놓는 데 있다. 「이란, 호르무즈 조건부 통항 발표」만으로는
 * 시장이 얼마나 놀랐는지 모르고, 「Polymarket 봉쇄 +14%p」만으로는 왜 움직였는지 모른다.
 * 배너는 그 둘을 붙여 한 장에 담는다(`이란 호르무즈 조건 발표 · Polymarket '봉쇄' +14%p`).
 *
 * 여기서 지키는 것 — 숫자는 받은 값만 쓴다.
 *  - 확률·변동은 마켓 목록의 값 그대로다. 없으면(null) 그 자리를 비운다. 0으로 채우지 않는다.
 *  - 「원인」이라고 쓰지 않는다. 기사와 마켓이 걸렸다는 것과 그 기사가 원인이라는 것은 다르다.
 *    배너는 원인 속보를 «연관 속보»로 부르고, 시각과 발행처를 함께 적어 스스로 판단하게 둔다.
 *  - 매칭 기준은 수신함 딱지와 같은 함수(`bestMarketForNewsText`)다. 같은 기사가 수신함에서는
 *    「Polymarket 42%」로, 배너에서는 「+14%p」로 갈라 보이지 않게.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { FlashMarketMove } from "@/lib/flashAlert";
import { formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { formatUtcShort } from "@/lib/feedFreshness";
import { bestMarketForNewsText, issueMatchOf, prepareMarket, type PreparedMarket } from "@/lib/polymarket/newsLinks";
import { relativeTime } from "@/lib/polymarket/spikeTrigger";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 시장이 먼저 움직였을 때 그와 걸린 «연관 속보» — 제목·발행처·시각.
 * 원인이라고 쓰지 않는다. 같은 사안을 다룬 기사라는 것까지만 우리가 아는 사실이다.
 */
export type FlashCause = {
  title: string;
  /** 발행처 — 없으면 null(그때는 시각만 적는다) */
  source: string | null;
  /** epoch ms */
  at: number;
};

/** 배너 한 줄에 담는 질문 길이 — 36rem 배너에서 한 줄을 넘기면 시장 줄이 배경이 된다 */
export const BANNER_QUESTION_MAX = 42;

/** 시장이 먼저 튄 경우 «연관 속보»로 인정하는 창 — 하루 전 기사로 지금 급등을 설명하지 않는다 */
export const BANNER_CAUSE_HOURS = 12;

/** 원인 후보로 훑는 최근 속보 수 */
export const BANNER_CAUSE_LIMIT = 30;

function finite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 질문을 배너 한 줄 길이로 — 자른 곳에는 말줄임표를 남긴다(잘렸다는 사실을 숨기지 않는다) */
export function trimQuestion(question: string, max: number = BANNER_QUESTION_MAX): string {
  const flat = question.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/**
 * 마켓 하나에서 배너에 실을 값만 뽑는다.
 * 확률은 0~1 밖이면 버린다 — 서버가 이상한 값을 주면 「142%」가 화면에 서기 때문이다.
 */
export function marketMoveOf(
  market: Pick<PolymarketMarket, "question" | "probability" | "change24h" | "url">,
): FlashMarketMove {
  const probability = finite(market.probability);
  return {
    question: trimQuestion(market.question),
    probability: probability != null && probability >= 0 && probability <= 1 ? probability : null,
    change: finite(market.change24h),
    url: typeof market.url === "string" && market.url.trim() ? market.url.trim() : null,
  };
}

/**
 * 속보 한 건에 붙는 시장 반응. 붙을 마켓이 없으면 null — 그때 배너는 시장 줄 없이 선다.
 * `prepared`는 목록을 받을 때 한 번만 풀어 둔 값이다(이 함수는 훑기만 한다).
 */
export function bannerMarketFor(
  text: string,
  prepared: readonly PreparedMarket[],
): FlashMarketMove | null {
  if (!text.trim() || prepared.length === 0) return null;
  const hit = bestMarketForNewsText(text, prepared);
  return hit ? marketMoveOf(hit.market) : null;
}

/**
 * 배너 시장 줄의 몸통 — `'봉쇄' 42% · +14%p`.
 * 배지(`Polymarket`)가 앞에 서는 화면을 위해 이름을 빼고 돌려준다.
 */
export function formatMarketQuote(move: FlashMarketMove): string {
  const parts: string[] = [];
  if (move.probability != null) parts.push(formatProbabilityPercent(move.probability));
  if (move.change != null) parts.push(formatChangePoints(move.change));
  const tail = parts.join(" · ");
  const asOf = move.asOf ? formatUtcShort(move.asOf) : null;
  const asOfText = asOf ? `기준 ${asOf}` : null;
  const quote = [tail, asOfText].filter(Boolean).join(" · ");
  return quote ? `'${move.question}' ${quote}` : `'${move.question}'`;
}

/**
 * 배너 한 줄 전체 — `Polymarket '봉쇄' 42% · +14%p`.
 *
 * 확률만 있고 변동이 없으면 확률만, 변동만 있으면 변동만 적는다. 둘 다 없으면 마켓 질문만 남긴다.
 * 「—」를 찍지 않는 이유: 그 자리는 «값이 없다»가 아니라 «이 마켓을 지금 보여 줄 수 없다»인데,
 * 배너에서 대시는 고장처럼 읽힌다. 차라리 줄을 줄인다.
 *
 * 「Polymarket」은 두 언어에서 그대로 쓴다. 서비스 이름이고, 수신함 딱지도 같은 글자를 쓴다.
 */
export function formatMarketLine(move: FlashMarketMove): string {
  return `Polymarket ${formatMarketQuote(move)}`;
}

/** 배너의 「연관 속보」 줄에 붙는 발행처·시각 — `Reuters · 12분 전` */
export function formatCauseSource(cause: FlashCause, now: number, lang: LabelLanguage): string {
  const ago = relativeTime(cause.at, now, lang === "en");
  return [cause.source, ago].filter(Boolean).join(" · ");
}

/** 시장이 먼저 튄 경우 원인 후보로 넘기는 속보 한 건 */
export type BannerCauseItem = {
  title: string;
  /** 매칭 글 — 제목·본문·원문을 합친 것(`flashMatchText`) */
  text: string;
  /** epoch ms */
  at: number;
  source: string | null;
  lat: number | null;
  lng: number | null;
};

/**
 * 지금 튄 마켓에 걸리는 가장 최근 속보.
 *
 * 「원인」을 찾는 함수가 아니라 「같은 사안을 다룬 가장 최근 속보」를 찾는 함수다. 조건은
 * 수신함 딱지와 같다(주체 + 행위어, 직함만 걸린 기사 제외). 그것을 통과한 기사가 여럿이면
 * 가장 최근 것을 쓴다 — 급등을 설명하는 기사는 방금 나온 기사다.
 *
 * 시황 기사가 후보에 끼는 일은 지금 사전에서는 드물다 — 마켓 주체가 나라·해협 이름이라 이 문턱을
 * 넘으려면 그 이름이 기사에 있어야 한다. 원자재·지수처럼 나라 이름 없이 붙는 마켓이 생기면
 * 그때 위쪽 배너와 같은 `financeOnlyNoise`를 여기에도 걸면 된다.
 */
export function bestBannerCause(
  market: Pick<PolymarketMarket, "id" | "question" | "eventTitle" | "tags" | "volume24h">,
  items: readonly BannerCauseItem[],
  now: number,
  options: { windowHours?: number; limit?: number } = {},
): FlashCause | null {
  const windowHours = options.windowHours ?? BANNER_CAUSE_HOURS;
  const since = now - windowHours * 3_600_000;
  const fresh = items
    .filter((item) => Number.isFinite(item.at) && item.at >= since && item.at <= now + 60_000)
    .sort((a, b) => b.at - a.at)
    .slice(0, options.limit ?? BANNER_CAUSE_LIMIT);
  if (fresh.length === 0) return null;

  // 마켓 하나만 풀어 두고 훑는다 — 배너 한 장에 쓸 값으로 목록 전체를 풀 이유가 없다
  const signal = prepareMarket(market).signal;
  for (const item of fresh) {
    if (!issueMatchOf(item.text, signal)) continue;
    return { title: item.title, source: item.source, at: item.at };
  }
  return null;
}
