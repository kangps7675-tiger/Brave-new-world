/**
 * 속보 ↔ 시세 연결 — 위쪽 속보 배너의 «영향 자산» 칩과 그래프의 «속보 발생 시점» 핀.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 *
 * 지키는 것 — 없는 시세를 지어내지 않는다.
 *  - 칩은 `/api/stock-tickers` 응답에 실제로 있는 심볼·등락률·스파크라인만 쓴다. 등락률이나
 *    스파크라인 점(2개 이상)이 없는 종목은 칩 자체를 만들지 않는다.
 *  - 핀은 그래프 시간축(`sparklineAt`)이 있을 때만, 그리고 속보 시각이 그 범위 안에 있을 때만
 *    찍는다. 시간축이 없거나 점이 하나뿐이거나 범위 밖이면 null이다(억지로 찍지 않는다).
 */

import { commodityTheme, COMMODITY_THEMES, themesInText } from "@/lib/macro/commodityReaction";
import type { CommodityThemeId } from "@/lib/macro/types";
import { hasVariant } from "@/lib/polymarket/keywords";
import { tickerChangeTone, type StockTickerItem } from "@/lib/stockTickers";

export type BreakingMarketThemeId = CommodityThemeId | "gold" | "vix" | "thematic";

type BreakingMarketTheme = {
  id: BreakingMarketThemeId;
  symbols: readonly string[];
};

/**
 * 원자재 사안(중동·호르무즈, 우크라이나·흑해, 중국·관세, 유럽·LNG)은
 * `commodityReaction.ts`의 사전을 그대로 쓴다. 여기에는 그 사전에 없는 두 가지만 더한다.
 *
 * 금은 「금리」·「금융」과 겹치므로 한 글자 「금」을 넣지 않는다.
 */
const EXTRA_THEMES: readonly (BreakingMarketTheme & { keywords: readonly string[] })[] = [
  {
    id: "gold",
    symbols: ["GC=F"],
    keywords: [
      "gold",
      "bullion",
      "safe haven",
      "safe-haven",
      "gold price",
      "안전자산",
      "금값",
      "금 가격",
      "금 선물",
      "귀금속",
    ],
  },
  {
    // 지정학·매크로 산업군 참고 티커 — 글 낱말로 사안을 고르는 용도가 아니라 칩 분류 메타데이터일 뿐이다
    id: "thematic",
    symbols: [],
    keywords: [],
  },
  {
    id: "vix",
    symbols: ["^VIX"],
    keywords: [
      "vix",
      "volatility index",
      "fear index",
      "fear gauge",
      "공포지수",
      "공포 지수",
      "변동성 지수",
    ],
  },
];

function symbolsOfTheme(id: BreakingMarketThemeId): readonly string[] {
  if (id === "gold" || id === "vix" || id === "thematic") {
    return EXTRA_THEMES.find((theme) => theme.id === id)?.symbols ?? [];
  }
  return commodityTheme(id).symbols;
}

/** 글에 걸리는 시세 사안 — 원자재 사전을 먼저, 금·VIX를 그 뒤에 둔다 */
export function breakingMarketThemesInText(text: string): BreakingMarketThemeId[] {
  if (!text.trim()) return [];
  const ids: BreakingMarketThemeId[] = [...themesInText(text)];
  const lower = text.toLowerCase();
  for (const theme of EXTRA_THEMES) {
    if (theme.keywords.some((word) => hasVariant(lower, word))) ids.push(theme.id);
  }
  return ids;
}

