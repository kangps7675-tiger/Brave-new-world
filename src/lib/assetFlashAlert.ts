/**
 * 개별 자산 급등락 Flash — 폴리마켓 확률이 아니라 «자산 자체»의 움직임을 상단 경보로.
 *
 * 대상은 `/api/stock-tickers`가 이미 받아 오는 무료 시세뿐이다(추가 유료 API 0원):
 * 원유·가스·금속, 반도체(TSMC·엔비디아·반도체 ETF), 방산주, 원/달러 등 환율, 주요 지수.
 *
 * 두 갈래로 본다.
 *  - 전일 대비(daily): 기존 실물시장 급변(±2%)과 같은 축. 자산 묶음마다 문턱을 다르게 둔다
 *    (환율 0.6~0.8%, 반도체·방산주 3%, 원자재 2%). 변동성이 다른 자산에 같은 %를 쓰면 환율은
 *    늘 울리고 주식은 거의 안 운다.
 *  - 직전 관측 대비(short): 앞번 폴링에서 본 가격과 견줘 문턱 이상 움직였을 때. 서버 캐시가
 *    길어 자주 바뀌지 않으므로 «바뀐 순간»만 잡는다.
 *
 * 중복·쿨다운
 *  - 같은 날 같은 자산·같은 방향은 한 번(기존 marketSurgeAlert와 같은 날짜 키).
 *  - 같은 자산은 방향이 바뀌어도 30분 안에는 다시 울리지 않는다(쿨다운).
 *  - 한 번의 폴링에서 후보는 가장 센 하나만 올린다 — 시장이 넓게 움직일 때 배너가 줄을 서지 않게.
 *
 * 없는 값을 만들지 않는다 — 등락률이 없거나 0, 가격이 없으면 후보가 아니다.
 */

