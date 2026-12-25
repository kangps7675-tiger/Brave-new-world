import { and, gte, lte } from "drizzle-orm";
import { CHOKEPOINT_BOXES, type SampleBox } from "@/lib/aisSampling";
import { cachedFetchJson } from "@/lib/apiCache";
import { isQuoteStale, quoteAsOfLabel } from "@/lib/quoteFreshness";
import type { StockTickerItem } from "@/lib/stockTickers";
import { STOCK_TICKERS_CACHE_KEY, STOCK_TICKERS_CACHE_TTL_MS } from "@/lib/stockTickersCache";

/**
 * 우리가 받아 둔 핵심 데이터가 지금 살아 있는지 — 상태 점검의 두 번째 줄.
 *
 * 1차 출처 다섯 곳에 요청이 닿는지만 보면, 호르무즈에 배가 0척이고 천연가스가 12일 묵어도
 * 「정상」이 떴다(2026-12-20 점검). 그래서 트레이더가 매일 보는 값을 직접 잰다.
 *  - 핵심 해역 선박: 호르무즈·바브엘만데브·대만해협 상자 안에서 최근 위치가 몇 척, 가장 새 위치가 몇 분 전인가
 *  - 에너지 선물 시세: WTI·브렌트·천연가스 값의 날짜가 묵었는가
 *
 * 읽지 못하면 `unknown`으로 남긴다. 정상으로 채우지 않는다.
 */

export type FreshnessStatus = "ok" | "degraded" | "down" | "unknown";

export type DataFreshnessCheck = {
  id: string;
  kind: "ais" | "quote";
  nameKo: string;
  nameEn: string;
  status: FreshnessStatus;
  /** AIS: 최근 `AIS_FRESH_MINUTES`분 안의 위치를 가진 선박 수. 시세는 null */
  count: number | null;
  /** 가장 새 값의 시각(AIS 위치 시각, 시세 기준일). 모르면 null */
  newestAt: string | null;
  /** 화면에 붙일 한 줄 */
  detailKo: string;
  detailEn: string;
};

export type FreshnessSummary = { total: number; ok: number; degraded: number; down: number; unknown: number };

/** 상태 점검 응답이 이 신선도 때문에 늦지 않도록 각 읽기에 거는 제한 시간 */
export const FRESHNESS_READ_TIMEOUT_MS = 6_000;
/**
 * 시세 읽기 제한 시간. 서버 기억이 빈 인스턴스에서는 Yahoo·FRED·Databento(18초 제한)를 새로 부른다.
 * 6초로 끊었더니 보드에는 값이 있는데 점검은 「시세를 받지 못함」이라 했다(2026-12-20 점검).
 */
export const FRESHNESS_QUOTE_TIMEOUT_MS = 20_000;

/** 시세를 못 읽은 까닭 — 화면 문구를 가른다 */
export type QuoteReadFailure = "timeout" | "error";

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** 이 안의 위치가 하나라도 있으면 정상 */
export const AIS_FRESH_MINUTES = 60;
/** 가장 새 위치가 이보다 오래면 중단 */
export const AIS_STALE_MINUTES = 6 * 60;

/** 상태 점검에 올리는 핵심 해역 — 수집기 core 상자(workers/cron-ingest/src/aisAreas.ts)와 같다 */
export const CORE_STRAITS: ReadonlyArray<{ boxId: string; nameKo: string; nameEn: string }> = [
  { boxId: "hormuz", nameKo: "호르무즈 해협 선박", nameEn: "Strait of Hormuz vessels" },
  { boxId: "bab-el-mandeb", nameKo: "바브엘만데브(홍해 입구) 선박", nameEn: "Bab-el-Mandeb vessels" },
  { boxId: "taiwan-strait", nameKo: "대만해협 선박", nameEn: "Taiwan Strait vessels" },
];

export const CORE_QUOTES: ReadonlyArray<{ symbol: string; nameKo: string; nameEn: string }> = [
  { symbol: "CL=F", nameKo: "WTI 원유 선물", nameEn: "WTI crude futures" },
  { symbol: "BZ=F", nameKo: "브렌트유 선물", nameEn: "Brent crude futures" },
  { symbol: "NG=F", nameKo: "천연가스 선물", nameEn: "Natural gas futures" },
];

export type AisPositionRow = { timestamp: string | null; ingestedAt: string };

