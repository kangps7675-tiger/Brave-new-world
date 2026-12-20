import type { NewsTheater } from "@/lib/news/types";
import { isEvidenceMatch } from "@/lib/polymarket/keywords";
import type {
  EvidenceDocItem,
  EvidenceNewsItem,
  PolymarketHistoryPayload,
  PolymarketHistoryPoint,
  PolymarketInflection,
  PolymarketInterval,
  PolymarketPin,
  PolymarketPinItem,
} from "@/lib/polymarket/types";

/**
 * 확률 시계열에서 급변 구간을 찾고, 그 시각에 나온 뉴스·공식문서를 붙인다.
 *
 * 규칙은 하나다. 그래프가 움직인 순간과 같은 때에, 같은 주체를 말한 자료만 붙인다.
 * 조건에 맞는 게 없으면 핀을 비워 둔다. 그럴듯해 보이려고 시간이 어긋난 기사를
 * 끌어오면 그래프가 거짓말을 하게 된다.
 */

type IntervalProfile = {
  threshold: number;
  lookbackSec: number;
  minGapSec: number;
  windowHours: number;
};

export const INTERVAL_PROFILE: Record<PolymarketInterval, IntervalProfile> = {
  // 1d: 분 단위 점. 한 시간 안의 움직임이 3%p를 넘으면 변곡점으로 본다.
  "1d": { threshold: 0.03, lookbackSec: 3_600, minGapSec: 2 * 3_600, windowHours: 3 },
  // 1w: 5분 단위 점. 여섯 시간 안에서 4%p.
  "1w": { threshold: 0.04, lookbackSec: 6 * 3_600, minGapSec: 12 * 3_600, windowHours: 6 },
  // 1m: 30분 단위 점. 하루 안에서 5%p.
  "1m": { threshold: 0.05, lookbackSec: 24 * 3_600, minGapSec: 36 * 3_600, windowHours: 6 },
};

export function isPolymarketInterval(raw: string | null): raw is PolymarketInterval {
  return raw === "1d" || raw === "1w" || raw === "1m";
}

export function inflectionWindowHours(interval: PolymarketInterval): number {
  return INTERVAL_PROFILE[interval].windowHours;
}

/** `{data:[{timestamp, price}]}` 또는 배열을 받는다. 값이 이상한 점은 버린다. */
export function parsePriceHistory(json: unknown): PolymarketHistoryPoint[] {
  const rows =
    Array.isArray(json)
      ? json
      : json && typeof json === "object" && Array.isArray((json as { data?: unknown }).data)
        ? ((json as { data: unknown[] }).data)
        : [];
  const byTime = new Map<number, number>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as { timestamp?: unknown; t?: unknown; price?: unknown; p?: unknown };
    const rawT = typeof rec.timestamp === "number" ? rec.timestamp : rec.t;
    const rawP = typeof rec.price === "number" ? rec.price : rec.p;
    if (typeof rawT !== "number" || !Number.isFinite(rawT)) continue;
    if (typeof rawP !== "number" || !Number.isFinite(rawP)) continue;
    if (rawP < 0 || rawP > 1) continue;
    // 밀리초로 오는 응답도 있다
    const t = Math.round(rawT > 1e12 ? rawT / 1000 : rawT);
    byTime.set(t, rawP);
  }
  return Array.from(byTime.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([t, p]) => ({ t, p }));
}

/**
 * 급변 구간 찾기.
 *
 * 각 점마다 그 시점에서 `lookbackSec` 전 가격과 비교해 `threshold` 이상 벌어졌으면
 * 후보로 둔다. 후보가 몰리면(같은 움직임을 여러 점이 잡으면) 폭이 큰 것부터 고르고
 * `minGapSec` 안의 다른 후보는 버린다.
 */
export function findInflections(
  points: PolymarketHistoryPoint[],
  interval: PolymarketInterval,
): PolymarketInflection[] {
  const profile = INTERVAL_PROFILE[interval];
  if (points.length < 2) return [];

  const candidates: PolymarketInflection[] = [];
  let i = 0;
  for (let j = 1; j < points.length; j += 1) {
    const now = points[j]!;
    while (i + 1 < j && now.t - points[i]!.t > profile.lookbackSec) i += 1;
    const base = points[i]!;
    const delta = now.p - base.p;
    if (Math.abs(delta) >= profile.threshold) {
      candidates.push({
        t: now.t,
        from: base.p,
        to: now.p,
        delta,
        direction: delta > 0 ? "up" : "down",
      });
    }
  }

  const chosen: PolymarketInflection[] = [];
  for (const cand of [...candidates].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))) {
    if (chosen.some((c) => Math.abs(c.t - cand.t) < profile.minGapSec)) continue;
    chosen.push(cand);
    if (chosen.length >= 6) break;
  }
  return chosen.sort((a, b) => a.t - b.t);
}

function isoOf(t: number): string {
  return new Date(t * 1000).toISOString();
}

/** 기사 발행 시각이 변곡점 앞뒤 `windowHours` 안인지 */
function inNewsWindow(atIso: string, t: number, windowHours: number): boolean {
  const ts = Date.parse(atIso);
  if (!Number.isFinite(ts)) return false;
  const gap = Math.abs(ts - t * 1000);
  return gap <= windowHours * 3_600_000;
}

