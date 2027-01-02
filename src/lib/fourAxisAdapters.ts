/**
 * 4축 수렴 엔진에 넣을 신호를 기존 자료 모양에서 그대로 옮기는 순수 어댑터.
 *
 * 새 유료 API·LLM 호출·추가 수집은 없다. 앱이 이미 받아 둔 자료형
 * (여행경보 항목 · Polymarket 확률 시계열 · UKMTO 사건 · 뉴스 스트림 · 수렴 경보)만 읽는다.
 * 나라 이름으로 판정하지 않는다 — 위치는 나라 중심점이거나 사건 좌표이고, 판정은 문구·숫자로만 한다.
 */

import { countryCentroid, countryDisplayName } from "@/lib/countryCentroids";
import { iso2ForCountryName } from "@/lib/dossierSignals";
import type { ConvergenceSpotlightTarget } from "@/lib/convergenceSpotlight";
import type { NewsStreamItem } from "@/lib/news/types";
import { THEATER_FLY_TO } from "@/lib/news/theaterMap";
import { isRumorText, shortText } from "@/lib/preConflictConvergence";
import { questionPolarity } from "@/lib/polymarket/polarity";
import { SUBJECTS, matchKeywordIds } from "@/lib/polymarket/keywords";
import type { PolymarketHistoryPoint } from "@/lib/polymarket/types";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { FourAxisSeverity, FourAxisSignal } from "@/lib/fourAxisConvergence";

/* ─────────────────────────────────────────────────────────────
 *  축 1 · 외교·철수 공식 피드
 * ───────────────────────────────────────────────────────────── */

export type DiplomaticSubtype =
  | "embassy-evacuation"
  | "embassy-remote-ops"
  | "level-4-travel-ban"
  | "level-3-advisory"
  | "other";

export type DiplomaticAnalysis = {
  subtype: DiplomaticSubtype;
  severity: FourAxisSeverity;
  /** matched 문구 원문(앞뒤를 조금 잘라 인용) */
  quote: string;
  /** 매칭된 낱말 — 판정 근거 */
  matched: string;
};

type DiplomaticPattern = { label: string; re: RegExp };

/** 대사관 직원 철수·대피 — 수동태·능동태·명사형을 모두 본다. */
const EVACUATION_PATTERNS: readonly DiplomaticPattern[] = [
  { label: "ordered departure", re: /\bordered\s+departure\b/i },
  { label: "authorized departure", re: /\bauthori[sz]ed\s+departure\b/i },
  { label: "staff withdrawn", re: /\b(?:staff|personnel|families|dependents)\b[^.]{0,60}\b(?:temporarily\s+)?withdrawn\b/i },
  { label: "withdraw of staff", re: /\bwithdraw(?:al)?\s+(?:of\s+)?(?:all\s+)?(?:family|families|dependents|personnel|staff|citizens)\b/i },
  { label: "evacuate", re: /\bevacuat(?:e|ed|es|ion|ing)\b/i },
  { label: "depart immediately", re: /\bdepart\s+immediately\b/i },
  { label: "leave immediately", re: /\bleave\s+(?:the country\s+)?immediately\b/i },
  { label: "should leave", re: /\bshould\s+leave\b/i },
  { label: "직원 철수", re: /(?:직원|대사관|공관)[^.\n]{0,12}(?:일시\s*)?철수/ },
  { label: "철수 권고", re: /철수\s*권고/ },
  { label: "긴급 철수", re: /긴급\s*철수/ },
  { label: "대피령", re: /대피(?:령|권고)/ },
];

/** 대사관 원격 전환·폐쇄·영사업무 중단. */
const REMOTE_OR_CLOSED_PATTERNS: readonly DiplomaticPattern[] = [
  { label: "operate remotely", re: /\b(?:operat(?:e|es|ing)|working|work)\s+remotely\b/i },
  { label: "mission closed", re: /\b(?:embassy|consulate|consular)\b[^.]{0,50}\b(?:closed|suspended\s+(?:operations|services)|relocated)\b/i },
  { label: "consular services suspended", re: /\bconsular\s+services?\b[^.]{0,30}\b(?:suspended|halted|unavailable)\b/i },
  { label: "원격 근무", re: /원격\s*(?:근무|운영)/ },
  { label: "대사관 폐쇄", re: /(?:대사관|영사관)[^.\n]{0,10}(?:폐쇄|업무\s*중단|원격)/ },
];

