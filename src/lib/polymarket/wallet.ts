import type {
  PolymarketWalletActivity,
  PolymarketWalletPayload,
  PolymarketWalletPosition,
} from "@/lib/polymarket/types";

/**
 * 고래 지갑 인스펙터 — Polymarket 공개 Data API v2에서 지갑 하나를 읽는다.
 *
 *   GET https://data-api.polymarket.com/v2/positions?user=0x…&limit=15&sortBy=CURRENT_VALUE&sortDirection=DESC
 *   GET https://data-api.polymarket.com/v2/activity?user=0x…&limit=15
 *
 * v1 경로(`/positions`, `/activity`)는 폐기됐다(2026-12 확인, 「Data API v1 has been retired」).
 * v2는 `{ data, pagination }` 봉투로 답하고, 정렬은 `sortBy=CURRENT_VALUE`만 받는다
 * (`CURRENT`는 400). 이 파일은 읽기만 한다 — 주문·서명·지갑 연결은 없다.
 *
 * 단위는 원본 그대로다.
 *   positions.current_size = 주식 수, current_value = 평가액(USDC), current_price = 지금 가격(0~1)
 *   activity.size = 주식 수, usdc_size = 오간 금액(USDC), timestamp = 초 단위 유닉스
 * 값이 없으면 null로 두고 0으로 채우지 않는다.
 */

export const WALLET_POSITION_LIMIT = 15;
export const WALLET_ACTIVITY_LIMIT = 15;
const REQUEST_TIMEOUT_MS = 3_000;
const POSITIONS_URL = "https://data-api.polymarket.com/v2/positions";
const ACTIVITY_URL = "https://data-api.polymarket.com/v2/activity";
const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";

export const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export function isWalletAddress(value: string): boolean {
  return ADDRESS_RE.test(value.trim());
}

/** 짧은 표시용 — 앞 6·뒤 4자 */
export function shortAddress(address: string): string {
  const clean = address.trim();
  if (clean.length <= 12) return clean;
  return `${clean.slice(0, 6)}…${clean.slice(-4)}`;
}

function finite(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function text(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function marketUrlOf(slug: string | null): string | null {
  return slug ? `https://polymarket.com/market/${slug}` : null;
}

export type RawPositionRow = {
  proxy_wallet?: unknown;
  condition_id?: unknown;
  outcome?: unknown;
  title?: unknown;
  status?: unknown;
  current_size?: unknown;
  current_price?: unknown;
  current_value?: unknown;
  avg_price?: unknown;
  unrealized_pnl?: unknown;
  slug?: unknown;
  event_title?: unknown;
  end_date?: unknown;
  name?: unknown;
  pseudonym?: unknown;
};

export type RawActivityRow = {
  proxy_wallet?: unknown;
  timestamp?: unknown;
  condition_id?: unknown;
  type?: unknown;
  size?: unknown;
  usdc_size?: unknown;
  price?: unknown;
  side?: unknown;
  title?: unknown;
  slug?: unknown;
  outcome?: unknown;
  name?: unknown;
  pseudonym?: unknown;
};

/** positions 응답 → 화면 행. 제목이 없는 행은 버린다(그릴 것이 없다). */
export function parseWalletPositions(rows: readonly RawPositionRow[]): PolymarketWalletPosition[] {
  const out: PolymarketWalletPosition[] = [];
  for (const row of rows) {
    const market = text(row.title);
    if (!market) continue;
    const shares = finite(row.current_size);
    if (shares == null || shares <= 0) continue;
    const price = finite(row.current_price);
    const value = finite(row.current_value);
    out.push({
      market,
      outcome: text(row.outcome) ?? "—",
      shares: Math.round(shares * 1e4) / 1e4,
      price: price != null && price >= 0 && price <= 1 ? price : null,
      valueUsd: value != null && value >= 0 ? Math.round(value * 100) / 100 : null,
      avgPrice: finite(row.avg_price),
      unrealizedPnl: finite(row.unrealized_pnl),
      conditionId: /^0x[0-9a-fA-F]{64}$/.test(String(row.condition_id ?? "")) ? String(row.condition_id) : null,
      url: marketUrlOf(text(row.slug)),
      status: text(row.status) ?? "—",
      eventTitle: text(row.event_title),
    });
  }
  return out;
}

/** activity 응답 → 화면 행. 시각이 없는 행은 버린다(선행·최근 순서를 그릴 수 없다). */
export function parseWalletActivity(rows: readonly RawActivityRow[]): PolymarketWalletActivity[] {
  const out: PolymarketWalletActivity[] = [];
  for (const row of rows) {
    const ts = finite(row.timestamp);
    if (ts == null || ts <= 0) continue;
    const at = new Date(ts > 1e12 ? ts : ts * 1000);
    if (!Number.isFinite(at.getTime())) continue;
    const side = String(row.side ?? "").toUpperCase();
    const shares = finite(row.size);
    const usd = finite(row.usdc_size);
    const price = finite(row.price);
    out.push({
      at: at.toISOString(),
      kind: text(row.type) ?? "—",
      side: side === "BUY" ? "buy" : side === "SELL" ? "sell" : null,
      outcome: text(row.outcome),
      shares: shares != null && shares > 0 ? Math.round(shares * 1e4) / 1e4 : null,
      usd: usd != null && usd > 0 ? Math.round(usd * 100) / 100 : null,
      price: price != null && price > 0 && price <= 1 ? price : null,
      market: text(row.title) ?? "",
      conditionId: /^0x[0-9a-fA-F]{64}$/.test(String(row.condition_id ?? "")) ? String(row.condition_id) : null,
      url: marketUrlOf(text(row.slug)),
    });
  }
  out.sort((a, b) => (a.at < b.at ? 1 : -1));
  return out;
}

/** 지금 포지션의 평가액 합과 가장 큰 한 칸의 비중 — 한 마켓에 몰렸는지 본다 */
export function walletTotals(positions: readonly PolymarketWalletPosition[]): PolymarketWalletPayload["totals"] {
  let openValueUsd = 0;
  let valuedPositions = 0;
  let largest = 0;
  for (const position of positions) {
    if (position.valueUsd == null) continue;
    openValueUsd += position.valueUsd;
    valuedPositions += 1;
    if (position.valueUsd > largest) largest = position.valueUsd;
  }
  return {
    openValueUsd: Math.round(openValueUsd * 100) / 100,
    valuedPositions,
    topShare: openValueUsd > 0 && valuedPositions > 1 ? Math.round((largest / openValueUsd) * 1000) / 1000 : null,
  };
}

export function aliasOf(rows: readonly { name?: unknown; pseudonym?: unknown }[]): string | null {
  for (const row of rows) {
    const name = text(row.name) ?? text(row.pseudonym);
    if (name) return name;
  }
  return null;
}

async function getPage<T>(url: string): Promise<{ data: T[]; hasMore: boolean } | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    if (!json || typeof json !== "object") return null;
    const rec = json as { data?: unknown; pagination?: { has_more?: unknown } };
    if (!Array.isArray(rec.data)) return null;
    return { data: rec.data as T[], hasMore: rec.pagination?.has_more === true };
  } catch {
    return null;
  }
}

