/**
 * 「D-Day 역순 통합 징후 타임라인」에 넣을 관측 이벤트를 화면이 이미 들고 있는 자료에서 꺼내는 순수 어댑터.
 *
 * 입력은 모두 화면이 이미 받아 둔 것뿐이다(새 유료 API·LLM 호출 0건):
 *  - 여행경보 급상향   — `/api/travel-advisories` 클라이언트 저장소(`travelAdvisoryClient`)
 *  - 수렴 경보         — 지구본이 기억한 3축 이상 수렴 경보(`convergenceSpotlight` 저장소)
 *  - 속보              — 뉴스스트림 풀(`NewsStreamItem[]`)
 *  - 국영통신사 논조   — 뉴스스트림의 국영 피드(`stateMedia`) → `stateMediaToneSyncToneDocuments`
 *  - 시장 공포 축      — `/api/stock-tickers` 결과를 `evaluateMarketFearAxis`로 평가한 값
 *
 * 지키는 것
 *  - 자료가 없는 축은 빈 배열 그대로다. 억지로 채우거나 시간을 지어내지 않는다.
 *  - 시각이 해석되지 않는 항목은 버린다(`buildUnifiedPreEventTimeline`이 버린 건수를 따로 센다).
 *  - 국영통신사 논조는 `synchronized_shift`(서로 다른 2곳 이상이 같은 방향으로 급변)일 때만 한 건 넣는다.
 *    단독 창구·혼조·자료 부족은 넣지 않는다.
 *  - 시장 공포 축은 `active`(문턱을 넘은 종목이 있음)일 때 넘은 종목마다 한 건 넣는다.
 *  - 투자 권유·방향 예측 문구를 만들지 않는다. 「전일 대비 등락률이 기준을 넘었다」는 관측 사실만 적는다.
 *
 * React·네트워크·저장소 없음.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import type { ConvergenceSpotlightTarget } from "@/lib/convergenceSpotlight";
import type { MarketFearAxisResult, MarketFearReading, MarketFearState } from "@/lib/marketFearAxis";
import type { StateMediaToneSyncResult } from "@/lib/stateMediaToneSync";
import type { ToneDocument } from "@/lib/officialToneShift";
import { formatTickerChangePercent } from "@/lib/stockTickers";
import {
  buildUnifiedPreEventTimeline,
  type PreEventConfirmation,
  type UnifiedPreEventInput,
  type UnifiedPreEventTimeline,
} from "@/lib/unifiedPreEventTimeline";

/** 속보 축에 한 번에 넣는 최대 건수 — 최신 것부터 */
export const PRE_EVENT_BREAKING_NEWS_MAX = 24;
/** 어댑터가 속보를 고를 때 보는 창(시간) — 타임라인 기본 창과 같다 */
export const PRE_EVENT_BREAKING_NEWS_WINDOW_HOURS = 72;

function parseMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

function confirmationForTrustTier(tier: number | null | undefined): PreEventConfirmation {
  if (tier === 1) return "confirmed";
  if (tier === 2) return "reported";
  return "unconfirmed";
}

/* ── 국영통신사 논조 ────────────────────────────────────────── */

/**
 * 뉴스스트림의 국영 피드(`stateMedia`)를 `detectStateMediaToneSync`가 받는 ToneDocument 로 옮긴다.
 * 기관 이름은 publisher(없으면 source)를 그대로 쓴다 — `matchStateMediaOutlet`이 별칭으로 맞춘다.
 * 발행 시각이 해석되지 않거나 본문(제목·요약)이 빈 항목은 버린다.
 */
export function stateMediaToneDocumentsFromFeed(
  items: readonly NewsStreamItem[] | null | undefined,
): ToneDocument[] {
  const out: ToneDocument[] = [];
  for (const item of items ?? []) {
    if (!item || typeof item.source !== "string" || item.source.trim() === "") continue;
    const publishedAt = typeof item.pubDate === "string" ? item.pubDate.trim() : "";
    if (!publishedAt || !Number.isFinite(Date.parse(publishedAt))) continue;
    const text = [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""]
      .filter((part): part is string => typeof part === "string" && part.trim() !== "")
      .join(". ");
    if (text.trim() === "") continue;
    const agency = (typeof item.publisher === "string" && item.publisher.trim()) || item.source.trim();
    out.push({ id: item.id, agency, publishedAt, text });
  }
  return out;
}

/* ── 여행경보 급상향 ────────────────────────────────────────── */