const LEVEL4_PATTERNS: readonly DiplomaticPattern[] = [
  { label: "Level 4", re: /\bLevel\s*4\b/i },
  { label: "Do Not Travel", re: /\bdo\s+not\s+travel\b/i },
  { label: "advises against all travel", re: /\badvises?\s+against\s+all\s+travel\b/i },
  { label: "여행금지", re: /여행\s*금지/ },
  { label: "4단계", re: /4\s*단계/ },
];

const LEVEL3_PATTERNS: readonly DiplomaticPattern[] = [
  { label: "Level 3", re: /\bLevel\s*3\b/i },
  { label: "Reconsider travel", re: /\breconsider\s+travel\b/i },
  { label: "all but essential", re: /\badvises?\s+against\s+all\s+but\s+essential\s+travel\b/i },
  { label: "출국권고", re: /출국\s*권고/ },
  { label: "특별여행주의보", re: /특별\s*여행\s*주의보/ },
  { label: "3단계", re: /3\s*단계/ },
];

/** 철수 문구 앞에 오면 보험·의료 안내인 경우 — 철수 조치가 아니다. */
const EVAC_FALSE_CONTEXT = /\b(?:medical|assistance|insurance|costs?|expenses?|services?|coverage)\s+$/i;

function findPattern(text: string, patterns: readonly DiplomaticPattern[]): DiplomaticPattern | null {
  for (const p of patterns) {
    const m = p.re.exec(text);
    if (!m) continue;
    if (p.label === "evacuate") {
      const before = text.slice(Math.max(0, m.index - 24), m.index);
      if (EVAC_FALSE_CONTEXT.test(before)) continue;
    }
    return p;
  }
  return null;
}

function quoteAround(text: string, pattern: DiplomaticPattern): string {
  const m = pattern.re.exec(text);
  if (!m) return shortText(text, 220);
  const start = Math.max(0, m.index - 40);
  const end = Math.min(text.length, m.index + m[0].length + 90);
  const piece = text.slice(start, end).replace(/\s+/g, " ").trim();
  return (start > 0 ? "…" : "") + shortText(piece, 220) + (end < text.length ? "…" : "");
}

/**
 * 여행경보·공식 공지 문구에서 외교·철수 신호를 결정론적으로 읽는다.
 *  - 철수·대피 → embassy-evacuation (high)
 *  - 원격 전환·공관 폐쇄 → embassy-remote-ops (high)
 *  - 여행금지/Do Not Travel → level-4-travel-ban (high)
 *  - 3단계/출국권고 → level-3-advisory (moderate)
 *  - 그 밖 → null (일반 안내는 축 신호로 세지 않는다)
 */
export function analyzeDiplomaticText(text: string): DiplomaticAnalysis | null {
  const input = (text ?? "").replace(/\s+/g, " ").trim();
  if (!input) return null;
  // 「Removal of information on temporary withdrawal …」는 철수 조치를 지운 갱신이다.
  if (/\bremoval of information\b/i.test(input)) return null;

  const evac = findPattern(input, EVACUATION_PATTERNS);
  if (evac) {
    return { subtype: "embassy-evacuation", severity: "high", quote: quoteAround(input, evac), matched: evac.label };
  }
  const remote = findPattern(input, REMOTE_OR_CLOSED_PATTERNS);
  if (remote) {
    return { subtype: "embassy-remote-ops", severity: "high", quote: quoteAround(input, remote), matched: remote.label };
  }
  const l4 = findPattern(input, LEVEL4_PATTERNS);
  if (l4) {
    return { subtype: "level-4-travel-ban", severity: "high", quote: quoteAround(input, l4), matched: l4.label };
  }
  const l3 = findPattern(input, LEVEL3_PATTERNS);
  if (l3) {
    return { subtype: "level-3-advisory", severity: "moderate", quote: quoteAround(input, l3), matched: l3.label };
  }
  return null;
}

/** 영문 국가명·한글 국가명 → ISO2 (Intl 표기 이름 기반, 하드코딩 국가명 없음). */
let koreanRegionIndex: Map<string, string> | null = null;
function koreanNameToIso2(label: string): string | null {
  const key = label.replace(/\s+/g, "").trim();
  if (!key) return null;
  if (!koreanRegionIndex) {
    koreanRegionIndex = new Map();
    for (let a = 65; a <= 90; a += 1) {
      for (let b = 65; b <= 90; b += 1) {
        const code = String.fromCharCode(a, b);
        const name = countryDisplayName(code, "ko");
        if (name && name !== code) koreanRegionIndex.set(name.replace(/\s+/g, ""), code);
      }
    }
  }
  return koreanRegionIndex.get(key) ?? null;
}

