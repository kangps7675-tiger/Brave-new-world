/**
 * 「내 포지션 워치리스트」 칩 숫자와 1-클릭 드릴다운의 순수 계산.
 *
 * 이미 받아 둔 자료(시세·화약고 레이더·Polymarket/Kalshi 목록·1차 공식 원문·속보)만 읽는다.
 * 추가 유료 API 0원. 받지 못한 값은 숫자를 지어내지 않고 「—」·「미확인」으로 둔다.
 * 매수·매도·추천·전망 표현을 만들지 않는다 — 관측 사실과 참고 심볼만 적는다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import {
  TICKER_DISPLAY_NAMES,
  formatTickerChangePercent,
  formatTickerPrice,
  tickerChangeTone,
  tickerDisplayName,
} from "@/lib/stockTickers";
import { PRECONFLICT_FLASHPOINTS, preConflictAxisDef, type PreConflictRadarRow } from "@/lib/preConflictConvergence";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";
import type { OfficialRecord } from "@/lib/officialRecords";
import { changeTone, formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { closeState, daysUntil } from "@/lib/polymarket/markets";
import { MARKET_ASSET_GROUPS } from "@/lib/marketAssetBoard";
import { theaterAssetSymbols, type TheaterMarketFilter } from "@/lib/theaterAssets";
import { relatedFutures } from "@/lib/markets/futuresLink";
import { usMarketSession, usMarketSessionLabel } from "@/lib/marketVolFuturesContrast";
import { quoteAsOfLabel } from "@/lib/quoteFreshness";
import { traderWatchPinKey, type TraderPinKind, type TraderWatchPin } from "@/lib/traderWatchlist";

export type TraderWatchNews = {
  id: string;
  title: string;
  /** 제목·본문·영어 원문을 합친 매칭 글 */
  text: string;
  source: string | null;
  /** epoch ms */
  at: number | null;
  url: string | null;
};

export type TraderWatchData = {
  tickers?: readonly StockTickerItem[] | null;
  tickersLoading?: boolean;
  flashpoints?: readonly PreConflictRadarRow[] | null;
  flashpointWindowHours?: number | null;
  flashpointsLoading?: boolean;
  polymarkets?: readonly PolymarketMarket[] | null;
  kalshiMarkets?: readonly KalshiMarket[] | null;
  marketsLoading?: boolean;
  records?: readonly OfficialRecord[] | null;
  news?: readonly TraderWatchNews[] | null;
};

export type TraderWatchChipTone = "up" | "down" | "flat" | "alert" | "unknown";

export type TraderWatchChip = {
  key: string;
  kind: TraderPinKind;
  id: string;
  label: string;
  value: string;
  /** Polymarket 24시간 변동처럼 숫자 옆에 붙는 두 번째 값 */
  change?: string;
  /** 「지연」처럼 값 옆에 붙는 짧은 표시 */
  flag?: string;
  tone: TraderWatchChipTone;
  hasData: boolean;
  title: string;
};

export type TraderWatchEvidence = {
  kind: "primary" | "flash";
  title: string;
  source: string;
  /** epoch ms */
  at: number | null;
  url: string | null;
};

export type TraderWatchSymbol = {
  symbol: string;
  name: string;
  changePercent: number | null;
};

export type TraderWatchDrilldown = {
  key: string;
  kind: TraderPinKind;
  id: string;
  label: string;
  kindLabel: string;
  headline: string;
  change: string;
  tone: TraderWatchChipTone;
  status: string;
  detailLines: string[];
  evidence: TraderWatchEvidence[];
  relatedSymbols: TraderWatchSymbol[];
};

export const TRADER_WATCH_HINT = {
  ko: "관심 화약고·티커·폴리마켓을 ☆로 핀 고정해 두세요",
  en: "Pin flashpoints · tickers · prediction markets with ☆",
} as const;

