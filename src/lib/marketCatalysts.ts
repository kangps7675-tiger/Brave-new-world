/**
 * 차트 촉발 마커(공시·속보·고래 체결)와 고래 체결 테이프 — 순수 계산.
 *
 * 차트의 확률·가격 선 위에 «왜 이 구간이 뛰었나»를 볼 수 있게 시각이 맞는 사건을 꽂는다.
 *  - 1차 공식 문서(관보·국방부·OFAC·BIS·유엔·IAEA·DSCA): 발행 시각을 차트 시각 축에 맞춰 찍는다.
 *  - 속보: 마켓/자산에 사안으로 걸리는 속보만, 속보 도착 시각에 맞춰 찍는다.
 *  - 고래 체결: $50K 이상 체결만, 체결 시각에 맞춰 찍는다.
 *
 * 시각 축 밖의 사건은 찍지 않는다. 시각 자료(`sparklineAt`)가 없으면 마커를 만들지 않는다.
 * 마커 위치는 실제 점 시각 사이를 선형으로 잇는다(점 간격이 고르지 않아도 시간에 맞게).
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import type { OfficialRecord } from "@/lib/officialRecords";
import {
  dispatchBadgeOf,
  dispatchRecordMatchesMarket,
  dispatchRecordTags,
  prepareMarketTags,
  type LeadLagLang,
  type LeadLagNewsItem,
} from "@/lib/marketLeadLag";
import { recordMatchesAsset, assetProfileFor, newsMatchesAsset } from "@/lib/assetSignalLink";
import { issueMatchOf } from "@/lib/polymarket/newsLinks";
import type { PolymarketMarket, PolymarketWhaleTrade } from "@/lib/polymarket/types";

/** 차트에 고래 체결 마커로 찍고 테이프에 올리는 최소 금액(달러) */
export const CATALYST_WHALE_MIN_USD = 50_000;
/** 티커 차트에서 속보 마커를 볼 창(시간) */
export const CATALYST_NEWS_WINDOW_HOURS = 72;
/** 한 차트에 찍는 촉발 마커 상한 */
export const CATALYST_MAX = 12;

export type CatalystKind = "dispatch" | "breaking" | "whale";

export type CatalystMarker = {
  id: string;
  kind: CatalystKind;
  /** epoch ms */
  at: number;
  /** UTC 기준 「MM-DD HH:mm」 — 서버·브라우저가 같은 글자를 그리게 */
  timeLabel: string;
  title: string;
  meta: string;
  url: string | null;
  /** 차트 시각 축에서의 위치 0~1 */
  ratio: number;
  /** 공식 문서 배지(있으면) */
  badge?: string;
};

export const CATALYST_KIND_LABEL: Record<CatalystKind, { ko: string; en: string }> = {
  dispatch: { ko: "공식 문서", en: "Official dispatch" },
  breaking: { ko: "속보", en: "Breaking" },
  whale: { ko: "고래 체결", en: "Whale trade" },
};

export const CATALYST_KIND_COLOR: Record<CatalystKind, string> = {
  dispatch: "#f59e0b",
  breaking: "#38bdf8",
  whale: "#a78bfa",
};

function short(text: string, max: number): string {
  const body = text.replace(/\s+/g, " ").trim();
  return body.length <= max ? body : `${body.slice(0, max - 1).trimEnd()}…`;
}

/** UTC 「MM-DD HH:mm」 — 서버 렌더와 브라우저가 같은 값을 쓰도록 시간대를 섞지 않는다 */
export function utcStamp(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  return new Date(ms).toISOString().slice(5, 16).replace("T", " ");
}

export function relativeAgeLabel(at: number, now: number, en: boolean): string {
  const diff = Math.max(0, now - at);
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return en ? "just now" : "방금";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  const days = Math.round(hours / 24);
  return en ? `${days}d ago` : `${days}일 전`;
}