/** 여행경보가 가리키는 국가의 대략 중심 좌표. 못 찾으면 null — 지어내지 않는다. */
export function advisoryCoords(country: string | null | undefined): { lat: number; lng: number } | null {
  if (!country) return null;
  const trimmed = country.trim();
  if (!trimmed) return null;
  const iso2 = iso2ForCountryName(trimmed) ?? koreanNameToIso2(trimmed);
  if (!iso2) return null;
  return countryCentroid(iso2);
}

function advisorySeverity(item: TravelAdvisoryItem, analysis: DiplomaticAnalysis): FourAxisSeverity | null {
  if (item.severity === "downgrade" || item.severity === "advisory") return null;
  if (item.severity === "evacuation_or_departure" || item.severity === "level_4_do_not_travel") return "high";
  if (item.severity === "level_3_elevated") return analysis.severity === "high" ? "high" : "moderate";
  return analysis.severity;
}

/**
 * 여행경보 항목 → 외교 축 신호.
 * 공식 피드 항목의 분류(`severity`)와 문구 분석을 함께 본다 — 문구가 철수면 항상 high.
 */
export function diplomaticSignalsFromAdvisories(
  items: readonly TravelAdvisoryItem[] | null | undefined,
): FourAxisSignal[] {
  if (!items || items.length === 0) return [];
  const out: FourAxisSignal[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!item || typeof item.id !== "string") continue;
    if (item.severity === "downgrade" || item.severity === "advisory") continue;
    const coords = advisoryCoords(item.country);
    if (!coords) continue;
    const at = item.publishedAt;
    if (!at || !Number.isFinite(Date.parse(at))) continue;
    const text = `${item.title} ${item.summary}`;
    const analysis = analyzeDiplomaticText(text) ?? {
      subtype: item.level === 4 ? "level-4-travel-ban" : "level-3-advisory",
      severity: item.severity === "level_3_elevated" ? "moderate" : "high",
      quote: shortText(item.summary || item.title, 200),
      matched: item.matchedTerms[0] ?? item.levelLabelEn,
    };
    const severity = advisorySeverity(item, analysis) ?? analysis.severity;
    const id = `diplomatic:${item.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      axis: "diplomatic",
      subtype: analysis.subtype,
      lat: coords.lat,
      lng: coords.lng,
      at,
      severity,
      sourceName: item.agencyEn,
      sourceUrl: item.url,
      evidenceQuote: analysis.quote || shortText(text, 200),
      detailKo: `${item.agencyKo} · ${item.country} · ${item.levelLabelKo}`,
      detailEn: `${item.agencyEn} · ${item.country} · ${item.levelLabelEn}`,
      meta: {
        source: item.source,
        country: item.country,
        matched: analysis.matched,
        publishedPrecision: item.publishedPrecision,
      },
    });
  }
  return out;
}

/* ─────────────────────────────────────────────────────────────
 *  축 2 · 예측시장 확률 속도
 * ───────────────────────────────────────────────────────────── */

/** 「급변」 시작값 — 격화 방향으로 이만큼(%p) 움직이면 축이 켜진다. 사람이 정한 시작값. */
export const ODDS_VELOCITY_MIN_PP = 8;
/** 이만큼(%p) 넘으면 고위험. */
export const ODDS_VELOCITY_HIGH_PP = 15;
/** 1시간 안에 이만큼(%p) 넘으면 뉴스보다 시장이 먼저 움직였다고 본다. */
export const ODDS_VELOCITY_DIVERGENCE_PP = 10;
export const ODDS_VELOCITY_HORIZONS = [1, 6, 24] as const;
export type OddsVelocityHorizon = (typeof ODDS_VELOCITY_HORIZONS)[number];

export type OddsHorizonDelta = {
  hours: OddsVelocityHorizon;
  available: boolean;
  /** Yes 가격의 원래 변화(%p) */
  rawDeltaPp: number | null;
  /** 격화 방향으로 본 변화(%p). 질문 방향을 못 읽으면 null */
  escalationDeltaPp: number | null;
  velocityPpPerHour: number | null;
  baseProbability: number | null;
  latestProbability: number | null;
};

export type OddsVelocityResult = {
  ok: boolean;
  reason: "ok" | "no_points" | "insufficient_history" | "unknown_polarity";
  polarity: "escalation" | "easing" | "unknown";
  latest: { t: number; p: number } | null;
  horizons: OddsHorizonDelta[];
  maxEscalationPp: number | null;
  velocityPpPerHour: number | null;
  escalating: boolean;
  severity: FourAxisSeverity | null;
  /** 시장이 같은 권역 보도보다 앞서 움직였는가 — 보도 건수를 모르면 null(단정 안 함) */
  marketAheadOfNews: boolean | null;
};

function emptyHorizons(): OddsHorizonDelta[] {
  return ODDS_VELOCITY_HORIZONS.map((hours) => ({
    hours,
    available: false,
    rawDeltaPp: null,
    escalationDeltaPp: null,
    velocityPpPerHour: null,
    baseProbability: null,
    latestProbability: null,
  }));
}

function cleanPoints(points: readonly PolymarketHistoryPoint[], nowSec: number): PolymarketHistoryPoint[] {
  const byTime = new Map<number, number>();
  for (const p of points ?? []) {
    if (!p || typeof p.t !== "number" || typeof p.p !== "number") continue;
    if (!Number.isFinite(p.t) || !Number.isFinite(p.p)) continue;
    if (p.p < 0 || p.p > 1) continue;
    if (p.t > nowSec) continue;
    byTime.set(p.t, p.p);
  }
  return [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([t, p]) => ({ t, p }));
}

function lastAtOrBefore(points: readonly PolymarketHistoryPoint[], targetSec: number): PolymarketHistoryPoint | null {
  let found: PolymarketHistoryPoint | null = null;
  for (const p of points) {
    if (p.t <= targetSec) found = p;
    else break;
  }
  return found;
}

/**
 * 확률 시계열에서 1h·6h·24h 변화(%p)와 속도를 계산한다.
 *  - 값이 없는 구간은 available=false로 남긴다 — 없는 변화를 지어내지 않는다.
 *  - 질문이 Yes일 때 격화인지 완화인지(`questionPolarity`)를 읽어 격화 방향으로 부호를 맞춘다.
 */
export function computeOddsVelocity(input: {
  question: string;
  points: readonly PolymarketHistoryPoint[];
  nowMs: number;
  /** 같은 권역·주제의 최근 보도 건수(서로 다른 매체). 모르면 null */
  newsCountInRegion?: number | null;
  minMovePp?: number;
}): OddsVelocityResult {
  const minMovePp =
    typeof input.minMovePp === "number" && Number.isFinite(input.minMovePp) ? input.minMovePp : ODDS_VELOCITY_MIN_PP;
  const polarity = questionPolarity(input.question ?? "");
  const nowSec = Math.floor(input.nowMs / 1000);
  const points = cleanPoints(input.points, nowSec);
  const horizons = emptyHorizons();

  if (points.length === 0) {
    return {
      ok: false,
      reason: "no_points",
      polarity,
      latest: null,
      horizons,
      maxEscalationPp: null,
      velocityPpPerHour: null,
      escalating: false,
      severity: null,
      marketAheadOfNews: null,
    };
  }

  const latest = points[points.length - 1]!;
  if (points.length < 2) {
    return {
      ok: false,
      reason: "insufficient_history",
      polarity,
      latest,
      horizons,
      maxEscalationPp: null,
      velocityPpPerHour: null,
      escalating: false,
      severity: null,
      marketAheadOfNews: null,
    };
  }

  const baseToleranceSec: Record<OddsVelocityHorizon, number> = { 1: 2 * 3600, 6: 4 * 3600, 24: 8 * 3600 };
  const latestToleranceSec: Record<OddsVelocityHorizon, number> = { 1: 3 * 3600, 6: 5 * 3600, 24: 10 * 3600 };
  let anyAvailable = false;
  let anyRaw = false;
  let anyEscalation = false;

  for (const h of horizons) {
    const tolerance = baseToleranceSec[h.hours];
    if (nowSec - latest.t > latestToleranceSec[h.hours]) continue;
    const base = lastAtOrBefore(points, nowSec - h.hours * 3600);
    if (!base) continue;
    if (nowSec - h.hours * 3600 - base.t > tolerance) continue;
    if (base.t >= latest.t) continue;
    h.available = true;
    anyRaw = true;
    h.baseProbability = base.p;
    h.latestProbability = latest.p;
    h.rawDeltaPp = Math.round((latest.p - base.p) * 1000) / 10;
    if (polarity === "escalation") h.escalationDeltaPp = h.rawDeltaPp;
    else if (polarity === "easing") h.escalationDeltaPp = Math.round(-h.rawDeltaPp * 10) / 10;
    if (h.escalationDeltaPp != null) {
      anyEscalation = true;
      h.velocityPpPerHour = Math.round((h.escalationDeltaPp / h.hours) * 100) / 100;
      anyAvailable = true;
    }
  }

  const escalationValues = horizons
    .map((h) => h.escalationDeltaPp)
    .filter((v): v is number => v != null && Number.isFinite(v));
  const maxEscalationPp = escalationValues.length > 0 ? Math.max(...escalationValues) : null;
  const velocityValues = horizons
    .map((h) => h.velocityPpPerHour)
    .filter((v): v is number => v != null && Number.isFinite(v));
  const velocityPpPerHour = velocityValues.length > 0 ? Math.max(...velocityValues) : null;

  if (!anyAvailable) {
    if (anyRaw && !anyEscalation) {
      return {
        ok: true,
        reason: "unknown_polarity",
        polarity,
        latest,
        horizons,
        maxEscalationPp: null,
        velocityPpPerHour: null,
        escalating: false,
        severity: null,
        marketAheadOfNews: false,
      };
    }
    return {
      ok: false,
      reason: points.length < 2 ? "insufficient_history" : "insufficient_history",
      polarity,
      latest,
      horizons,
      maxEscalationPp: null,
      velocityPpPerHour: null,
      escalating: false,
      severity: null,
      marketAheadOfNews: null,
    };
  }
  if (!anyEscalation) {
    return {
      ok: true,
      reason: "unknown_polarity",
      polarity,
      latest,
      horizons,
      maxEscalationPp: null,
      velocityPpPerHour: null,
      escalating: false,
      severity: null,
      marketAheadOfNews: false,
    };
  }

  const escalating = maxEscalationPp != null && maxEscalationPp >= minMovePp;
  const fastJump = horizons.some(
    (h) => (h.hours === 1 || h.hours === 6) && (h.escalationDeltaPp ?? -Infinity) >= ODDS_VELOCITY_DIVERGENCE_PP,
  );
  const severity: FourAxisSeverity | null = escalating
    ? maxEscalationPp >= ODDS_VELOCITY_HIGH_PP || (horizons.find((h) => h.hours === 1)?.escalationDeltaPp ?? -Infinity) >= ODDS_VELOCITY_DIVERGENCE_PP
      ? "high"
      : "moderate"
    : null;
  const newsCount = typeof input.newsCountInRegion === "number" && Number.isFinite(input.newsCountInRegion)
    ? input.newsCountInRegion
    : null;
  const marketAheadOfNews = newsCount == null ? null : escalating && fastJump ? newsCount < 2 : false;

  return {
    ok: true,
    reason: "ok",
    polarity,
    latest,
    horizons,
    maxEscalationPp,
    velocityPpPerHour,
    escalating,
    severity,
    marketAheadOfNews,
  };
}

function formatPp(value: number | null): string {
  if (value == null) return "—";
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? "+" : ""}${rounded}%p`;
}

