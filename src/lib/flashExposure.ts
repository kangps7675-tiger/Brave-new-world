/**
 * 속보 → 닿을 수 있는 자산 묶음 (트레이더 월 「사건 → 종목」 줄).
 *
 * 순수 함수만 둔다(React·네트워크 없음). 지키는 것:
 *  - 낱말 표로 고른 «참고 노출»이지 인과 판정이 아니다. 화면도 그렇게 적는다.
 *  - 칩은 `/api/stock-tickers` 응답에 실제로 등락률·스파크라인이 있는 심볼만 만든다. 없으면 묶음째 뺀다.
 *  - 사라·팔라는 말은 쓰지 않는다. 묶음 이름은 사안 이름(원자재·에너지·해운·방산)뿐이다.
 */

import {
  buildBreakingMarketChipsForSymbols,
  pickBreakingMarketChips,
  type BreakingMarketChip,
} from "@/lib/breakingMarketLink";
import { hasVariant } from "@/lib/polymarket/keywords";
import type { StockTickerItem } from "@/lib/stockTickers";

export type ExposureGroupId = "commodity" | "energy" | "shipping" | "defense";

export type ExposureGroup = {
  id: ExposureGroupId;
  chips: BreakingMarketChip[];
};

type SectorDef = {
  id: Exclude<ExposureGroupId, "commodity">;
  symbols: readonly string[];
  keywords: readonly string[];
};

/** 종목 목록은 themeCompanyAssets의 해운·초크·방산 묶음과 같은 심볼이다 */
const SECTORS: readonly SectorDef[] = [
  {
    id: "energy",
    symbols: ["XOM", "CVX"],
    keywords: [
      "oil",
      "crude",
      "opec",
      "pipeline",
      "refinery",
      "hormuz",
      "persian gulf",
      "red sea",
      "lng",
      "석유",
      "원유",
      "유가",
      "정유",
      "호르무즈",
      "걸프",
      "송유관",
    ],
  },
  {
    id: "shipping",
    symbols: ["ZIM", "FRO", "STNG"],
    keywords: [
      "shipping",
      "tanker",
      "vessel",
      "strait",
      "hormuz",
      "red sea",
      "bab el-mandeb",
      "suez",
      "houthi",
      "container ship",
      "선박",
      "유조선",
      "해협",
      "호르무즈",
      "홍해",
      "수에즈",
      "후티",
      "해운",
    ],
  },
  {
    id: "defense",
    symbols: ["ITA", "LMT", "RTX", "NOC"],
    keywords: [
      "missile",
      "drone",
      "airstrike",
      "air strike",
      "strike on",
      "troops",
      "invasion",
      "military",
      "warship",
      "nuclear",
      "attack on",
      "미사일",
      "드론",
      "공습",
      "침공",
      "군사",
      "전투기",
      "핵",
      "타격",
    ],
  },
];

/** 글에 걸리는 종목 묶음 id(원자재는 따로 `pickBreakingMarketChips`가 고른다) */
export function exposureSectorsInText(text: string): SectorDef["id"][] {
  if (!text.trim()) return [];
  const lower = text.toLowerCase();
  return SECTORS.filter((sector) => sector.keywords.some((word) => hasVariant(lower, word))).map((s) => s.id);
}

export const EXPOSURE_GROUP_MAX_CHIPS = 3;

/**
 * 속보 글 → 원자재 한 묶음 + 종목 묶음들. 칩이 하나도 안 서는 묶음은 넣지 않는다.
 * 묶음 순서는 원자재, 에너지, 해운, 방산이다.
 */
export function pickExposureGroups(
  text: string,
  tickers: readonly StockTickerItem[],
  maxPerGroup: number = EXPOSURE_GROUP_MAX_CHIPS,
): ExposureGroup[] {
  if (!text.trim() || tickers.length === 0 || maxPerGroup <= 0) return [];
  const groups: ExposureGroup[] = [];
  const commodity = pickBreakingMarketChips(text, tickers, 2);
  if (commodity.length > 0) groups.push({ id: "commodity", chips: commodity });
  const sectors = new Set(exposureSectorsInText(text));
  for (const sector of SECTORS) {
    if (!sectors.has(sector.id)) continue;
    const chips = buildBreakingMarketChipsForSymbols(sector.symbols, tickers, maxPerGroup);
    if (chips.length > 0) groups.push({ id: sector.id, chips });
  }
  return groups;
}

export const EXPOSURE_GROUP_LABEL: Record<ExposureGroupId, { ko: string; en: string }> = {
  commodity: { ko: "원자재", en: "Commodities" },
  energy: { ko: "에너지", en: "Energy" },
  shipping: { ko: "해운", en: "Shipping" },
  defense: { ko: "방산", en: "Defense" },
};
