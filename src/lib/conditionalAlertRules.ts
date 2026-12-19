/**
 * 교차 조건 경보(If-This-Then-Ping) — 조건 규칙의 모양·판정·저장.
 *
 * 트레이더가 «호르무즈 통항 −20% 이하 그리고 이란·호르무즈 마켓 55% 이상»처럼
 * 실물·거시 신호와 예측시장 확률을 한 줄로 묶어 두면, 그 조합이 실제로 맞선 순간
 * Flash 배너와 소리로 한 번 알린다. 지도는 하루에 몇 번 보지만, 조건은 매 폴링마다 본다.
 *
 * 이 파일은 순수 함수와 타입만 둔다(React·네트워크 없음). 화면은
 * `components/globe/ConditionalAlertsPanel`, 감시와 수집은
 * `components/globe/ConditionalAlertsWatcher`, 저장소는 `lib/conditionalRulesStore`가 맡는다.
 *
 * 숫자 규칙
 *  - 확률은 피드에서 0~1로 오고, 조건 임계값은 사람이 읽는 %(0~100)로 적는다.
 *    비교는 피드의 원값(0.58 → 58%)으로 하고, 화면 표기는 소수 첫째 자리까지다.
 *  - 자료가 없는 조건은 «아직 안 맞았다»가 아니라 «판단할 수 없다»다. 한 조건이라도
 *    자료가 없으면 규칙은 발동하지 않는다(met === null).
 *  - 임계값·라벨은 사용자가 정한 것이고, 화면에 보이는 값은 받은 값 그대로다.
 */

export const CONDITIONAL_RULES_STORAGE_KEY = "vg_conditional_rules_v1";
export const CONDITIONAL_RULES_VERSION = 1;

/** 발동 뒤 기본으로 쉬는 시간 — 4시간. 같은 조건이 폴링마다 다시 울리지 않게 */
export const DEFAULT_RULE_COOLDOWN_MS = 4 * 60 * 60 * 1000;

/** 무료 사용자가 만들 수 있는 규칙 수 — 이 위는 프로 안내를 붙이고 만들지 못한다 */
export const FREE_RULE_LIMIT = 2;

export type RuleOperator = ">=" | "<=";

/* ── 조건 한 갈래 ─────────────────────────────────────────────── */

export type MarketRuleLeg = {
  kind: "market";
  /** 목록에서 고른 마켓. 키워드로 고를 때는 null */
  marketId: string | null;
  /** 고른 마켓의 질문 — 목록에서 빠져도 조건 줄에 무엇을 보는지 남긴다 */
  marketQuestion?: string | null;
  /** 질문·사건 제목·태그에 이 가운데 하나라도 든 마켓을 본다(또는 조건). 비었으면 전체 */
  keywords: readonly string[];
  op: RuleOperator;
  /** 0~100 (%) */
  thresholdPct: number;
};

export type StraitRuleLeg = {
  kind: "strait";
  /** `straitTransit.ts`의 STRAIT_TARGETS id — hormuz · bab-el-mandeb · suez · malacca */
  straitId: string;
  op: RuleOperator;
  /** 전체 통과 수 변화율 % */
  thresholdPct: number;
};

export type PowerRuleLeg = {
  kind: "power";
  market: "uk" | "de";
  /** 도매가(통화/MWh) 또는 24시간 변동률(%) */
  measure: "price" | "change24hPct";
  op: RuleOperator;
  threshold: number;
};

export type GasRuleLeg = {
  kind: "gas";
  scope: "eu" | "DE" | "IT" | "FR" | "NL";
  /** 충전율(%) 또는 전일 대비 충전율 변화(%p) */
  measure: "fillPct" | "fillChangePctPt";
  op: RuleOperator;
  threshold: number;
};

export type MacroRuleLeg = {
  kind: "macro";
  /** 채권 변동성 ^MOVE 또는 연준 순유동성($T) */
  series: "move" | "net_liquidity";
  op: RuleOperator;
  threshold: number;
};

export type AssetRuleLeg = {
  kind: "asset";
  /** Yahoo 심볼 — 받은 것 가운데 값이 있는 심볼만 본다 */
  symbols: readonly string[];
  op: RuleOperator;
  /** 전일 대비 등락률 % */
  thresholdPct: number;
};

export type DispatchRuleLeg = {
  kind: "dispatch";
  topic: "bis" | "ofac" | "arms" | "any";
  /** 이 시간 안에 게재·통보된 공고만 «지금 왔다»로 본다 */
  maxAgeHours: number;
};

export type ConditionalRuleLeg =
  | MarketRuleLeg
  | StraitRuleLeg
  | PowerRuleLeg
  | GasRuleLeg
  | MacroRuleLeg
  | AssetRuleLeg
  | DispatchRuleLeg;

export type ConditionalRule = {
  id: string;
  label: string;
  enabled: boolean;
  createdAt: number;
  /** 발동 뒤 쉬는 시간. 0이면 한 번 발동하고 스스로 멈춘다 */
  cooldownMs: number;
  lastTriggeredAt: number | null;
  triggerCount: number;
  /** 프리셋에서 만든 규칙이면 그 id */
  presetId: string | null;
  legs: [ConditionalRuleLeg, ConditionalRuleLeg?];
};

/* ── 피드 ─────────────────────────────────────────────────────── */

export type ConditionalMarketQuote = {
  id: string;
  question: string;
  /** 0~1 */
  probability: number;
  change24h: number | null;
  tags?: string | null;
  eventTitle?: string | null;
};