export const TRADER_WATCH_EMPTY_LOADING = {
  ko: "핀 고정한 항목의 숫자를 불러오는 중…",
  en: "Loading pinned values…",
} as const;

export const TRADER_WATCH_CAVEAT = {
  ko: "연관 참고 심볼 · 투자 권유 아님",
  en: "Related reference symbols · not investment advice",
} as const;

export const TRADER_WATCH_EVIDENCE_LABEL = {
  ko: "최근 급보 · 1차 원문",
  en: "Latest flash · PRIMARY RECORD",
} as const;

export const TRADER_WATCH_EVIDENCE_EMPTY = {
  ko: "이 항목에 걸린 급보·1차 원문이 없습니다",
  en: "No linked flash or primary record for this item",
} as const;

export const TRADER_WATCH_NO_SYMBOLS = {
  ko: "연관 참고 심볼 없음",
  en: "No related reference symbol",
} as const;

export const TRADER_WATCH_NO_ADVICE = {
  ko: "투자 권유 아님 · 매매를 권하지 않습니다",
  en: "For context only · not investment advice",
} as const;

export const TRADER_WATCH_KIND_LABEL: Record<TraderPinKind, { ko: string; en: string }> = {
  flashpoint: { ko: "화약고", en: "Flashpoint" },
  ticker: { ko: "티커", en: "Ticker" },
  polymarket: { ko: "폴리마켓", en: "Polymarket" },
  kalshi: { ko: "칼시", en: "Kalshi" },
};

/** 화약고 → 전장 참고 심볼 묶음(해석용 · 투자 권유 아님) */
export const FLASHPOINT_THEATER: Record<string, TheaterMarketFilter> = {
  "fp-taiwan-strait": "china-taiwan",
  "fp-korea-nll": "korea",
  "fp-moldova": "russia-ukraine",
  "fp-balkans": "atlantic",
  "fp-lac": "south-america",
  "fp-south-china-sea": "southeast-asia",
  "fp-arctic": "arctic",
  "fp-venezuela": "south-america",
  "fp-sahel": "africa",
  "fp-baltic": "atlantic",
  "fp-cuba-caribbean": "south-america",
  "fp-red-sea-bab-el-mandeb": "middle-east",
  "fp-suwalki-kaliningrad": "atlantic",
  "fp-greenland-giuk": "arctic",
  "fp-panama-canal": "south-america",
  "fp-east-china-sea": "china-taiwan",
  "fp-kashmir-loc": "south-asia",
  "fp-south-caucasus": "middle-east",
  "fp-belarus-north": "russia-ukraine",
  "fp-drc-great-lakes": "africa",
  "fp-central-asia-caspian": "global",
};

/** 티커별 근거 매칭 낱말 — 뉴스·공식 문서 제목에서 이 낱말이 걸릴 때만 붙인다 */
const TICKER_CUES: Record<string, readonly string[]> = {
  "CL=F": ["oil", "crude", "wti", "opec", "hormuz", "refinery", "pipeline", "tanker", "energy"],
  "BZ=F": ["oil", "crude", "brent", "opec", "hormuz", "refinery", "pipeline", "tanker", "energy"],
  "NG=F": ["natural gas", "lng", "gas", "energy"],
  "GC=F": ["gold", "bullion", "safe haven"],
  "^VIX": ["volatility", "vix", "risk", "selloff", "fear"],
  TSM: ["tsmc", "taiwan semiconductor", "chip", "semiconductor", "taiwan"],
  SMH: ["semiconductor", "chip", "tsmc", "nvidia"],
  LMT: ["lockheed", "defense", "missile", "weapon", "contract"],
  RTX: ["raytheon", "defense", "missile", "weapon", "contract"],
  NOC: ["northrop", "defense", "missile", "weapon", "contract"],
  ITA: ["defense", "aerospace", "weapon"],
  "KRW=X": ["won", "korea", "krw", "exchange rate"],
  "DX-Y.NYB": ["dollar", "dxy", "currency"],
  TLT: ["treasury", "bond", "yield", "fed"],
  "BTC-USD": ["bitcoin", "crypto"],
  "ES=F": ["wall street", "stock", "s&p", "equities"],
  "NQ=F": ["nasdaq", "wall street", "stock", "equities"],
  MOS: ["fertilizer", "grain", "wheat", "food"],
  BDRY: ["shipping", "freight", "tanker", "red sea"],
};

