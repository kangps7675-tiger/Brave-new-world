import { getCached, setCached } from "@/lib/apiCache";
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

/** 신규 큰손(Fresh Whale) — 이 체결 전 최근 3년 거래가 이 수 이하이고 더 없음 */
export const FRESH_WHALE_MAX_PRIOR_TRADES = 5;
/** 한 번에 신규 여부를 확인할 지갑 수 상한 (체결 목록 순서대로, 중복 제거) */
export const FRESH_WHALE_MAX_WALLETS = 5;
/** 지갑 거래 창 조회 결과 캐시 — 10분. 실패는 캐시하지 않는다 */
export const FRESH_WALLET_CACHE_TTL_MS = 10 * 60_000;
/** 한 페이지에 넉넉히 받아 «더 있음»과 «이게 전부»를 가른다 (5건 이하 + 이 체결 + 여유 1) */
const FRESH_WALLET_ACTIVITY_LIMIT = FRESH_WHALE_MAX_PRIOR_TRADES + 2;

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

export type FreshWalletWindow = {
  /** 최근 3년(API가 주는 창) 거래 행 수 */
  count: number;
  /** 이 창 밖에도 거래가 더 있는지 */
  hasMore: boolean;
  /** 창 안 거래의 체결 해시 — 지금 체결 한 건을 빼는 데 쓴다 */
  txHashes: string[];
};

export type FreshWalletVerdict = {
  /** true = 신규 큰손, false = 신규 아님, undefined = 확인 못 함(추측하지 않는다) */
  freshWallet: boolean | undefined;
  /** 이 체결 전 최근 3년 거래 건수 — 창을 끝까지 본 경우에만 채운다 */
  walletPriorTrades?: number;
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
      ...(row.transaction_hash?.trim() ? { txHash: row.transaction_hash.trim() } : {}),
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

/**
 * 지갑의 최근 거래 창 → 신규 큰손 판정.
 *  - 창을 끝까지 봤고(hasMore=false) 이 체결을 뺀 거래가 5건 이하 → true + 건수
 *  - 더 있음(hasMore=true) → 그 창에만 8건 이상이므로 false (정확한 건수는 모르니 비운다)
 *  - 응답이 없으면 undefined — 모르는 채로 true/false를 지어내지 않는다
 */
export function classifyFreshWallet(input: {
  window: FreshWalletWindow | null;
  currentTxHash?: string | null;
}): FreshWalletVerdict {
  const { window, currentTxHash } = input;
  if (!window) return { freshWallet: undefined };
  if (window.hasMore) return { freshWallet: false };
  const tx = currentTxHash?.trim().toLowerCase();
  // 같은 체결 해시가 여러 행으로 올 수 있어(한 주문이 여러 체결로 나뉨) 걸린 행을 모두 뺀다
  const currentRows = tx ? window.txHashes.filter((hash) => hash.trim().toLowerCase() === tx).length : 0;
  const prior = Math.max(0, window.count - currentRows);
  return { freshWallet: prior <= FRESH_WHALE_MAX_PRIOR_TRADES, walletPriorTrades: prior };
}

function freshWalletCacheKey(wallet: string): string {
  return `polymarket:fresh-wallet:${wallet.trim().toLowerCase()}`;
}

/** 첫 페이지 응답 → 창. `{ data, hasMore }` 꼴이 아니면 null */
function freshWindowOf(raw: Record<string, unknown> | null): FreshWalletWindow | null {
  const page = pageOf<{ transaction_hash?: string }>(raw);
  if (!page) return null;
  return {
    count: page.data.length,
    hasMore: page.hasMore,
    txHashes: page.data
      .map((row) => (typeof row.transaction_hash === "string" ? row.transaction_hash.trim() : ""))
      .filter(Boolean),
  };
}

/**
 * 지갑 하나의 최근 거래 창을 읽는다. 성공한 창만 10분 캐시한다.
 * 조회 실패·타임아웃·잘못된 주소는 null — 모르면 판정하지 않는다.
 */
export async function freshWalletWindowFor(wallet: string): Promise<FreshWalletWindow | null> {
  const clean = wallet.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(clean)) return null;
  const key = freshWalletCacheKey(clean);
  const cached = getCached<FreshWalletWindow>(key);
  if (cached) return cached;
  const q = new URLSearchParams({
    user: clean,
    type: "TRADE",
    limit: String(FRESH_WALLET_ACTIVITY_LIMIT),
  });
  const raw = await getJson(`${ACTIVITY_URL}?${q.toString()}`);
  const window = freshWindowOf(raw);
  if (!window) return null;
  setCached(key, window, FRESH_WALLET_CACHE_TTL_MS);
  return window;
}

/** 지갑 하나가 이 체결 기준으로 신규 큰손인지 본다. 조회 실패는 freshWallet: undefined. */
export async function freshWalletFor(wallet: string, currentTxHash?: string | null): Promise<FreshWalletVerdict> {
  const window = await freshWalletWindowFor(wallet);
  return classifyFreshWallet({ window, currentTxHash });
}

/**
 * 큰손 체결 목록에 신규 큰손 판정을 붙인다. 지갑 주소는 중복을 빼고 앞에서부터 상한 5개만 본다.
 * 확인 못 한 체결과 상한 밖 지갑은 freshWallet을 undefined로 둔다(확인하지 않았으므로 모름).
 */
export async function annotateFreshWallets(
  trades: ReadonlyArray<{ wallet: string; txHash?: string; freshWallet?: boolean; walletPriorTrades?: number }>,
  maxWallets = FRESH_WHALE_MAX_WALLETS,
): Promise<void> {
  if (maxWallets <= 0 || trades.length === 0) return;
  const wallets: string[] = [];
  const seen = new Set<string>();
  for (const trade of trades) {
    const key = trade.wallet.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    wallets.push(trade.wallet.trim());
    if (wallets.length >= maxWallets) break;
  }
  if (wallets.length === 0) return;
  const windows = await Promise.all(wallets.map((wallet) => freshWalletWindowFor(wallet)));
  const byWallet = new Map<string, FreshWalletWindow | null>();
  wallets.forEach((wallet, i) => byWallet.set(wallet.toLowerCase(), windows[i] ?? null));
  for (const trade of trades) {
    const key = trade.wallet.trim().toLowerCase();
    if (!byWallet.has(key)) continue;
    const verdict = classifyFreshWallet({ window: byWallet.get(key) ?? null, currentTxHash: trade.txHash });
    trade.freshWallet = verdict.freshWallet;
    if (verdict.walletPriorTrades != null) trade.walletPriorTrades = verdict.walletPriorTrades;
  }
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
  await annotateFreshWallets(trades);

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