export function preEventInputsFromTravelAdvisories(
  items: readonly TravelAdvisoryItem[] | null | undefined,
  lang: LabelLanguage,
): UnifiedPreEventInput[] {
  const en = lang === "en";
  const out: UnifiedPreEventInput[] = [];
  for (const item of items ?? []) {
    if (!item) continue;
    const at =
      typeof item.publishedAtMs === "number" && Number.isFinite(item.publishedAtMs)
        ? item.publishedAtMs
        : parseMs(item.publishedAt);
    if (at == null) continue;
    const agency = en ? item.agencyEn : item.agencyKo;
    const title = item.title?.trim() || item.summary?.trim() || "";
    if (!title) continue;
    out.push({
      id: `travel_advisory:${item.id}`,
      axis: "travel_advisory",
      at,
      title: agency ? `${agency} · ${title}` : title,
      source: agency || null,
      url: item.url,
      // 공식 피드(미 국무부·영국 FCDO·외교부)가 직접 발행한 문서다
      confirmation: "confirmed",
    });
  }
  return out;
}

/* ── 수렴 경보 ──────────────────────────────────────────────── */

export function preEventInputsFromConvergenceAlerts(
  alerts: readonly ConvergenceSpotlightTarget[] | null | undefined,
  lang: LabelLanguage,
): UnifiedPreEventInput[] {
  const en = lang === "en";
  const out: UnifiedPreEventInput[] = [];
  for (const alert of alerts ?? []) {
    if (!alert || typeof alert.id !== "string") continue;
    const at = parseMs(alert.at);
    if (at == null) continue;
    const title = (en ? alert.titleEn || alert.factEn : alert.titleKo || alert.factKo).trim();
    if (!title) continue;
    out.push({
      id: `convergence_flash:${alert.id}`,
      axis: "convergence_flash",
      at,
      title,
      source: en ? "Theater convergence flash" : "전선 수렴 경보",
      confirmation: "reported",
    });
  }
  return out;
}

/* ── 속보 ──────────────────────────────────────────────────── */

export function preEventInputsFromNewsFeed(
  items: readonly NewsStreamItem[] | null | undefined,
  lang: LabelLanguage,
  nowMs: number,
  options: { maxItems?: number; windowHours?: number } = {},
): UnifiedPreEventInput[] {
  if (!Number.isFinite(nowMs)) return [];
  const en = lang === "en";
  const maxItems =
    typeof options.maxItems === "number" && Number.isFinite(options.maxItems) && options.maxItems > 0
      ? Math.floor(options.maxItems)
      : PRE_EVENT_BREAKING_NEWS_MAX;
  const windowHours =
    typeof options.windowHours === "number" && Number.isFinite(options.windowHours) && options.windowHours > 0
      ? options.windowHours
      : PRE_EVENT_BREAKING_NEWS_WINDOW_HOURS;
  const windowStart = nowMs - windowHours * 3_600_000;

  const seen = new Set<string>();
  const picked: { item: NewsStreamItem; at: number }[] = [];
  for (const item of items ?? []) {
    if (!item) continue;
    const at = parseMs(item.pubDate);
    if (at == null || at > nowMs || at < windowStart) continue;
    const title = (en ? item.title : item.titleKo?.trim() || item.title)?.trim() || "";
    if (!title) continue;
    const key = item.id || item.link || title;
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push({ item, at });
  }
  picked.sort((a, b) => b.at - a.at);
  return picked.slice(0, maxItems).map(({ item, at }) => ({
    id: `breaking_news:${item.id}`,
    axis: "breaking_news",
    at,
    title: (en ? item.title : item.titleKo?.trim() || item.title).trim(),
    source: item.publisher?.trim() || item.source?.trim() || null,
    url: item.link || null,
    confirmation: confirmationForTrustTier(item.trustTier),
  }));
}

/* ── 시장 공포 축 ───────────────────────────────────────────── */

export const MARKET_FEAR_STATE_LABEL: Record<MarketFearState, { ko: string; en: string }> = {
  active: { ko: "기준 초과", en: "Triggered" },
  clear: { ko: "기준 이하", en: "Below threshold" },
  unavailable: { ko: "판정 보류", en: "Unavailable" },
};

export function marketFearStateLabel(state: MarketFearState, lang: LabelLanguage): string {
  const label = MARKET_FEAR_STATE_LABEL[state] ?? MARKET_FEAR_STATE_LABEL.unavailable;
  return lang === "en" ? label.en : label.ko;
}

function formatFearPrice(value: number | null): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  const abs = Math.abs(value);
  if (abs >= 1000) return value.toFixed(0);
  if (abs >= 100) return value.toFixed(1);
  return value.toFixed(2);
}

