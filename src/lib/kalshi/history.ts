import { deleteCached, getCached, setCached } from "@/lib/apiCache";
import type { KalshiHistoryInterval, KalshiHistoryPayload, KalshiHistoryPoint } from "@/lib/kalshi/types";

/**
 * Kalshi 마켓별 가격 시계열 — 공개 캔들 API를 읽어 스파크라인용 점으로 바꾼다.
 *
 * 2026-12-21 실서버 확인: 인증 없이
 *   GET /trade-api/v2/series/{series}/markets/{ticker}/candlesticks
 *     ?start_ts=…&end_ts=…&period_interval=1|60|1440
 * 가 200을 주고, 캔들마다 `price.close_dollars`(그 기간의 실제 체결 종가)를 싣는다.
 * 거래가 없던 기간은 `price`가 비어 있거나 close가 없다 — 그런 캔들은 **점을 만들지 않는다**.
 * 호가(bid/ask) 중간값으로 채우지 않는다. 체결된 가격만 선이 된다.
 *
 * 응답 한도: 캔들 호출은 1회에 50 코스트(한도 600)라 20줄을 한꺼번에 부르면 한도를
 * 넘길 수 있다. 그래서 상류 호출은 `MIN_UPSTREAM_GAP_MS` 간격으로 내보내고,
 * 마켓별 10분 메모리 캐시와 마지막 정상 응답(stale)을 둔다.
 */

const KALSHI_BASE = "https://api.elections.kalshi.com";
const KALSHI_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TTL_MS = 10 * 60_000;
const FETCH_TIMEOUT_MS = 8_000;

/** 상류 호출 간 최소 간격 — 20줄을 열어도 Kalshi 코스트 한도 안에 남는다 */
const MIN_UPSTREAM_GAP_MS = 200;

export const KALSHI_HISTORY_INTERVALS = ["1d", "1w", "1m"] as const;

type HistoryProfile = {
  /** Kalshi `period_interval` (분) */
  periodIntervalMin: number;
  /** 지금부터 거슬러 볼 구간 (초) */
  lookbackSec: number;
  /** 응답에 담는 최대 점 수 — 최근 점부터 남긴다 */
  maxPoints: number;
};

export const KALSHI_HISTORY_PROFILE: Record<KalshiHistoryInterval, HistoryProfile> = {
  /** 하루 — 1시간 캔들 24점 남짓 */
  "1d": { periodIntervalMin: 60, lookbackSec: 24 * 3_600, maxPoints: 48 },
  /** 일주일 — 일 캔들 7점 남짓 */
  "1w": { periodIntervalMin: 1_440, lookbackSec: 7 * 86_400, maxPoints: 14 },
  /** 한 달 — 일 캔들 30점 남짓 (모바일·데스크톱 스파크라인 기본) */
  "1m": { periodIntervalMin: 1_440, lookbackSec: 30 * 86_400, maxPoints: 40 },
};

export function isKalshiInterval(raw: string | null | undefined): raw is KalshiHistoryInterval {
  return raw === "1d" || raw === "1w" || raw === "1m";
}

const TICKER_RE = /^[A-Z0-9][A-Z0-9._-]{0,119}$/;

/** 대문자로 다듬고 형식이 어긋나면 null — 경로 조각으로 쓰이므로 거르는 것이 먼저다 */
export function normalizeKalshiTicker(raw: string | null | undefined): string | null {
  const ticker = (raw ?? "").trim().toUpperCase();
  return TICKER_RE.test(ticker) ? ticker : null;
}

/**
 * 시리즈 코드. 요청에 있으면 그대로 검증해 쓰고, 없으면 마켓 티커의 첫 조각에서 뽑는다
 * (예: `KXHORMUZWEEKLY-26DEC20-T5` → `KXHORMUZWEEKLY`).
 */
export function normalizeKalshiSeries(raw: string | null | undefined, ticker: string): string | null {
  const given = (raw ?? "").trim().toUpperCase();
  if (given) return TICKER_RE.test(given) ? given : null;
  const derived = ticker.split("-")[0] ?? "";
  return TICKER_RE.test(derived) ? derived : null;
}