function formatOddsQuote(question: string, result: OddsVelocityResult): string {
  const ranked = result.horizons
    .filter((h) => h.escalationDeltaPp != null)
    .sort((a, b) => (b.escalationDeltaPp ?? -Infinity) - (a.escalationDeltaPp ?? -Infinity) || a.hours - b.hours);
  const top = ranked[0];
  if (!top) return shortText(question, 120);
  const base = Math.round((top.baseProbability ?? 0) * 1000) / 10;
  const latest = Math.round((top.latestProbability ?? 0) * 1000) / 10;
  return `${shortText(question, 110)} · Yes ${base}%→${latest}% (격화 방향 ${formatPp(top.escalationDeltaPp)}/${top.hours}h)`;
}

/**
 * 확률 시계열 → 예측시장 속도 축 신호.
 * 격화 방향으로 `ODDS_VELOCITY_MIN_PP` 이상 움직였을 때만 신호를 낸다. 아니면 null.
 */
export function marketVelocitySignal(input: {
  id?: string;
  question: string;
  points: readonly PolymarketHistoryPoint[];
  nowMs: number;
  lat: number;
  lng: number;
  sourceUrl?: string | null;
  sourceName?: string;
  newsCountInRegion?: number | null;
}): FourAxisSignal | null {
  const result = computeOddsVelocity({
    question: input.question,
    points: input.points,
    nowMs: input.nowMs,
    newsCountInRegion: input.newsCountInRegion,
  });
  if (!result.ok || !result.escalating || !result.severity || !result.latest) return null;
  const at = new Date(result.latest.t * 1000).toISOString();
  const h1 = result.horizons.find((h) => h.hours === 1)?.escalationDeltaPp ?? null;
  const h6 = result.horizons.find((h) => h.hours === 6)?.escalationDeltaPp ?? null;
  const h24 = result.horizons.find((h) => h.hours === 24)?.escalationDeltaPp ?? null;
  const ahead = result.marketAheadOfNews === true;
  return {
    id: input.id ?? `market-velocity:${shortText(input.question, 60)}`,
    axis: "market-velocity",
    subtype: ahead ? "odds-ahead-of-news" : "odds-jump",
    lat: input.lat,
    lng: input.lng,
    at,
    severity: result.severity,
    sourceName: input.sourceName ?? "Polymarket",
    sourceUrl: input.sourceUrl ?? null,
    evidenceQuote: formatOddsQuote(input.question, result),
    detailKo: ahead ? "보도보다 확률이 먼저 크게 움직임" : "격화 방향으로 확률이 크게 움직임",
    detailEn: ahead ? "Odds moved sharply before news volume caught up" : "Odds moved sharply toward escalation",
    meta: {
      polarity: result.polarity,
      h1,
      h6,
      h24,
      velocityPpPerHour: result.velocityPpPerHour,
      probability: Math.round(result.latest.p * 1000) / 10,
      marketAheadOfNews: result.marketAheadOfNews,
    },
  };
}