export type ConditionalStraitQuote = {
  id: string;
  /** 전체 통과 수 변화율 % — 자료가 없으면 null */
  changePct: number | null;
  latestDate: string | null;
  status: "normal" | "drop" | "severe_drop" | "unknown" | string;
};

export type ConditionalPowerQuote = {
  market: "uk" | "de";
  price: number | null;
  change24hPct: number | null;
  observedAt: string | null;
};

export type ConditionalGasQuote = {
  scope: "eu" | "DE" | "IT" | "FR" | "NL";
  fillPct: number | null;
  fillChangePctPt: number | null;
  gasDay: string | null;
};

export type ConditionalMacroQuote = {
  series: "move" | "net_liquidity";
  value: number | null;
  date: string | null;
};

export type ConditionalAssetQuote = {
  symbol: string;
  changePercent: number | null;
};

export type ConditionalDispatchQuote = {
  topic: "bis" | "ofac" | "arms" | "any";
  id: string;
  title: string;
  /** ISO 또는 YYYY-MM-DD. 못 읽으면 null */
  publishedAt: string | null;
  source: string;
};

export type ConditionalFeedAvailability = {
  markets: boolean;
  straits: boolean;
  power: boolean;
  gas: boolean;
  macro: boolean;
  assets: boolean;
  /** 공고 목록을 하나라도 받았는가 */
  dispatches: boolean;
  /** 1차 공식 원문(BIS·OFAC) 목록을 받았는가 — 없으면 그 갈래는 판단하지 않는다 */
  officialDispatches?: boolean;
  /** 미 무기수출 공고(DSCA) 목록을 받았는가 */
  armsDispatches?: boolean;
};

export type ConditionalAlertFeed = {
  received: ConditionalFeedAvailability;
  markets: readonly ConditionalMarketQuote[];
  straits: readonly ConditionalStraitQuote[];
  power: readonly ConditionalPowerQuote[];
  gas: readonly ConditionalGasQuote[];
  macro: readonly ConditionalMacroQuote[];
  assets: readonly ConditionalAssetQuote[];
  dispatches: readonly ConditionalDispatchQuote[];
};

const NOTHING_RECEIVED: ConditionalFeedAvailability = {
  markets: false,
  straits: false,
  power: false,
  gas: false,
  macro: false,
  assets: false,
  dispatches: false,
};

export const EMPTY_CONDITIONAL_FEED: ConditionalAlertFeed = {
  received: NOTHING_RECEIVED,
  markets: [],
  straits: [],
  power: [],
  gas: [],
  macro: [],
  assets: [],
  dispatches: [],
};

/* ── 판정 결과 ────────────────────────────────────────────────── */

export type ConditionalLegResult = {
  legIndex: 0 | 1;
  kind: ConditionalRuleLeg["kind"];
  /** 조건 한 줄 — «호르무즈 통항 변화율 ≤ −20%» */
  conditionKo: string;
  conditionEn: string;
  /** 지금 값 한 줄 — 받은 값 그대로. 자료가 없으면 null */
  currentKo: string | null;
  currentEn: string | null;
  /** 비교에 쓴 값. 판단할 수 없으면 null */
  value: number | null;
  /** true·false는 판단한 것, null은 자료가 없어 판단하지 못한 것 */
  met: boolean | null;
};

export type ConditionalRuleStatus = "off" | "fired" | "resting" | "waiting" | "met" | "unknown";

export type ConditionalRuleEvaluation = {
  ruleId: string;
  status: ConditionalRuleStatus;
  legs: ConditionalLegResult[];
  /** 모든 조건이 충족됐는가 (자료가 없으면 false) */
  met: boolean;
  /** 자료가 없어 판단하지 못한 조건이 있는가 */
  unknown: boolean;
  /** 이번 시각에 발동시켜도 되는가 — 쉬는 중·꺼짐이면 false */
  triggerReady: boolean;
};

/* ── 숫자·문구 헬퍼 ───────────────────────────────────────────── */

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function fixed(value: number, digits: number): string {
  const text = value.toFixed(digits);
  if (digits === 0) return text;
  const trimmed = text.replace(/\.?0+$/, "");
  return trimmed === "" || trimmed === "-" ? "0" : trimmed;
}

/** +41.2% · −20% · 0% — 부호는 앞에 붙이고 음수는 뺄셈 부호(−)로 쓴다 */
export function formatSignedPercent(value: number, digits = 1): string {
  const rounded = round(value, digits);
  if (rounded === 0) return "0%";
  const abs = Math.abs(rounded);
  const text = Number.isInteger(abs)
    ? String(abs)
    : abs.toFixed(digits).replace(/0+$/, "").replace(/\.$/, "");
  return `${rounded > 0 ? "+" : "−"}${text}%`;
}

/** 58.0% · 55% — 확률 표기 */
export function formatProbabilityPercent(value: number, digits = 1): string {
  const rounded = round(value, digits);
  return `${rounded.toFixed(digits)}%`;
}

export function describeOperator(op: RuleOperator): { ko: string; en: string } {
  return op === ">=" ? { ko: "이상", en: "at or above" } : { ko: "이하", en: "at or below" };
}

function operatorGlyph(op: RuleOperator): string {
  return op === ">=" ? "≥" : "≤";
}

/** 비교 한 번 — 값이 없으면 null */
export function compareToThreshold(value: number | null, op: RuleOperator, threshold: number): boolean | null {
  if (value == null || !Number.isFinite(value) || !Number.isFinite(threshold)) return null;
  return op === ">=" ? value >= threshold : value <= threshold;
}

/* ── 조건 이름표 ──────────────────────────────────────────────── */