/** 위치 시각. 원천 시각이 없거나 못 읽으면 받아 둔 시각으로 본다(더 새로 보일 수 있어 상한으로만 쓴다) */
function positionMs(row: AisPositionRow): number | null {
  const own = row.timestamp ? Date.parse(row.timestamp) : NaN;
  const ingested = Date.parse(row.ingestedAt);
  if (Number.isFinite(own) && Number.isFinite(ingested)) return Math.min(own, ingested);
  if (Number.isFinite(own)) return own;
  return Number.isFinite(ingested) ? ingested : null;
}

function ageText(minutes: number, en: boolean): string {
  if (minutes < 1) return en ? "just now" : "방금";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return en ? `${hours}h ago` : `${hours}시간 전`;
  return en ? `${Math.floor(hours / 24)}d ago` : `${Math.floor(hours / 24)}일 전`;
}

/**
 * 0척일 때 붙이는 이유. 배가 없다는 뜻이 아니다.
 * 수집기는 재배포가 금지된 AISHub 출처를 기본으로 뺀다(workers/cron-ingest/src/openwatersAis.ts).
 * 해역에 따라 남는 지상 수신국이 적거나 없어 빈 칸이 될 수 있다.
 */
const AIS_EMPTY_NOTE_KO = " · 지상 수신국이 적고 AISHub 출처는 재배포 금지로 뺌 — 배가 없다는 뜻 아님";
const AIS_EMPTY_NOTE_EN =
  " · few ground receivers, and AISHub-sourced positions are excluded (redistribution ban) — not proof of no ships";

/** 해역 하나의 신선도 — 순수 함수(테스트가 직접 부른다) */
export function assessStraitFreshness(
  strait: { boxId: string; nameKo: string; nameEn: string },
  rows: readonly AisPositionRow[],
  nowMs: number,
): DataFreshnessCheck {
  let newest: number | null = null;
  let fresh = 0;
  for (const row of rows) {
    const at = positionMs(row);
    if (at == null || at > nowMs + 5 * 60_000) continue;
    if (newest == null || at > newest) newest = at;
    if (nowMs - at <= AIS_FRESH_MINUTES * 60_000) fresh += 1;
  }
  const base = { id: `ais-${strait.boxId}`, kind: "ais" as const, nameKo: strait.nameKo, nameEn: strait.nameEn };
  if (newest == null) {
    return {
      ...base,
      status: "down",
      count: 0,
      newestAt: null,
      detailKo: `0척 · 최근 ${AIS_STALE_MINUTES / 60}시간 위치 없음${AIS_EMPTY_NOTE_KO}`,
      detailEn: `0 vessels · no position in ${AIS_STALE_MINUTES / 60}h${AIS_EMPTY_NOTE_EN}`,
    };
  }
  const ageMin = Math.max(0, Math.floor((nowMs - newest) / 60_000));
  const status: FreshnessStatus =
    fresh > 0 ? "ok" : ageMin <= AIS_STALE_MINUTES ? "degraded" : "down";
  return {
    ...base,
    status,
    count: fresh,
    newestAt: new Date(newest).toISOString(),
    detailKo: `${fresh}척 · 가장 새 위치 ${ageText(ageMin, false)}`,
    detailEn: `${fresh} vessels · newest position ${ageText(ageMin, true)}`,
  };
}

/** 시세 하나의 신선도 — 순수 함수 */
export function assessQuoteFreshness(
  quote: { symbol: string; nameKo: string; nameEn: string },
  item: StockTickerItem | undefined,
  nowMs: number,
  failure?: QuoteReadFailure | null,
): DataFreshnessCheck {
  const base = { id: `quote-${quote.symbol}`, kind: "quote" as const, nameKo: quote.nameKo, nameEn: quote.nameEn, count: null };
  if (failure === "timeout") {
    // 원천이 비었다는 뜻이 아니다 — 점검이 기다리다 끊었다
    return {
      ...base,
      status: "unknown",
      newestAt: null,
      detailKo: "시세 응답이 늦어 이번 점검에서 확인 못함",
      detailEn: "Quote read timed out; not checked this time",
    };
  }
  if (failure === "error") {
    return { ...base, status: "unknown", newestAt: null, detailKo: "시세 원천 응답 오류", detailEn: "Quote source error" };
  }
  if (!item || item.price == null) {
    return { ...base, status: "unknown", newestAt: null, detailKo: "이 종목 시세가 응답에 없음", detailEn: "Symbol missing from quote response" };
  }
  const labelKo = quoteAsOfLabel(item.asOf, false);
  const labelEn = quoteAsOfLabel(item.asOf, true);
  const source = item.quoteSource ? ` · ${item.quoteSource === "databento" ? "CME(Databento)" : item.quoteSource === "fred" ? "FRED" : "Yahoo"}` : "";
  if (!labelKo || !labelEn) {
    return { ...base, status: "unknown", newestAt: null, detailKo: `기준일 모름${source}`, detailEn: `Date unknown${source}` };
  }
  const stale = item.stale === true || isQuoteStale(item, nowMs);
  return {
    ...base,
    status: stale ? "down" : "ok",
    newestAt: item.asOf ?? null,
    detailKo: stale ? `${labelKo} · 묵은 값${source}` : `${labelKo}${source}`,
    detailEn: stale ? `${labelEn} · stale${source}` : `${labelEn}${source}`,
  };
}