/* ─────────────────────────────────────────────────────────────
 *  축 3 · 물리적 전조
 * ───────────────────────────────────────────────────────────── */

const PHYSICAL_HIGH_RE =
  /\b(?:attack(?:ed)?|missile|projectile|explosion|exploded|hijack(?:ed)?|board(?:ing|ed)|fired\s+(?:upon|at)|rocket|drone|mine|seized|struck|hit)\b|공격|피격|폭발|미사일|투사체|나포/i;
const PHYSICAL_MODERATE_RE =
  /\b(?:suspicious|unidentified|approach(?:ed|ing)?|weapons|caution|dark|ais\s+off|disabled)\b|의심|미상|접근|무장/i;

/** UKMTO 해상 경보 → 물리 축 신호. 공격·폭발·피격은 high, 의심 접근은 moderate. */
export function physicalSignalsFromUkmto(
  incidents: readonly UkmtoIncidentPoint[] | null | undefined,
): FourAxisSignal[] {
  if (!incidents || incidents.length === 0) return [];
  const out: FourAxisSignal[] = [];
  for (const incident of incidents) {
    if (!incident) continue;
    if (typeof incident.lat !== "number" || typeof incident.lng !== "number") continue;
    if (!Number.isFinite(incident.lat) || !Number.isFinite(incident.lng)) continue;
    if (incident.pinHidden === true) continue;
    const at = incident.utcDateCreated || incident.utcDateOfIncident || incident.firstSeenAt || null;
    if (!at || !Number.isFinite(Date.parse(at))) continue;
    const typeName = incident.incidentTypeName?.trim() || "UKMTO incident";
    const blob = `${typeName} ${incident.detail ?? ""}`;
    if (isRumorText(blob)) continue;
    const severity: FourAxisSeverity = PHYSICAL_HIGH_RE.test(blob)
      ? "high"
      : PHYSICAL_MODERATE_RE.test(blob)
        ? "moderate"
        : "low";
    if (severity === "low") continue;
    const detail = incident.detail ? shortText(incident.detail, 180) : "";
    out.push({
      id: `physical:ukmto:${incident.id}`,
      axis: "physical",
      subtype: "ukmto",
      lat: incident.lat,
      lng: incident.lng,
      at: new Date(Date.parse(at)).toISOString(),
      severity,
      sourceName: incident.incidentNumber ? `UKMTO #${incident.incidentNumber}` : "UKMTO",
      sourceUrl: null,
      evidenceQuote: detail ? `${typeName} — ${detail}` : typeName,
      detailKo: `UKMTO ${typeName}${incident.place ? ` · ${incident.place}` : ""}`,
      detailEn: `UKMTO ${typeName}${incident.place ? ` · ${incident.place}` : ""}`,
      meta: { incidentNumber: incident.incidentNumber, region: incident.region },
    });
  }
  return out;
}