export const STRAIT_LEG_LABELS: Record<string, { ko: string; en: string }> = {
  hormuz: { ko: "호르무즈 통항", en: "Hormuz transit" },
  "bab-el-mandeb": { ko: "바브엘만데브·홍해 통항", en: "Bab el-Mandeb · Red Sea transit" },
  suez: { ko: "수에즈 통항", en: "Suez transit" },
  malacca: { ko: "믈라카 통항", en: "Malacca transit" },
};

export const POWER_MARKET_LABELS: Record<"uk" | "de", { ko: string; en: string }> = {
  uk: { ko: "영국 전력 도매가", en: "UK power price" },
  de: { ko: "독일 전력 도매가", en: "Germany power price" },
};

export const GAS_SCOPE_LABELS: Record<ConditionalGasQuote["scope"], { ko: string; en: string }> = {
  eu: { ko: "EU 가스 충전율", en: "EU gas storage fill" },
  DE: { ko: "독일 가스 충전율", en: "Germany gas storage fill" },
  IT: { ko: "이탈리아 가스 충전율", en: "Italy gas storage fill" },
  FR: { ko: "프랑스 가스 충전율", en: "France gas storage fill" },
  NL: { ko: "네덜란드 가스 충전율", en: "Netherlands gas storage fill" },
};

export const MACRO_SERIES_LABELS: Record<ConditionalMacroQuote["series"], { ko: string; en: string }> = {
  move: { ko: "^MOVE 채권 변동성", en: "^MOVE bond volatility" },
  net_liquidity: { ko: "연준 순유동성", en: "Fed net liquidity" },
};

export const DISPATCH_TOPIC_LABELS: Record<DispatchRuleLeg["topic"], { ko: string; en: string }> = {
  bis: { ko: "BIS 수출통제", en: "BIS export controls" },
  ofac: { ko: "OFAC 제재", en: "OFAC sanctions" },
  arms: { ko: "미 무기수출 공고", en: "US arms sales notice" },
  any: { ko: "1차 공식 공고", en: "Primary official notice" },
};

/** 자산 조건에 쓰는 심볼 이름 — 받은 값만 쓴다 */
export const ASSET_LEG_LABELS: Record<string, { ko: string; en: string }> = {
  ITA: { ko: "방산 ETF", en: "Defense ETF" },
  LMT: { ko: "록히드마틴", en: "Lockheed Martin" },
  RTX: { ko: "RTX", en: "RTX" },
  NOC: { ko: "노스롭그루먼", en: "Northrop Grumman" },
  GD: { ko: "제너럴다이내믹스", en: "General Dynamics" },
  "012450.KS": { ko: "한화에어로스페이스", en: "Hanwha Aerospace" },
  "GC=F": { ko: "금 선물", en: "Gold futures" },
  "CL=F": { ko: "WTI 선물", en: "WTI futures" },
  "BZ=F": { ko: "브렌트 선물", en: "Brent futures" },
  "^VIX": { ko: "VIX", en: "VIX" },
  "DX-Y.NYB": { ko: "달러 인덱스", en: "Dollar index" },
};

export function assetLabel(symbol: string, lang: "ko" | "en"): string {
  const entry = ASSET_LEG_LABELS[symbol];
  if (!entry) return symbol;
  return lang === "en" ? entry.en : entry.ko;
}

/* ── 조건 한 줄 문구 ──────────────────────────────────────────── */

const MARKET_KEYWORD_KO: Record<string, string> = {
  iran: "이란",
  hormuz: "호르무즈",
  strait: "해협",
  israel: "이스라엘",
  russia: "러시아",
  ukraine: "우크라이나",
  china: "중국",
  taiwan: "대만",
  "taiwan strait": "대만해협",
  ceasefire: "휴전",
  nuclear: "핵",
};

function keywordLabel(keywords: readonly string[], lang: "ko" | "en"): string {
  const list = keywords.filter((k) => k.trim().length > 0);
  if (list.length === 0) return lang === "en" ? "any market" : "마켓 전체";
  if (lang === "en") return list.join(" · ");
  return list.map((k) => MARKET_KEYWORD_KO[k.trim().toLowerCase()] ?? k).join("·");
}