export type BreakingMarketChip = {
  symbol: string;
  theme: BreakingMarketThemeId;
  price: number | null;
  changePercent: number;
  tone: "up" | "down" | "flat";
  sparkline: number[];
  /** 스파크라인 점의 시각(epoch ms). 서버가 시각을 못 준 종목은 빈 배열이다 */
  sparklineAt: number[];
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** 스파크라인은 점이 2개 이상이고 전부 유한한 숫자일 때만 쓴다 */
export function validSparkline(values: readonly number[] | null | undefined): number[] | null {
  if (!Array.isArray(values) || values.length < 2) return null;
  if (!values.every(isFiniteNumber)) return null;
  return [...values];
}

/** 스파크라인과 같은 길이의 시각 배열. 길이가 어긋나면 버린다 */
export function validSparklineTimes(
  times: readonly number[] | null | undefined,
  length: number,
): number[] {
  if (!Array.isArray(times) || times.length !== length) return [];
  return times.every(isFiniteNumber) ? [...times] : [];
}

function chipOf(ticker: StockTickerItem | undefined, theme: BreakingMarketThemeId): BreakingMarketChip | null {
  if (!ticker) return null;
  const sparkline = validSparkline(ticker.sparkline);
  if (!sparkline) return null;
  const changePercent = ticker.changePercent;
  if (!isFiniteNumber(changePercent)) return null;
  const price = isFiniteNumber(ticker.price) ? ticker.price : null;
  return {
    symbol: ticker.symbol,
    theme,
    price,
    changePercent,
    tone: tickerChangeTone(changePercent),
    sparkline,
    sparklineAt: validSparklineTimes(ticker.sparklineAt, sparkline.length),
  };
}

export const BREAKING_MARKET_CHIP_MAX = 2;

/**
 * 물리 신호 Flash가 «참고 노출 자산» 심볼을 직접 지정해 칩을 만들 때 쓰는 사안 표.
 * 칩 표시는 심볼·등락률·스파크라인만 쓰므로 이 값은 분류 메타데이터일 뿐이다.
 */
const SYMBOL_CHIP_THEME: Record<string, BreakingMarketThemeId> = {
  "CL=F": "middle-east",
  "BZ=F": "middle-east",
  "HO=F": "middle-east",
  "RB=F": "middle-east",
  "^OVX": "middle-east",
  "NG=F": "europe-energy",
  "ZW=F": "russia-ukraine",
  "ZC=F": "russia-ukraine",
  "ZS=F": "russia-ukraine",
  "HG=F": "china-trade",
  "GC=F": "gold",
  "^VIX": "vix",
};

/**
 * 지정한 심볼 순서대로 칩을 만든다 — `/api/stock-tickers` 응답에 실제로 있는 심볼 가운데
 * 등락률·스파크라인(2점 이상)이 있는 것만. 없는 자산은 칩을 만들지 않는다(지어내지 않는다).
 * 물리 신호 Flash의 «참고 노출 자산 · 직접 인과 미확인» 칩이 이 함수를 쓴다.
 */
export function buildBreakingMarketChipsForSymbols(
  symbols: readonly string[],
  tickers: readonly StockTickerItem[],
  max: number = 4,
): BreakingMarketChip[] {
  if (symbols.length === 0 || tickers.length === 0 || max <= 0) return [];
  const bySymbol = new Map(tickers.map((ticker) => [ticker.symbol, ticker]));
  const out: BreakingMarketChip[] = [];
  const seen = new Set<string>();
  for (const symbol of symbols) {
    if (out.length >= max) break;
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    const theme = SYMBOL_CHIP_THEME[symbol] ?? "middle-east";
    const chip = chipOf(bySymbol.get(symbol), theme);
    if (chip) out.push(chip);
  }
  return out;
}

/**
 * 속보 글 → 배너에 세울 대표 자산 1~2개.
 *
 * 사안마다 한 종목씩 번갈아 고른다. 두 사안이 걸린 글이면 「브렌트유 + 금」처럼 서로 다른
 * 자산이 나란히 서고, 한 사안만 걸린 글이면 그 사안의 두 종목(브렌트유 + WTI)이 선다.
 * 등락률·스파크라인이 실제 응답에 없는 종목은 건너뛴다.
 */
export function pickBreakingMarketChips(
  text: string,
  tickers: readonly StockTickerItem[],
  max: number = BREAKING_MARKET_CHIP_MAX,
): BreakingMarketChip[] {
  if (max <= 0 || tickers.length === 0 || !text.trim()) return [];
  const themeIds = breakingMarketThemesInText(text);
  if (themeIds.length === 0) return [];

  const bySymbol = new Map(tickers.map((ticker) => [ticker.symbol, ticker]));
  const groups = themeIds.map((id) => ({ id, symbols: symbolsOfTheme(id) }));
  const picked: BreakingMarketChip[] = [];
  const seen = new Set<string>();
  const deepest = Math.max(...groups.map((group) => group.symbols.length), 0);

  for (let round = 0; round < deepest && picked.length < max; round += 1) {
    for (const group of groups) {
      if (picked.length >= max) break;
      const symbol = group.symbols[round];
      if (!symbol || seen.has(symbol)) continue;
      seen.add(symbol);
      const chip = chipOf(bySymbol.get(symbol), group.id);
      if (chip) picked.push(chip);
    }
  }
  return picked;
}

/**
 * 스파크라인 시간축의 끝점을 「지금 받은 최신 시세 시각」으로 맞춘다.
 *
 * 일봉 마지막 점은 오늘 아직 끝나지 않은 봉이라, 시세 응답의 약속 시각(`receivedAt`)이
 * 봉 시작 시각보다 늦다. 그 점의 값은 지금 가격이므로 시각도 지금으로 두면, 방금 들어온
 * 속보가 「차트 끝 너머」로 밀려 핀을 못 찍는 일이 없다. 응답 시각이 마지막 봉보다
 * 이르거나 없으면 시간축을 그대로 둔다.
 *
 * 주말·휴장에는 금요일 종가 봉이 마지막인데 응답 시각은 일요일이라 하루 넘게 벌어진다 —
 * 그때는 금요일 종가를 일요일 점으로 옮기지 않고 축을 그대로 둔다(24시간 넘게 벌어지면 안 옮김).
 */
export function axisTimesWithQuote(
  times: readonly number[] | null | undefined,
  quoteAtMs: number | null | undefined,
): number[] {
  if (!Array.isArray(times)) return [];
  const out = [...times];
  if (out.length < 2 || !isFiniteNumber(quoteAtMs)) return out;
  const last = out[out.length - 1];
  if (!isFiniteNumber(last) || !(quoteAtMs > last)) return out;
  // 주말·휴장: 마지막 봉은 금요일인데 응답 시각은 며칠 뒤 — 옛 종가를 지금 점으로 옮기지 않는다
  if (quoteAtMs - last > 24 * 60 * 60 * 1000) return out;
  out[out.length - 1] = quoteAtMs;
  return out;
}

export type SparklinePoint = { x: number; y: number };

/**
 * 스파크라인 꺾은선 좌표 계산. 점이 2개 미만이거나 숫자가 깨졌으면 null.
 * `pad`는 위아래 여백이라 가장 높은 점이 잘리지 않는다.
 */
export function sparklinePoints(
  values: readonly number[],
  width: number,
  height: number,
  pad = 2,
): SparklinePoint[] | null {
  if (!(width > 0) || !(height > 0) || pad < 0 || pad * 2 > height) return null;
  const data = validSparkline(values);
  if (!data) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min;
  const usable = height - pad * 2;
  return data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = range === 0 ? height / 2 : height - pad - ((value - min) / range) * usable;
    return { x, y };
  });
}