function parseProbability(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : null;
  }
  if (typeof raw === "string" && raw.trim() !== "") {
    const value = Number(raw.trim());
    return Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
  }
  return null;
}

/**
 * 캔들 응답 → 시간 오름차순 점.
 *
 * `price.close_dollars`가 있는 캔들만 점이 된다(그 기간에 실제로 체결된 종가).
 * 값이 0~1 밖이거나 시각을 못 읽으면 버린다. 같은 시각이 여러 번 오면 마지막 값 하나만 남긴다.
 */
export function parseKalshiCandlesticks(json: unknown, maxPoints?: number): KalshiHistoryPoint[] {
  const rows =
    json && typeof json === "object" && Array.isArray((json as { candlesticks?: unknown }).candlesticks)
      ? ((json as { candlesticks: unknown[] }).candlesticks as unknown[])
      : [];
  const byTime = new Map<number, number>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as { end_period_ts?: unknown; price?: unknown };
    const rawT = rec.end_period_ts;
    const t = typeof rawT === "number" ? rawT : typeof rawT === "string" ? Number(rawT) : Number.NaN;
    if (!Number.isFinite(t) || t <= 0) continue;
    const price = rec.price && typeof rec.price === "object" ? (rec.price as { close_dollars?: unknown }) : null;
    const p = parseProbability(price?.close_dollars);
    if (p == null) continue;
    byTime.set(Math.round(t), p);
  }
  const points = Array.from(byTime.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([t, p]) => ({ t, p }));
  if (maxPoints && points.length > maxPoints) return points.slice(-maxPoints);
  return points;
}

export function kalshiCandlesticksUrl(
  seriesTicker: string,
  ticker: string,
  interval: KalshiHistoryInterval,
  nowSec: number,
): string {
  const profile = KALSHI_HISTORY_PROFILE[interval];
  const end = Math.floor(nowSec);
  const start = end - profile.lookbackSec;
  const params = new URLSearchParams({
    start_ts: String(start),
    end_ts: String(end),
    period_interval: String(profile.periodIntervalMin),
  });
  return `${KALSHI_BASE}/trade-api/v2/series/${encodeURIComponent(seriesTicker)}/markets/${encodeURIComponent(
    ticker,
  )}/candlesticks?${params.toString()}`;
}

export function kalshiHistoryCacheKey(
  seriesTicker: string,
  ticker: string,
  interval: KalshiHistoryInterval,
): string {
  return `kalshi:history:v1:${seriesTicker}:${ticker}:${interval}`;
}

export function emptyKalshiHistoryPayload(options: {
  ticker?: string;
  seriesTicker?: string;
  interval?: KalshiHistoryInterval;
  source?: KalshiHistoryPayload["source"];
  fetchedAt?: string | null;
  notes?: string[];
  error?: string;
} = {}): KalshiHistoryPayload {
  return {
    ok: false,
    ticker: options.ticker ?? "",
    seriesTicker: options.seriesTicker ?? "",
    interval: options.interval ?? "1m",
    points: [],
    pointCount: 0,
    source: options.source ?? "error",
    fetchedAt: options.fetchedAt ?? null,
    notes: options.notes ?? [],
    error: options.error ?? "history_unavailable",
  };
}

export function buildKalshiHistoryPayload(options: {
  ticker: string;
  seriesTicker: string;
  interval: KalshiHistoryInterval;
  raw: unknown;
  source: KalshiHistoryPayload["source"];
  fetchedAt?: string | null;
  notes?: string[];
  error?: string;
}): KalshiHistoryPayload {
  const profile = KALSHI_HISTORY_PROFILE[options.interval];
  const points = parseKalshiCandlesticks(options.raw, profile.maxPoints);
  const eligible = points.length >= 2;
  const notes = [...(options.notes ?? [])];
  if (options.raw == null) {
    return {
      ok: false,
      ticker: options.ticker,
      seriesTicker: options.seriesTicker,
      interval: options.interval,
      points: [],
      pointCount: 0,
      source: options.source,
      fetchedAt: options.fetchedAt ?? null,
      notes,
      error: options.error ?? "history_unavailable",
    };
  }
  if (!eligible) {
    notes.push("실제 체결 종가가 2점 미만이라 스파크라인을 그리지 않습니다.");
  }
  return {
    ok: eligible,
    ticker: options.ticker,
    seriesTicker: options.seriesTicker,
    interval: options.interval,
    points,
    pointCount: points.length,
    source: options.source,
    fetchedAt: options.fetchedAt ?? null,
    notes,
    error: eligible ? undefined : options.error,
  };
}

