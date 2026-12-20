/**
 * 실물 시장 급변(원자재·달러·미 10년물) → 보라색 상단 경보.
 *
 * `/api/stock-tickers`의 전일 대비 등락률이 기준을 넘으면 후보 하나를 고른다.
 * 같은 날 같은 방향은 한 번만 울린다(localStorage 키). 그날 처음 열었을 때도
 * 이미 기준을 넘은 움직임은 한 번 보여 주되, 새로고침할 때마다 되풀이하지 않는다.
 *
 * 없는 값을 만들지 않는다 — 등락률이 없거나 0이면 후보가 아니다.
 */

import { commodityOverlayConfig } from "@/lib/commodityPolymarketOverlay";
import { validSparkline } from "@/lib/breakingMarketLink";
import { isEnergyAssetSymbol, type EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import type { FlashAlertInput } from "@/lib/flashAlert";
import type { StockTickerItem } from "@/lib/stockTickers";

/** 전일 대비 절댓값 등락률(%)이 이 이상이면 급변으로 본다 */
export const MARKET_SURGE_THRESHOLD_PCT = 2.0;

/** 오늘 이미 울린 후보 — 날짜가 바뀌면 자연히 무시된다 */
export const MARKET_SURGE_SHOWN_KEY = "cv-market-surge-shown";

export type MarketSurgeCandidate = {
  symbol: string;
  price: number | null;
  changePercent: number;
  direction: "up" | "down";
  /** `YYYY-MM-DD:SYMBOL:up|down` */
  key: string;
  /** 같은 응답에 실려 온 일봉 스파크라인 — 점이 2개 미만이면 빈 값 */
  sparkline?: number[];
};

/** UTC 날짜 — 시세가 하루 단위 지표라 경계도 UTC로 맞춘다 */
export function marketSurgeDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function marketSurgeCandidateKey(
  symbol: string,
  direction: "up" | "down",
  now: number,
): string {
  return `${marketSurgeDayKey(now)}:${symbol}:${direction}`;
}

/**
 * 아직 울리지 않은 후보 중 절댓값 등락률이 가장 큰 하나.
 * 대상은 겹침 그래프가 있는 다섯 심볼(WTI·브렌트·금·달러 인덱스·미 10년물)뿐이다.
 * `opts.allowEnergy === false`면 에너지 심볼(WTI·브렌트)은 건너뛴다 — 동반된 확인 트리거
 * 속보가 없을 때 단순 유가 급등락이 Flash로 튀지 않게 한다.
 */
export function selectMarketSurgeCandidate(
  tickers: readonly StockTickerItem[],
  shown: ReadonlySet<string>,
  now: number = Date.now(),
  opts?: { allowEnergy?: boolean },
): MarketSurgeCandidate | null {
  const allowEnergy = opts?.allowEnergy !== false;
  let best: MarketSurgeCandidate | null = null;
  for (const ticker of tickers) {
    if (!commodityOverlayConfig(ticker.symbol)) continue;
    if (!allowEnergy && isEnergyAssetSymbol(ticker.symbol)) continue;
    const change = ticker.changePercent;
    if (change == null || !Number.isFinite(change)) continue;
    if (Math.abs(change) < MARKET_SURGE_THRESHOLD_PCT) continue;
    const direction: "up" | "down" = change > 0 ? "up" : "down";
    const key = marketSurgeCandidateKey(ticker.symbol, direction, now);
    if (shown.has(key)) continue;
    if (!best || Math.abs(change) > Math.abs(best.changePercent)) {
      const sparkline = validSparkline(ticker.sparkline);
      best = {
        symbol: ticker.symbol,
        price: ticker.price,
        changePercent: change,
        direction,
        key,
        ...(sparkline ? { sparkline } : {}),
      };
    }
  }
  return best;
}

/**
 * 급변 알림 입력. `title`은 사건 기억(중복 차단)용 키라 언어에 기대지 않는 심볼로 둔다.
 * 화면은 `marketSurge.symbol`을 언어에 맞는 이름으로 그린다.
 */
export function buildMarketSurgeInput(
  candidate: MarketSurgeCandidate,
  linked: { question: string | null; probability: number | null; url: string | null; asOf?: string | null } | null = null,
  opts?: { evidence?: readonly EnergyFlashNewsItem[] | null },
): FlashAlertInput {
  const question = linked?.question?.trim() || null;
  const probability =
    linked?.probability != null && Number.isFinite(linked.probability) ? linked.probability : null;
  const asOf = typeof linked?.asOf === "string" && linked.asOf.trim() ? linked.asOf : null;
  const sparkline = validSparkline(candidate.sparkline);
  const evidence = Array.isArray(opts?.evidence) ? opts!.evidence! : [];
  return {
    kind: "market_surge",
    title: `market surge ${candidate.symbol}`,
    source: null,
    category: null,
    ...(sparkline ? { sparkline } : {}),
    // 에너지 심볼(WTI·브렌트) 시세 급변은 «확인된 트리거 속보»를 동반할 때만 Flash로 선다
    ...(evidence.length > 0 ? { evidence } : {}),
    market: question
      ? { question, probability, change: null, url: linked?.url ?? null, ...(asOf ? { asOf } : {}) }
      : null,
    marketSurge: {
      symbol: candidate.symbol,
      price: candidate.price,
      changePercent: candidate.changePercent,
      probability,
      question,
      ...(asOf ? { probabilityAt: asOf } : {}),
    },
    lat: null,
    lng: null,
  };
}

/** 저장된 «오늘 울린» 키 목록 — 저장소가 막혀 있으면 빈 배열 */
export function loadMarketSurgeShown(): string[] {
  try {
    const raw = window.localStorage.getItem(MARKET_SURGE_SHOWN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function saveMarketSurgeShown(keys: readonly string[], keep = 30): void {
  try {
    window.localStorage.setItem(MARKET_SURGE_SHOWN_KEY, JSON.stringify(keys.slice(-keep)));
  } catch {
    // 저장이 안 되면 이번 탭에서만 한 번 울린다
  }
}
