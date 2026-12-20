import type { StockTickerItem } from "@/lib/stockTickers";

/**
 * 시세가 묵었는지 가린다.
 *
 * 2026-12-20 점검에서 천연가스가 12월 8일 값인데 「전일 대비 +21.65%」로 떴다. FRED 일간 계열이
 * 며칠씩 늦게 올라오는데, 그 값이 Yahoo의 새 시세를 덮어썼고 화면은 날짜를 보지 않았다.
 * 트레이더에게는 틀린 숫자다. 그래서 날짜를 보고, 오래된 값의 등락률은 서버에서 비운다.
 *
 * 기준
 *  - 일간 값: 마지막 값 다음 날부터 오늘까지 평일이 `DAILY_STALE_WEEKDAYS`일을 넘으면 묵은 값이다.
 *    금요일 값은 주말 내내, 월·화요일까지 그대로 산다(휴장 하루를 봐준다).
 *  - 월간 값(연방기금 실효금리 등): `MONTHLY_STALE_DAYS`일.
 *  - 날짜를 모르는 값은 판정하지 않는다. 모른다고 묵었다고 적지 않는다.
 */

export const DAILY_STALE_WEEKDAYS = 2;
export const MONTHLY_STALE_DAYS = 62;

/** 월 단위로만 나오는 계열 */
const MONTHLY_SYMBOLS = new Set(["FEDFUNDS"]);

const DAY_MS = 86_400_000;

function utcDayStart(ms: number): number {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

/** "YYYY-MM-DD"(또는 ISO 시각) → 그날 UTC 0시. 못 읽으면 null */
export function asOfDayMs(asOf: string | null | undefined): number | null {
  if (!asOf) return null;
  const head = asOf.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(head)) return null;
  const ms = Date.parse(`${head}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

/** asOf 다음 날부터 오늘(UTC)까지 평일 수 */
export function weekdaysSince(asOfMs: number, nowMs: number): number {
  const from = utcDayStart(asOfMs) + DAY_MS;
  const to = utcDayStart(nowMs);
  let count = 0;
  for (let day = from; day <= to; day += DAY_MS) {
    const dow = new Date(day).getUTCDay();
    if (dow !== 0 && dow !== 6) count += 1;
  }
  return count;
}

export function isQuoteStale(
  item: Pick<StockTickerItem, "symbol" | "asOf">,
  nowMs: number = Date.now(),
): boolean {
  const day = asOfDayMs(item.asOf);
  if (day == null) return false;
  if (day > nowMs) return false;
  if (MONTHLY_SYMBOLS.has(item.symbol)) {
    return nowMs - day > MONTHLY_STALE_DAYS * DAY_MS;
  }
  return weekdaysSince(day, nowMs) > DAILY_STALE_WEEKDAYS;
}

/**
 * 묵은 값에 `stale`을 달고 등락률을 비운다. 가격·스파크라인·기준일은 그대로 둔다 —
 * 값이 있었다는 사실과 그 날짜는 보여 주되, 오늘 움직인 것처럼 보이게 하지는 않는다.
 */
export function applyQuoteFreshness<T extends StockTickerItem>(
  items: readonly T[],
  nowMs: number = Date.now(),
): T[] {
  return items.map((item) => {
    if (!isQuoteStale(item, nowMs)) {
      return item.stale ? { ...item, stale: false } : item;
    }
    return { ...item, stale: true, changePercent: null };
  });
}

/**
 * 두 값 중 어느 쪽을 쓸지. 날짜가 같거나 새 쪽 날짜를 모르면 지금 값을 지킨다.
 * FRED 일간 계열이 거래소 시세를 덮어쓰던 문제를 막는 자리다.
 */
export function isNewerQuote(
  candidateAsOf: string | null | undefined,
  currentAsOf: string | null | undefined,
): boolean {
  const candidate = asOfDayMs(candidateAsOf);
  if (candidate == null) return false;
  const current = asOfDayMs(currentAsOf);
  if (current == null) return false;
  return candidate > current;
}

/** 화면용 기준일 「12/08 기준」·「as of 12/08」. 날짜를 못 읽으면 null */
export function quoteAsOfLabel(asOf: string | null | undefined, en: boolean): string | null {
  const day = asOfDayMs(asOf);
  if (day == null) return null;
  const d = new Date(day);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return en ? `as of ${mm}/${dd}` : `${mm}/${dd} 기준`;
}