/**
 * 이미 울린 수렴 경보(전선 수렴 Flash) → 물리 축 신호.
 * 조기 징후 패널이 들고 있는 좌표 있는 경보를 그대로 옮긴다 — 새 호출 0건.
 */
export function physicalSignalsFromConvergenceAlerts(
  alerts: readonly ConvergenceSpotlightTarget[] | null | undefined,
): FourAxisSignal[] {
  if (!alerts || alerts.length === 0) return [];
  const out: FourAxisSignal[] = [];
  for (const alert of alerts) {
    if (!alert) continue;
    if (typeof alert.lat !== "number" || typeof alert.lng !== "number") continue;
    if (!Number.isFinite(alert.lat) || !Number.isFinite(alert.lng)) continue;
    if (typeof alert.at !== "number" || !Number.isFinite(alert.at)) continue;
    out.push({
      id: `physical:convergence:${alert.id}`,
      axis: "physical",
      subtype: "convergence-alert",
      lat: alert.lat,
      lng: alert.lng,
      at: new Date(alert.at).toISOString(),
      severity: alert.tier === "critical" ? "high" : "moderate",
      sourceName: "CrossCheckGlobe convergence radar",
      sourceUrl: null,
      evidenceQuote: shortText(alert.titleKo || alert.titleEn, 200),
      evidenceQuoteEn: shortText(alert.titleEn || alert.titleKo, 200),
      detailKo: `${alert.nameKo} · 독립 축 ${alert.axisCount}개 (${alert.axesKo.join(" · ")})`,
      detailEn: `${alert.nameEn} · ${alert.axisCount} independent axes (${alert.axesEn.join(" · ")})`,
      meta: { flashpointId: alert.flashpointId, tier: alert.tier, axisCount: alert.axisCount },
    });
  }
  return out;
}

