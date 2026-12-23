import { spikeTriggerUrls } from "../polymarket/spikeTrigger";
import type { PolymarketMarket } from "../polymarket/types";
import { EMPTY_TRADER_RAW, pickTopMovers } from "./traderBrief";
import { loadTraderIntelRaw } from "./traderBriefLoad";
import { internalApiAuthHeaders } from "./internalApiAuth";
import { EMPTY_TRADER_TERMINAL_RAW, type TraderTerminalRaw } from "./traderTerminalMail";

/**
 * 개장 전 트레이더 노트의 원재료 — 기존 아침 메일 로더(`loadTraderIntelRaw`)에
 * 공개 시세(`/api/stock-tickers`)·상위 급변 마켓의 큰손 체결(`/api/polymarket/whales`)·
 * 물리 센서 스냅샷(`/api/layers/energy-anomalies` 열점·지진, `/api/gps-jam` 재밍 급증)만 더한다.
 *
 * 전부 사이트의 공개 읽기 API다 — 새 유료 API는 0원이다.
 *  - 큰손 체결은 근거 응답에 이미 들어 있으면 다시 부르지 않는다(같은 아침에 두 번 부르지 않게).
 *  - 실패한 호출은 null — 부르는 쪽이 「받지 못함」과 「비어 있음」을 가른다.
 */

const MAIN_TIMEOUT_MS = 10_000;
const MAIN_ATTEMPTS = 2;
const DETAIL_TIMEOUT_MS = 10_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

async function getJson(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  attempts: number,
  retryDelayMs: number,
  internalApiSecret?: string | null,
  log?: (message: string) => void,
): Promise<unknown | null> {
  let last: unknown = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetchImpl(url, {
        headers: { accept: "application/json", ...internalApiAuthHeaders(internalApiSecret) },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const pathname = new URL(url).pathname;
        last = new Error(`feed ${res.status} ${pathname}`);
        if (res.status < 500) {
          log?.(`feed ${res.status} ${pathname}`);
          return null;
        }
      } else {
        return await res.json();
      }
    } catch (error) {
      last = error;
    }
    if (i < attempts - 1 && retryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (i + 1)));
    }
  }
  void last;
  return null;
}

export type TraderTerminalLoadOptions = {
  /** 사이트 읽기 API의 주소(끝 슬래시 무관) */
  base: string;
  now: number;
  fetchImpl: typeof fetch;
  retryDelayMs?: number;
  log?: (message: string) => void;
  /** 내부 워커→사이트 읽기 API 인증 시크릿(INGEST_CRON_SECRET). 브라우저 호출은 비운다 */
  internalApiSecret?: string | null;
};

export async function loadTraderTerminalRaw(options: TraderTerminalLoadOptions): Promise<TraderTerminalRaw> {
  const base = options.base.replace(/\/+$/, "");
  const retryDelayMs = options.retryDelayMs ?? 500;
  const internalApiSecret = options.internalApiSecret;
  const feedLog = (message: string) => options.log?.(`trader terminal: ${message}`);

  // 센서 스냅샷은 한 번만, 8초 안에 — 느리면 그 줄만 「받지 못함」으로 비운다(아침 메일을 붙잡지 않는다).
  const SENSOR_TIMEOUT_MS = 8_000;
  const [core, stockTickers, energyAnomalies, gpsJam] = await Promise.all([
    loadTraderIntelRaw({
      base,
      now: options.now,
      fetchImpl: options.fetchImpl,
      retryDelayMs,
      log: options.log,
      internalApiSecret,
    }),
    getJson(`${base}/api/stock-tickers`, options.fetchImpl, MAIN_TIMEOUT_MS, MAIN_ATTEMPTS, retryDelayMs, internalApiSecret, feedLog),
    getJson(`${base}/api/layers/energy-anomalies`, options.fetchImpl, SENSOR_TIMEOUT_MS, 1, retryDelayMs, internalApiSecret, feedLog),
    getJson(`${base}/api/gps-jam`, options.fetchImpl, SENSOR_TIMEOUT_MS, 1, retryDelayMs, internalApiSecret, feedLog),
  ]);

  const marketsRaw = isObj(core.polymarket) && Array.isArray(core.polymarket.markets)
    ? (core.polymarket.markets as PolymarketMarket[]).filter(isObj)
    : [];
  const top = pickTopMovers(marketsRaw, 3);
  const topWhales: Record<string, unknown> = {};
  await Promise.all(
    top.map(async (market) => {
      const existing = core.evidence[market.id]?.whales;
      if (existing != null) {
        topWhales[market.id] = existing;
        return;
      }
      const urls = spikeTriggerUrls(market, "en");
      if (!urls.whales) return;
      topWhales[market.id] = await getJson(
        `${base}${urls.whales}`,
        options.fetchImpl,
        DETAIL_TIMEOUT_MS,
        1,
        retryDelayMs,
        internalApiSecret,
        feedLog,
      ).catch(() => null);
    }),
  );

  if (options.log && !isObj(stockTickers)) options.log("trader terminal: stock tickers unavailable");
  return {
    ...EMPTY_TRADER_RAW,
    ...core,
    stockTickers,
    topWhales,
    energyAnomalies,
    gpsJam,
  };
}

export { EMPTY_TRADER_TERMINAL_RAW };
