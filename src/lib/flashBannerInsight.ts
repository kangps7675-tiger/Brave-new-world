/**
 * 상단 Flash 배너 둘째 줄 — «왜 맨 위로 튀었나»를 두괄식 한 줄로.
 *
 * 전에는 분류 고정 문구(`타격 속보 · Reuters`)만 적었다. 그러면 「그래서 유가·예측시장에
 * 왜 중요한데?」가 읽는 사람 몫으로 남는다. 여기서는 이미 받아 둔 값에서 실제로 걸리는
 * 신호만 골라 앞에 붙인다.
 *
 *  - 해협: 좌표가 가깝거나 제목·본문에 이름이 있을 때만 (`호르무즈`, `Hormuz`)
 *  - 자산 갈래: 사안 낱말이 걸릴 때만 (`원유`, `방산`, `반도체` …)
 *  - 실물 시세: 배너에 실제로 붙은 자산 칩이 있을 때만 (`브렌트유 +3.2%`)
 *  - 예측시장: 짝을 이룬 마켓의 24시간 변동이 있을 때만 (`Polymarket 24h +4.4%p`)
 *
 * 하나도 안 걸리면 기존 문구(분류 · 발행처)로 그대로 내려간다. 없는 신호를 만들어
 * 채우지 않는다. 「연관」이라고 쓰는 것도 인과를 주장하지 않기 위해서다 — 걸린 낱말과
 * 그 낱말에 묶인 자산이 있다는 사실까지만 말한다.
 */

import { assetProfileFor } from "@/lib/assetSignalLink";
import { breakingMarketThemesInText, type BreakingMarketChip } from "@/lib/breakingMarketLink";
import {
  FLASH_NEWS_REASON,
  type FlashMarketMove,
  type FlashMarketSurge,
  type FlashNewsCategory,
} from "@/lib/flashAlert";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { nearestLogisticsChokepoint } from "@/lib/liveuamap/flashMarketContext";
import { formatChangePoints } from "@/lib/polymarket/format";
import { hasVariant } from "@/lib/polymarket/keywords";
import {
  formatTickerChangePercent,
  tickerDisplayName,
} from "@/lib/stockTickers";

/** 해협 이름은 짧게 — 배너 한 줄에 이름 하나가 반 줄을 쓰면 안 된다 */
const CHOKEPOINT_SHORT: Record<string, { ko: string; en: string; keywords: readonly string[] }> = {
  "choke-hormuz": {
    ko: "호르무즈",
    en: "Hormuz",
    keywords: ["hormuz", "호르무즈"],
  },
  "choke-suez": {
    ko: "수에즈",
    en: "Suez",
    keywords: ["suez", "수에즈"],
  },
  "choke-bab-el-mandeb": {
    ko: "바브엘만데브",
    en: "Bab-el-Mandeb",
    keywords: ["bab el-mandeb", "bab-el-mandeb", "bab el mandeb", "바브엘만데브", "바브 엘 만데브"],
  },
  "choke-malacca": {
    ko: "말라카",
    en: "Malacca",
    keywords: ["malacca", "말라카"],
  },
  "choke-taiwan": {
    ko: "대만해협",
    en: "Taiwan Strait",
    keywords: ["taiwan strait", "대만 해협", "대만해협"],
  },
  "choke-panama": {
    ko: "파나마",
    en: "Panama",
    keywords: ["panama canal", "파나마 운하", "파나마"],
  },
  "choke-bosporus": {
    ko: "보스포루스",
    en: "Bosporus",
    keywords: ["bosporus", "bosphorus", "보스포루스", "터키 해협"],
  },
  "choke-gibraltar": {
    ko: "지브롤터",
    en: "Gibraltar",
    keywords: ["gibraltar", "지브롤터"],
  },
  "choke-cape": {
    ko: "희망봉",
    en: "Cape route",
    keywords: ["cape of good hope", "희망봉"],
  },
};

type InsightThemeId = "oil" | "gas" | "grain" | "copper" | "gold" | "vix" | "semis" | "defense";

/** 배너 한 줄에 싣는 순서 — 원자재를 먼저, 방산을 뒤에 둔다 */
const THEME_ORDER: readonly InsightThemeId[] = [
  "oil",
  "gas",
  "grain",
  "copper",
  "gold",
  "vix",
  "semis",
  "defense",
];

const THEME_LABEL: Record<InsightThemeId, { ko: string; en: string }> = {
  oil: { ko: "원유", en: "Oil" },
  gas: { ko: "가스", en: "Gas" },
  grain: { ko: "곡물", en: "Grains" },
  copper: { ko: "구리", en: "Copper" },
  gold: { ko: "금", en: "Gold" },
  vix: { ko: "VIX", en: "VIX" },
  semis: { ko: "반도체", en: "Semis" },
  defense: { ko: "방산", en: "Defense" },
};

