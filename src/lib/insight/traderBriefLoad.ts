import { spikeTriggerUrls } from "../polymarket/spikeTrigger";
import type { PolymarketMarket } from "../polymarket/types";
import { EMPTY_TRADER_RAW, pickTopMovers, type TraderIntelRaw } from "./traderBrief";
import { internalApiAuthHeaders } from "./internalApiAuth";

/**
 * 트레이더 인텔리전스 브리핑의 원재료를 사이트의 읽기 API에서 받아 온다(2026-12-19).
 *
 * 한 번의 발송에 한 번만 부른다 — 판(ko/en)은 응답을 다시 받지 않고 `buildTraderIntel`로 나눠 만든다.
 * 받아 오는 곳(전부 공개 읽기 API, 키 없음):
 *   - /api/polymarket            예측 마켓 목록(확률·24h 변화·거래대금)
 *   - /api/kalshi                같은 질문의 두 거래소 확률 차이(짝이 있으면)
 *   - /api/polymarket/evidence   상위 급변 마켓의 최근 보도(1줄 이유) — 상위 3건만
 *   - /api/polymarket/whales     보도가 없을 때 30분 안 큰손 체결(있을 때만)
 *   - /api/portwatch             해협 통과량(IMF PortWatch)
 *   - /api/eu-gas-storage        EU 가스 저장고(GIE)
 *   - /api/power-grid            영국·독일 전력 도매가(Elexon·SMARD)
 *   - /api/macro-desk            미 연준 순유동성·MOVE·하이오드 OAS
 *   - /api/dollar-liquidity      TGA·ON RRP(SORF) — 매크로 데스크를 못 읽은 날 대신
 *   - /api/treasury-auctions     미 국채 입찰 결과
 *   - /api/official-records       1등급 공식 원문(DoD·OFAC·BIS·UN·IAEA)
 *
 * 어느 하나가 실패해도 그 칸만 unavailable로 남고 나머지로 메일을 만든다 —
 * 실패를 0이나 추정치로 바꾸지 않는다.
 */

const MAIN_TIMEOUT_MS = 10_000;
const MAIN_ATTEMPTS = 2;
const DETAIL_TIMEOUT_MS = 10_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** 실패한 호출은 null — 부르는 쪽이 「받지 못함」과 「비어 있음」을 구별한다 */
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
        // 4xx는 다시 불러도 같은 답이다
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

/** 근거 응답에 보도가 「0건」이라고 적혀 있는가 — 큰손 체결을 확인하러 갈지 가른다 */
function pressEmpty(evidence: unknown): boolean {
  if (!isObj(evidence)) return true;
  const press = isObj(evidence.press) ? evidence.press : null;
  if (!press || press.match === "fallback") return false;
  const samples = Array.isArray(press.samples) ? press.samples : [];
  const total = typeof press.total === "number" ? press.total : 0;
  return samples.length === 0 && total === 0;
}

export type TraderIntelLoadOptions = {
  /** 사이트 읽기 API의 주소(끝 슬래시 무관) */
  base: string;
  now: number;
  fetchImpl: typeof fetch;
  retryDelayMs?: number;
  log?: (message: string) => void;
  /** 내부 워커→사이트 읽기 API 인증 시크릿(INGEST_CRON_SECRET). 브라우저 호출은 비운다 */
  internalApiSecret?: string | null;
};

export async function loadTraderIntelRaw(options: TraderIntelLoadOptions): Promise<TraderIntelRaw> {
  const base = options.base.replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl;
  const retryDelayMs = options.retryDelayMs ?? 500;
  const internalApiSecret = options.internalApiSecret;
  const feedLog = (message: string) => options.log?.(`trader brief: ${message}`);
  const get = (path: string) =>
    getJson(`${base}${path}`, fetchImpl, MAIN_TIMEOUT_MS, MAIN_ATTEMPTS, retryDelayMs, internalApiSecret, feedLog);

  const [polymarket, kalshi, portwatch, euGas, powerGrid, treasury, dollarLiquidity, macroDesk, officialRecords] =
    await Promise.all([
      get("/api/polymarket?topic=all&limit=20"),
      get("/api/kalshi?topic=all&limit=20"),
      get("/api/portwatch"),
      get("/api/eu-gas-storage"),
      get("/api/power-grid"),
      get("/api/treasury-auctions"),
      get("/api/dollar-liquidity"),
      get("/api/macro-desk"),
      get("/api/official-records?tier=1"),
    ]);

  const raw: TraderIntelRaw = {
    ...EMPTY_TRADER_RAW,
    polymarket,
    kalshi,
    portwatch,
    euGas,
    powerGrid,
    treasury,
    dollarLiquidity,
    macroDesk,
    officialRecords,
    evidence: {},
  };

  // 상위 급변 마켓의 1줄 이유 — 근거(최근 보도)를 먼저 보고, 보도가 비었을 때만 큰손 체결을 본다.
  const marketList = isObj(polymarket) && Array.isArray(polymarket.markets)
    ? (polymarket.markets as PolymarketMarket[]).filter(isObj)
    : [];
  const top = pickTopMovers(marketList, 3);
  await Promise.all(
    top.map(async (m) => {
      const urls = spikeTriggerUrls(m, "en");
      const evidence = await getJson(`${base}${urls.evidence}`, fetchImpl, DETAIL_TIMEOUT_MS, 1, retryDelayMs, internalApiSecret, feedLog).catch(() => null);
      let whales: unknown = null;
      if (urls.whales && pressEmpty(evidence)) {
        whales = await getJson(`${base}${urls.whales}`, fetchImpl, DETAIL_TIMEOUT_MS, 1, retryDelayMs, internalApiSecret, feedLog).catch(() => null);
      }
      raw.evidence[m.id] = { evidence, whales };
    }),
  );
  if (options.log && !isObj(polymarket)) options.log("trader brief: polymarket feed unavailable");
  return raw;
}