export function describeLeg(leg: ConditionalRuleLeg, lang: "ko" | "en"): string {
  const en = lang === "en";
  switch (leg.kind) {
    case "market": {
      const subject =
        leg.marketId != null
          ? leg.marketQuestion
            ? `«${shorten(leg.marketQuestion, 44)}»`
            : en
              ? "picked market"
              : "고른 마켓"
          : en
            ? `${keywordLabel(leg.keywords, "en")} market (any match)`
            : `${keywordLabel(leg.keywords, "ko")} 관련 마켓`;
      return en
        ? `${subject} Yes ${operatorGlyph(leg.op)} ${fixed(leg.thresholdPct, 1)}%`
        : `${subject} Yes ${operatorGlyph(leg.op)} ${fixed(leg.thresholdPct, 1)}%`;
    }
    case "strait": {
      const label = STRAIT_LEG_LABELS[leg.straitId];
      const name = label ? (en ? label.en : label.ko) : leg.straitId;
      return en
        ? `${name} change ${operatorGlyph(leg.op)} ${formatSignedPercent(leg.thresholdPct)}`
        : `${name} 변화율 ${operatorGlyph(leg.op)} ${formatSignedPercent(leg.thresholdPct)}`;
    }
    case "power": {
      const name = en ? POWER_MARKET_LABELS[leg.market].en : POWER_MARKET_LABELS[leg.market].ko;
      if (leg.measure === "price") {
        const money = leg.market === "uk" ? "£" : "€";
        return en
          ? `${name} ${operatorGlyph(leg.op)} ${money}${fixed(leg.threshold, 1)}/MWh`
          : `${name} ${operatorGlyph(leg.op)} ${money}${fixed(leg.threshold, 1)}/MWh`;
      }
      return en
        ? `${name} 24h change ${operatorGlyph(leg.op)} ${formatSignedPercent(leg.threshold)}`
        : `${name} 24시간 변동 ${operatorGlyph(leg.op)} ${formatSignedPercent(leg.threshold)}`;
    }
    case "gas": {
      const name = en ? GAS_SCOPE_LABELS[leg.scope].en : GAS_SCOPE_LABELS[leg.scope].ko;
      return leg.measure === "fillPct"
        ? `${name} ${operatorGlyph(leg.op)} ${fixed(leg.threshold, 1)}%`
        : en
          ? `${name} day change ${operatorGlyph(leg.op)} ${formatSignedPercent(leg.threshold, 2)}p`
          : `${name} 전일 대비 ${operatorGlyph(leg.op)} ${formatSignedPercent(leg.threshold, 2)}p`;
    }
    case "macro": {
      const name = en ? MACRO_SERIES_LABELS[leg.series].en : MACRO_SERIES_LABELS[leg.series].ko;
      if (leg.series === "net_liquidity") {
        return `${name} ${operatorGlyph(leg.op)} $${fixed(leg.threshold, 2)}T`;
      }
      return `${name} ${operatorGlyph(leg.op)} ${fixed(leg.threshold, 1)}`;
    }
    case "asset": {
      const names = leg.symbols.map((symbol) => assetLabel(symbol, lang));
      const subject = names.length > 0 ? names.join(" · ") : en ? "assets" : "자산";
      return en
        ? `${subject} day change ${operatorGlyph(leg.op)} ${formatSignedPercent(leg.thresholdPct)}`
        : `${subject} 전일 대비 ${operatorGlyph(leg.op)} ${formatSignedPercent(leg.thresholdPct)}`;
    }
    case "dispatch": {
      const name = en ? DISPATCH_TOPIC_LABELS[leg.topic].en : DISPATCH_TOPIC_LABELS[leg.topic].ko;
      return en
        ? `${name} in the last ${leg.maxAgeHours}h`
        : `최근 ${leg.maxAgeHours}시간 안 ${name}`;
    }
    default:
      return en ? "condition" : "조건";
  }
}

/* ── 조건 판정 ────────────────────────────────────────────────── */

function marketMatches(leg: MarketRuleLeg, market: ConditionalMarketQuote): boolean {
  if (leg.marketId != null) return market.id === leg.marketId;
  const keywords = leg.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
  if (keywords.length === 0) return true;
  const haystack = [market.question, market.eventTitle ?? "", market.tags ?? ""]
    .join(" ")
    .toLowerCase();
  return keywords.some((keyword) => haystack.includes(keyword));
}

function evaluateMarketLeg(
  leg: MarketRuleLeg,
  feed: ConditionalAlertFeed,
): Pick<ConditionalLegResult, "value" | "met" | "currentKo" | "currentEn"> {
  if (!feed.received.markets) return { value: null, met: null, currentKo: null, currentEn: null };
  const matches = feed.markets.filter((market) => marketMatches(leg, market));
  const usable = matches.filter((m) => Number.isFinite(m.probability));
  if (usable.length === 0) {
    // 받았는데 맞는 마켓이 없다 — 그 마켓이 목록에서 빠졌다는 뜻이라 판단하지 않는다
    return { value: null, met: null, currentKo: "마켓 없음", currentEn: "No matching market" };
  }
  const values = usable.map((m) => round(m.probability * 100, 1));
  const value = leg.op === ">=" ? Math.max(...values) : Math.min(...values);
  const lead = usable.reduce((best, m) =>
    leg.op === ">="
      ? m.probability > best.probability
        ? m
        : best
      : m.probability < best.probability
        ? m
        : best,
  );
  const count = usable.length;
  return {
    value,
    met: compareToThreshold(value, leg.op, leg.thresholdPct),
    currentKo: `${formatProbabilityPercent(value)}${count > 1 ? ` (${count}건 중 ${leg.op === ">=" ? "최고" : "최저"})` : ""} · ${shorten(lead.question, 40)}`,
    currentEn: `${formatProbabilityPercent(value)}${count > 1 ? ` (${leg.op === ">=" ? "highest" : "lowest"} of ${count})` : ""} · ${shorten(lead.question, 40)}`,
  };
}