const OIL_KEYWORDS: readonly string[] = [
  "oil",
  "crude",
  "brent",
  "wti",
  "opec",
  "petroleum",
  "원유",
  "유가",
  "브렌트유",
  "국제유가",
];

const SEMIS_KEYWORDS: readonly string[] = [
  "taiwan",
  "tsmc",
  "semiconductor",
  "wafer",
  "대만",
  "반도체",
  "웨이퍼",
];

const DEFENSE_KEYWORDS: readonly string[] = [
  "defense",
  "defence",
  "military",
  "weapon",
  "missile",
  "drone",
  "airstrike",
  "air strike",
  "artillery",
  "troop",
  "warship",
  "fighter jet",
  "naval",
  "arms sale",
  "방산",
  "국방",
  "군사",
  "무기",
  "미사일",
  "드론",
  "공습",
  "포격",
  "함정",
  "전투기",
  "방공",
  "병력",
  "군용",
];

/** 군사 성격이 분명한 속보 분류 — 낱말이 없어도 방산이 걸린 것으로 본다 */
const DEFENSE_CATEGORIES: ReadonlySet<FlashNewsCategory> = new Set([
  "strike",
  "front",
  "posture",
  "exercise",
  "ballistic_icbm",
]);

function hasAnyVariant(lower: string, keywords: readonly string[]): boolean {
  return keywords.some((word) => hasVariant(lower, word));
}

function shortChokepoint(id: string, lang: "ko" | "en"): string | null {
  const entry = CHOKEPOINT_SHORT[id];
  if (!entry) return null;
  return lang === "en" ? entry.en : entry.ko;
}

/** 글에 적힌 해협 이름 — 목록에 있는 것 중 먼저 걸리는 하나 */
function chokepointFromText(lower: string, lang: "ko" | "en"): string | null {
  for (const [id, entry] of Object.entries(CHOKEPOINT_SHORT)) {
    if (hasAnyVariant(lower, entry.keywords)) return shortChokepoint(id, lang);
  }
  return null;
}

/**
 * 해협 하나 — 제목·본문에 이름이 있으면 그것을, 없으면 좌표가 가까울 때만.
 * 좌표는 250km 안으로 좁힌다 — 이스라엘 속보가 350km 밖 수에즈로 묶이는 일을 막는다.
 */
function detectChokepoint(
  lower: string,
  lat: number | null | undefined,
  lng: number | null | undefined,
  lang: "ko" | "en",
): string | null {
  const byText = chokepointFromText(lower, lang);
  if (byText) return byText;
  if (typeof lat !== "number" || !Number.isFinite(lat)) return null;
  if (typeof lng !== "number" || !Number.isFinite(lng)) return null;
  const near = nearestLogisticsChokepoint(lat, lng, 250);
  if (!near) return null;
  return shortChokepoint(near.id, lang) ?? (lang === "en" ? near.nameEn : near.nameKo);
}

const COMMODITY_THEME_TO_INSIGHT: Record<string, InsightThemeId> = {
  "middle-east": "oil",
  "russia-ukraine": "grain",
  "china-trade": "copper",
  "europe-energy": "gas",
  gold: "gold",
  vix: "vix",
};

function detectThemes(
  lower: string,
  category: FlashNewsCategory | null,
  chips: readonly BreakingMarketChip[],
): InsightThemeId[] {
  const hit = new Set<InsightThemeId>();
  for (const id of breakingMarketThemesInText(lower)) {
    const mapped = COMMODITY_THEME_TO_INSIGHT[id];
    if (mapped) hit.add(mapped);
  }
  for (const chip of chips) {
    const mapped = COMMODITY_THEME_TO_INSIGHT[chip.theme];
    if (mapped) hit.add(mapped);
  }
  if (hasAnyVariant(lower, OIL_KEYWORDS)) hit.add("oil");
  if (hasAnyVariant(lower, SEMIS_KEYWORDS)) hit.add("semis");
  if (hasAnyVariant(lower, DEFENSE_KEYWORDS) || (category != null && DEFENSE_CATEGORIES.has(category))) {
    hit.add("defense");
  }
  return THEME_ORDER.filter((id) => hit.has(id));
}

export type FlashReasonAlert = {
  title: string;
  text?: string | null;
  source?: string | null;
  category?: FlashNewsCategory | null;
  market?: Pick<FlashMarketMove, "change"> | null;
  lat?: number | null;
  lng?: number | null;
};

export type FlashReasonOptions = {
  lang?: LabelLanguage;
  /** 배너에 실제로 붙은 자산 칩 — 있으면 첫 칩의 등락을 그대로 쓴다 */
  chips?: readonly BreakingMarketChip[];
};

export type FlashReasonResult = {
  /** 배너 둘째 줄 — 만들 수 있는 문구가 없으면 null */
  line: string | null;
  /** true = 실제 신호로 만든 맥락 줄, false = 기존 분류·발행처 */
  contextual: boolean;
  signals: {
    chokepoint: string | null;
    themes: InsightThemeId[];
    asset: string | null;
    polymarketChange: number | null;
  };
};

