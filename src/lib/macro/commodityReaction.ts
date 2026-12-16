import { hasVariant } from "@/lib/polymarket/keywords";
import type {
  CommodityChip,
  CommodityFeed,
  CommodityQuote,
  CommodityThemeId,
} from "@/lib/macro/types";

/**
 * 지정학 사안 → 원자재 실물 반응.
 *
 * 사안이 터지면 그 사안이 실제로 흔드는 원자재만 붙인다. 중동·호르무즈는 원유, 우크라이나·
 * 흑해는 곡물, 중국·관세는 구리, 유럽·LNG는 가스다. 시세는 이미 `/api/stock-tickers`가
 * 받아 두는 심볼을 그대로 쓰고, 값이 없는 심볼은 칩을 만들지 않는다(0%로 채우지 않는다).
 *
 * 낱말 경계는 `keywords.ts`의 `hasVariant`를 그대로 쓴다. `iran`이 `irans`에, `eu`가 `europe`
 * 안에 우연히 걸리는 것을 막는 규칙이 이미 거기 있다.
 */

export type CommoditySymbolCode = "BZ=F" | "CL=F" | "ZW=F" | "HG=F" | "NG=F";

export const COMMODITY_LABELS: Record<CommoditySymbolCode, { ko: string; en: string }> = {
  "BZ=F": { ko: "브렌트유", en: "Brent" },
  "CL=F": { ko: "WTI", en: "WTI" },
  "ZW=F": { ko: "밀", en: "Wheat" },
  "HG=F": { ko: "구리", en: "Copper" },
  "NG=F": { ko: "천연가스", en: "Natural gas" },
};

export type CommodityTheme = {
  id: CommodityThemeId;
  label: { ko: string; en: string };
  symbols: readonly CommoditySymbolCode[];
  /** 소문자로 비교한다. 영어·한국어 표기를 같이 둔다 */
  keywords: readonly string[];
};

export const COMMODITY_THEMES: readonly CommodityTheme[] = [
  {
    id: "middle-east",
    label: { ko: "중동·호르무즈", en: "Middle East" },
    symbols: ["BZ=F", "CL=F"],
    keywords: [
      "iran",
      "iranian",
      "israel",
      "gaza",
      "hamas",
      "hezbollah",
      "houthi",
      "yemen",
      "red sea",
      "suez",
      "hormuz",
      "persian gulf",
      "saudi",
      "opec",
      "middle east",
      "lebanon",
      "이라크",
      "이란",
      "이스라엘",
      "가자",
      "하마스",
      "헤즈볼라",
      "후티",
      "예멘",
      "홍해",
      "수에즈",
      "호르무즈",
      "페르시아만",
      "사우디",
      "중동",
      "레바논",
    ],
  },
  {
    id: "russia-ukraine",
    label: { ko: "우크라이나·흑해", en: "Ukraine·Black Sea" },
    symbols: ["ZW=F"],
    keywords: [
      "ukraine",
      "ukrainian",
      "russia",
      "russian",
      "black sea",
      "crimea",
      "donbas",
      "kyiv",
      "kremlin",
      "grain",
      "wheat",
      "우크라이나",
      "러시아",
      "흑해",
      "크림",
      "돈바스",
      "키이우",
      "크렘린",
      "곡물",
      "밀",
    ],
  },
  {
    id: "china-trade",
    label: { ko: "중국·관세", en: "China·Tariffs" },
    symbols: ["HG=F"],
    keywords: [
      "china",
      "chinese",
      "beijing",
      "tariff",
      "tariffs",
      "export control",
      "rare earth",
      "rare-earth",
      "copper",
      "industrial output",
      "중국",
      "베이징",
      "관세",
      "수출통제",
      "희토류",
      "구리",
    ],
  },
  {
    id: "europe-energy",
    label: { ko: "유럽·LNG", en: "Europe·LNG" },
    symbols: ["NG=F"],
    keywords: [
      "europe",
      "european",
      "eu",
      "lng",
      "natural gas",
      "gas pipeline",
      "nord stream",
      "germany",
      "유럽",
      "천연가스",
      "가스관",
      "노르트스트림",
      "독일",
    ],
  },
];

const THEME_BY_ID = new Map<CommodityThemeId, CommodityTheme>(
  COMMODITY_THEMES.map((theme) => [theme.id, theme]),
);

export function commodityTheme(id: CommodityThemeId): CommodityTheme {
  const theme = THEME_BY_ID.get(id);
  if (!theme) throw new Error(`모르는 원자재 사안: ${id}`);
  return theme;
}

/** 글에서 걸리는 사안 id — 사전 순서(중동 → 우크라이나 → 중국 → 유럽)를 지킨다 */
export function themesInText(text: string): CommodityThemeId[] {
  if (!text.trim()) return [];
  const lower = text.toLowerCase();
  return COMMODITY_THEMES.filter((theme) => theme.keywords.some((word) => hasVariant(lower, word))).map(
    (theme) => theme.id,
  );
}

/**
 * 사안 목록 + 시세 → 화면 칩.
 * 시세가 없거나 등락을 못 읽은 심볼은 빼고, 칩이 하나도 안 남은 사안도 뺀다.
 */
export function buildCommodityFeed(
  themes: readonly CommodityThemeId[],
  quotes: readonly CommodityQuote[],
): CommodityFeed {
  const bySymbol = new Map(quotes.map((quote) => [quote.symbol, quote]));
  const groups: CommodityFeed["groups"] = [];
  const notes: string[] = [];

  for (const id of themes) {
    const theme = commodityTheme(id);
    const chips: CommodityChip[] = [];
    for (const symbol of theme.symbols) {
      const quote = bySymbol.get(symbol);
      const changePercent = quote?.changePercent;
      if (!quote || changePercent == null || !Number.isFinite(changePercent)) continue;
      chips.push({
        theme: id,
        symbol,
        label: COMMODITY_LABELS[symbol],
        price: quote.price ?? null,
        changePercent,
        asOf: quote.asOf ?? null,
      });
    }
    if (chips.length > 0) groups.push({ theme: id, label: theme.label, chips });
  }

  if (quotes.length === 0) notes.push("원자재 시세를 받지 못했습니다.");
  else if (groups.length === 0) notes.push("이 사안에 붙일 원자재 시세가 없습니다.");

  return { ok: groups.length > 0, groups, notes };
}
