import type { LabelLanguage } from "@/lib/layerPrefs";
import type {
  PolymarketEvidencePayload,
  PolymarketMarket,
  PolymarketWhalesPayload,
} from "@/lib/polymarket/types";
import { verdictKindOf, type TriggerFacts } from "@/lib/polymarket/trackRecord";

/**
 * 급변 카드의 한 줄 «왜 움직였나».
 *
 * 카드는 5분 창에서 3%p 넘게 움직인 순간 바로 뜬다. 그때 무슨 일이 있었는지는 아직 모른다.
 * 카드를 띄운 뒤에 근거(`/api/polymarket/evidence`)와 큰손 체결(`/api/polymarket/whales`)을
 * 한 번만 읽고, 그 답으로 세 가지 중 하나만 적는다. 유료 호출도 LLM도 쓰지 않는다.
 *
 *   news    질문에 맞는 최근 48시간 보도가 있음 — `속보 뜸 · Reuters 12분 전`
 *   whale   맞는 보도는 없고 30분 안 큰손 체결이 있음 — `큰손 $5만 매수 · 뉴스 아직 없음`
 *   unknown 확인했는데 이유가 없음 — `원인 미확인 (관련 보도·큰손 없음)`
 *           응답을 못 받음 — `원인 미확인 (근거 응답 없음)`
 *
 * «무엇 때문에 튀었나»를 카드가 직접 말해야 한다. 확률이 3%p 움직였다는 사실만으로는
 * 읽는 사람이 그 폭의 뜻을 모른다. 다만 확인한 것과 못 한 것을 같은 글자로 쓰지 않는다.
 *
 * 숫자와 출처는 응답에 있는 것만 쓴다. 응답이 없을 때 «없음»이 아니라 «미확인»이다.
 * 보도를 «넓혀 셈»한 것(press.match === "fallback")은 여기서 뉴스로 세지 않는다. 질문과
 * 상관없는 기사가 이유로 적히면 카드가 거짓말을 하게 된다.
 */

/** 보도로 인정하는 창 — 근거 API의 press 창과 같다 */
export const NEWS_WINDOW_HOURS = 48;
/** 큰손 체결로 인정하는 창 — 5분 급변을 설명하려면 방금 전 체결이어야 한다 */
export const WHALE_WINDOW_MS = 30 * 60_000;
/** 응답 시각이 이만큼 미래면 시계 오차로 보고 버린다 */
const FUTURE_TOLERANCE_MS = 5 * 60_000;

export type SpikeTriggerKind = "checking" | "news" | "whale" | "unknown";

export type SpikeTriggerLine = {
  kind: SpikeTriggerKind;
  text: string;
};

export type SpikeTriggerInput = {
  /** 근거 응답 — 못 받았으면 null */
  evidence: PolymarketEvidencePayload | null;
  /** 큰손 체결 응답 — 못 받았거나 마켓에 conditionId가 없으면 null */
  whales: PolymarketWhalesPayload | null;
  now: number;
  lang: LabelLanguage;
};

/** 조회가 도는 동안 카드에 남는 한 줄 */
export function checkingTriggerLine(lang: LabelLanguage): SpikeTriggerLine {
  return { kind: "checking", text: lang === "en" ? "Checking trigger" : "원인 확인 중" };
}

/**
 * 이유를 못 찾았을 때의 한 줄.
 *
 * `checked`는 "근거 응답을 실제로 받아 봤다"는 뜻이다. 받아 봤으면 «관련 보도·큰손 없음»이라
 * 단정할 수 있지만, 못 받았으면 «없다»가 아니라 «응답이 없다»고 적어야 한다. 둘을 같은
 * 글자로 쓰면 응답 실패가 "아무 일도 없었다"로 둔갑한다.
 */
export function unknownTriggerLine(lang: LabelLanguage, checked = false): SpikeTriggerLine {
  if (lang === "en") {
    return {
      kind: "unknown",
      text: checked ? "Unverified cause (no matching press or whale)" : "Unverified cause (no data)",
    };
  }
  return { kind: "unknown", text: checked ? "원인 미확인 (관련 보도·큰손 없음)" : "원인 미확인 (근거 응답 없음)" };
}