/* ─────────────────────────────────────────────────────────────
 *  축 4 · 다매체 보도 교차 확인
 * ───────────────────────────────────────────────────────────── */

export const NEWS_SURGE_MIN_OUTLETS = 2;
export const NEWS_SURGE_HIGH_OUTLETS = 4;
export const NEWS_SURGE_WINDOW_HOURS = 48;

/** 격화·군사·철수 관련 낱말 — 이 낱말이 없는 보도는 「급증」으로 세지 않는다. */
const NEWS_SURGE_CUE_RE =
  /\b(?:strike|strikes|strike[sd]?|airstrike|attack(?:s|ed)?|missile|drone|bomber|tanker|tankers|aircraft|troops|deploy(?:ed|ment)?|evacuat\w*|withdraw\w*|blockade|airspace|closure|closed|war|offensive|mobiliz\w*|reinforc\w*|military|naval|warship|carrier)\b|공습|타격|공격|미사일|드론|급유기|전투기|군용기|파병|배치|철수|대피|봉쇄|영공|폐쇄|전쟁|공세|군사|함정/i;

/** 보도 문구에서 위치 좌표를 고른다 — 기존 핵심어 표(SUBJECTS)의 focus를 그대로 쓴다. */
export function newsFocusCoords(text: string): { lat: number; lng: number } | null {
  const ids = matchKeywordIds(text);
  for (const id of ids) {
    const subject = SUBJECTS.find((s) => s.id === id);
    if (subject?.focus) return { lat: subject.focus.lat, lng: subject.focus.lng };
  }
  return null;
}

function outletKey(item: NewsStreamItem): string {
  const raw = (item.publisher || item.source || "").trim().toLowerCase();
  return raw.replace(/\s+/g, " ").replace(/^the\s+/, "");
}

export type NewsSurgeGroup = {
  lat: number;
  lng: number;
  outlets: string[];
  items: NewsStreamItem[];
  /** 두 번째 서로 다른 매체가 붙은 시각 — 이때부터 「교차 확인」이다 */
  corroboratedAt: string;
};

/**
 * 뉴스 스트림에서 같은 권역·같은 주제의 독립 매체 보도를 묶는다.
 *  - 1등급 매체(`trustTier === 1`)만 센다. 루머 표시 글은 뺀다.
 *  - 같은 매체가 여러 건 써도 한 곳으로 센다.
 *  - 2곳 미만인 묶음은 교차 확인이 아니므로 신호를 만들지 않는다.
 */