function shorten(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function evaluateStraitLeg(
  leg: StraitRuleLeg,
  feed: ConditionalAlertFeed,
): Pick<ConditionalLegResult, "value" | "met" | "currentKo" | "currentEn"> {
  if (!feed.received.straits) return { value: null, met: null, currentKo: null, currentEn: null };
  const quote = feed.straits.find((s) => s.id === leg.straitId);
  if (!quote || quote.changePct == null || !Number.isFinite(quote.changePct)) {
    return { value: null, met: null, currentKo: "자료 없음", currentEn: "No data" };
  }
  const value = quote.changePct;
  return {
    value,
    met: compareToThreshold(value, leg.op, leg.thresholdPct),
    currentKo: `${formatSignedPercent(value)}${quote.latestDate ? ` · ${quote.latestDate}` : ""}`,
    currentEn: `${formatSignedPercent(value)}${quote.latestDate ? ` · ${quote.latestDate}` : ""}`,
  };
}

function evaluatePowerLeg(
  leg: PowerRuleLeg,
  feed: ConditionalAlertFeed,
): Pick<ConditionalLegResult, "value" | "met" | "currentKo" | "currentEn"> {
  if (!feed.received.power) return { value: null, met: null, currentKo: null, currentEn: null };
  const quote = feed.power.find((p) => p.market === leg.market);
  const raw = quote ? (leg.measure === "price" ? quote.price : quote.change24hPct) : null;
  if (raw == null || !Number.isFinite(raw)) {
    return { value: null, met: null, currentKo: "자료 없음", currentEn: "No data" };
  }
  const money = leg.market === "uk" ? "£" : "€";
  const current =
    leg.measure === "price" ? `${money}${round(raw, 2)}/MWh` : formatSignedPercent(raw);
  return {
    value: raw,
    met: compareToThreshold(raw, leg.op, leg.threshold),
    currentKo: current,
    currentEn: current,
  };
}

function evaluateGasLeg(
  leg: GasRuleLeg,
  feed: ConditionalAlertFeed,
): Pick<ConditionalLegResult, "value" | "met" | "currentKo" | "currentEn"> {
  if (!feed.received.gas) return { value: null, met: null, currentKo: null, currentEn: null };
  const quote = feed.gas.find((g) => g.scope === leg.scope);
  const raw = quote ? (leg.measure === "fillPct" ? quote.fillPct : quote.fillChangePctPt) : null;
  if (raw == null || !Number.isFinite(raw)) {
    return { value: null, met: null, currentKo: "자료 없음", currentEn: "No data" };
  }
  const current =
    leg.measure === "fillPct"
      ? `${round(raw, 1).toFixed(1)}%${quote?.gasDay ? ` · ${quote.gasDay}` : ""}`
      : `${formatSignedPercent(raw, 2)}p${quote?.gasDay ? ` · ${quote.gasDay}` : ""}`;
  return {
    value: raw,
    met: compareToThreshold(raw, leg.op, leg.threshold),
    currentKo: current,
    currentEn: current,
  };
}

function evaluateMacroLeg(
  leg: MacroRuleLeg,
  feed: ConditionalAlertFeed,
): Pick<ConditionalLegResult, "value" | "met" | "currentKo" | "currentEn"> {
  if (!feed.received.macro) return { value: null, met: null, currentKo: null, currentEn: null };
  const quote = feed.macro.find((m) => m.series === leg.series);
  if (!quote || quote.value == null || !Number.isFinite(quote.value)) {
    return { value: null, met: null, currentKo: "자료 없음", currentEn: "No data" };
  }
  const value = quote.value;
  const current =
    leg.series === "net_liquidity"
      ? `$${round(value, 2).toFixed(2)}T${quote.date ? ` · ${quote.date}` : ""}`
      : `${round(value, 1)}${quote.date ? ` · ${quote.date}` : ""}`;
  return {
    value,
    met: compareToThreshold(value, leg.op, leg.threshold),
    currentKo: current,
    currentEn: current,
  };
}

function evaluateAssetLeg(
  leg: AssetRuleLeg,
  feed: ConditionalAlertFeed,
): Pick<ConditionalLegResult, "value" | "met" | "currentKo" | "currentEn"> {
  if (!feed.received.assets) return { value: null, met: null, currentKo: null, currentEn: null };
  const rows = feed.assets.filter(
    (asset) => leg.symbols.includes(asset.symbol) && asset.changePercent != null && Number.isFinite(asset.changePercent),
  );
  if (rows.length === 0) {
    return { value: null, met: null, currentKo: "자료 없음", currentEn: "No data" };
  }
  const lead = rows.reduce((best, asset) =>
    leg.op === ">="
      ? (asset.changePercent as number) > (best.changePercent as number)
        ? asset
        : best
      : (asset.changePercent as number) < (best.changePercent as number)
        ? asset
        : best,
  );
  const value = lead.changePercent as number;
  const current = `${lead.symbol} ${formatSignedPercent(value, 2)}${rows.length > 1 ? ` (${rows.length}개 중 ${leg.op === ">=" ? "최고" : "최저"})` : ""}`;
  return {
    value,
    met: compareToThreshold(value, leg.op, leg.thresholdPct),
    currentKo: current,
    currentEn: current,
  };
}

function dispatchMatches(leg: DispatchRuleLeg, quote: ConditionalDispatchQuote, now: number): boolean {
  if (leg.topic !== "any" && quote.topic !== leg.topic && quote.topic !== "any") return false;
  if (!quote.publishedAt) return false;
  const at = Date.parse(quote.publishedAt);
  if (!Number.isFinite(at)) return false;
  const age = now - at;
  // 시계가 뒤로 간 자료(미래 시각)는 이 창으로 보지 않는다
  return age >= -5 * 60_000 && age <= leg.maxAgeHours * 3_600_000;
}

function evaluateDispatchLeg(
  leg: DispatchRuleLeg,
  feed: ConditionalAlertFeed,
  now: number,
): Pick<ConditionalLegResult, "value" | "met" | "currentKo" | "currentEn"> {
  // 두 수집 갈래(공식 원문·DSCA)는 서로 다른 라우트다. 한쪽만 받았으면 다른 쪽 조건은 판단하지 않는다
  const officialReady = feed.received.officialDispatches ?? feed.received.dispatches;
  const armsReady = feed.received.armsDispatches ?? feed.received.dispatches;
  const ready =
    leg.topic === "arms"
      ? armsReady
      : leg.topic === "bis" || leg.topic === "ofac"
        ? officialReady
        : officialReady || armsReady;
  if (!feed.received.dispatches && !ready) {
    return { value: null, met: null, currentKo: null, currentEn: null };
  }
  if (!ready) {
    return { value: null, met: null, currentKo: "자료 없음", currentEn: "No data" };
  }
  const hits = feed.dispatches.filter((quote) => dispatchMatches(leg, quote, now));
  if (hits.length === 0) {
    return { value: 0, met: false, currentKo: "창 안 공고 없음", currentEn: "None in window" };
  }
  const latest = hits.reduce((best, quote) =>
    (Date.parse(quote.publishedAt ?? "") || 0) > (Date.parse(best.publishedAt ?? "") || 0) ? quote : best,
  );
  const day = (latest.publishedAt ?? "").slice(0, 10);
  return {
    value: hits.length,
    met: true,
    currentKo: `${hits.length}건 · ${shorten(latest.title, 44)}${day ? ` · ${day}` : ""}`,
    currentEn: `${hits.length} · ${shorten(latest.title, 44)}${day ? ` · ${day}` : ""}`,
  };
}

function evaluateLeg(
  leg: ConditionalRuleLeg,
  index: 0 | 1,
  feed: ConditionalAlertFeed,
  now: number,
): ConditionalLegResult {
  const detail =
    leg.kind === "market"
      ? evaluateMarketLeg(leg, feed)
      : leg.kind === "strait"
        ? evaluateStraitLeg(leg, feed)
        : leg.kind === "power"
          ? evaluatePowerLeg(leg, feed)
          : leg.kind === "gas"
            ? evaluateGasLeg(leg, feed)
            : leg.kind === "macro"
              ? evaluateMacroLeg(leg, feed)
              : leg.kind === "asset"
                ? evaluateAssetLeg(leg, feed)
                : evaluateDispatchLeg(leg, feed, now);
  return {
    legIndex: index,
    kind: leg.kind,
    conditionKo: describeLeg(leg, "ko"),
    conditionEn: describeLeg(leg, "en"),
    ...detail,
  };
}

/**
 * 규칙 하나를 지금 피드로 판정한다.
 *
 * - 꺼 둔 규칙은 `off`, 한 번 발동하고 멈춘 규칙은 `fired`다.
 * - 쉬는 시간 안이면 `resting`이고, 그때도 조건 값은 그대로 보여 준다.
 * - 모든 조건이 맞으면 `met`, 하나라도 자료가 없으면 `unknown`이다.
 */
export function evaluateConditionalRule(
  rule: ConditionalRule,
  feed: ConditionalAlertFeed,
  now: number = Date.now(),
): ConditionalRuleEvaluation {
  const legs = rule.legs
    .filter((leg): leg is ConditionalRuleLeg => leg != null)
    .map((leg, index) => evaluateLeg(leg, index === 0 ? 0 : 1, feed, now));
  const unknown = legs.some((leg) => leg.met == null);
  const met = legs.length > 0 && !unknown && legs.every((leg) => leg.met === true);

  if (!rule.enabled) {
    return {
      ruleId: rule.id,
      status: rule.lastTriggeredAt != null ? "fired" : "off",
      legs,
      met: false,
      unknown,
      triggerReady: false,
    };
  }

  const resting =
    rule.cooldownMs > 0 &&
    rule.lastTriggeredAt != null &&
    now - rule.lastTriggeredAt < rule.cooldownMs;

  let status: ConditionalRuleStatus;
  if (resting) status = "resting";
  else if (unknown) status = "unknown";
  else if (met) status = "met";
  else status = "waiting";

  return {
    ruleId: rule.id,
    status,
    legs,
    met,
    unknown,
    triggerReady: met && !resting,
  };
}

/** 지금 발동시켜도 되는가 — 판정만 본다(저장은 `applyConditionalTrigger`) */
export function shouldTriggerConditionalRule(
  rule: ConditionalRule,
  evaluation: ConditionalRuleEvaluation,
): boolean {
  return rule.enabled && evaluation.triggerReady && evaluation.met && !evaluation.unknown;
}

/**
 * 발동을 기록한 새 규칙 — 저장소가 이 값을 쓴다.
 * 쉬는 시간이 0이면 한 번 발동하고 스스로 멈춘다(one-shot).
 */
export function applyConditionalTrigger(rule: ConditionalRule, now: number = Date.now()): ConditionalRule {
  return {
    ...rule,
    lastTriggeredAt: now,
    triggerCount: rule.triggerCount + 1,
    enabled: rule.cooldownMs > 0,
  };
}

/** 발동 뒤 쉬는 시간이 끝날 시각 — 화면의 «쉬는 중» 줄에 쓴다 */
export function cooldownEndsAt(rule: ConditionalRule): number | null {
  if (rule.cooldownMs <= 0 || rule.lastTriggeredAt == null) return null;
  return rule.lastTriggeredAt + rule.cooldownMs;
}

/* ── 만들기 ───────────────────────────────────────────────────── */

let idCounter = 0;

function makeRuleId(now: number): string {
  idCounter += 1;
  return `rule-${now.toString(36)}-${idCounter.toString(36)}`;
}

export function createConditionalRule(input: {
  label: string;
  legs: [ConditionalRuleLeg, ConditionalRuleLeg?];
  now?: number;
  cooldownMs?: number;
  presetId?: string | null;
  enabled?: boolean;
}): ConditionalRule {
  const now = input.now ?? Date.now();
  const legs: [ConditionalRuleLeg, ConditionalRuleLeg?] = input.legs[1]
    ? [input.legs[0], input.legs[1]]
    : [input.legs[0]];
  return {
    id: makeRuleId(now),
    label: input.label.trim().slice(0, 80) || "조건 경보",
    enabled: input.enabled ?? true,
    createdAt: now,
    cooldownMs: input.cooldownMs ?? DEFAULT_RULE_COOLDOWN_MS,
    lastTriggeredAt: null,
    triggerCount: 0,
    presetId: input.presetId ?? null,
    legs,
  };
}

/** 테스트 전용 — id 연번을 처음으로 */
export function resetConditionalRuleIdCounter(): void {
  idCounter = 0;
}

/* ── 저장 ─────────────────────────────────────────────────────── */

export type ConditionalRulesStorage = Pick<Storage, "getItem" | "setItem">;

function safeStorage(storage?: ConditionalRulesStorage | null): ConditionalRulesStorage | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function isOperator(value: unknown): value is RuleOperator {
  return value === ">=" || value === "<=";
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseLeg(raw: unknown): ConditionalRuleLeg | null {
  if (!raw || typeof raw !== "object") return null;
  const leg = raw as Record<string, unknown>;
  switch (leg.kind) {
    case "market": {
      const op = leg.op;
      const thresholdPct = finiteNumber(leg.thresholdPct);
      if (!isOperator(op) || thresholdPct == null) return null;
      const marketId = typeof leg.marketId === "string" && leg.marketId.trim() ? leg.marketId : null;
      const marketQuestion =
        typeof leg.marketQuestion === "string" && leg.marketQuestion.trim()
          ? leg.marketQuestion.trim().slice(0, 160)
          : null;
      const keywords = Array.isArray(leg.keywords)
        ? leg.keywords.filter((k): k is string => typeof k === "string" && k.trim().length > 0).slice(0, 6)
        : [];
      if (marketId == null && keywords.length === 0) return null;
      return marketQuestion
        ? { kind: "market", marketId, marketQuestion, keywords, op, thresholdPct }
        : { kind: "market", marketId, keywords, op, thresholdPct };
    }
    case "strait": {
      const op = leg.op;
      const thresholdPct = finiteNumber(leg.thresholdPct);
      const straitId = typeof leg.straitId === "string" ? leg.straitId : "";
      if (!isOperator(op) || thresholdPct == null || !straitId) return null;
      return { kind: "strait", straitId, op, thresholdPct };
    }
    case "power": {
      const op = leg.op;
      const threshold = finiteNumber(leg.threshold);
      const market = leg.market === "uk" || leg.market === "de" ? leg.market : null;
      const measure = leg.measure === "price" || leg.measure === "change24hPct" ? leg.measure : null;
      if (!isOperator(op) || threshold == null || !market || !measure) return null;
      return { kind: "power", market, measure, op, threshold };
    }
    case "gas": {
      const op = leg.op;
      const threshold = finiteNumber(leg.threshold);
      const scope =
        leg.scope === "eu" || leg.scope === "DE" || leg.scope === "IT" || leg.scope === "FR" || leg.scope === "NL"
          ? leg.scope
          : null;
      const measure =
        leg.measure === "fillPct" || leg.measure === "fillChangePctPt" ? leg.measure : null;
      if (!isOperator(op) || threshold == null || !scope || !measure) return null;
      return { kind: "gas", scope, measure, op, threshold };
    }
    case "macro": {
      const op = leg.op;
      const threshold = finiteNumber(leg.threshold);
      const series = leg.series === "move" || leg.series === "net_liquidity" ? leg.series : null;
      if (!isOperator(op) || threshold == null || !series) return null;
      return { kind: "macro", series, op, threshold };
    }
    case "asset": {
      const op = leg.op;
      const thresholdPct = finiteNumber(leg.thresholdPct);
      const symbols = Array.isArray(leg.symbols)
        ? leg.symbols.filter((s): s is string => typeof s === "string" && s.trim().length > 0).slice(0, 8)
        : [];
      if (!isOperator(op) || thresholdPct == null || symbols.length === 0) return null;
      return { kind: "asset", symbols, op, thresholdPct };
    }
    case "dispatch": {
      const topic =
        leg.topic === "bis" || leg.topic === "ofac" || leg.topic === "arms" || leg.topic === "any"
          ? leg.topic
          : null;
      const maxAgeHours = finiteNumber(leg.maxAgeHours);
      if (!topic || maxAgeHours == null || maxAgeHours <= 0) return null;
      return { kind: "dispatch", topic, maxAgeHours };
    }
    default:
      return null;
  }
}

export type ParsedConditionalRules = {
  rules: ConditionalRule[];
  /** 읽지 못해 버린 규칙 수 — 화면은 이 수를 따로 적는다 */
  dropped: number;
};

/**
 * 규칙 객체 하나를 읽는다 — 저장된 JSON과 서버 구독 API가 같은 검사를 쓴다.
 * 깨진 규칙은 null이다.
 */
export function parseConditionalRuleObject(raw: unknown): ConditionalRule | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 64) : null;
  const label = typeof item.label === "string" && item.label.trim() ? item.label.trim() : null;
  const legsRaw = Array.isArray(item.legs) ? item.legs : [];
  const first = parseLeg(legsRaw[0]);
  const second = legsRaw.length > 1 ? parseLeg(legsRaw[1]) : undefined;
  if (!id || !label || !first || (legsRaw.length > 1 && !second)) return null;
  const cooldownMs = finiteNumber(item.cooldownMs);
  return {
    id,
    label: label.slice(0, 80),
    enabled: item.enabled !== false,
    createdAt: finiteNumber(item.createdAt) ?? 0,
    cooldownMs: cooldownMs != null && cooldownMs >= 0 ? cooldownMs : DEFAULT_RULE_COOLDOWN_MS,
    lastTriggeredAt: finiteNumber(item.lastTriggeredAt),
    triggerCount: Math.max(0, Math.trunc(finiteNumber(item.triggerCount) ?? 0)),
    presetId: typeof item.presetId === "string" && item.presetId ? item.presetId.slice(0, 64) : null,
    legs: second ? [first, second] : [first],
  };
}