function trimZero(text: string): string {
  return text.replace(/\.0$/, "");
}

/** 체결 금액 — 한국어는 만 단위, 영어는 K/M. 반올림은 내림 쪽으로 해서 금액을 부풀리지 않는다. */
export function whaleMoney(usd: number, en: boolean): string {
  if (!Number.isFinite(usd) || usd <= 0) return "$0";
  const down = (value: number) => Math.floor(value * 10) / 10;
  if (en) {
    if (usd >= 1_000_000) return `$${trimZero(down(usd / 1_000_000).toFixed(1))}M`;
    if (usd >= 1_000) return `$${trimZero(down(usd / 1_000).toFixed(1))}K`;
    return `$${Math.floor(usd).toLocaleString("en-US")}`;
  }
  if (usd >= 10_000) return `$${trimZero(down(usd / 10_000).toFixed(1))}만`;
  return `$${Math.floor(usd).toLocaleString("ko-KR")}`;
}

/** 몇 분 전 — 한 시간이 넘으면 시간과 날로 바꾼다(«1800분 전»은 읽기 나쁘다) */
export function relativeTime(at: string | number, now: number, en: boolean): string {
  const ts = typeof at === "number" ? at : Date.parse(at);
  if (!Number.isFinite(ts)) return "";
  const minutes = Math.floor((now - ts) / 60_000);
  if (minutes < 1) return en ? "just now" : "방금 전";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  return en ? `${days}d ago` : `${days}일 전`;
}

export type NewsHit = { source: string; at: string };

/** 질문에 맞는 보도 중 가장 최근 것. «넓혀 셈»한 보도는 세지 않는다. */
export function newestNews(evidence: PolymarketEvidencePayload | null, now: number): NewsHit | null {
  const press = evidence?.press;
  if (!press || press.match === "fallback") return null;
  const windowMs = (Number.isFinite(press.windowHours) && press.windowHours > 0 ? press.windowHours : NEWS_WINDOW_HOURS) * 3_600_000;
  let best: { ts: number; hit: NewsHit } | null = null;
  for (const sample of press.samples ?? []) {
    const ts = Date.parse(sample.at);
    // 시각을 못 읽는 보도도 «있다»는 사실은 남긴다 — 다만 시각이 있는 보도가 있으면 그쪽을 쓴다
    if (Number.isFinite(ts)) {
      if (ts > now + FUTURE_TOLERANCE_MS) continue;
      if (now - ts > windowMs) continue;
    }
    const score = Number.isFinite(ts) ? ts : -1;
    if (best && score <= best.ts) continue;
    best = { ts: score, hit: { source: (sample.source ?? "").trim(), at: sample.at } };
  }
  return best?.hit ?? null;
}

/** 응답에 보도가 «0건»이라고 적혀 있는가 — 못 받은 것과 구분한다 */
export function pressIsEmpty(evidence: PolymarketEvidencePayload | null): boolean {
  const press = evidence?.press;
  if (!press) return false;
  if (press.match === "fallback") return false;
  return press.samples.length === 0 && (press.total ?? 0) === 0;
}

/** 30분 안 큰손 체결 중 금액이 가장 큰 것 */
function recentWhale(whales: PolymarketWhalesPayload | null, now: number) {
  if (!whales || whales.ok !== true || !Array.isArray(whales.trades)) return null;
  let best: PolymarketWhalesPayload["trades"][number] | null = null;
  for (const trade of whales.trades) {
    const ts = Date.parse(trade.at);
    if (!Number.isFinite(ts)) continue;
    if (ts > now + FUTURE_TOLERANCE_MS) continue;
    if (now - ts > WHALE_WINDOW_MS) continue;
    if (!(trade.usd > 0)) continue;
    if (best && trade.usd <= best.usd) continue;
    best = trade;
  }
  return best;
}

function newsLine(hit: NewsHit, now: number, en: boolean): string {
  const ago = relativeTime(hit.at, now, en);
  const tail = [hit.source, ago].filter(Boolean).join(" ");
  if (!tail) return en ? "Related news found" : "관련 속보 확인됨";
  return `${en ? "News" : "속보 뜸"} · ${tail}`;
}

