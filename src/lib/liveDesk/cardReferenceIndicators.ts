/**
 * 속보 카드 상단의 «연관 참고 지표» 한 줄 — 트레이더가 1초 만에 어느 시장과 연결된 급보인지 스캔한다.
 *
 *  - 트레이더 선행 트리거·회색지대/동맹 조약·국책투자 판별이 이미 가진 참고 심볼을 먼저 쓴다.
 *  - 판별이 없으면 제목의 사안 낱말(원유·가스·금·구리·반도체·해운·항공·제재·비트코인…)로
 *    구조적으로 닿는 지표만 고른다.
 *  - 매수·매도·추천·수혜주 같은 투자 자문 표현은 어디에도 쓰지 않는다.
 *  - 시세 등락률은 화면이 이미 받아 둔 `/api/stock-tickers` 응답 값만 쓴다 — 없으면 심볼만.
 *  - 추가 유료 API 0원 · 순수 함수만.
 */

import type { TraderTriggerClassification } from "@/lib/traderGeopoliticalTriggers";
import { TRADER_TRIGGER_SYMBOLS } from "@/lib/traderGeopoliticalTriggers";
import type { AllianceGreyzoneSignal } from "@/lib/allianceGreyzoneSignals";
import type { CapexContext } from "@/lib/capexContext";

export const REFERENCE_INDICATOR_CAVEAT = {
  ko: "연관 참고 지표 · 투자 권유 아님",
  en: "Related reference indicators · Not investment advice",
} as const;

/** 카드 한 건이 참고 지표로 보여 줄 수 있는 최대 심볼 수 */
export const CARD_REFERENCE_MAX = 6;

type TickerLike = { symbol: string; changePercent: number | null };

type KeywordRule = {
  re: RegExp;
  symbols: readonly string[];
  /** 에너지 사안 배지 */
  energy?: boolean;
};

const KEYWORD_RULES: readonly KeywordRule[] = [
  {
    re: /\b(?:crude|brent|wti|oil|opec\+?|barrel|petroleum|refiner(?:y|ies)|pipeline|strategic petroleum reserve|spr|hormuz|red sea|suez|tanker)\b|원유|유가|브렌트|WTI|OPEC|정유|파이프라인|비축유|호르무즈|홍해|수에즈|유조선/i,
    symbols: ["CL=F", "BZ=F"],
    energy: true,
  },
  {
    re: /\b(?:natural gas|lng|ttf|henry hub|gasfield|gas field|gas supply|gas flow)\b|천연가스|액화천연가스|LNG|가스전|가스\s?공급/i,
    symbols: ["NG=F", "TTF"],
    energy: true,
  },
  {
    re: /\b(?:gold|bullion)\b|금값|금\s?가격/i,
    symbols: ["GC=F"],
  },
  {
    re: /\b(?:copper|mine|smelter|mining)\b|구리|광산|제련/i,
    symbols: ["HG=F", "FCX"],
  },
  {
    re: /\b(?:wheat|grain|grain corridor|fertilizer)\b|밀\s?가격|곡물|비료/i,
    symbols: ["ZW=F"],
  },
  {
    re: /\b(?:semiconductors?|chips?|chipmakers?|tsmc|samsung|hynix|foundry|fabs?|wafer|lithography|euv|export controls? on chips)\b|반도체|파운드리|TSMC|삼성전자|하이닉스|노광장비/i,
    symbols: ["SMH", "TSM"],
  },
  {
    re: /\b(?:shipping|carriers?|freight|container|strait|canal|port|harbou?r|chokepoint|cape of good hope)\b|해운|선사|컨테이너|해협|운하|항만|항구|희망봉|우회/i,
    symbols: ["BDRY", "ZIM"],
  },
  {
    re: /\b(?:no[ -]fly|airspace clos\w*|flight ban|airports? clos\w*|airlines?)\b|비행금지|영공\s?폐쇄|공항\s?폐쇄|항공\s?운항\s?중단/i,
    symbols: ["^VIX", "JETS"],
  },
  {
    re: /\b(?:sanctions?|ofac|swift|asset freeze|capital controls?|currency controls?|emergency rate|central bank interven\w*)\b|제재|스위프트|SWIFT|자산\s?동결|자본\s?통제|긴급\s?금리|중앙은행\s?개입/i,
    symbols: ["DX-Y.NYB", "TLT", "^VIX"],
  },
  {
    re: /\b(?:nato|article 4|article 5|mutual defense|csto|defense contract|arms deal)\b|나토|NATO|4조|5조|상호방위|방산/i,
    symbols: ["^VIX", "LMT", "ITA"],
  },
  {
    re: /\b(?:nuclear (?:power )?plant|nuclear reactor|uranium|reactor)\b|원전|원자로|우라늄/i,
    symbols: ["URA", "CCJ"],
    energy: true,
  },
  {
    re: /\b(?:bitcoin|crypto|digital assets?)\b|비트코인|가상자산|암호화폐/i,
    symbols: ["BTC-USD"],
  },
  {
    re: /\b(?:taiwan|taiwan strait)\b|대만|대만\s?해협/i,
    symbols: ["TSM", "005930.KS"],
  },
];