// ── 메모리 캐시 · 상류 호출 속도 조절 ─────────────────────────────

type CacheEntry = { raw: unknown; fetchedAt: string };

const lastGood = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CacheEntry | null>>();
const touchedKeys = new Set<string>();

let lastUpstreamAt = 0;
let gate: Promise<void> = Promise.resolve();

/** 상류 호출 시작 시각을 `MIN_UPSTREAM_GAP_MS` 간격으로 벌린다(기다림은 호출부마다 따로) */
function paceUpstream(): Promise<void> {
  const run = gate.then(async () => {
    const wait = lastUpstreamAt + MIN_UPSTREAM_GAP_MS - Date.now();
    if (wait > 0) await new Promise<void>((resolve) => setTimeout(resolve, wait));
    lastUpstreamAt = Date.now();
  });
  gate = run.catch(() => undefined);
  return run;
}

async function fetchCandles(
  seriesTicker: string,
  ticker: string,
  interval: KalshiHistoryInterval,
): Promise<CacheEntry | null> {
  await paceUpstream();
  try {
    const res = await fetch(kalshiCandlesticksUrl(seriesTicker, ticker, interval, Math.floor(Date.now() / 1000)), {
      headers: { "User-Agent": KALSHI_UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    if (json == null || typeof json !== "object") return null;
    return { raw: json, fetchedAt: new Date().toISOString() };
  } catch {
    return null;
  }
}

export async function loadKalshiHistory(options: {
  ticker: string;
  seriesTicker: string;
  interval: KalshiHistoryInterval;
}): Promise<KalshiHistoryPayload> {
  const { ticker, seriesTicker, interval } = options;
  const key = kalshiHistoryCacheKey(seriesTicker, ticker, interval);
  touchedKeys.add(key);

  const hit = getCached<CacheEntry>(key);
  if (hit) {
    return buildKalshiHistoryPayload({ ticker, seriesTicker, interval, raw: hit.raw, source: "cache", fetchedAt: hit.fetchedAt });
  }

  let entry: CacheEntry | null;
  const pending = inflight.get(key);
  if (pending) {
    entry = await pending;
  } else {
    const task = fetchCandles(seriesTicker, ticker, interval).finally(() => {
      inflight.delete(key);
    });
    inflight.set(key, task);
    entry = await task;
  }

  if (entry) {
    setCached(key, entry, TTL_MS);
    lastGood.set(key, entry);
    return buildKalshiHistoryPayload({ ticker, seriesTicker, interval, raw: entry.raw, source: "live", fetchedAt: entry.fetchedAt });
  }

  const fallback = lastGood.get(key) ?? null;
  if (fallback) {
    return buildKalshiHistoryPayload({
      ticker,
      seriesTicker,
      interval,
      raw: fallback.raw,
      source: "stale",
      fetchedAt: fallback.fetchedAt,
      notes: ["Kalshi 시계열 응답이 없어 마지막으로 받아 둔 값을 보여 줍니다."],
    });
  }
  return buildKalshiHistoryPayload({
    ticker,
    seriesTicker,
    interval,
    raw: null,
    source: "error",
    notes: ["Kalshi 시계열을 받지 못했습니다."],
    error: "history_unavailable",
  });
}

/** 테스트 전용 — 캐시·대기열·간격 상태를 초기화한다 */
export function __resetKalshiHistoryStateForTests(): void {
  for (const key of touchedKeys) deleteCached(key);
  touchedKeys.clear();
  lastGood.clear();
  inflight.clear();
  lastUpstreamAt = 0;
  gate = Promise.resolve();
}