function trimmed(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function usdCompact(usd: number): string {
  if (!Number.isFinite(usd)) return "—";
  const abs = Math.abs(usd);
  if (abs >= 1_000_000) return `$${trimmed(usd / 1_000_000)}M`;
  if (abs >= 1000) return `$${trimmed(usd / 1000)}K`;
  return `$${Math.round(usd)}`;
}

export function centsLabel(price: number): string {
  if (!Number.isFinite(price)) return "—";
  const cents = Math.round(price * 1000) / 10;
  const text = Number.isInteger(cents) ? String(cents) : cents.toFixed(1);
  return `${text}¢`;
}

/** 테이프 한 줄 — `$84K YES @ 64¢ · 3분 전` */
export function whaleTapeLine(
  trade: Pick<PolymarketWhaleTrade, "usd" | "outcome" | "price" | "at">,
  now: number,
  en: boolean,
): string {
  const at = Date.parse(trade.at);
  const outcome = (trade.outcome || "").toUpperCase() === "YES" ? "YES" : (trade.outcome || "").toUpperCase() === "NO" ? "NO" : trade.outcome;
  const age = Number.isFinite(at) ? relativeAgeLabel(at, now, en) : "—";
  return `${usdCompact(trade.usd)} ${outcome} @ ${centsLabel(trade.price)} · ${age}`;
}

/**
 * 정렬된 시각(초 또는 ms, 같은 단위) 사이에서 `at`이 놓인 위치를 0~1로.
 * 범위 밖이거나 시각이 2개 미만이면 null — 마커를 찍지 않는다.
 */
export function timeRatio(sortedTimes: readonly number[], at: number): number | null {
  const n = sortedTimes.length;
  if (n < 2) return null;
  const first = sortedTimes[0]!;
  const last = sortedTimes[n - 1]!;
  if (!(last > first)) return null;
  if (at < first || at > last) return null;
  if (at === first) return 0;
  if (at === last) return 1;
  for (let i = 0; i < n - 1; i += 1) {
    const a = sortedTimes[i]!;
    const b = sortedTimes[i + 1]!;
    if (at >= a && at <= b) {
      const span = b - a;
      const inner = span > 0 ? (at - a) / span : 0;
      return (i + inner) / (n - 1);
    }
  }
  return null;
}

function markerFromDispatch(
  record: OfficialRecord,
  ratio: number,
  kindMetaSuffix?: string,
): CatalystMarker {
  const badge = dispatchBadgeOf(record);
  const ts = Date.parse(record.publishedAt ?? "");
  return {
    id: `dispatch:${record.id}`,
    kind: "dispatch",
    at: ts,
    timeLabel: utcStamp(ts),
    title: short(record.title, 110),
    meta: [badge, record.agency || record.source, kindMetaSuffix].filter(Boolean).join(" · "),
    url: /^https?:\/\//i.test(record.sourceUrl ?? "") ? record.sourceUrl : null,
    ratio,
    badge,
  };
}

function markerFromNews(item: LeadLagNewsItem, ratio: number, lang: LeadLagLang): CatalystMarker {
  const en = lang === "en";
  return {
    id: `breaking:${item.id ?? `${item.at}:${item.title.slice(0, 20)}`}`,
    kind: "breaking",
    at: item.at,
    timeLabel: utcStamp(item.at),
    title: short(item.title, 110),
    meta: [item.source ?? (en ? "Report" : "속보"), en ? "breaking" : "속보"].join(" · "),
    url: null,
    ratio,
  };
}

function markerFromWhale(trade: PolymarketWhaleTrade, ratio: number, lang: LeadLagLang): CatalystMarker {
  const en = lang === "en";
  const ts = Date.parse(trade.at);
  const outcome = (trade.outcome || "").toUpperCase() === "YES" ? "YES" : (trade.outcome || "").toUpperCase() === "NO" ? "NO" : trade.outcome;
  const side = trade.side === "buy" ? (en ? "buy" : "매수") : en ? "sell" : "매도";
  const wallet = trade.alias ?? `${trade.wallet.slice(0, 6)}…${trade.wallet.slice(-4)}`;
  return {
    id: `whale:${trade.txHash ?? `${trade.wallet}:${trade.at}:${trade.usd}`}`,
    kind: "whale",
    at: ts,
    timeLabel: utcStamp(ts),
    title: `${usdCompact(trade.usd)} ${outcome} @ ${centsLabel(trade.price)}`,
    meta: [side, wallet].join(" · "),
    url: null,
    ratio,
  };
}

export type BuildPolymarketCatalystArgs = {
  market: PolymarketMarket;
  /** 확률 이력 — 유닉스 초 */
  points: readonly { t: number; p: number }[];
  dispatches?: readonly OfficialRecord[];
  news?: readonly LeadLagNewsItem[];
  whales?: readonly PolymarketWhaleTrade[];
  now: number;
  lang: LeadLagLang;
  max?: number;
};

/**
 * Polymarket 마켓 차트의 촉발 마커 — 공식 문서(마켓에 맞는 것)·속보(사안으로 걸리는 것)·
 * $50K 이상 고래 체결을 시각 축에 맞춰 찍는다.
 */
export function buildPolymarketCatalysts({
  market,
  points,
  dispatches = [],
  news = [],
  whales = [],
  now,
  lang,
  max = CATALYST_MAX,
}: BuildPolymarketCatalystArgs): CatalystMarker[] {
  const clean = points
    .filter((p) => p && Number.isFinite(p.t) && Number.isFinite(p.p))
    .slice()
    .sort((a, b) => a.t - b.t);
  if (clean.length < 2) return [];
  const timesSec = clean.map((p) => p.t);
  const minMs = timesSec[0]! * 1000;
  const maxMs = timesSec[timesSec.length - 1]! * 1000;
  if (!(maxMs > minMs)) return [];
  const prepared = prepareMarketTags(market);
  const markers: CatalystMarker[] = [];

  for (const record of dispatches) {
    if (!record) continue;
    const ts = Date.parse(record.publishedAt ?? "");
    if (!Number.isFinite(ts) || ts < minMs || ts > maxMs) continue;
    if (!dispatchRecordMatchesMarket(market, record)) continue;
    const ratio = timeRatio(timesSec, ts / 1000);
    if (ratio === null) continue;
    markers.push(markerFromDispatch(record, ratio));
  }

  for (const item of news) {
    if (!item || !Number.isFinite(item.at)) continue;
    if (item.at < minMs || item.at > maxMs || item.at > now + 10 * 60_000) continue;
    const text = item.text && item.text.trim() ? item.text : item.title;
    const hit = issueMatchOf(text, prepared.signal);
    if (!hit) continue;
    const ratio = timeRatio(timesSec, item.at / 1000);
    if (ratio === null) continue;
    markers.push(markerFromNews(item, ratio, lang));
  }

  for (const trade of whales) {
    if (!trade || !Number.isFinite(trade.usd) || trade.usd < CATALYST_WHALE_MIN_USD) continue;
    const ts = Date.parse(trade.at);
    if (!Number.isFinite(ts) || ts < minMs || ts > maxMs) continue;
    const ratio = timeRatio(timesSec, ts / 1000);
    if (ratio === null) continue;
    markers.push(markerFromWhale(trade, ratio, lang));
  }

  const seen = new Set<string>();
  const out: CatalystMarker[] = [];
  for (const marker of markers.sort((a, b) => a.at - b.at)) {
    if (seen.has(marker.id)) continue;
    seen.add(marker.id);
    out.push(marker);
  }
  // 오래된 것부터 자르면 최근 쪽이 남는다
  return out.slice(-Math.max(0, max));
}

export type BuildTickerCatalystArgs = {
  symbol: string;
  /** 일봉 점 시각(epoch ms) — `sparkline`과 같은 길이 */
  sparklineAt: readonly number[];
  dispatches?: readonly OfficialRecord[];
  news?: readonly LeadLagNewsItem[];
  now: number;
  lang: LeadLagLang;
  max?: number;
};

/**
 * 선물·옵션·환율·방산주식 차트의 촉발 마커 — 그 자산에 닿는 공식 문서와 최근 72시간 격화 속보.
 * 일봉 시각(`sparklineAt`)이 없으면 찍지 않는다.
 */
export function buildTickerCatalysts({
  symbol,
  sparklineAt,
  dispatches = [],
  news = [],
  now,
  lang,
  max = CATALYST_MAX,
}: BuildTickerCatalystArgs): CatalystMarker[] {
  const times = (Array.isArray(sparklineAt) ? sparklineAt : []).filter((t) => typeof t === "number" && Number.isFinite(t));
  if (times.length < 2) return [];
  const sortedTimes = [...times].sort((a, b) => a - b);
  const minMs = sortedTimes[0]!;
  const maxMs = sortedTimes[sortedTimes.length - 1]!;
  if (!(maxMs > minMs)) return [];
  const markers: CatalystMarker[] = [];

  for (const record of dispatches) {
    if (!record) continue;
    const ts = Date.parse(record.publishedAt ?? "");
    if (!Number.isFinite(ts) || ts < minMs || ts > maxMs) continue;
    const badge = dispatchBadgeOf(record);
    const { subjects } = dispatchRecordTags(record, badge);
    if (!recordMatchesAsset(symbol, { badge, subjects })) continue;
    const ratio = timeRatio(sortedTimes, ts);
    if (ratio === null) continue;
    markers.push(markerFromDispatch(record, ratio));
  }

  const newsSince = now - CATALYST_NEWS_WINDOW_HOURS * 3_600_000;
  for (const item of news) {
    if (!item || !Number.isFinite(item.at)) continue;
    if (item.at < minMs || item.at > maxMs || item.at < newsSince || item.at > now + 10 * 60_000) continue;
    const text = item.text && item.text.trim() ? item.text : item.title;
    if (!newsMatchesAsset(symbol, text)) continue;
    const ratio = timeRatio(sortedTimes, item.at);
    if (ratio === null) continue;
    markers.push(markerFromNews(item, ratio, lang));
  }

  const seen = new Set<string>();
  const out: CatalystMarker[] = [];
  for (const marker of markers.sort((a, b) => a.at - b.at)) {
    if (seen.has(marker.id)) continue;
    seen.add(marker.id);
    out.push(marker);
  }
  return out.slice(-Math.max(0, max));
}

/** 자산 묶음 한 줄 설명용 — 테스트·화면이 쓸 프로필 이름 */
export function assetWhy(symbol: string, lang: LeadLagLang): string {
  const profile = assetProfileFor(symbol);
  return lang === "en" ? profile.whyEn : profile.whyKo;
}
