import type {
  PolymarketMarket,
  PolymarketWhaleTapePayload,
  PolymarketWhaleTapeRow,
  PolymarketWhaleTrade,
} from "@/lib/polymarket/types";
import { annotateFreshWallets, parseTradeRows, TRADES_URL, WHALE_MIN_USD, type TradeRow } from "@/lib/polymarket/whales";

/**
 * 전체 고래 테이프 — 지정학 마켓 여러 곳의 큰손 체결을 한 줄기로 모은다.
 *
 * 마켓 하나씩 열어 보지 않아도 «지금 어디에 큰돈이 들어오는지»를 한 화면에서 본다.
 * 조건 id는 목록(`/api/polymarket`)과 같은 사건 묶음에서 뽑으므로, 테이프의 한 줄을
 * 누르면 그 마켓의 보고서 창이 바로 열린다.
 *
 * 부르는 곳은 Polymarket 공개 Data API v2 하나뿐이다. 읽기 전용이고 주문·서명은 없다.
 * 여러 마켓에 한꺼번에 묻지 않도록 훑는 마켓 수를 제한하고, 실패한 마켓 수를 함께 돌려준다.
 */

export const TAPE_MIN_USD = WHALE_MIN_USD;
export const TAPE_LIMIT = 20;
/** 한 번에 훑을 마켓 수 — 늘리면 data-api에 묻는 횟수가 그대로 는다 */
export const TAPE_MAX_MARKETS = 8;
const PER_MARKET_TRADES = 3;
const REQUEST_TIMEOUT_MS = 2_500;
const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";

export type TapeMarket = Pick<PolymarketMarket, "id" | "conditionId" | "question" | "url">;

export function buildTapeRows(market: TapeMarket, trades: readonly PolymarketWhaleTrade[]): PolymarketWhaleTapeRow[] {
  const conditionId = market.conditionId?.trim();
  if (!conditionId || !/^0x[0-9a-fA-F]{64}$/.test(conditionId)) return [];
  return trades.map((trade) => ({
    ...trade,
    conditionId,
    marketId: market.id || null,
    question: market.question,
    url: market.url,
  }));
}

/** 마켓별 체결 묶음을 한 줄기로 합친다 — 시각 내림차순, 같은 시각이면 금액 큰 쪽 먼저. */
export function mergeTapeRows(
  groups: ReadonlyArray<readonly PolymarketWhaleTapeRow[]>,
  limit = TAPE_LIMIT,
): PolymarketWhaleTapeRow[] {
  const seen = new Set<string>();
  const all: PolymarketWhaleTapeRow[] = [];
  for (const group of groups) {
    for (const row of group) {
      // 같은 지갑이 같은 초에 같은 금액을 같은 쪽으로 두 번 남기는 일은 없다 — 중복 수집만 걸러진다
      const key = `${row.conditionId}|${row.wallet.toLowerCase()}|${row.at}|${row.usd}|${row.outcome}|${row.price}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(row);
    }
  }
  all.sort((a, b) => (a.at === b.at ? b.usd - a.usd : a.at < b.at ? 1 : -1));
  return all.slice(0, limit);
}

async function tradesFor(conditionId: string, minUsd: number): Promise<PolymarketWhaleTrade[] | null> {
  const query = new URLSearchParams({
    condition: conditionId,
    filter_type: "CASH",
    filter_amount: String(minUsd),
    limit: String(PER_MARKET_TRADES),
  });
  try {
    const res = await fetch(`${TRADES_URL}?${query.toString()}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    if (!json || typeof json !== "object") return null;
    const data = (json as { data?: unknown }).data;
    if (!Array.isArray(data)) return null;
    return parseTradeRows(data as TradeRow[], minUsd);
  } catch {
    return null;
  }
}

export function emptyTapePayload(minUsd: number, error: string): PolymarketWhaleTapePayload {
  return {
    ok: false,
    minUsd,
    rows: [],
    scanned: 0,
    failed: 0,
    fetchedAt: new Date().toISOString(),
    source: "error",
    notes: [],
    error,
  };
}

/** 지정학 마켓 여러 곳의 최근 큰손 체결 → 한 줄기 테이프 */
export async function fetchWhaleTape(options: {
  markets: readonly TapeMarket[];
  minUsd?: number;
  limit?: number;
  maxMarkets?: number;
}): Promise<PolymarketWhaleTapePayload> {
  const minUsd = options.minUsd ?? TAPE_MIN_USD;
  const limit = options.limit ?? TAPE_LIMIT;
  const maxMarkets = options.maxMarkets ?? TAPE_MAX_MARKETS;
  const targets = options.markets.filter((market) => /^0x[0-9a-fA-F]{64}$/.test(market.conditionId ?? "")).slice(0, maxMarkets);
  if (targets.length === 0) return emptyTapePayload(minUsd, "no_markets");

  const results = await Promise.all(targets.map((market) => tradesFor(market.conditionId!, minUsd)));
  const groups = results.map((trades, i) => (trades ? buildTapeRows(targets[i]!, trades) : []));
  const failed = results.filter((trades) => trades == null).length;
  const rows = mergeTapeRows(groups, limit);
  const notes: string[] = [];
  if (failed > 0) {
    notes.push(
      `${targets.length}개 마켓 중 ${failed}개 응답을 받지 못했습니다. 받은 마켓만 모았습니다.`,
    );
  }
  if (failed === targets.length) return emptyTapePayload(minUsd, "trades_unavailable");
  // 줄에 오른 큰손 체결의 지갑부터 상한 5개까지 신규 큰손인지 본다. 실패한 지갑은 undefined로 남는다.
  await annotateFreshWallets(rows);

  return {
    ok: true,
    minUsd,
    rows,
    scanned: targets.length,
    failed,
    fetchedAt: new Date().toISOString(),
    source: "data-api",
    notes,
  };
}