function whaleLine(trade: { usd: number; side: "buy" | "sell" }, en: boolean): string {
  const side = trade.side === "buy" ? (en ? "buy" : "매수") : en ? "sell" : "매도";
  const money = whaleMoney(trade.usd, en);
  return en ? `${money} whale ${side} · No news yet` : `큰손 ${money} ${side} · 뉴스 아직 없음`;
}

/**
 * 카드가 적은 판정의 입력만 뽑는다 — 적중 기록표에 그대로 저장하는 값이다.
 *
 * 글자(보도 확인/큰손 단독)를 따로 만들지 않는다. 저장한 입력에서 `verdictKindOf`가
 * 같은 규칙으로 글자를 다시 뽑으므로, 규칙이 바뀌어도 과거 발화를 다시 채점할 수 있다.
 * 보도 0건 여부는 «응답을 못 받음»과 구분한다: 확인했으면 true, 보도가 있으면 false, 모르면 null.
 */
export function collectTriggerFacts({
  evidence,
  whales,
  now,
}: {
  evidence: PolymarketEvidencePayload | null;
  whales: PolymarketWhalesPayload | null;
  now: number;
}): TriggerFacts {
  const news = newestNews(evidence, now);
  const press = evidence?.press;
  const pressEmpty =
    !press || press.match === "fallback" ? null : press.samples.length === 0 && (press.total ?? 0) === 0;
  const trade = pressEmpty === true ? recentWhale(whales, now) : null;
  return {
    hasNews: news != null,
    newsAt: news?.at ?? null,
    newsSource: news?.source || null,
    pressEmpty,
    whaleUsd: trade?.usd ?? null,
    whaleAt: trade?.at ?? null,
    whaleSide: trade?.side ?? null,
  };
}

/**
 * 세 상태 중 하나를 고른다.
 * 뉴스가 없을 때 «뉴스 아직 없음»이라고 적으려면 근거 응답을 실제로 받아 0건임을 확인해야 한다.
 * 근거를 못 받았으면 큰손이 보여도 이유를 단정하지 않고 «이유 미확인»으로 남긴다.
 */
export function resolveSpikeTrigger({ evidence, whales, now, lang }: SpikeTriggerInput): SpikeTriggerLine {
  const en = lang === "en";
  const facts = collectTriggerFacts({ evidence, whales, now });
  const kind = verdictKindOf(facts);
  if (kind === "news") {
    return { kind, text: newsLine({ source: facts.newsSource ?? "", at: facts.newsAt ?? "" }, now, en) };
  }
  if (kind === "whale" && facts.whaleUsd != null) {
    return { kind, text: whaleLine({ usd: facts.whaleUsd, side: facts.whaleSide ?? "buy" }, en) };
  }
  // 근거 응답을 받아 봤는가 — 받아 봤으면 «없음»이라 단정하고, 아니면 «응답 없음»이다
  return unknownTriggerLine(lang, evidence != null);
}

type TriggerMarket = Pick<
  PolymarketMarket,
  "id" | "question" | "eventTitle" | "tags" | "endDate" | "probability" | "change24h" | "conditionId"
>;

/**
 * 카드가 읽을 두 주소 — 보고서 창이 쓰는 것과 같은 엔드포인트·같은 파라미터다.
 * 큰손은 conditionId가 없으면 부를 수 없다.
 */
export function spikeTriggerUrls(market: TriggerMarket, lang: LabelLanguage): { evidence: string; whales: string | null } {
  const evidenceParams = new URLSearchParams({
    id: market.id,
    q: market.question,
    title: market.eventTitle,
    tags: market.tags,
    lang,
  });
  if (market.endDate) evidenceParams.set("endDate", market.endDate);
  if (market.probability != null) evidenceParams.set("p", String(market.probability));
  if (market.change24h != null) evidenceParams.set("c", String(market.change24h));
  return {
    evidence: `/api/polymarket/evidence?${evidenceParams.toString()}`,
    whales: market.conditionId ? `/api/polymarket/whales?${new URLSearchParams({ conditionId: market.conditionId }).toString()}` : null,
  };
}
