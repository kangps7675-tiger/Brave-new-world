import type { PolymarketWhaleTrade, PolymarketWhalesPayload } from "@/lib/polymarket/types";

/**
 * 큰손 체결 — Polymarket 공개 Data API v2 `trades`(인증 없음).
 *
 *   GET https://data-api.polymarket.com/v2/trades?condition=<conditionId>
 *       &filter_type=CASH&filter_amount=<최소 USD>&limit=<n>
 *
 * v1(`/trades`)은 폐기됐다(2026-12 확인, 「Data API v1 has been retired」). v2는
 * `{ data, pagination }` 봉투로 답하고, `market` 파라미터를 받지 않는다(`condition`).
 *
 * 단위는 원본 그대로다.
 *   size  = 주식 수 (USD 아님)
 *   price = 주당 체결가 (USDC, 0~1)
 *   usd   = size × price  ← 같은 거래의 `activity` 행 `usdc_size`와 일치함을 실제 응답으로 확인
 *   timestamp = 초 단위 유닉스
 *   side  = BUY / SELL (그 지갑 기준), outcome = 체결한 토큰의 결과 라벨(Yes/No)
 *
 * BUY No와 SELL Yes는 서로 다른 주문이므로 한 방향으로 바꿔 쓰지 않는다.
 * 화면에도 side·outcome을 그대로 적고, 달러는 두 경우 모두 «오간 현금»으로만 센다.
 */

export const WHALE_MIN_USD = 5000;
export const WHALE_LIMIT = 5;
export const TRADES_URL = "https://data-api.polymarket.com/v2/trades";
const ACTIVITY_URL = "https://data-api.polymarket.com/v2/activity";
const POSITIONS_URL = "https://data-api.polymarket.com/v2/positions";
const REQUEST_TIMEOUT_MS = 2_000;
/** 신규로 부르는 기준 — 최근 3년(API가 주는 창) 활동이 이 수 이하이고 더 없음 */
const NEW_WALLET_MAX_EVENTS = 5;

export type TradeRow = {
  side?: string;
  outcome?: string;
  size?: number;
  price?: number;
  timestamp?: number;
  proxy_wallet?: string;
  transaction_hash?: string;
  name?: string;
  pseudonym?: string;
  condition_id?: string;
};