export function groupNewsSurge(
  items: readonly NewsStreamItem[] | null | undefined,
  options: { nowMs: number; windowHours?: number } = { nowMs: Date.now() },
): NewsSurgeGroup[] {
  if (!items || items.length === 0) return [];
  const windowHours = options.windowHours ?? NEWS_SURGE_WINDOW_HOURS;
  const sinceMs = options.nowMs - windowHours * 3_600_000;
  const groups = new Map<string, NewsSurgeGroup>();

  for (const item of items) {
    if (!item || item.trustTier !== 1) continue;
    const atMs = Date.parse(item.pubDate ?? "");
    if (!Number.isFinite(atMs) || atMs < sinceMs || atMs > options.nowMs + 15 * 60_000) continue;
    const text = [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].join(" ");
    if (isRumorText(text)) continue;
    if (!NEWS_SURGE_CUE_RE.test(text)) continue;
    const coords = newsFocusCoords(text) ?? THEATER_FLY_TO[item.theater] ?? null;
    if (!coords) continue;
    const key = `${coords.lat.toFixed(1)},${coords.lng.toFixed(1)}`;
    let group = groups.get(key);
    if (!group) {
      group = { lat: coords.lat, lng: coords.lng, outlets: [], items: [], corroboratedAt: "" };
      groups.set(key, group);
    }
    const outlet = outletKey(item);
    if (outlet && !group.outlets.includes(outlet)) group.outlets.push(outlet);
    group.items.push(item);
  }

  const out: NewsSurgeGroup[] = [];
  for (const group of groups.values()) {
    if (group.outlets.length < NEWS_SURGE_MIN_OUTLETS) continue;
    const sorted = [...group.items].sort((a, b) => Date.parse(a.pubDate) - Date.parse(b.pubDate));
    const seen = new Set<string>();
    let corroboratedAt = "";
    for (const item of sorted) {
      const key = outletKey(item);
      if (!key) continue;
      seen.add(key);
      if (seen.size >= NEWS_SURGE_MIN_OUTLETS) {
        corroboratedAt = new Date(Date.parse(item.pubDate)).toISOString();
        break;
      }
    }
    if (!corroboratedAt) continue;
    out.push({ ...group, items: sorted, corroboratedAt });
  }
  return out;
}

/** 다매체 보도 묶음 → 뉴스 급증 축 신호. 2곳 이상일 때만, 4곳 이상이면 high. */
export function newsSurgeSignals(
  items: readonly NewsStreamItem[] | null | undefined,
  options: { nowMs: number; windowHours?: number } = { nowMs: Date.now() },
): FourAxisSignal[] {
  const groups = groupNewsSurge(items, options);
  const out: FourAxisSignal[] = [];
  for (const group of groups) {
    const outletCount = group.outlets.length;
    const severity: FourAxisSeverity = outletCount >= NEWS_SURGE_HIGH_OUTLETS ? "high" : "moderate";
    const lead = group.items[0]!;
    const latest = group.items[group.items.length - 1]!;
    out.push({
      id: `news-surge:${group.lat.toFixed(1)},${group.lng.toFixed(1)}:${group.corroboratedAt}`,
      axis: "news-surge",
      subtype: outletCount >= NEWS_SURGE_HIGH_OUTLETS ? "multi-outlet" : "corroborated",
      lat: group.lat,
      lng: group.lng,
      at: group.corroboratedAt,
      severity,
      sourceName: `${outletCount} outlets · ${group.outlets.slice(0, 4).join(", ")}`,
      sourceUrl: lead.link || null,
      evidenceQuote: shortText(lead.title, 200),
      evidenceQuoteEn: shortText(lead.title, 200),
      detailKo: `서로 다른 1등급 매체 ${outletCount}곳이 같은 권역 격화를 보도 (최근 ${options.windowHours ?? NEWS_SURGE_WINDOW_HOURS}시간)`,
      detailEn: `${outletCount} distinct tier-1 outlets reported escalation in the same zone (last ${options.windowHours ?? NEWS_SURGE_WINDOW_HOURS}h)`,
      meta: {
        outletCount,
        outlets: group.outlets.join(", "),
        latestAt: latest.pubDate,
      },
    });
  }
  return out;
}
