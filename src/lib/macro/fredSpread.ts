import { getCached, setCached } from "@/lib/apiCache";
import { buildYieldSpreadSignal, parseFredCsv, type FredObservation } from "@/lib/macro/fredCsv";
import type { YieldSpreadFailure, YieldSpreadSignal } from "@/lib/macro/types";

/**
 * FRED CSV(키 없음)에서 미국 장단기 금리차와 정책금리 상단을 읽어 둔다.
 *
 * `api.stlouisfed.org`는 키가 있어야 하고 이미 `fred.ts`가 원자재·달러·금리 보완에 쓴다.
 * 여기서는 키 없이 열리는 `fredgraph.csv`만 쓴다. 응답이 200KB 안팎이라(1976년부터 전체)
 * 인스턴스 메모리에 3시간 둔다. 실패하면 마지막으로 받은 값을 `stale`로 다시 쓴다.
 *
 * 값을 못 받았을 때 화면은 금리차 칸을 비운다. 0으로 채우거나 어제 값을 오늘로 적지 않는다.
 */

const FRED_CSV_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv";
const FRED_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const FETCH_TIMEOUT_MS = 10_000;

/** 10년물 - 2년물 */
export const T10Y2Y_SERIES = "T10Y2Y";
/** 연방기금 목표 상단 (일간) */
export const DFEDTARU_SERIES = "DFEDTARU";

const SPREAD_TTL_MS = 3 * 60 * 60_000;
const SPREAD_CACHE_KEY = "macro:fred:t10y2y:v1";
const ANCHOR_TTL_MS = 6 * 60 * 60_000;
const ANCHOR_CACHE_KEY = "macro:fred:dfedtaru:v1";

let lastGoodSpread: YieldSpreadSignal | null = null;
let lastGoodAnchor: { rate: number; date: string } | null = null;

async function fetchCsv(seriesId: string, options?: { cosd?: string }): Promise<FredObservation[]> {
  const params = new URLSearchParams({ id: seriesId });
  if (options?.cosd) params.set("cosd", options.cosd);
  const res = await fetch(`${FRED_CSV_URL}?${params.toString()}`, {
    headers: { Accept: "text/csv", "User-Agent": FRED_UA },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`FRED CSV HTTP ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  // 없는 series는 200 HTML이 아니라 404 HTML이다. 그래도 HTML이 오면 값이 아니다
  if (!type.includes("csv")) throw new Error(`FRED CSV가 아닌 응답: ${type || "content-type 없음"}`);
  const text = await res.text();
  return parseFredCsv(text, seriesId).observations;
}

export function resetFredCachesForTest(): void {
  lastGoodSpread = null;
  lastGoodAnchor = null;
}

/**
 * T10Y2Y 최신값·직전값·상태. 실패하면 마지막 정상값(stale) 또는 실패 사유.
 */
export async function loadYieldSpread(): Promise<YieldSpreadSignal | YieldSpreadFailure> {
  const hit = getCached<YieldSpreadSignal>(SPREAD_CACHE_KEY);
  if (hit) return hit;
  try {
    const observations = await fetchCsv(T10Y2Y_SERIES);
    const signal = buildYieldSpreadSignal(observations, {
      seriesId: T10Y2Y_SERIES,
      historyLength: 90,
    });
    setCached(SPREAD_CACHE_KEY, signal, SPREAD_TTL_MS);
    lastGoodSpread = signal;
    return signal;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "FRED 금리차를 받지 못했습니다";
    if (lastGoodSpread) return { ...lastGoodSpread, stale: true };
    return { ok: false, reason, stale: false };
  }
}

/**
 * 연준 목표금리 상단. 금리 경로 그림의 출발점으로만 쓴다.
 * 못 받으면 null이고 그림은 변화량(bp)만 보여 준다.
 */
export async function loadPolicyRateAnchor(): Promise<{ rate: number; date: string } | null> {
  const hit = getCached<{ rate: number; date: string }>(ANCHOR_CACHE_KEY);
  if (hit) return hit;
  try {
    // 1년이면 충분하다. 레벨은 회의가 있을 때만 바뀐다
    const cosd = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
    const observations = await fetchCsv(DFEDTARU_SERIES, { cosd });
    const latest = observations[observations.length - 1];
    if (!latest) return lastGoodAnchor;
    const anchor = { rate: latest.value, date: latest.date };
    setCached(ANCHOR_CACHE_KEY, anchor, ANCHOR_TTL_MS);
    lastGoodAnchor = anchor;
    return anchor;
  } catch {
    return lastGoodAnchor;
  }
}
