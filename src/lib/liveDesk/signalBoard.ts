/**
 * 속보수신함 최상단 «시그널 보드»와 평시 레이더(`Peacetime Radar`)의 순수 계산.
 *
 * 위기 시 — 확실한 급보(물리 이상치 배수 ×N.N · 예측시장 급등락 · 선행 트리거/회색지대·동맹 조항)를
 * 최상단에 먼저 세운다.
 * 평시 — 급보가 0건인 시간이 더 길다. 빈 상자를 두지 않고 두 가지를 고정으로 보여 준다.
 *   ① 다가오는 하드 카탈리스트 D-Day — 앱이 이미 가진 공식 발표 캘린더(announcementCalendar)만.
 *      데이터가 없으면 그 줄을 지어내지 않고 생략한다.
 *   ② 오늘의 미세 변동 TOP 3 — 지난 24시간 예측시장 확률 변동(±)과 물리 신호 평시 대비 배수(×N.N)
 *      가운데 큰 것부터. 긴급 임계치 미만이어도 «오늘 여기 꿈틀거림»을 본다.
 *
 * 추가 유료 API 0원 · 없는 값을 지어내지 않는다 · 순수 함수만.
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import { normalizeSignalBaseline } from "@/lib/signalBaseline";
import { upcomingAnnouncements, type UpcomingAnnouncement } from "@/lib/announcementCalendar";
import type { LabelLanguage } from "@/lib/layerPrefs";

/** 예측시장 «급등락»으로 보는 24시간 확률 변동 폭(%p) — 오늘 시장이 움직인 사안 기준과 같다 */
export const PREDICTION_URGENT_MOVE_PP = 5;
/** 평시 레이더에 세울 미세 변동 상위 개수 */
export const PEACETIME_TOP_MOVES = 3;

export type PredictionMoveRow = {
  kind: "prediction";
  id: string;
  question: string;
  probability: number;
  /** 0~1 비율 */
  change24h: number;
  url: string;
  urgent: boolean;
};

export type PhysicalMoveRow = {
  kind: "physical";
  id: string;
  title: string;
  /** 평시 대비 배수 */
  multiple: number;
  at: number;
};

export type MicroMoveRow = PredictionMoveRow | PhysicalMoveRow;

export type PeacetimeRadarModel = {
  /** 다가오는 하드 카탈리스트 — 없으면 빈 배열(줄 생략) */
  dday: UpcomingAnnouncement[];
  /** 오늘의 미세 변동 TOP — 없으면 빈 배열 */
  moves: MicroMoveRow[];
};

/** 0~1 비율 → "+4.2%p" */
export function formatPredictionMove(change24h: number): string {
  const pp = change24h * 100;
  const sign = pp > 0 ? "+" : "";
  return `${sign}${pp.toFixed(1)}%p`;
}

/** 0~1 확률 → "42%" (소수점은 1자리 이하 의미 있을 때만) */
export function formatPredictionProbability(probability: number): string {
  const pct = probability * 100;
  const rounded = Math.round(pct * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

/** marketLinks(속보↔예측시장 연결)에서 마켓별 24시간 변동을 뽑아 큰 것부터 */
export function predictionMovesFromLinks(
  links: ReadonlyMap<string, NewsMarketLink> | null | undefined,
  limit = 6,
): PredictionMoveRow[] {
  if (!links) return [];
  const byMarket = new Map<string, PredictionMoveRow>();
  for (const link of links.values()) {
    if (link.change24h == null || !Number.isFinite(link.change24h)) continue;
    if (link.change24h === 0) continue;
    const prev = byMarket.get(link.marketId);
    const row: PredictionMoveRow = {
      kind: "prediction",
      id: link.marketId,
      question: link.question,
      probability: link.probability,
      change24h: link.change24h,
      url: link.url,
      urgent: Math.abs(link.change24h * 100) >= PREDICTION_URGENT_MOVE_PP,
    };
    if (!prev || Math.abs(row.change24h) > Math.abs(prev.change24h)) byMarket.set(link.marketId, row);
  }
  return [...byMarket.values()]
    .sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h))
    .slice(0, Math.max(0, limit));
}

/** 물리 신호 수신함 카드의 평시 대비 배수 — 기준선이 «ok»이고 배수가 있을 때만 */
export function physicalMovesFromItems(
  items: readonly StackItem[],
  limit = 6,
): PhysicalMoveRow[] {
  const out: PhysicalMoveRow[] = [];
  for (const it of items) {
    if (!it.baseline) continue;
    const b = normalizeSignalBaseline(it.baseline);
    if (!b || b.status !== "ok" || b.multiple == null || !Number.isFinite(b.multiple)) continue;
    out.push({ kind: "physical", id: it.id, title: it.title, multiple: b.multiple, at: it.at });
  }
  out.sort((a, b) => b.multiple - a.multiple || b.at - a.at);
  return out.slice(0, Math.max(0, limit));
}

/** 평시 레이더 — 다가오는 D-Day(보유 캘린더만) + 오늘의 미세 변동 TOP 3 */
export function buildPeacetimeRadar(input: {
  now: number;
  items: readonly StackItem[];
  links?: ReadonlyMap<string, NewsMarketLink> | null;
  ddayLimit?: number;
  moveLimit?: number;
}): PeacetimeRadarModel {
  const dday = upcomingAnnouncements(new Date(input.now), input.ddayLimit ?? 3);
  const predictions = predictionMovesFromLinks(input.links, 2);
  const physical = physicalMovesFromItems(input.items, 2);
  const scored: Array<{ row: MicroMoveRow; score: number }> = [
    ...predictions.map((row) => ({ row, score: Math.abs(row.change24h) * 100 })),
    ...physical.map((row) => ({ row, score: Math.max(0, row.multiple - 1) * 100 })),
  ];
  scored.sort((a, b) => b.score - a.score);
  const moves = scored.slice(0, input.moveLimit ?? PEACETIME_TOP_MOVES).map((s) => s.row);
  return { dday, moves };
}

export type UrgentSignalSummary = {
  physical: PhysicalMoveRow[];
  prediction: PredictionMoveRow[];
};

/**
 * 위기 모드 — 급보성 신호가 하나라도 있을 때 최상단에 먼저 세울 행.
 * 물리 이상치(배수)와 예측시장 급등락(연결 마켓의 24시간 변동)만 여기서 세고,
 * 선행 트리거·회색지대는 기존 스트립과 카드 배지가 맡는다.
 */
export function urgentSignalSummary(input: {
  items: readonly StackItem[];
  links?: ReadonlyMap<string, NewsMarketLink> | null;
  limit?: number;
}): UrgentSignalSummary {
  const limit = input.limit ?? 3;
  return {
    physical: physicalMovesFromItems(input.items, limit),
    prediction: predictionMovesFromLinks(input.links, limit).filter((row) => row.urgent),
  };
}

export function isUrgentSignalSummary(s: UrgentSignalSummary): boolean {
  return s.physical.length > 0 || s.prediction.length > 0;
}

/** D-Day 문구 — "D-2" / "D-Day" / "D-18" */
export function ddayLabel(daysUntil: number, en: boolean): string {
  if (daysUntil <= 0) return en ? "D-Day" : "D-Day";
  return `D-${daysUntil}`;
}

export function announcementLabel(ev: UpcomingAnnouncement, lang: LabelLanguage): string {
  return lang === "en" ? ev.label.en : ev.label.ko;
}