export function emptyWalletPayload(address: string, error: string): PolymarketWalletPayload {
  return {
    ok: false,
    address,
    alias: null,
    positions: [],
    activity: [],
    totals: { openValueUsd: 0, valuedPositions: 0, topShare: null },
    fetchedAt: new Date().toISOString(),
    source: "error",
    notes: [],
    error,
  };
}

/** 지갑 하나를 읽는다. 실패는 ok:false로 남기고 「포지션 없음」과 구분한다. */
export async function fetchWallet(address: string): Promise<PolymarketWalletPayload> {
  const clean = address.trim().toLowerCase();
  if (!isWalletAddress(clean)) return emptyWalletPayload(clean, "invalid_address");

  const positionQuery = new URLSearchParams({
    user: clean,
    limit: String(WALLET_POSITION_LIMIT),
    sortBy: "CURRENT_VALUE",
    sortDirection: "DESC",
  });
  const activityQuery = new URLSearchParams({ user: clean, limit: String(WALLET_ACTIVITY_LIMIT) });

  const [positionsPage, activityPage] = await Promise.all([
    getPage<RawPositionRow>(`${POSITIONS_URL}?${positionQuery.toString()}`),
    getPage<RawActivityRow>(`${ACTIVITY_URL}?${activityQuery.toString()}`),
  ]);

  if (!positionsPage && !activityPage) return emptyWalletPayload(clean, "wallet_unavailable");

  const positions = positionsPage ? parseWalletPositions(positionsPage.data) : [];
  const activity = activityPage ? parseWalletActivity(activityPage.data) : [];
  const notes: string[] = [];
  if (!positionsPage) notes.push("포지션 목록을 받지 못했습니다.");
  if (!activityPage) notes.push("최근 활동을 받지 못했습니다.");
  if (positionsPage?.hasMore) notes.push(`포지션은 평가액 큰 순서 ${WALLET_POSITION_LIMIT}건만 보여 줍니다.`);
  if (activityPage?.hasMore) notes.push(`활동은 최근 ${WALLET_ACTIVITY_LIMIT}건만 보여 줍니다.`);

  return {
    ok: positions.length > 0 || activity.length > 0,
    address: clean,
    alias: aliasOf(positionsPage?.data ?? []) ?? aliasOf(activityPage?.data ?? []),
    positions,
    activity,
    totals: walletTotals(positions),
    fetchedAt: new Date().toISOString(),
    source: "data-api",
    notes,
  };
}
