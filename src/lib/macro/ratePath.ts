import { yesPriceOf, type GammaEvent, type GammaMarket } from "@/lib/polymarket/markets";
import type { RatePathOutcome, RatePathWindow } from "@/lib/macro/types";

/**
 * 폴리마켓의 연준 회의 시장 → 금리 경로.
 *
 * "Fed Decision in January?" 사건에는 회의 하나의 결과가 여러 마켓으로 붙어 있다
 * (`25 bps increase` · `No change` · `25 bps decrease` …). 각 마켓의 Yes 가격이 시장이 매긴
 * 그 결과의 확률이고, 결과마다 기준금리 변화(bp)를 붙일 수 있다. 그러면 회의 하나의 확률
 * 분포가 되고, 그 분포에서 기대 변화(확률 가중 평균)와 중앙값을 바로 뽑을 수 있다.
 *
 * 지어내는 값은 없다. 결과 이름에서 bp를 못 읽거나 Yes 가격이 없는 마켓은 빼고, 남은 결과가
 * 둘 미만이면 그 회의는 버린다. 사건 이름이 `Fed Decision in <달>?` 꼴이 아니면
 * (`Fed decisions (Oct-Jan)` 같은 조합 베팅) 손대지 않는다.
 */

/** Gamma 응답 중 우리가 더 읽는 필드 — 원본 타입은 아직 이 칸을 모른다 */
export type RateGammaMarket = GammaMarket & { groupItemTitle?: string };
export type RateGammaEvent = Omit<GammaEvent, "markets"> & { markets?: RateGammaMarket[] };

const RATE_DECISION_TITLE_RE = /^fed\s+decision\s+in\s+([a-z]+)\s*\??$/i;
const MONTH_WORDS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
] as const;

/** "50+ bps increase" → 50, "25 bps increase" → 25, "No change" → 0 */
export function rateOutcomeBps(label: string | null | undefined): number | null {
  if (!label) return null;
  const text = label.trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) return null;
  if (/^(no change|hold|holds|unchanged|no change in rates)$/.test(text)) return 0;

  const match = text.match(/^(\d+)\s*\+?\s*bps\s+(increase|hike|raise|decrease|cut|drop)\b/);
  if (!match) return null;
  const magnitude = Number(match[1]);
  if (!Number.isFinite(magnitude) || magnitude <= 0) return null;
  const direction = /increase|hike|raise/.test(match[2]!) ? 1 : -1;
  return direction * magnitude;
}

/** 결과 이름이 비었을 때 질문에서 읽는다 — "…increase interest rates by 25 bps after…" */
export function rateOutcomeBpsFromQuestion(question: string | null | undefined): number | null {
  if (!question) return null;
  const text = question.toLowerCase();
  if (/no change in (?:fed )?interest rates/.test(text)) return 0;
  const match = text.match(/by\s+(\d+)\s*\+?\s*bps/);
  if (!match) return null;
  const magnitude = Number(match[1]);
  if (!Number.isFinite(magnitude) || magnitude <= 0) return null;
  if (/decreas|cut|lower/.test(text)) return -magnitude;
  if (/increas|hike|rais/.test(text)) return magnitude;
  return null;
}

/**
 * 마감 시각 → 결정일(미 동부 날짜).
 *
 * 폴리마켓은 회의 결과를 미국 동부 저녁에 마감 처리한다. 그래서 마감 ISO의 UTC 날짜는
 * 결정일과 하루 어긋날 때가 있고(1월 회의: 결정 1/27 · 마감 1/28 04:59Z), 같은 날 23:59Z로
 * 찍을 때도 있다. 동부 날짜로 옮기면 둘 다 결정일이 된다.
 */
export function decisionDateFromEndDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  try {
    // en-CA는 YYYY-MM-DD로 나온다
    const formatted = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(ts));
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
  } catch {
    // 시간대 데이터가 없는 런타임이면 UTC 날짜로 둔다
  }
  return new Date(ts).toISOString().slice(0, 10);
}

function utcDayMs(date: string): number | null {
  const ts = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ts) ? ts : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** 결과 확률들을 정규화하고 기대 변화·중앙값을 낸다 */
export function summarizeDistribution(outcomes: readonly { bps: number; probability: number }[]): {
  expectedBps: number;
  medianBps: number;
  sum: number;
} {
  const sum = outcomes.reduce((acc, outcome) => acc + outcome.probability, 0);
  if (sum <= 0) return { expectedBps: 0, medianBps: 0, sum: 0 };
  const sorted = [...outcomes].sort((a, b) => a.bps - b.bps);
  let expected = 0;
  for (const outcome of sorted) expected += (outcome.probability / sum) * outcome.bps;
  let cumulative = 0;
  let median = sorted[sorted.length - 1]!.bps;
  for (const outcome of sorted) {
    cumulative += outcome.probability / sum;
    if (cumulative >= 0.5) {
      median = outcome.bps;
      break;
    }
  }
  return { expectedBps: Math.round(expected * 10) / 10, medianBps: median, sum };
}

