import { cachedFetchJson } from "@/lib/apiCache";
import { isApiStubMode } from "@/lib/apiStubMode";
import { COMMODITY_LABELS, type CommoditySymbolCode } from "@/lib/macro/commodityReaction";
import type { CommodityQuote } from "@/lib/macro/types";
import { fetchStockTickers } from "@/lib/stockTickersFetch";

/**
 * 사안별 원자재 시세 — `/api/stock-tickers`가 이미 받아 둔 값을 그대로 쓴다.
 *
 * 캐시 키를 주식 라우트와 똑같이 두었기 때문에, 화면이 주식 티커를 한 번 받은 뒤라면
 * 이 경로는 Yahoo를 다시 부르지 않고 같은 배열을 읽는다. 12분 캐시는 그 라우트와 같은 값이다.
 * stub 모드에서는 Yahoo를 부르지 않고 빈 목록을 준다(화면은 원자재 줄을 비운다).
 */

const STOCK_TICKERS_CACHE_KEY = "stock-tickers-v12-mode-databento";
const STOCK_TICKERS_TTL_MS = 12 * 60_000;

export const COMMODITY_SYMBOLS = Object.keys(COMMODITY_LABELS) as CommoditySymbolCode[];

export type CommodityQuotes = {
  ok: boolean;
  quotes: CommodityQuote[];
  notes: string[];
};

export async function loadCommodityQuotes(): Promise<CommodityQuotes> {
  if (isApiStubMode()) {
    return { ok: false, quotes: [], notes: ["stub 모드 — 원자재 시세를 부르지 않았습니다."] };
  }
  try {
    const { data } = await cachedFetchJson(STOCK_TICKERS_CACHE_KEY, STOCK_TICKERS_TTL_MS, fetchStockTickers);
    const bySymbol = new Map(data.map((item) => [item.symbol, item]));
    const quotes: CommodityQuote[] = [];
    for (const symbol of COMMODITY_SYMBOLS) {
      const item = bySymbol.get(symbol);
      if (!item) continue;
      quotes.push({
        symbol,
        price: item.price ?? null,
        changePercent: item.changePercent ?? null,
        asOf: item.asOf ?? null,
      });
    }
    const notes = quotes.length === 0 ? ["원자재 시세를 받지 못했습니다."] : [];
    return { ok: quotes.length > 0, quotes, notes };
  } catch {
    return { ok: false, quotes: [], notes: ["원자재 시세를 받지 못했습니다."] };
  }
}