import { commodityOverlayConfig } from "@/lib/commodityPolymarketOverlay";
import { validSparkline } from "@/lib/breakingMarketLink";
import { isCoreCompanyTicker } from "@/lib/companyNewsCore";
import { EQUITY_DAY_MOVE_THRESHOLD, evaluateEquityMove, equityMoveReadingOf } from "@/lib/markets/equityMoveFilter";
import type { EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import type { FlashAlertInput } from "@/lib/flashAlert";
import { tickerChangeTone, type StockTickerItem } from "@/lib/stockTickers";

export type AssetFlashClass =
  | "energy"
  | "metals"
  | "semis"
  | "defense"
  | "drone"
  | "cyber"
  | "uranium"
  | "agri"
  | "fx"
  | "index"
  | "rates"
  | "credit"
  | "banks"
  | "china-tech"
  | "nuclear-power"
  | "shipbuilding"
  | "grid-infra"
  | "comms";

export type AssetFlashRule = {
  symbol: string;
  cls: AssetFlashClass;
  /** 전일 대비 절댓값 문턱(%) */
  dailyPct: number;
  /** 직전 관측 대비 절댓값 문턱(%) */
  tickPct: number;
};

const ENERGY: AssetFlashRule[] = [
  { symbol: "CL=F", cls: "energy", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "BZ=F", cls: "energy", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "NG=F", cls: "energy", dailyPct: 2.5, tickPct: 1.0 },
  { symbol: "HO=F", cls: "energy", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "LNG", cls: "energy", dailyPct: 2.5, tickPct: 1.0 },
  { symbol: "RB=F", cls: "energy", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "^OVX", cls: "energy", dailyPct: 5.0, tickPct: 2.0 },
];

const METALS: AssetFlashRule[] = [
  { symbol: "GC=F", cls: "metals", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "SI=F", cls: "metals", dailyPct: 3.0, tickPct: 1.0 },
  { symbol: "HG=F", cls: "metals", dailyPct: 2.5, tickPct: 1.0 },
  { symbol: "PL=F", cls: "metals", dailyPct: 3.0, tickPct: 1.0 },
  { symbol: "PA=F", cls: "metals", dailyPct: 3.0, tickPct: 1.0 },
  { symbol: "^GVZ", cls: "metals", dailyPct: 5.0, tickPct: 2.0 },
  { symbol: "ALB", cls: "metals", dailyPct: 4.5, tickPct: 1.6 },
  { symbol: "FCX", cls: "metals", dailyPct: 3.5, tickPct: 1.4 },
];

const SEMIS: AssetFlashRule[] = [
  { symbol: "TSM", cls: "semis", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "NVDA", cls: "semis", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "SMH", cls: "semis", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "ASML", cls: "semis", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "005930.KS", cls: "semis", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "000660.KS", cls: "semis", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "LRCX", cls: "semis", dailyPct: 3.5, tickPct: 1.4 },
];

const DEFENSE: AssetFlashRule[] = [
  { symbol: "ITA", cls: "defense", dailyPct: 2.5, tickPct: 1.0 },
  { symbol: "LMT", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "RTX", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "NOC", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "GD", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "012450.KS", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "047810.KS", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "LHX", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "RHM.DE", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "BA.L", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "BWXT", cls: "defense", dailyPct: 3.0, tickPct: 1.2 },
];

/** 드론·AI 전장 — 변동성이 커서 주식 문턱보다 넓게 잡는다 */
const DRONE: AssetFlashRule[] = [
  { symbol: "AVAV", cls: "drone", dailyPct: 5.0, tickPct: 1.8 },
  { symbol: "KTOS", cls: "drone", dailyPct: 5.0, tickPct: 1.8 },
  { symbol: "PLTR", cls: "drone", dailyPct: 5.0, tickPct: 1.8 },
  { symbol: "RKLB", cls: "drone", dailyPct: 5.0, tickPct: 1.8 },
];

/** 사이버보안 — 해킹·전력·BGP 사건과 함께 보는 산업군 참고 티커 */
const CYBER: AssetFlashRule[] = [
  { symbol: "CRWD", cls: "cyber", dailyPct: 4.0, tickPct: 1.5 },
  { symbol: "PANW", cls: "cyber", dailyPct: 4.0, tickPct: 1.5 },
];

/** 우라늄·희토류·비료 — 공급망·수출통제 사안 */
const URANIUM: AssetFlashRule[] = [
  { symbol: "CCJ", cls: "uranium", dailyPct: 4.0, tickPct: 1.5 },
  { symbol: "URA", cls: "uranium", dailyPct: 4.0, tickPct: 1.5 },
  { symbol: "MP", cls: "uranium", dailyPct: 5.0, tickPct: 1.8 },
  { symbol: "MOS", cls: "agri", dailyPct: 4.0, tickPct: 1.5 },
];

const FX: AssetFlashRule[] = [
  { symbol: "KRW=X", cls: "fx", dailyPct: 0.8, tickPct: 0.8 },
  { symbol: "JPY=X", cls: "fx", dailyPct: 0.8, tickPct: 0.8 },
  { symbol: "DX-Y.NYB", cls: "fx", dailyPct: 0.6, tickPct: 0.6 },
  { symbol: "CNY=X", cls: "fx", dailyPct: 0.5, tickPct: 0.5 },
  { symbol: "TWD=X", cls: "fx", dailyPct: 0.6, tickPct: 0.6 },
  { symbol: "EURUSD=X", cls: "fx", dailyPct: 0.6, tickPct: 0.6 },
  { symbol: "GBPUSD=X", cls: "fx", dailyPct: 0.6, tickPct: 0.6 },
  { symbol: "CHF=X", cls: "fx", dailyPct: 0.6, tickPct: 0.6 },
  { symbol: "AUDUSD=X", cls: "fx", dailyPct: 0.8, tickPct: 0.8 },
];

const INDEX: AssetFlashRule[] = [
  { symbol: "^KS11", cls: "index", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "^TWII", cls: "index", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "^N225", cls: "index", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "^GSPC", cls: "index", dailyPct: 1.5, tickPct: 0.6 },
  { symbol: "^IXIC", cls: "index", dailyPct: 2.0, tickPct: 0.8 },
  { symbol: "^VIX", cls: "index", dailyPct: 8.0, tickPct: 3.0 },
];

/** 중국 대표 전략기업 — 홍콩·미국 ADR 변동성에 맞춘 문턱 */
const CHINA_TECH: AssetFlashRule[] = [
  { symbol: "BABA", cls: "china-tech", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "BIDU", cls: "china-tech", dailyPct: 4.0, tickPct: 1.5 },
  { symbol: "0700.HK", cls: "china-tech", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "0981.HK", cls: "china-tech", dailyPct: 4.0, tickPct: 1.5 },
  { symbol: "1211.HK", cls: "china-tech", dailyPct: 4.0, tickPct: 1.5 },
  { symbol: "0883.HK", cls: "china-tech", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "FXI", cls: "china-tech", dailyPct: 2.0, tickPct: 0.8 },
];

/** 원전·SMR·조선·전력망·위성·광네트워크 — 산업군 참고 티커 */
const STRATEGIC_INDUSTRY: AssetFlashRule[] = [
  { symbol: "CEG", cls: "nuclear-power", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "VST", cls: "nuclear-power", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "SMR", cls: "nuclear-power", dailyPct: 6.0, tickPct: 2.0 },
  { symbol: "HII", cls: "shipbuilding", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "329180.KS", cls: "shipbuilding", dailyPct: 3.5, tickPct: 1.4 },
  { symbol: "042660.KS", cls: "shipbuilding", dailyPct: 3.5, tickPct: 1.4 },
  { symbol: "GEV", cls: "grid-infra", dailyPct: 3.5, tickPct: 1.4 },
  { symbol: "ETN", cls: "grid-infra", dailyPct: 2.5, tickPct: 1.0 },
  { symbol: "PWR", cls: "grid-infra", dailyPct: 3.0, tickPct: 1.2 },
  { symbol: "VRT", cls: "grid-infra", dailyPct: 4.0, tickPct: 1.5 },
  { symbol: "IRDM", cls: "comms", dailyPct: 3.5, tickPct: 1.4 },
  { symbol: "CIEN", cls: "comms", dailyPct: 4.0, tickPct: 1.5 },
];

/** 채권·인플레·신용 — ETF는 일간 변동이 작아 문턱을 낮춘다 */
const RATES_CREDIT: AssetFlashRule[] = [
  { symbol: "TLT", cls: "rates", dailyPct: 1.5, tickPct: 0.5 },
  { symbol: "TIP", cls: "rates", dailyPct: 0.8, tickPct: 0.3 },
  { symbol: "HYG", cls: "credit", dailyPct: 1.2, tickPct: 0.4 },
  { symbol: "KRE", cls: "banks", dailyPct: 2.5, tickPct: 0.8 },
  { symbol: "GS", cls: "banks", dailyPct: 3.0, tickPct: 1.0 },
];

export const ASSET_FLASH_RULES: readonly AssetFlashRule[] = [
  ...ENERGY,
  ...METALS,
  ...SEMIS,
  ...DEFENSE,
  ...DRONE,
  ...CYBER,
  ...URANIUM,
  ...FX,
  ...INDEX,
  ...RATES_CREDIT,
  ...CHINA_TECH,
  ...STRATEGIC_INDUSTRY,
];

const RULE_BY_SYMBOL = new Map(ASSET_FLASH_RULES.map((rule) => [rule.symbol, rule]));

export function assetFlashRule(symbol: string): AssetFlashRule | null {
  return RULE_BY_SYMBOL.get(symbol) ?? null;
}

/** 같은 자산은 방향이 바뀌어도 이 시간 안에는 다시 울리지 않는다 */
export const ASSET_FLASH_COOLDOWN_MS = 30 * 60_000;
/** 저장소에 남기는 «울린» 기록 상한 */
export const ASSET_FLASH_MEMORY_MAX = 80;
export const ASSET_FLASH_SHOWN_KEY = "cv-asset-flash-shown-v1";

export function assetFlashDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function assetFlashShownKey(symbol: string, direction: "up" | "down", now: number): string {
  return `${assetFlashDayKey(now)}:${symbol}:${direction}`;
}

export type AssetFlashMemoryEntry = { key: string; symbol: string; at: number };

export type AssetFlashCandidate = {
  symbol: string;
  price: number | null;
  /** 알림에 실리는 등락률(%) — basis가 daily면 전일 대비, short면 직전 관측 대비 */
  changePercent: number;
  /** 전일 대비 등락률(%) — 있으면 함께 적는다 */
  dailyChangePercent: number | null;
  direction: "up" | "down";
  basis: "daily" | "short";
  /** 같은 날 같은 자산·방향 중복을 막는 키 */
  key: string;
  sparkline?: number[];
  /** 클수록 앞에 — 문턱 대비 몇 배 움직였나 */
  score: number;
};

/**
 * 아직 울리지 않은 후보 중 가장 센 하나.
 * `prevPrices`는 직전 폴링에서 본 심볼별 가격이다(없으면 단기 변동은 보지 않는다).
 * `opts.allowEnergy === false`면 에너지 자산(원유·가스·정유·OVX 등)을 후보에서 빼고 고른다 —
 * 동반된 확인 트리거 속보가 없을 때 에너지 시세 급등락이 다른 자산 후보를 가로채지 않게 한다.
 */
export function selectAssetFlashCandidate(
  tickers: readonly StockTickerItem[],
  memory: readonly AssetFlashMemoryEntry[],
  now: number = Date.now(),
  prevPrices: Readonly<Record<string, number>> = {},
  opts?: { allowEnergy?: boolean },
): AssetFlashCandidate | null {
  const allowEnergy = opts?.allowEnergy !== false;
  const seenKeys = new Set(memory.map((entry) => entry.key));
  const lastBySymbol = new Map<string, number>();
  for (const entry of memory) {
    const prev = lastBySymbol.get(entry.symbol);
    if (prev == null || entry.at > prev) lastBySymbol.set(entry.symbol, entry.at);
  }

  let best: AssetFlashCandidate | null = null;
  for (const ticker of tickers) {
    const rule = assetFlashRule(ticker.symbol);
    if (!rule) continue;
    if (!allowEnergy && rule.cls === "energy") continue;
    const change = ticker.changePercent;
    if (change == null || !Number.isFinite(change) || change === 0) continue;
    const price = typeof ticker.price === "number" && Number.isFinite(ticker.price) && ticker.price > 0 ? ticker.price : null;

    const coreEquity = isCoreCompanyTicker(ticker.symbol);
    const dailyHit = Math.abs(change) >= rule.dailyPct;
    const prev = prevPrices[ticker.symbol];
    let tickPct: number | null = null;
    if (price != null && typeof prev === "number" && Number.isFinite(prev) && prev > 0) {
      tickPct = ((price - prev) / prev) * 100;
    }
    // 환율은 직전 폴링 대비 0.2~0.3% 변동이 일중 정상 흐름 안이다 — short(직전 관측 대비)는 쓰지 않고 전일 대비만 본다.
    let shortHit = rule.cls !== "fx" && tickPct != null && Math.abs(tickPct) >= rule.tickPct;

    // 핵심 기업 주식 23개사(방산·반도체·에너지·해운) — 자잘한 단기 등락 신호를 무시한다.
    // 일간 |1d| ≥ 4.0% 급등락일 때만 알림 후보이고, 직전 관측 대비(short) 단기 변동은 보지 않는다.
    // 장기 추세(|1m| ≥ 15% · |3m| ≥ 25%)는 [기업] 탭 「주목 변동」 목록에서 따로 보여 준다.
    let coreDayHit = dailyHit;
    if (coreEquity) {
      coreDayHit = evaluateEquityMove(ticker.symbol, equityMoveReadingOf(ticker)).dayMove;
      shortHit = false;
    }
    if (!coreDayHit && !shortHit) continue;

    // 전일 대비가 문턱을 넘었으면 그쪽을 대표 등락률로 쓴다(더 오래 남는 사실).
    const basis: "daily" | "short" = coreDayHit ? "daily" : "short";
    const move = basis === "daily" ? change : (tickPct as number);
    const direction: "up" | "down" = move > 0 ? "up" : "down";
    const key = assetFlashShownKey(ticker.symbol, direction, now);
    if (seenKeys.has(key)) continue;

    const last = lastBySymbol.get(ticker.symbol);
    if (last != null && now - last < ASSET_FLASH_COOLDOWN_MS) continue;

    // 핵심 기업 주식의 일간 문턱은 4.0% — 묶음 문턱(3%)이 아니라 실제 발동 문턱으로 점수를 낸다
    const dailyDenominator = coreEquity
      ? Math.max(rule.dailyPct, EQUITY_DAY_MOVE_THRESHOLD)
      : rule.dailyPct;
    const score = basis === "daily" ? Math.abs(change) / dailyDenominator : Math.abs(move) / rule.tickPct;
    if (!best || score > best.score) {
      const sparkline = validSparkline(ticker.sparkline);
      best = {
        symbol: ticker.symbol,
        price,
        changePercent: move,
        dailyChangePercent: change,
        direction,
        basis,
        key,
        ...(sparkline ? { sparkline } : {}),
        score,
      };
    }
  }
  return best;
}

/**
 * 급등락 알림 입력. `title`은 사건 기억(중복 차단)용 키라 언어에 기대지 않는 심볼로 둔다.
 * 화면은 `marketSurge.symbol`을 언어에 맞는 이름으로, 인사이트 줄은 `flashBannerInsight`가 만든다.
 */
export function buildAssetFlashInput(
  candidate: AssetFlashCandidate,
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
    title: `asset flash ${candidate.symbol} ${candidate.direction}`,
    source: null,
    category: null,
    ...(sparkline ? { sparkline } : {}),
    // 에너지 자산 시세 급등락은 «확인된 트리거 속보»를 동반할 때만 Flash로 선다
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
      basis: candidate.basis,
      dailyChangePercent: candidate.dailyChangePercent,
    },
    lat: null,
    lng: null,
  };
}