/** 사건 하나 → 금리 경로 한 칸. 회의 시장이 아니면 null */
export function toRatePathWindow(event: RateGammaEvent, nowMs: number): RatePathWindow | null {
  if (event.closed === true || event.active === false) return null;
  const title = event.title?.trim() ?? "";
  const titleMatch = title.match(RATE_DECISION_TITLE_RE);
  if (!titleMatch) return null;
  const monthWord = (titleMatch[1] ?? "").toLowerCase();
  // 달 이름이 붙은 회의 시장만 받는다 ("Fed decisions (Oct-Jan)" 같은 조합 베팅은 뺀다)
  if (!MONTH_WORDS.includes(monthWord as (typeof MONTH_WORDS)[number])) return null;

  const byBps = new Map<number, RatePathOutcome>();
  const endDates: string[] = [];
  for (const market of event.markets ?? []) {
    if (market.closed === true || market.active === false) continue;
    const price = yesPriceOf(market);
    if (price == null) continue;
    const bps =
      rateOutcomeBps(market.groupItemTitle) ?? rateOutcomeBpsFromQuestion(market.question);
    if (bps == null) continue;
    const previous = byBps.get(bps);
    if (previous && previous.rawProbability >= price) continue;
    byBps.set(bps, {
      label: (market.groupItemTitle ?? market.question ?? "Yes").trim(),
      bps,
      probability: price,
      rawProbability: price,
      question: (market.question ?? title).trim(),
    });
  }
  if (byBps.size < 2) return null;

  const raw = [...byBps.values()].sort((a, b) => a.bps - b.bps);
  const { expectedBps, medianBps, sum } = summarizeDistribution(
    raw.map((outcome) => ({ bps: outcome.bps, probability: outcome.rawProbability })),
  );
  if (sum <= 0) return null;
  const outcomes = raw.map((outcome) => ({
    ...outcome,
    probability: Math.round((outcome.rawProbability / sum) * 10_000) / 10_000,
  }));

  const eventEnd = event.endDate ? Date.parse(event.endDate) : Number.NaN;
  if (Number.isFinite(eventEnd)) endDates.push(new Date(eventEnd).toISOString());
  for (const market of event.markets ?? []) {
    const iso = market.endDate ?? market.endDateIso;
    if (!iso) continue;
    const ts = Date.parse(iso);
    if (Number.isFinite(ts)) endDates.push(new Date(ts).toISOString());
  }
  endDates.sort();
  const resolvesAt = endDates[0] ?? null;
  const decisionDate = decisionDateFromEndDate(event.endDate ?? resolvesAt);

  // 지난 회의는 경로가 아니다
  if (decisionDate) {
    const decisionMs = utcDayMs(decisionDate);
    if (decisionMs != null) {
      const today = new Date(nowMs);
      const todayMs = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
      if (decisionMs < todayMs) return null;
    }
  } else if (resolvesAt && Date.parse(resolvesAt) < nowMs) {
    return null;
  }
  const slug = event.slug?.trim() ?? "";
  return {
    id: decisionDate ?? (slug || String(event.id ?? title)),
    slug,
    title,
    url: slug ? `https://polymarket.com/event/${slug}` : "https://polymarket.com/markets",
    decisionDate,
    resolvesAt,
    outcomes,
    rawProbabilitySum: Math.round(sum * 10_000) / 10_000,
    expectedBps,
    medianBps,
    volume24h: num(event.volume24hr),
  };
}

/**
 * 사건 묶음 → 다가오는 회의 목록 (결정일 가까운 순).
 * 같은 결정일에 사건이 둘이면 24시간 거래대금이 큰 쪽을 남긴다.
 */
export function toRatePathWindows(
  events: readonly RateGammaEvent[],
  options: { now: number; limit?: number },
): RatePathWindow[] {
  const byDate = new Map<string, RatePathWindow>();
  for (const event of events) {
    const window = toRatePathWindow(event, options.now);
    if (!window) continue;
    const key = window.decisionDate ?? window.id;
    const previous = byDate.get(key);
    if (!previous || (window.volume24h ?? 0) > (previous.volume24h ?? 0)) byDate.set(key, window);
  }
  return [...byDate.values()]
    .sort((a, b) => {
      const aMs = a.decisionDate ? utcDayMs(a.decisionDate) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
      const bMs = b.decisionDate ? utcDayMs(b.decisionDate) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
      return aMs - bMs;
    })
    .slice(0, Math.max(1, options.limit ?? 8));
}

/** 결정일 → "2027년 1월" / "Jan 2027", 짧게는 "1월" / "Jan" */
export function rateWindowLabel(
  decisionDate: string | null,
  lang: "ko" | "en",
  variant: "short" | "full" = "full",
): string {
  if (!decisionDate) return lang === "ko" ? "날짜 없음" : "No date";
  const [yearText, monthText] = decisionDate.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return decisionDate;
  }
  if (lang === "en") {
    const name = MONTH_WORDS[month - 1]!;
    const short = name.slice(0, 3).replace(/^./, (c) => c.toUpperCase());
    return variant === "short" ? short : `${short} ${year}`;
  }
  return variant === "short" ? `${month}월` : `${year}년 ${month}월`;
}

/** 확률 가중 기대 변화를 회의 순서대로 더한 값 — "6월까지 +38bp" */
export function cumulativeExpectedBps(
  windows: readonly Pick<RatePathWindow, "expectedBps">[],
): number[] {
  let running = 0;
  return windows.map((window) => {
    running += window.expectedBps;
    return Math.round(running * 10) / 10;
  });
}

/** 한국어 결과 이름 — "25 bps increase" → "25bp 인상", "No change" → "동결" */
export function rateOutcomeLabel(bps: number, lang: "ko" | "en", fallback?: string): string {
  if (lang === "en") return fallback?.trim() || `${bps > 0 ? "+" : ""}${bps}bp`;
  if (bps === 0) return "동결";
  const direction = bps > 0 ? "인상" : "인하";
  return `${Math.abs(bps)}bp ${direction}`;
}