/**
 * 속보 시각이 시간축 위 어디에 앉는지 0~1 비율로 돌려준다.
 *
 *  - 시간축이 없거나 점이 2개 미만, 시각이 오름차순이 아니면 null.
 *  - 속보 시각이 첫 점보다 이르거나 마지막 점보다 늦으면 null(범위 밖에는 찍지 않는다).
 *  - 점 사이 시각은 선형 보간한다(일봉 사이에 낀 장중 속보도 위치가 치우치지 않게).
 */
export function pinFraction(
  times: readonly number[] | null | undefined,
  atMs: number,
): number | null {
  if (!Array.isArray(times) || times.length < 2 || !isFiniteNumber(atMs)) return null;
  for (let i = 0; i < times.length; i += 1) {
    if (!isFiniteNumber(times[i])) return null;
    if (i > 0 && !(times[i]! > times[i - 1]!)) return null;
  }
  const first = times[0]!;
  const last = times[times.length - 1]!;
  if (atMs < first || atMs > last) return null;
  for (let i = 1; i < times.length; i += 1) {
    const right = times[i]!;
    if (atMs <= right) {
      const left = times[i - 1]!;
      const f = (atMs - left) / (right - left);
      return (i - 1 + f) / (times.length - 1);
    }
  }
  return null;
}

export type EventPinPoint = { x: number; y: number; fraction: number };

/**
 * 그래프 위 핀 좌표 — 가로는 `pinFraction` 그대로, 세로는 그 위치의 꺾은선 위.
 * 범위 밖·시간축 없음·점 하나뿐인 경우 전부 null이다.
 */
export function eventPinPoint(
  values: readonly number[],
  times: readonly number[] | null | undefined,
  atMs: number,
  width: number,
  height: number,
  pad = 2,
): EventPinPoint | null {
  if (!times || times.length !== values.length) return null;
  const fraction = pinFraction(times, atMs);
  if (fraction == null) return null;
  const points = sparklinePoints(values, width, height, pad);
  if (!points) return null;
  const position = fraction * (values.length - 1);
  const left = Math.floor(position);
  const right = Math.min(values.length - 1, left + 1);
  const f = position - left;
  const y = points[left]!.y + (points[right]!.y - points[left]!.y) * f;
  return { x: fraction * width, y, fraction };
}

/** 속보 시각을 HH:MM(기기 시간대)으로 */
export function formatPinTime(atMs: number): string {
  const date = new Date(atMs);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** 그래프 핀 라벨 — 「속보 발생 · 18:20」 */
export function breakingPinLabel(atMs: number, lang: "ko" | "en"): string {
  const time = formatPinTime(atMs);
  return lang === "en" ? `Breaking · ${time}` : `속보 발생 · ${time}`;
}

/** 사전에 있는 원자재 사안 id 목록(테스트·문서용) */
export const BREAKING_MARKET_COMMODITY_THEMES: readonly CommodityThemeId[] = COMMODITY_THEMES.map(
  (theme) => theme.id,
);
