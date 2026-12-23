import { hasVariant } from "@/lib/polymarket/keywords";

/**
 * 예측 마켓 옆에 붙일 선물 심볼.
 *
 * 이미 앱이 돌리는 `/api/stock-tickers`(Yahoo · CME)의 심볼을 그대로 쓴다. 새로 받아 오지
 * 않고, 그 목록에서 이 사안과 닿는 것만 골라 붙인다. 값이 없으면 아무것도 붙이지 않는다.
 */

export type FuturesLinkSymbol = "BZ=F" | "CL=F" | "^VIX" | "GC=F" | "DX-Y.NYB";

export type FuturesLinkDef = {
  symbol: FuturesLinkSymbol;
  /** 화면에 쓰는 짧은 이름 */
  ko: string;
  en: string;
};

export const FUTURES_LINKS: readonly FuturesLinkDef[] = [
  { symbol: "BZ=F", ko: "브렌트유", en: "Brent" },
  { symbol: "CL=F", ko: "WTI", en: "WTI" },
  { symbol: "^VIX", ko: "VIX", en: "VIX" },
  { symbol: "GC=F", ko: "금", en: "Gold" },
  { symbol: "DX-Y.NYB", ko: "달러지수", en: "DXY" },
];

const BY_SYMBOL = new Map(FUTURES_LINKS.map((def) => [def.symbol, def]));

/** 에너지 — 유가가 먼저 움직이는 사안 */
const ENERGY_CUES = [
  "oil",
  "crude",
  "wti",
  "brent",
  "opec",
  "energy",
  "tanker",
  "refinery",
  "pipeline",
  "natural gas",
  "hormuz",
  "red sea",
  "bab el",
  "suez",
  "panama canal",
  "chokepoint",
  "shipping",
  "freight",
  "iran",
  "israel",
  "saudi",
  "venezuela",
  "embargo",
];

/** 위험 회피 — 확전·군사 행동은 VIX로 먼저 드러난다 */
const RISK_CUES = [
  "war",
  "invade",
  "invasion",
  "strike",
  "airstrike",
  "air strike",
  "attack",
  "missile",
  "drone",
  "nuclear",
  "blockade",
  "military",
  "troops",
  "escalation",
  "conflict",
  "ceasefire",
  "taiwan",
  "nato",
  "sanction",
  "coup",
  "regime",
];

/** 금리·달러 — 연준과 관세, 물가 */
const MACRO_CUES = [
  "fed",
  "fomc",
  "federal reserve",
  "rate cut",
  "rate hike",
  "interest rate",
  "cpi",
  "inflation",
  "tariff",
  "trade deal",
  "trade agreement",
  "dollar",
  "treasury",
  "recession",
  "gdp",
  "unemployment",
  "payroll",
  "debt ceiling",
  "government shutdown",
];

/** 금 — 안전자산·제재 국면에서 같이 본다 */
const GOLD_CUES = ["gold", "safe haven", "sanction", "nuclear", "war"];

function hits(text: string, cues: readonly string[]): boolean {
  return cues.some((cue) => hasVariant(text, cue));
}

/**
 * 사안에 닿는 선물 심볼. 순서가 곧 화면 순서다 (유가 → 변동성 → 달러 → 금).
 * 2개까지만 돌려준다. 한 줄에 세 개가 붙으면 마켓 확률보다 선물이 먼저 읽힌다.
 */
export function relatedFutures(text: string, max = 2): FuturesLinkSymbol[] {
  const lower = text.toLowerCase();
  const out: FuturesLinkSymbol[] = [];
  const push = (symbol: FuturesLinkSymbol) => {
    if (out.length < max && !out.includes(symbol)) out.push(symbol);
  };

  if (hits(lower, ENERGY_CUES)) {
    push("BZ=F");
    push("CL=F");
  }
  if (hits(lower, RISK_CUES)) push("^VIX");
  if (hits(lower, MACRO_CUES)) push("DX-Y.NYB");
  if (hits(lower, GOLD_CUES)) push("GC=F");

  return out;
}

export type FuturesQuote = {
  symbol: string;
  price: number | null;
  changePercent: number | null;
  /** 기준일 (전일 대비 계산이면 관측일) */
  asOf?: string | null;
};

export type FuturesBadge = {
  symbol: FuturesLinkSymbol;
  label: string;
  changePercent: number;
};

/**
 * 화면에 붙일 배지. 등락을 모르는 심볼은 배지에서 뺀다.
 * 값이 하나도 없으면 빈 배열 — 화면은 아무것도 그리지 않는다.
 */
export function futuresBadges(
  text: string,
  quotes: ReadonlyMap<string, FuturesQuote>,
  lang: "ko" | "en",
  max = 2,
): FuturesBadge[] {
  const out: FuturesBadge[] = [];
  for (const symbol of relatedFutures(text, max)) {
    const quote = quotes.get(symbol);
    if (!quote || quote.changePercent == null || !Number.isFinite(quote.changePercent)) continue;
    const def = BY_SYMBOL.get(symbol);
    if (!def) continue;
    out.push({ symbol, label: lang === "en" ? def.en : def.ko, changePercent: quote.changePercent });
  }
  return out;
}

/** "+3.2%" · "-1.4%" · "0.0%" */
export function formatFuturesChange(changePercent: number): string {
  if (!Number.isFinite(changePercent)) return "—";
  const rounded = Number(changePercent.toFixed(1));
  if (rounded === 0) return "0.0%";
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}%`;
}

/** 화면 한 칸 — "브렌트유 +3.2%" */
export function formatFuturesBadge(badge: FuturesBadge): string {
  return `${badge.label} ${formatFuturesChange(badge.changePercent)}`;
}