/**
 * 배너 둘째 줄을 만든다.
 *
 * 실제 신호(해협·자산 갈래·자산 칩·예측시장 변동)가 하나라도 걸리면 그걸 앞세우고
 * 발행처를 뒤에 붙인다. 아무것도 안 걸리면 기존처럼 `분류 · 발행처`로 내려간다.
 * 공시·FMS 배너는 이미 문구가 구체적이라 손대지 않는다.
 */
export function buildFlashReasonLine(
  alert: FlashReasonAlert,
  options: FlashReasonOptions = {},
): FlashReasonResult {
  const lang: "ko" | "en" = options.lang === "en" ? "en" : "ko";
  const en = lang === "en";
  const chips = options.chips ?? [];
  const category = alert.category ?? null;
  const source = alert.source?.trim() || null;
  const fallbackLabel = category ? FLASH_NEWS_REASON[category][lang] : null;
  const fallback = [fallbackLabel, source].filter(Boolean).join(" · ") || null;

  const emptySignals: FlashReasonResult["signals"] = {
    chokepoint: null,
    themes: [],
    asset: null,
    polymarketChange: null,
  };

  if (category === "filing") {
    return { line: fallback, contextual: false, signals: emptySignals };
  }

  const text = [alert.title, alert.text].filter(Boolean).join("\n");
  const lower = text.toLowerCase();
  if (!lower.trim()) {
    return { line: fallback, contextual: false, signals: emptySignals };
  }

  const chokepoint = detectChokepoint(lower, alert.lat, alert.lng, lang);
  const themes = detectThemes(lower, category, chips);

  const change = alert.market?.change;
  const polymarketChange =
    typeof change === "number" && Number.isFinite(change) && Math.abs(change) >= 0.0005 ? change : null;

  const parts: string[] = [];
  if (chokepoint) parts.push(chokepoint);
  if (themes.length > 0) {
    const labels = themes.map((id) => THEME_LABEL[id][lang]).join("/");
    parts.push(en ? `${labels} linked` : `${labels} 연관`);
  }

  let asset: string | null = null;
  if (polymarketChange != null) {
    parts.push(`Polymarket 24h ${formatChangePoints(polymarketChange)}`);
  } else if (chips.length > 0) {
    const first = chips[0]!;
    asset = `${tickerDisplayName(first.symbol, lang)} ${formatTickerChangePercent(first.changePercent)}`;
    parts.push(asset);
  }

  if (parts.length === 0) {
    return { line: fallback, contextual: false, signals: emptySignals };
  }
  if (source) parts.push(source);
  return {
    line: parts.join(" · "),
    contextual: true,
    signals: { chokepoint, themes, asset, polymarketChange },
  };
}

/**
 * 개별 자산 급등락 Flash의 «왜» 한 줄 — 받은 숫자와 assetSignalLink의 구조적 노출만 적는다.
 * 원인을 단정하지 않는다("…때문에 올랐다"가 아니라 "…에 바로 닿는 자산 · 원인 미확인").
 *
 *  - daily: "브렌트유 선물 +2.4% · 원유 수송로에 바로 닿는 자산 · 원인 미확인"
 *  - short: "브렌트유 선물 직전 관측 대비 +0.9% (전일 +2.4%) · … · 원인 미확인"
 */
export function buildAssetFlashInsight(
  surge: Pick<FlashMarketSurge, "symbol" | "changePercent" | "basis" | "dailyChangePercent"> | null | undefined,
  lang: LabelLanguage = "ko",
): string | null {
  if (!surge) return null;
  const symbol = surge.symbol?.trim();
  if (!symbol) return null;
  const change = surge.changePercent;
  if (typeof change !== "number" || !Number.isFinite(change)) return null;
  const en = lang === "en";
  const profile = assetProfileFor(symbol);
  const name = tickerDisplayName(symbol, en ? "en" : "ko");
  const move = formatTickerChangePercent(change);
  const daily = surge.dailyChangePercent;
  const dailyText =
    typeof daily === "number" && Number.isFinite(daily) ? formatTickerChangePercent(daily) : null;
  if (surge.basis === "short") {
    if (en) {
      return `${name} ${move} vs prior reading${dailyText ? ` (prior close ${dailyText})` : ""} · directly exposed to ${profile.whyEn} · cause unconfirmed`;
    }
    return `${name} 직전 관측 대비 ${move}${dailyText ? ` (전일 ${dailyText})` : ""} · ${profile.whyKo}에 바로 닿는 자산 · 원인 미확인`;
  }
  if (en) {
    return `${name} ${move} · directly exposed to ${profile.whyEn} · cause unconfirmed`;
  }
  return `${name} ${move} · ${profile.whyKo}에 바로 닿는 자산 · 원인 미확인`;
}