const STOP_TOKENS = new Set([
  "will", "would", "could", "should", "before", "after", "during", "within", "between", "against",
  "without", "about", "the", "and", "for", "with", "from", "into", "that", "this", "than", "then",
  "there", "their", "they", "them", "have", "has", "had", "does", "did", "not", "yes", "no", "any",
  "all", "more", "most", "less", "least", "over", "under", "above", "below", "reach", "reaches",
  "close", "closes", "closed", "open", "opens", "end", "ends", "ending", "resolve", "resolves",
  "resolved", "resolution", "become", "becomes", "win", "wins", "won", "candidate", "nominee",
  "president", "presidential", "election", "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december", "year", "month", "week", "day",
  "market", "polymarket", "kalshi", "question", "event", "official", "officially", "announce",
  "announces", "announced", "occur", "occurs", "happen", "happens", "take", "place", "what", "when",
  "which", "who", "whom", "whose", "how", "many", "much", "number", "percentage", "chance", "odds",
  "probability", "likely", "unlikely", "possible", "zero", "again", "first", "last", "next", "since",
  "until", "new", "says", "say", "said", "report", "reports", "news",
]);

const NAME_FILLER = new Set([
  "선물", "지수", "환율", "옵션", "변동성", "etf", "futures", "index", "fear", "volatility", "crude",
  "adr", "sector", "select", "treasury", "bond", "tickers",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenizeCues(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const word of text.toLowerCase().split(/[^a-z0-9가-힣]+/)) {
    if (!word) continue;
    if (/^\d+$/.test(word)) continue;
    if (/^[a-z]+$/.test(word)) {
      if (word.length < 4 || STOP_TOKENS.has(word)) continue;
    } else if (word.length < 2) {
      continue;
    }
    if (NAME_FILLER.has(word) || seen.has(word)) continue;
    seen.add(word);
    out.push(word);
  }
  return out;
}

function cueHit(textLower: string, cue: string): boolean {
  if (!cue) return false;
  if (/[가-힣]/.test(cue)) return textLower.includes(cue);
  return new RegExp(`(^|[^a-z0-9])${escapeRegex(cue)}([^a-z0-9]|$)`).test(textLower);
}

function scoreText(text: string, cues: readonly string[]): number {
  if (!text || cues.length === 0) return 0;
  const lower = text.toLowerCase();
  let hits = 0;
  for (const cue of cues) {
    if (cueHit(lower, cue)) hits += 1;
  }
  return hits;
}

function httpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function shortUsd(usd: number | null | undefined): string | null {
  if (usd == null || !Number.isFinite(usd)) return null;
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (usd >= 1000) return `$${(usd / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `$${Math.round(usd)}`;
}

function flashpointName(id: string, lang: LabelLanguage, pin: TraderWatchPin, row?: PreConflictRadarRow | null): string {
  const en = lang === "en";
  if (row) return en ? row.nameEn : row.nameKo;
  const def = PRECONFLICT_FLASHPOINTS.find((fp) => fp.id === id);
  if (def) return en ? def.nameEn : def.nameKo;
  return pin.label?.trim() || id;
}

function tickerName(id: string, lang: LabelLanguage, pin: TraderWatchPin): string {
  if (TICKER_DISPLAY_NAMES[id]) return tickerDisplayName(id, lang);
  return pin.label?.trim() || tickerDisplayName(id, lang);
}

function pinCues(pin: TraderWatchPin, lang: LabelLanguage, data: TraderWatchData): string[] {
  const en = lang === "en";
  const out = new Set<string>();
  if (pin.kind === "flashpoint") {
    const row = (data.flashpoints ?? []).find((r) => r.id === pin.id) ?? null;
    out.add(flashpointName(pin.id, lang, pin, row).toLowerCase());
    const def = PRECONFLICT_FLASHPOINTS.find((fp) => fp.id === pin.id);
    for (const kw of def?.keywords ?? []) out.add(kw.toLowerCase());
  } else if (pin.kind === "ticker") {
    out.add(pin.id.toLowerCase());
    for (const cue of TICKER_CUES[pin.id] ?? []) out.add(cue.toLowerCase());
    const names = TICKER_DISPLAY_NAMES[pin.id];
    if (names) {
      for (const token of tokenizeCues(`${names.ko} ${names.en}`)) out.add(token);
    }
    if (pin.label) {
      for (const token of tokenizeCues(pin.label)) out.add(token);
    }
  } else if (pin.kind === "polymarket") {
    const m = (data.polymarkets ?? []).find((x) => x.id === pin.id) ?? null;
    if (m) {
      for (const token of tokenizeCues(`${m.question} ${m.eventTitle} ${m.tags} ${m.subjects.ko.join(" ")} ${m.subjects.en.join(" ")}`)) {
        out.add(token);
      }
    } else if (pin.label) {
      for (const token of tokenizeCues(pin.label)) out.add(token);
    }
  } else {
    const m = (data.kalshiMarkets ?? []).find((x) => x.ticker === pin.id) ?? null;
    if (m) {
      for (const token of tokenizeCues(`${m.question} ${m.eventTitle} ${m.subtitle ?? ""} ${m.category ?? ""}`)) {
        out.add(token);
      }
    } else if (pin.label) {
      for (const token of tokenizeCues(pin.label)) out.add(token);
    }
  }
  // 한 글자짜리 한글 낱말은 너무 넓게 걸려서 뺀다
  return [...out].filter((cue) => (en ? cue.length >= 2 : cue.length >= 1));
}

export function buildTraderWatchChips(
  pins: readonly TraderWatchPin[],
  lang: LabelLanguage,
  data: TraderWatchData,
): TraderWatchChip[] {
  const en = lang === "en";
  const tickerBySymbol = new Map((data.tickers ?? []).map((item) => [item.symbol, item]));
  const flashpointById = new Map((data.flashpoints ?? []).map((row) => [row.id, row]));
  const polyById = new Map((data.polymarkets ?? []).map((market) => [market.id, market]));
  const kalshiById = new Map((data.kalshiMarkets ?? []).map((market) => [market.ticker, market]));

  return pins.map((pin) => {
    const key = traderWatchPinKey(pin.kind, pin.id);
    if (pin.kind === "ticker") {
      const item = tickerBySymbol.get(pin.id);
      const label = tickerName(pin.id, lang, pin);
      if (!item) {
        return {
          key,
          kind: pin.kind,
          id: pin.id,
          label,
          value: data.tickersLoading ? "…" : "—",
          tone: "unknown",
          hasData: false,
          title: en ? "No price loaded" : "가격 미확인",
        };
      }
      const hasChange = item.changePercent != null && Number.isFinite(item.changePercent);
      const value = hasChange ? formatTickerChangePercent(item.changePercent) : "—";
      return {
        key,
        kind: pin.kind,
        id: pin.id,
        label,
        value,
        ...(item.stale ? { flag: en ? "stale" : "지연" } : {}),
        tone: hasChange ? tickerChangeTone(item.changePercent) : "unknown",
        hasData: hasChange,
        title: `${formatTickerPrice(item.price)} · ${hasChange ? value : en ? "change unconfirmed" : "등락률 미확인"}`,
      };
    }
    if (pin.kind === "flashpoint") {
      const row = flashpointById.get(pin.id) ?? null;
      const label = flashpointName(pin.id, lang, pin, row);
      if (!row) {
        return {
          key,
          kind: pin.kind,
          id: pin.id,
          label,
          value: data.flashpointsLoading ? "…" : "—",
          tone: "unknown",
          hasData: false,
          title: en ? "Signal radar unavailable" : "신호 레이더 미확인",
        };
      }
      return {
        key,
        kind: pin.kind,
        id: pin.id,
        label,
        value: `${row.activeCount}/6`,
        tone: row.activeCount > 0 ? "alert" : row.unknownCount >= 6 ? "unknown" : "flat",
        hasData: true,
        title: en
          ? `${row.activeCount}/6 active · ${row.unknownCount} unavailable`
          : `${row.activeCount}/6 활성 · 확인 불가 ${row.unknownCount}`,
      };
    }
    if (pin.kind === "polymarket") {
      const market = polyById.get(pin.id) ?? null;
      const label = market?.question || pin.label?.trim() || pin.id;
      if (!market) {
        return {
          key,
          kind: pin.kind,
          id: pin.id,
          label,
          value: data.marketsLoading ? "…" : "—",
          tone: "unknown",
          hasData: false,
          title: en ? "Prediction market not loaded" : "예측시장 미확인",
        };
      }
      const value = formatProbabilityPercent(market.probability);
      const change = market.change24h != null ? formatChangePoints(market.change24h) : undefined;
      return {
        key,
        kind: pin.kind,
        id: pin.id,
        label,
        value,
        ...(change ? { change } : {}),
        tone: changeTone(market.change24h),
        hasData: market.probability != null && Number.isFinite(market.probability),
        title: `${market.question}${change ? ` · ${en ? "24h" : "24시간"} ${change}` : ""}`,
      };
    }
    const market = kalshiById.get(pin.id) ?? null;
    const label = market?.question || pin.label?.trim() || pin.id;
    if (!market) {
      return {
        key,
        kind: pin.kind,
        id: pin.id,
        label,
        value: data.marketsLoading ? "…" : "—",
        tone: "unknown",
        hasData: false,
        title: en ? "Kalshi market not loaded" : "칼시 마켓 미확인",
      };
    }
    const hasProbability = market.probability != null && Number.isFinite(market.probability);
    return {
      key,
      kind: pin.kind,
      id: pin.id,
      label,
      value: formatProbabilityPercent(market.probability),
      tone: "flat",
      hasData: hasProbability,
      title: market.question,
    };
  });
}

export function pickTraderWatchEvidence(
  pin: TraderWatchPin,
  lang: LabelLanguage,
  data: TraderWatchData,
  limit = 2,
): TraderWatchEvidence[] {
  const cues = pinCues(pin, lang, data);
  if (cues.length === 0 || limit <= 0) return [];
  const candidates: Array<{ score: number; ev: TraderWatchEvidence }> = [];
  for (const record of data.records ?? []) {
    const score = scoreText(`${record.title} ${record.summary ?? ""}`, cues);
    if (score <= 0) continue;
    const at = Date.parse(record.publishedAt);
    candidates.push({
      score,
      ev: {
        kind: "primary",
        title: record.title,
        source: record.agency || record.source || "",
        at: Number.isFinite(at) ? at : null,
        url: httpUrl(record.sourceUrl),
      },
    });
  }
  for (const item of data.news ?? []) {
    const score = scoreText(item.text || item.title, cues);
    if (score <= 0) continue;
    candidates.push({
      score,
      ev: {
        kind: "flash",
        title: item.title,
        source: item.source ?? "",
        at: item.at,
        url: httpUrl(item.url),
      },
    });
  }
  candidates.sort((a, b) => b.score - a.score || (b.ev.at ?? 0) - (a.ev.at ?? 0));
  const seen = new Set<string>();
  const picked: TraderWatchEvidence[] = [];
  for (const { ev } of candidates) {
    const dedupeKey = `${ev.kind}:${ev.url ?? ev.title}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    picked.push(ev);
    if (picked.length >= limit) break;
  }
  return picked;
}