/** 저장된 JSON 하나를 규칙 목록으로 읽는다. 깨진 규칙은 버리고 수를 센다 */
export function parseConditionalRules(raw: string | null | undefined): ParsedConditionalRules {
  if (!raw) return { rules: [], dropped: 0 };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { rules: [], dropped: 0 };
  }
  const box = parsed as { version?: unknown; rules?: unknown };
  if (!box || typeof box !== "object" || !Array.isArray(box.rules)) return { rules: [], dropped: 0 };
  const rules: ConditionalRule[] = [];
  let dropped = 0;
  for (const item of box.rules) {
    const rule = parseConditionalRuleObject(item);
    if (!rule) {
      dropped += 1;
      continue;
    }
    rules.push(rule);
  }
  // 같은 id가 두 번 있으면 뒤엣것을 버린다 — 목록 키가 겹치지 않게
  const seen = new Set<string>();
  const unique = rules.filter((rule) => {
    if (seen.has(rule.id)) return false;
    seen.add(rule.id);
    return true;
  });
  return { rules: unique, dropped: dropped + (rules.length - unique.length) };
}

export function serializeConditionalRules(rules: readonly ConditionalRule[]): string {
  return JSON.stringify({ version: CONDITIONAL_RULES_VERSION, rules });
}

export function loadConditionalRules(
  storage: ConditionalRulesStorage | null = safeStorage(),
): ParsedConditionalRules {
  if (!storage) return { rules: [], dropped: 0 };
  let raw: string | null = null;
  try {
    raw = storage.getItem(CONDITIONAL_RULES_STORAGE_KEY);
  } catch {
    return { rules: [], dropped: 0 };
  }
  return parseConditionalRules(raw);
}