export function summarizeFreshness(checks: readonly DataFreshnessCheck[]): FreshnessSummary {
  const summary: FreshnessSummary = { total: checks.length, ok: 0, degraded: 0, down: 0, unknown: 0 };
  for (const check of checks) summary[check.status] += 1;
  return summary;
}

function unknownStrait(strait: (typeof CORE_STRAITS)[number]): DataFreshnessCheck {
  return {
    id: `ais-${strait.boxId}`,
    kind: "ais",
    nameKo: strait.nameKo,
    nameEn: strait.nameEn,
    status: "unknown",
    count: null,
    newestAt: null,
    detailKo: "선박 기록을 읽지 못함",
    detailEn: "Could not read vessel records",
  };
}

async function readStraitRows(box: SampleBox, nowMs: number): Promise<AisPositionRow[]> {
  const [{ getDb }, { aisVessels }] = await Promise.all([import("@/db"), import("@/db/schema")]);
  const db = await getDb();
  const since = new Date(nowMs - AIS_STALE_MINUTES * 60_000).toISOString();
  return db
    .select({ timestamp: aisVessels.timestamp, ingestedAt: aisVessels.ingestedAt })
    .from(aisVessels)
    .where(
      and(
        gte(aisVessels.lat, box.south),
        lte(aisVessels.lat, box.north),
        gte(aisVessels.lng, box.west),
        lte(aisVessels.lng, box.east),
        gte(aisVessels.ingestedAt, since),
      ),
    )
    .limit(3000);
}

export async function readDataFreshness(
  nowMs: number,
  deps: {
    readRows?: (box: SampleBox, nowMs: number) => Promise<AisPositionRow[]>;
    loadQuotes?: () => Promise<StockTickerItem[]>;
    quoteTimeoutMs?: number;
  } = {},
): Promise<DataFreshnessCheck[]> {
  const readRows = deps.readRows ?? readStraitRows;
  const loadQuotes =
    deps.loadQuotes ??
    (async () => {
      const { fetchStockTickers } = await import("@/lib/stockTickersFetch");
      const { data } = await cachedFetchJson(STOCK_TICKERS_CACHE_KEY, STOCK_TICKERS_CACHE_TTL_MS, fetchStockTickers);
      return data;
    });

  const straits = await Promise.all(
    CORE_STRAITS.map(async (strait) => {
      const box = CHOKEPOINT_BOXES.find((b) => b.id === strait.boxId);
      if (!box) return unknownStrait(strait);
      try {
        const rows = await withTimeout(readRows(box, nowMs), FRESHNESS_READ_TIMEOUT_MS);
        return assessStraitFreshness(strait, rows, nowMs);
      } catch {
        return unknownStrait(strait);
      }
    }),
  );

  let quotes: StockTickerItem[] | null = null;
  let failure: QuoteReadFailure | null = null;
  try {
    quotes = await withTimeout(loadQuotes(), deps.quoteTimeoutMs ?? FRESHNESS_QUOTE_TIMEOUT_MS);
  } catch (error) {
    quotes = null;
    failure = error instanceof Error && error.message === "timeout" ? "timeout" : "error";
  }
  const bySymbol = new Map((quotes ?? []).map((item) => [item.symbol, item]));
  const quoteChecks = CORE_QUOTES.map((quote) =>
    assessQuoteFreshness(quote, bySymbol.get(quote.symbol), nowMs, failure),
  );

  return [...straits, ...quoteChecks];
}