export function loadAssetFlashMemory(): AssetFlashMemoryEntry[] {
  try {
    const raw = window.localStorage.getItem(ASSET_FLASH_SHOWN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const out: AssetFlashMemoryEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as { key?: unknown; symbol?: unknown; at?: unknown };
      if (typeof rec.key !== "string" || typeof rec.at !== "number" || !Number.isFinite(rec.at)) continue;
      const symbol = typeof rec.symbol === "string" ? rec.symbol : rec.key.split(":")[1] ?? "";
      out.push({ key: rec.key, symbol, at: rec.at });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveAssetFlashMemory(entries: readonly AssetFlashMemoryEntry[], now: number = Date.now()): void {
  try {
    // 하루 지난 기록은 버린다 — 저장소가 무한히 자라지 않게.
    const fresh = entries.filter((entry) => now - entry.at < 26 * 3_600_000).slice(-ASSET_FLASH_MEMORY_MAX);
    window.localStorage.setItem(ASSET_FLASH_SHOWN_KEY, JSON.stringify(fresh));
  } catch {
    // 저장이 안 되면 이번 탭에서만 한 번 울린다
  }
}

/** 이 자산이 겹침 차트(원자재×폴리마켓) 대상인지 — 맞으면 그 차트를, 아니면 자산 상세 카드를 연다 */
export function assetHasOverlayChart(symbol: string): boolean {
  return Boolean(commodityOverlayConfig(symbol));
}

export { tickerChangeTone };
