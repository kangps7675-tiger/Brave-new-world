/**
 * Databento Historical HTTP — ohlcv-1s → 최근 60초 대비 % (초단위 SPIKE용).
 * 키 없거나 실패 시 빈 배열. 프로세스 메모리 캐시 TTL ~1s.
 */

import { getDatabentoApiKey } from "@/lib/databento/env";
import {
  databentoInstrumentForYahoo,
  DATABENTO_FUTURES_YAHOO_SYMBOLS,
  type DatabentoFuturesYahooSymbol,
} from "@/lib/databento/symbolMap";
import {
  FUTURES_LIVE_CACHE_TTL_MS,
  FUTURES_LIVE_CHANGE_WINDOW_SEC,
  FUTURES_LIVE_LOOKBACK_SEC,
} from "@/lib/databento/futuresLiveConstants";
import { tickerDisplayName } from "@/lib/stockTickers";
import {
  DATABENTO_JSON_PARAMS,
  databentoRootSymbol,
  parseDatabentoOhlcvBody,
} from "@/lib/databento/jsonRow";

export {
  FUTURES_LIVE_CHANGE_WINDOW_SEC,
  FUTURES_LIVE_LOOKBACK_SEC,
} from "@/lib/databento/futuresLiveConstants";

const HIST_URL = "https://hist.databento.com/v0/timeseries.get_range";
const FETCH_TIMEOUT_MS = 12_000;

export type FuturesLiveTicker = {
  symbol: DatabentoFuturesYahooSymbol;
  label: string;
  price: number | null;
  changePercent: number | null;
  changeWindowSec: number;
  asOf: string | null;
};

type CacheEntry = {
  at: number;
  tickers: FuturesLiveTicker[];
};

let cache: CacheEntry | null = null;
let inflight: Promise<FuturesLiveTicker[]> | null = null;

/** 가장 최근 요청이 빈 값으로 끝난 이유. 정상이면 null */
export type FuturesLiveIssue = {
  /** Databento 오류 구분(`data_end_after_available_end` 등) 또는 `http_<상태>`·`timeout`·`no_rows` */
  reason: string;
  /** HTTP 상태. 요청이 응답 전에 끝났으면 null */
  status: number | null;
  /** Databento가 알려 준 이 키로 읽을 수 있는 마지막 시각(ISO). 모르면 null */
  availableEnd: string | null;
};

let lastIssue: FuturesLiveIssue | null = null;

export function getFuturesLiveIssue(): FuturesLiveIssue | null {
  return lastIssue;
}

/** 지연이 이 안이면 사용 가능한 마지막 시각까지로 줄여 다시 묻는다(시작값) */
export const FUTURES_LIVE_MAX_CLAMP_LAG_MS = 10 * 60_000;

/**
 * 422 본문에서 구분(case)과 읽을 수 있는 마지막 시각을 꺼낸다.
 * 본문은 `{"detail":{"case":"data_end_after_available_end","message":"... available up to '2024-04-30 00:00:00+00:00'..."}}` 꼴이다.
 */