/** 시장 공포 축의 종목 하나를 사실 한 줄로 — 투자 권유 없이 등락률·수준·문턱만 적는다 */
export function marketFearReadingTitle(reading: MarketFearReading, lang: LabelLanguage): string {
  const en = lang === "en";
  const parts: string[] = [reading.symbol];
  if (reading.changePercent != null) {
    const change = formatTickerChangePercent(reading.changePercent);
    parts.push(en ? `prior-day ${change}` : `전일 대비 ${change}`);
  }
  const price = formatFearPrice(reading.price);
  if (price) parts.push(`(${price})`);
  const reasons: string[] = [];
  if (reading.triggers.includes("change_pct")) {
    reasons.push(en ? `threshold +${reading.changeThresholdPct}%` : `기준 +${reading.changeThresholdPct}% 이상`);
  }
  if (reading.triggers.includes("absolute_level") && reading.absoluteThreshold != null) {
    reasons.push(en ? `level ≥ ${reading.absoluteThreshold}` : `절대 ${reading.absoluteThreshold} 이상`);
  }
  const head = parts.join(" ");
  const body = reasons.length > 0 ? `${head} · ${reasons.join(" · ")}` : head;
  return reading.asOf ? `${body} · ${en ? "as of" : "기준"} ${reading.asOf}` : body;
}

export function preEventInputsFromMarketFear(
  axis: MarketFearAxisResult | null | undefined,
  lang: LabelLanguage,
  atMs: number,
): UnifiedPreEventInput[] {
  if (!axis || axis.state !== "active" || !Number.isFinite(atMs)) return [];
  return axis.triggered.map((reading) => ({
    id: `market_fear:${reading.id}`,
    axis: "market_fear",
    at: atMs,
    title: marketFearReadingTitle(reading, lang),
    source: "Yahoo Finance",
    confirmation: "reported" as const,
  }));
}

/* ── 국영통신사 동시 논조 변화 ──────────────────────────────── */

export function preEventInputsFromStateMediaSync(
  result: StateMediaToneSyncResult | null | undefined,
  lang: LabelLanguage,
): UnifiedPreEventInput[] {
  if (!result || result.status !== "synchronized_shift") return [];
  const at = parseMs(result.windowEndMs);
  if (at == null) return [];
  const en = lang === "en";
  const title = (en ? result.summary.en : result.summary.ko).trim();
  if (!title) return [];
  return [
    {
      id: `state_media_shift:${result.direction ?? "shift"}:${Math.round(at / 60000)}`,
      axis: "state_media_shift",
      at,
      title,
      source: en ? "State media tone sync" : "국영통신사 논조 동기화",
      confirmation: "reported",
    },
  ];
}

/* ── 조립 ──────────────────────────────────────────────────── */

export type LivePreEventTimelineArgs = {
  /** 기준 시각(D-0h) — 보통 지금 */
  nowMs: number;
  lang: LabelLanguage;
  travelAdvisories?: readonly TravelAdvisoryItem[] | null;
  convergenceAlerts?: readonly ConvergenceSpotlightTarget[] | null;
  newsItems?: readonly NewsStreamItem[] | null;
  marketFear?: MarketFearAxisResult | null;
  stateMediaSync?: StateMediaToneSyncResult | null;
  /** 속보 축 최대 건수 */
  breakingNewsLimit?: number;
};

/**
 * 화면이 이미 들고 있는 다섯 축을 모아 D-Day 역순 통합 타임라인으로 조립한다.
 * 이벤트가 하나도 없어도 null 을 돌려주지 않고 「관측 0건」 타임라인을 돌려준다(정직한 빈 상태).
 */
export function buildLivePreEventTimeline(
  args: LivePreEventTimelineArgs,
): UnifiedPreEventTimeline | null {
  const events: UnifiedPreEventInput[] = [
    ...preEventInputsFromTravelAdvisories(args.travelAdvisories, args.lang),
    ...preEventInputsFromConvergenceAlerts(args.convergenceAlerts, args.lang),
    ...preEventInputsFromStateMediaSync(args.stateMediaSync, args.lang),
    ...preEventInputsFromMarketFear(args.marketFear, args.lang, args.nowMs),
    ...preEventInputsFromNewsFeed(args.newsItems, args.lang, args.nowMs, {
      maxItems: args.breakingNewsLimit ?? PRE_EVENT_BREAKING_NEWS_MAX,
    }),
  ];
  return buildUnifiedPreEventTimeline(events, args.nowMs);
}