export function relatedSymbolsForPin(
  pin: TraderWatchPin,
  lang: LabelLanguage,
  data: TraderWatchData,
  max = 4,
): TraderWatchSymbol[] {
  if (max <= 0) return [];
  const tickers = new Map((data.tickers ?? []).map((item) => [item.symbol, item]));
  const symbols: string[] = [];
  const push = (symbol: string) => {
    if (!symbol || symbol === pin.id || symbols.includes(symbol) || symbols.length >= max) return;
    symbols.push(symbol);
  };
  if (pin.kind === "ticker") {
    const group = MARKET_ASSET_GROUPS.find((g) => g.symbols.includes(pin.id));
    if (group) {
      for (const symbol of group.symbols) push(symbol);
    }
    if (symbols.length === 0) {
      for (const symbol of theaterAssetSymbols("global", "economy")) push(symbol);
    }
  } else if (pin.kind === "flashpoint") {
    const theater = FLASHPOINT_THEATER[pin.id] ?? "global";
    const conflict = theaterAssetSymbols(theater, "conflict");
    const economy = theaterAssetSymbols(theater, "economy");
    const conflictCount = Math.ceil(max / 2);
    for (const symbol of conflict) {
      if (symbols.length >= conflictCount) break;
      push(symbol);
    }
    for (const symbol of economy) {
      if (symbols.length >= max) break;
      push(symbol);
    }
    for (const symbol of conflict) {
      if (symbols.length >= max) break;
      push(symbol);
    }
  } else if (pin.kind === "polymarket") {
    const market = (data.polymarkets ?? []).find((x) => x.id === pin.id) ?? null;
    const text = market
      ? `${market.question} ${market.eventTitle} ${market.tags} ${market.subjects.en.join(" ")}`
      : pin.label ?? "";
    for (const symbol of relatedFutures(text, max)) push(symbol);
  } else {
    const market = (data.kalshiMarkets ?? []).find((x) => x.ticker === pin.id) ?? null;
    const text = market
      ? `${market.question} ${market.eventTitle} ${market.subtitle ?? ""} ${market.category ?? ""}`
      : pin.label ?? "";
    for (const symbol of relatedFutures(text, max)) push(symbol);
  }
  return symbols.map((symbol) => ({
    symbol,
    name: tickerDisplayName(symbol, lang),
    changePercent: tickers.get(symbol)?.changePercent ?? null,
  }));
}