export function parseDatabentoErrorBody(text: string): { reason: string | null; availableEnd: string | null } {
  let reason: string | null = null;
  let message = text;
  try {
    const json = JSON.parse(text) as { detail?: { case?: unknown; message?: unknown } | string };
    if (json && typeof json.detail === "object" && json.detail) {
      if (typeof json.detail.case === "string") reason = json.detail.case;
      if (typeof json.detail.message === "string") message = json.detail.message;
    } else if (typeof json?.detail === "string") {
      message = json.detail;
    }
  } catch {
    // 본문이 JSON이 아니면 문자열 그대로 찾는다
  }
  const m = /available up to ['"]?(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)/.exec(message);
  let availableEnd: string | null = null;
  if (m?.[1]) {
    const iso = m[1].replace(" ", "T");
    const ms = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}Z`);
    if (Number.isFinite(ms)) availableEnd = new Date(ms).toISOString();
  }
  return { reason, availableEnd };
}

function basicAuthHeader(apiKey: string): string {
  return `Basic ${Buffer.from(`${apiKey}:`, "utf8").toString("base64")}`;
}

/** Databento 심볼(연속 "CL.c.0" 또는 실제 월물 "CLF7") → Yahoo */
export function yahooFromDatabentoSymbol(dbSymbol: string): DatabentoFuturesYahooSymbol | null {
  const bare = databentoRootSymbol(dbSymbol);
  for (const yahoo of DATABENTO_FUTURES_YAHOO_SYMBOLS) {
    const inst = databentoInstrumentForYahoo(yahoo);
    if (!inst) continue;
    if (inst.symbol === dbSymbol || inst.symbol.startsWith(`${bare}.`)) {
      return yahoo;
    }
  }
  const guess = `${bare}=F`;
  if ((DATABENTO_FUTURES_YAHOO_SYMBOLS as readonly string[]).includes(guess)) {
    return guess as DatabentoFuturesYahooSymbol;
  }
  return null;
}

type Bar = { tsMs: number; close: number };

async function fetchOhlcv1sBatch(
  apiKey: string,
  endAt: Date = new Date(),
  allowClamp = true,
): Promise<Map<DatabentoFuturesYahooSymbol, Bar[]>> {
  const byYahoo = new Map<DatabentoFuturesYahooSymbol, Bar[]>();
  const instruments = DATABENTO_FUTURES_YAHOO_SYMBOLS.map((y) => ({
    yahoo: y,
    inst: databentoInstrumentForYahoo(y),
  })).filter((x): x is { yahoo: DatabentoFuturesYahooSymbol; inst: NonNullable<ReturnType<typeof databentoInstrumentForYahoo>> } =>
    Boolean(x.inst),
  );
  if (instruments.length === 0) return byYahoo;

  const dataset = instruments[0]!.inst.dataset;
  const symbols = instruments.map((x) => x.inst.symbol).join(",");
  const end = endAt;
  const start = new Date(end.getTime() - FUTURES_LIVE_LOOKBACK_SEC * 1000);

  const body = new URLSearchParams({
    dataset,
    symbols,
    stype_in: "continuous",
    schema: "ohlcv-1s",
    ...DATABENTO_JSON_PARAMS,
    start: start.toISOString(),
    end: end.toISOString(),
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(HIST_URL, {
      method: "POST",
      headers: {
        Authorization: basicAuthHeader(apiKey),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: controller.signal,
    });
    if (!res.ok) {
      const raw = await res.text().catch(() => "");
      const detail = raw.slice(0, 160).replace(/\s+/g, " ");
      console.warn(`[databento] ohlcv-1s HTTP ${res.status} ${detail}`);
      const parsed = parseDatabentoErrorBody(raw);
      const lagMs = parsed.availableEnd ? Date.now() - Date.parse(parsed.availableEnd) : null;
      // 읽을 수 있는 끝이 몇 분 안으로 가까우면 그 시각까지로 줄여 한 번 더 묻는다
      if (
        allowClamp &&
        res.status === 422 &&
        parsed.availableEnd &&
        lagMs != null &&
        lagMs >= 0 &&
        lagMs <= FUTURES_LIVE_MAX_CLAMP_LAG_MS
      ) {
        return fetchOhlcv1sBatch(apiKey, new Date(parsed.availableEnd), false);
      }
      lastIssue = {
        reason: parsed.reason ?? `http_${res.status}`,
        status: res.status,
        availableEnd: parsed.availableEnd,
      };
      return byYahoo;
    }

    for (const row of parseDatabentoOhlcvBody(await res.text())) {
      const yahoo = row.symbol ? yahooFromDatabentoSymbol(row.symbol) : null;
      if (!yahoo) continue;
      const list = byYahoo.get(yahoo) ?? [];
      list.push({ tsMs: row.tsMs, close: row.close });
      byYahoo.set(yahoo, list);
    }
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    console.warn(`[databento] ohlcv-1s ${aborted ? "timeout" : "request failed"}`);
    lastIssue = { reason: aborted ? "timeout" : "request_failed", status: null, availableEnd: null };
    return byYahoo;
  } finally {
    clearTimeout(timer);
  }

  for (const [k, bars] of byYahoo) {
    bars.sort((a, b) => a.tsMs - b.tsMs);
    byYahoo.set(k, bars);
  }
  return byYahoo;
}

function changeOverWindow(bars: Bar[], windowSec: number): {
  price: number | null;
  changePercent: number | null;
  asOf: string | null;
} {
  if (bars.length === 0) return { price: null, changePercent: null, asOf: null };
  const latest = bars[bars.length - 1]!;
  const targetTs = latest.tsMs - windowSec * 1000;
  let baseline = bars[0]!;
  for (let i = bars.length - 1; i >= 0; i -= 1) {
    const b = bars[i]!;
    if (b.tsMs <= targetTs) {
      baseline = b;
      break;
    }
  }
  // 창보다 짧은 시리즈면 첫 봉 대비
  const changePercent =
    baseline.close !== 0
      ? ((latest.close - baseline.close) / baseline.close) * 100
      : null;
  return {
    price: latest.close,
    changePercent,
    asOf: new Date(latest.tsMs).toISOString(),
  };
}

async function loadFuturesLiveTickers(): Promise<FuturesLiveTicker[]> {
  const apiKey = getDatabentoApiKey();
  if (!apiKey) return [];

  lastIssue = null;
  const byYahoo = await fetchOhlcv1sBatch(apiKey);
  if (byYahoo.size === 0 && !lastIssue) {
    lastIssue = { reason: "no_rows", status: 200, availableEnd: null };
  }
  const out: FuturesLiveTicker[] = [];
  for (const yahoo of DATABENTO_FUTURES_YAHOO_SYMBOLS) {
    const bars = byYahoo.get(yahoo) ?? [];
    const { price, changePercent, asOf } = changeOverWindow(
      bars,
      FUTURES_LIVE_CHANGE_WINDOW_SEC,
    );
    out.push({
      symbol: yahoo,
      label: tickerDisplayName(yahoo, "en"),
      price,
      changePercent,
      changeWindowSec: FUTURES_LIVE_CHANGE_WINDOW_SEC,
      asOf,
    });
  }
  return out;
}

/** 캐시+인플라이트 합친 초단위 선물 스냅샷 */
export async function fetchFuturesLiveTickersCached(): Promise<FuturesLiveTicker[]> {
  const now = Date.now();
  if (cache && now - cache.at < FUTURES_LIVE_CACHE_TTL_MS) {
    return cache.tickers;
  }
  if (inflight) return inflight;

  inflight = loadFuturesLiveTickers()
    .then((tickers) => {
      cache = { at: Date.now(), tickers };
      return tickers;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}