function finite(n: unknown): number | null {
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** 초 단위 유닉스 → ISO. 밀리초로 오는 경우(1e12 초과)만 밀리초로 읽는다. */
export function tradeTime(ts: number): string | null {
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const ms = ts > 1e12 ? ts : ts * 1000;
  const date = new Date(ms);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function usdOf(row: TradeRow): number | null {
  const size = finite(row.size);
  const price = finite(row.price);
  if (size == null || price == null || size <= 0 || price <= 0 || price > 1) return null;
  return Math.round(size * price * 100) / 100;
}

/** 응답 행 → 화면 행. 단위가 맞지 않는 행은 버린다(추정으로 채우지 않는다). */
export function parseTradeRows(rows: readonly TradeRow[], minUsd = WHALE_MIN_USD): PolymarketWhaleTrade[] {
  const out: PolymarketWhaleTrade[] = [];
  for (const row of rows) {
    const side = row.side === "BUY" ? "buy" : row.side === "SELL" ? "sell" : null;
    const at = typeof row.timestamp === "number" ? tradeTime(row.timestamp) : null;
    const usd = usdOf(row);
    const shares = finite(row.size);
    const price = finite(row.price);
    const wallet = row.proxy_wallet?.trim();
    if (!side || !at || !wallet || usd == null || shares == null || price == null) continue;
    if (usd < minUsd) continue;
    out.push({
      at,
      side,
      outcome: row.outcome?.trim() || "—",
      shares: Math.round(shares * 1e6) / 1e6,
      price,
      usd,
      wallet,
      alias: row.name?.trim() || row.pseudonym?.trim() || null,
      walletFlag: null,
    });
  }
  // 최신 순. 같은 시각이면 금액 큰 쪽 먼저(정렬이 흔들리지 않게).
  out.sort((a, b) => (a.at === b.at ? b.usd - a.usd : a.at < b.at ? 1 : -1));
  return out;
}

export function summarizeWhales(trades: readonly PolymarketWhaleTrade[]): {
  totalUsd: number;
  yesUsd: number;
  noUsd: number;
} {
  let totalUsd = 0;
  let yesUsd = 0;
  let noUsd = 0;
  for (const trade of trades) {
    totalUsd += trade.usd;
    const label = trade.outcome.toLowerCase();
    if (label === "yes") yesUsd += trade.usd;
    else if (label === "no") noUsd += trade.usd;
  }
  return { totalUsd: Math.round(totalUsd * 100) / 100, yesUsd: Math.round(yesUsd * 100) / 100, noUsd: Math.round(noUsd * 100) / 100 };
}

/**
 * 지갑 성격 — 확인된 것만 말한다.
 *  - new: 최근 3년 활동이 5건 이하이고 더 없음
 *  - concentrated: 열린 포지션이 이 마켓 하나뿐
 * 확인이 안 되면(요청 실패·has_more) null — 추측하지 않는다.
 */
export function classifyWallet(input: {
  activityCount: number | null;
  activityHasMore: boolean | null;
  openPositionConditions: string[] | null;
  positionsHaveMore: boolean | null;
  conditionId: string;
}): "new" | "concentrated" | null {
  const { activityCount, activityHasMore, openPositionConditions, positionsHaveMore, conditionId } = input;
  if (activityCount != null && activityHasMore === false && activityCount <= NEW_WALLET_MAX_EVENTS) return "new";
  if (openPositionConditions && positionsHaveMore === false) {
    const distinct = new Set(openPositionConditions);
    if (distinct.size === 1 && distinct.has(conditionId)) return "concentrated";
  }
  return null;
}

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    return json && typeof json === "object" ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

type Page<T> = { data: T[]; hasMore: boolean };

function pageOf<T>(raw: Record<string, unknown> | null): Page<T> | null {
  if (!raw) return null;
  const data = raw.data;
  if (!Array.isArray(data)) return null;
  const pagination = raw.pagination as { has_more?: unknown } | undefined;
  return { data: data as T[], hasMore: pagination?.has_more === true };
}

/** 지갑 하나의 성격을 확인한다. 실패하면 null(모르면 표시하지 않는다). */
export async function walletFlagFor(wallet: string, conditionId: string): Promise<"new" | "concentrated" | null> {
  const [activityPage, positionPage] = await Promise.all([
    getJson(`${ACTIVITY_URL}?user=${encodeURIComponent(wallet)}&limit=${NEW_WALLET_MAX_EVENTS + 1}`).then((raw) =>
      pageOf<Record<string, unknown>>(raw),
    ),
    getJson(`${POSITIONS_URL}?user=${encodeURIComponent(wallet)}&limit=51&status=OPEN`).then((raw) =>
      pageOf<{ condition_id?: string }>(raw),
    ),
  ]);
  return classifyWallet({
    activityCount: activityPage ? activityPage.data.length : null,
    activityHasMore: activityPage ? activityPage.hasMore : null,
    openPositionConditions: positionPage
      ? positionPage.data.map((row) => String(row.condition_id ?? "")).filter(Boolean)
      : null,
    positionsHaveMore: positionPage ? positionPage.hasMore : null,
    conditionId,
  });
}

export function emptyWhalesPayload(conditionId: string, minUsd: number, error: string): PolymarketWhalesPayload {
  return {
    ok: false,
    conditionId,
    minUsd,
    trades: [],
    totalUsd: 0,
    yesUsd: 0,
    noUsd: 0,
    fetchedAt: new Date().toISOString(),
    source: "error",
    notes: [],
    error,
  };
}

/** 큰손 체결을 받아 화면 모양으로 만든다. 실패는 ok:false로 남기고 0건과 구분한다. */
export async function fetchWhales(options: {
  conditionId: string;
  minUsd?: number;
  limit?: number;
  /** 지갑 성격 확인에 쓸 최대 지갑 수 (0이면 생략) */
  walletChecks?: number;
}): Promise<PolymarketWhalesPayload> {
  const conditionId = options.conditionId.trim();
  const minUsd = options.minUsd ?? WHALE_MIN_USD;
  const limit = options.limit ?? WHALE_LIMIT;
  if (!/^0x[0-9a-fA-F]{64}$/.test(conditionId)) {
    return emptyWhalesPayload(conditionId, minUsd, "invalid_condition");
  }

  const q = new URLSearchParams({
    condition: conditionId,
    filter_type: "CASH",
    filter_amount: String(minUsd),
    limit: String(limit),
  });
  const raw = await getJson(`${TRADES_URL}?${q.toString()}`);
  const page = pageOf<TradeRow>(raw);
  if (!page) {
    return emptyWhalesPayload(conditionId, minUsd, "trades_unavailable");
  }

  const trades = parseTradeRows(page.data, minUsd).slice(0, limit);
  const walletChecks = options.walletChecks ?? 2;
  if (walletChecks > 0 && trades.length > 0) {
    const wallets = [...new Set(trades.map((t) => t.wallet))].slice(0, walletChecks);
    const flags = await Promise.all(wallets.map((wallet) => walletFlagFor(wallet, conditionId)));
    const byWallet = new Map(wallets.map((wallet, i) => [wallet, flags[i] ?? null]));
    for (const trade of trades) trade.walletFlag = byWallet.get(trade.wallet) ?? null;
  }

  const { totalUsd, yesUsd, noUsd } = summarizeWhales(trades);
  return {
    ok: true,
    conditionId,
    minUsd,
    trades,
    totalUsd,
    yesUsd,
    noUsd,
    fetchedAt: new Date().toISOString(),
    source: "data-api",
    notes: page.hasMore ? [`more_than_${limit}`] : [],
  };
}