function closeLabelForPoly(market: PolymarketMarket, en: boolean, now: number): string {
  const state = closeState(market.endDate, now);
  if (state === "passed") return en ? "past close" : "마감 지남";
  if (state === "today") return en ? "closes today" : "오늘 마감";
  if (state === "open") {
    const days = market.daysToClose ?? daysUntil(market.endDate, now);
    return days != null ? `D-${days}` : en ? "close date unset" : "마감일 미확인";
  }
  return en ? "no close date" : "마감 정보 없음";
}

function closeLabelForKalshi(market: KalshiMarket, en: boolean, now: number): string {
  if (!market.closeTime) return en ? "no close date" : "마감 정보 없음";
  const ms = Date.parse(market.closeTime);
  if (!Number.isFinite(ms)) return en ? "close date unconfirmed" : "마감일 미확인";
  if (ms < now) return en ? "past close" : "마감 지남";
  const days = market.daysToClose ?? Math.max(0, Math.ceil((ms - now) / 86_400_000));
  return `D-${days}`;
}

export function buildTraderWatchDrilldown(
  pin: TraderWatchPin,
  lang: LabelLanguage,
  data: TraderWatchData,
  now: number = Date.now(),
): TraderWatchDrilldown {
  const en = lang === "en";
  const key = traderWatchPinKey(pin.kind, pin.id);
  const kindLabel = TRADER_WATCH_KIND_LABEL[pin.kind][en ? "en" : "ko"];
  const evidence = pickTraderWatchEvidence(pin, lang, data);
  const relatedSymbols = relatedSymbolsForPin(pin, lang, data);

  if (pin.kind === "ticker") {
    const label = tickerName(pin.id, lang, pin);
    const item = (data.tickers ?? []).find((x) => x.symbol === pin.id) ?? null;
    if (!item) {
      return {
        key,
        kind: pin.kind,
        id: pin.id,
        label,
        kindLabel,
        headline: "—",
        change: "—",
        tone: "unknown",
        status: data.tickersLoading
          ? en
            ? "Checking price… unconfirmed"
            : "가격을 확인하는 중… 미확인"
          : en
            ? "Price unavailable · unconfirmed"
            : "가격 자료 없음 · 미확인",
        detailLines: [],
        evidence,
        relatedSymbols,
      };
    }
    const hasChange = item.changePercent != null && Number.isFinite(item.changePercent);
    const asOf = quoteAsOfLabel(item.asOf, en);
    const source =
      item.quoteSource === "databento"
        ? "Databento"
        : item.quoteSource === "fred"
          ? en
            ? "US Federal Reserve"
            : "미 연준"
          : item.quoteSource === "yahoo"
            ? "Yahoo Finance"
            : null;
    const detailLines: string[] = [];
    detailLines.push(
      asOf
        ? en
          ? `${asOf} · vs prior close`
          : `${asOf} · 전일 대비`
        : en
          ? "Basis date unknown"
          : "기준일 미확인",
    );
    if (source) detailLines.push(en ? `Source: ${source}` : `출처: ${source}`);
    if (item.stale) {
      detailLines.push(
        en ? "Quote is stale, so the change is left empty · unconfirmed" : "값이 묵어 등락률을 비웠습니다 · 미확인",
      );
    }
    const sessionLabel = usMarketSessionLabel(usMarketSession(now), lang);
    return {
      key,
      kind: pin.kind,
      id: pin.id,
      label,
      kindLabel,
      headline: formatTickerPrice(item.price),
      change: hasChange ? formatTickerChangePercent(item.changePercent) : "—",
      tone: hasChange ? tickerChangeTone(item.changePercent) : "unknown",
      status: item.stale ? `${sessionLabel} · ${en ? "delayed" : "지연"}` : sessionLabel,
      detailLines,
      evidence,
      relatedSymbols,
    };
  }

  if (pin.kind === "flashpoint") {
    const row = (data.flashpoints ?? []).find((x) => x.id === pin.id) ?? null;
    const label = flashpointName(pin.id, lang, pin, row);
    if (!row) {
      return {
        key,
        kind: pin.kind,
        id: pin.id,
        label,
        kindLabel,
        headline: "—",
        change: "—",
        tone: "unknown",
        status: data.flashpointsLoading
          ? en
            ? "Loading signal radar… unconfirmed"
            : "신호 레이더를 불러오는 중… 미확인"
          : en
            ? "Signal radar unavailable · unconfirmed"
            : "신호 레이더 미확인",
        detailLines: [],
        evidence,
        relatedSymbols,
      };
    }
    const hours = data.flashpointWindowHours;
    const activeAxes = row.axes
      .filter((axis) => axis.state === "active")
      .map((axis) => {
        const def = preConflictAxisDef(axis.id);
        return en ? def.labelEn : def.labelKo;
      });
    const detailLines = [
      activeAxes.length > 0
        ? en
          ? `Active axes: ${activeAxes.join(" · ")}`
          : `활성 축: ${activeAxes.join(" · ")}`
        : en
          ? "No axis observed active"
          : "활성으로 관측된 축이 없습니다",
      en ? `Unavailable axes: ${row.unknownCount}` : `확인 불가 축: ${row.unknownCount}`,
    ];
    return {
      key,
      kind: pin.kind,
      id: pin.id,
      label,
      kindLabel,
      headline: `${row.activeCount}/6`,
      change: en ? "axes observed active" : "축 관측 활성",
      tone: row.activeCount > 0 ? "alert" : row.unknownCount >= 6 ? "unknown" : "flat",
      status:
        hours != null
          ? en
            ? `Observed over the last ${hours} hours · not a probability`
            : `최근 ${hours}시간 관측 · 예측 점수 아님`
          : en
            ? "Observed signals · not a probability"
            : "관측 신호 · 예측 점수 아님",
      detailLines,
      evidence,
      relatedSymbols,
    };
  }

  if (pin.kind === "polymarket") {
    const market = (data.polymarkets ?? []).find((x) => x.id === pin.id) ?? null;
    const label = market?.question || pin.label?.trim() || pin.id;
    if (!market) {
      return {
        key,
        kind: pin.kind,
        id: pin.id,
        label,
        kindLabel,
        headline: "—",
        change: "—",
        tone: "unknown",
        status: data.marketsLoading
          ? en
            ? "Loading prediction market… unconfirmed"
            : "예측시장을 불러오는 중… 미확인"
          : en
            ? "Prediction market unavailable · unconfirmed"
            : "예측시장 미확인",
        detailLines: [],
        evidence,
        relatedSymbols,
      };
    }
    const volume = shortUsd(market.volume24h);
    const detailLines: string[] = [
      volume
        ? `${en ? "24h volume" : "24시간 거래대금"} ${volume}`
        : en
          ? "24h volume not loaded"
          : "거래대금 미확인",
    ];
    if (market.resolution) {
      detailLines.push(`${en ? "Resolution rule" : "판정 조건"}: ${market.resolution.slice(0, 140)}`);
    }
    return {
      key,
      kind: pin.kind,
      id: pin.id,
      label,
      kindLabel,
      headline: formatProbabilityPercent(market.probability),
      change: formatChangePoints(market.change24h),
      tone: changeTone(market.change24h),
      status: `${closeLabelForPoly(market, en, now)} · ${en ? "from latest list · may be delayed" : "최근 목록 기준 · 지연 가능"}`,
      detailLines,
      evidence,
      relatedSymbols,
    };
  }

  const market = (data.kalshiMarkets ?? []).find((x) => x.ticker === pin.id) ?? null;
  const label = market?.question || pin.label?.trim() || pin.id;
  if (!market) {
    return {
      key,
      kind: pin.kind,
      id: pin.id,
      label,
      kindLabel,
      headline: "—",
      change: "—",
      tone: "unknown",
      status: data.marketsLoading
        ? en
          ? "Loading Kalshi market… unconfirmed"
          : "칼시 마켓을 불러오는 중… 미확인"
        : en
          ? "Kalshi market unavailable · unconfirmed"
          : "칼시 마켓 미확인",
      detailLines: [],
      evidence,
      relatedSymbols,
    };
  }
  const volume = shortUsd(market.volume24h);
  const hasProbability = market.probability != null && Number.isFinite(market.probability);
  const detailLines: string[] = [];
  if (market.subtitle) detailLines.push(market.subtitle);
  detailLines.push(
    volume
      ? `${en ? "24h volume" : "24시간 거래대금"} ${volume}`
      : en
        ? "24h volume not loaded"
        : "거래대금 미확인",
  );
  return {
    key,
    kind: pin.kind,
    id: pin.id,
    label,
    kindLabel,
    headline: formatProbabilityPercent(market.probability),
    change: "—",
    tone: hasProbability ? "flat" : "unknown",
    status: `${closeLabelForKalshi(market, en, now)} · ${en ? "from latest list · may be delayed" : "최근 목록 기준 · 지연 가능"}`,
    detailLines,
    evidence,
    relatedSymbols,
  };
}