export function saveConditionalRules(
  rules: readonly ConditionalRule[],
  storage: ConditionalRulesStorage | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(CONDITIONAL_RULES_STORAGE_KEY, serializeConditionalRules(rules));
  } catch {
    // 저장소가 막혀 있어도 화면은 그대로 돈다
  }
}

/** 무료 한도 — 베타 테스터(Pro 미리보기)는 제한 없음 */
export function conditionalRuleLimit(proPreview: boolean): number {
  return proPreview ? Number.POSITIVE_INFINITY : FREE_RULE_LIMIT;
}

export function canAddConditionalRule(count: number, proPreview: boolean): boolean {
  return count < conditionalRuleLimit(proPreview);
}

/* ── 프리셋 ───────────────────────────────────────────────────── */

export type ConditionalPreset = {
  id: string;
  labelKo: string;
  labelEn: string;
  noteKo: string;
  noteEn: string;
  legs: [ConditionalRuleLeg, ConditionalRuleLeg?];
};

/**
 * 한 번에 켜는 프리셋 셋. 임계값은 사람이 정한 출발값이고, 화면에 보이는 값은
 * 지금 받은 값 그대로다. 프리셋은 규칙을 만들 뿐 어떤 포지션도 주문하지 않는다.
 */
export const CONDITIONAL_RULE_PRESETS: readonly ConditionalPreset[] = [
  {
    id: "hormuz-close",
    labelKo: "호르무즈 봉쇄 신호",
    labelEn: "Hormuz blockade signal",
    noteKo: "통항 −20% 이하 그리고 이란·호르무즈 마켓 55% 이상",
    noteEn: "Transit at or below −20% and Iran · Hormuz market at or above 55%",
    legs: [
      { kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 },
      // 이란 또는 호르무즈가 질문·제목·태그에 든 마켓 가운데 가장 높은 확률
      { kind: "market", marketId: null, keywords: ["iran", "hormuz"], op: ">=", thresholdPct: 55 },
    ],
  },
  {
    id: "arms-defense",
    labelKo: "무기수출 공고 · 방산 급등",
    labelEn: "Arms notice · defense jump",
    noteKo: "48시간 안 무기수출 공고 그리고 방산 전일 대비 3% 이상",
    noteEn: "US arms sale notice in 48h and defense names 3% or more on the day",
    legs: [
      { kind: "dispatch", topic: "arms", maxAgeHours: 48 },
      {
        kind: "asset",
        symbols: ["ITA", "LMT", "RTX", "NOC", "GD", "012450.KS"],
        op: ">=",
        thresholdPct: 3,
      },
    ],
  },
  {
    id: "eu-gas-power",
    labelKo: "EU 가스 바닥 · 영국 전력 급등",
    labelEn: "EU gas low · UK power spike",
    noteKo: "EU 가스 충전율 50% 이하 그리고 영국 전력 £150 이상",
    noteEn: "EU gas fill at or below 50% and UK power at or above £150",
    legs: [
      { kind: "gas", scope: "eu", measure: "fillPct", op: "<=", threshold: 50 },
      { kind: "power", market: "uk", measure: "price", op: ">=", threshold: 150 },
    ],
  },
];

export function presetById(id: string): ConditionalPreset | null {
  return CONDITIONAL_RULE_PRESETS.find((preset) => preset.id === id) ?? null;
}

/** 프리셋 하나를 규칙으로 — 같은 프리셋이 이미 있으면 화면이 만들지 않는다 */
export function ruleFromPreset(preset: ConditionalPreset, now: number = Date.now()): ConditionalRule {
  return createConditionalRule({
    label: preset.labelKo,
    legs: preset.legs.map((leg) => ({ ...leg })) as [ConditionalRuleLeg, ConditionalRuleLeg?],
    now,
    presetId: preset.id,
  });
}