export type ReferenceIndicatorInput = {
  traderTrigger?: Pick<TraderTriggerClassification, "kind"> | null;
  greyzone?: Pick<AllianceGreyzoneSignal, "relatedSymbols"> | null;
  capex?: Pick<CapexContext, "tickers"> | null;
  title?: string | null;
  detail?: string | null;
};

export type ReferenceIndicatorResult = {
  symbols: string[];
  /** 제목이 에너지 사안(원유·가스·정유·원전 등)이면 true — 카드 상단 「에너지」 배지 */
  energy: boolean;
};

/** 카드 한 건의 연관 참고 지표 심볼(중복 제거, 최대 6개) */
export function referenceIndicatorsForFlash(input: ReferenceIndicatorInput): ReferenceIndicatorResult {
  const out: string[] = [];
  const add = (symbol: string) => {
    if (!symbol || out.includes(symbol)) return;
    out.push(symbol);
  };
  if (input.traderTrigger) for (const s of TRADER_TRIGGER_SYMBOLS[input.traderTrigger.kind]) add(s);
  if (input.greyzone) for (const s of input.greyzone.relatedSymbols) add(s);
  if (input.capex) for (const s of input.capex.tickers) add(s);
  const text = `${input.title ?? ""} ${input.detail ?? ""}`.trim();
  let energy = false;
  for (const rule of KEYWORD_RULES) {
    if (!rule.re.test(text)) continue;
    if (rule.energy) energy = true;
    for (const s of rule.symbols) add(s);
  }
  return { symbols: out.slice(0, CARD_REFERENCE_MAX), energy };
}

/** 등락률 표시 — 화면이 받아 둔 시세의 전일 대비 %만. 없으면 null(심볼만 보여 준다) */
export function formatReferenceChange(changePercent: number | null | undefined): string | null {
  if (changePercent == null || !Number.isFinite(changePercent)) return null;
  const sign = changePercent > 0 ? "+" : "";
  return `${sign}${changePercent.toFixed(1)}%`;
}

export function referenceChangeTone(changePercent: number | null | undefined): "up" | "down" | "flat" {
  if (changePercent == null || !Number.isFinite(changePercent) || Math.abs(changePercent) < 0.05) return "flat";
  return changePercent > 0 ? "up" : "down";
}

/** 심볼 → 등락률 조회 맵 */
export function tickerChangeMap(
  tickers: readonly TickerLike[] | null | undefined,
): ReadonlyMap<string, number | null> {
  const map = new Map<string, number | null>();
  if (!tickers) return map;
  for (const t of tickers) map.set(t.symbol, t.changePercent);
  return map;
}