/** 발행일(YYYY-MM-DD)만 있는 문서는 그날 하루가 창과 겹치는지로 본다 */
function dateOverlapsWindow(publishedAt: string, t: number, windowHours: number): boolean {
  const start = Date.parse(`${publishedAt}T00:00:00Z`);
  if (!Number.isFinite(start)) return false;
  const end = start + 86_400_000;
  const pinStart = (t - windowHours * 3_600) * 1000;
  const pinEnd = (t + windowHours * 3_600) * 1000;
  return start <= pinEnd && end >= pinStart;
}

export type PinMatchInput = {
  inflections: PolymarketInflection[];
  news: EvidenceNewsItem[];
  docs: EvidenceDocItem[];
  market: { keywordIds: string[]; subjectIds: string[]; theater: NewsTheater | null };
  interval: PolymarketInterval;
};

/**
 * 변곡점마다 같은 창 안의 근거를 붙인다.
 * 뉴스는 무대(전선)가 마켓과 같아야 하고, 문서는 발행일이 창과 겹쳐야 한다.
 * 둘 다 핵심어 2개 이상(핵심어가 하나뿐인 마켓은 1개)에 주체 1개 이상을 요구한다.
 */
export function matchPins(input: PinMatchInput): PolymarketPin[] {
  const windowHours = inflectionWindowHours(input.interval);
  const need = Math.min(2, input.market.keywordIds.length);
  if (need === 0) return input.inflections.map((inf) => ({ ...inf, items: [] }));

  const newsMatched = input.news
    .map((item) => ({
      item,
      text: `${item.title} ${item.titleKo ?? ""} ${item.summary}`,
      theater: item.theater,
    }))
    .map((row) => ({ ...row, match: isEvidenceMatch(row.text, { ids: input.market.keywordIds, subjectIds: input.market.subjectIds }) }))
    .filter((row) => row.match.ok && row.match.matched.length >= need && row.theater === input.market.theater);

  const docMatched = input.docs
    .map((doc) => {
      const text = `${doc.title} ${doc.titleKo ?? ""} ${doc.summary} ${doc.summaryKo}`;
      return {
        doc,
        match: isEvidenceMatch(text, {
          ids: input.market.keywordIds,
          subjectIds: input.market.subjectIds,
        }),
      };
    })
    .filter((row) => row.match.ok && row.match.matched.length >= need);

  return input.inflections.map((inf) => {
    const items: Array<PolymarketPinItem & { gap: number }> = [];
    for (const row of newsMatched) {
      if (!inNewsWindow(row.item.at, inf.t, windowHours)) continue;
      items.push({
        kind: "news",
        title: row.item.title,
        titleKo: row.item.titleKo,
        source: row.item.source,
        url: row.item.url,
        at: row.item.at,
        matched: row.match.matched,
        timePrecision: "minute",
        gap: Math.abs(Date.parse(row.item.at) - inf.t * 1000),
      });
    }
    for (const row of docMatched) {
      if (!dateOverlapsWindow(row.doc.publishedAt, inf.t, windowHours)) continue;
      items.push({
        kind: "official",
        title: row.doc.title,
        titleKo: row.doc.titleKo,
        source: row.doc.issuerId,
        url: row.doc.url,
        at: isoOf(Date.parse(`${row.doc.publishedAt}T00:00:00Z`) / 1000),
        matched: row.match.matched,
        timePrecision: "date",
        gap: Math.abs(Date.parse(`${row.doc.publishedAt}T00:00:00Z`) - inf.t * 1000),
      });
    }
    items.sort((a, b) => a.gap - b.gap);
    return {
      ...inf,
      items: items.slice(0, 4).map(({ gap, ...rest }) => {
        void gap;
        return rest;
      }),
    };
  });
}

/** 긴 시계열은 점 수를 줄인다. 변곡점 시각은 반드시 남긴다. */
export function thinSeries(
  points: PolymarketHistoryPoint[],
  maxPoints: number,
  keepTimes: readonly number[] = [],
): PolymarketHistoryPoint[] {
  if (points.length <= maxPoints) return points;
  const keep = new Set(keepTimes);
  const stride = Math.ceil(points.length / maxPoints);
  return points.filter((p, i) => keep.has(p.t) || i === 0 || i === points.length - 1 || i % stride === 0);
}

export function buildHistoryPayload(options: {
  interval: PolymarketInterval;
  tokenId: string;
  raw: unknown;
  market: PinMatchInput["market"];
  news: EvidenceNewsItem[];
  docs: EvidenceDocItem[];
  source: PolymarketHistoryPayload["source"];
  notes?: string[];
  error?: string;
  /** 실제 상류 수집 시각 — 없으면 지금 시각 */
  fetchedAt?: string | null;
}): PolymarketHistoryPayload {
  const all = parsePriceHistory(options.raw);
  const inflections = findInflections(all, options.interval);
  const points = thinSeries(all, 1_200, inflections.map((i) => i.t));
  const pins = matchPins({
    inflections,
    news: options.news,
    docs: options.docs,
    market: options.market,
    interval: options.interval,
  });
  return {
    ok: all.length > 0,
    interval: options.interval,
    tokenId: options.tokenId,
    points,
    inflections,
    pins,
    windowHours: inflectionWindowHours(options.interval),
    source: options.source,
    fetchedAt: options.fetchedAt ?? new Date().toISOString(),
    notes: options.notes ?? [],
    error: options.error,
  };
}
