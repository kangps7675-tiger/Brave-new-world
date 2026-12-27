/**
 * 「트레이더 상황판」(모드 3)의 순수 계산 — React·네트워크 없음.
 *
 * 보드는 이미 지구본이 받아 둔 자료(UKMTO · IMF PortWatch · USGS/NASA · SEC/DSCA ·
 * Polymarket · Kalshi · 뉴스 풀)만 재사용한다. 여기서는 숫자를 지어내지 않고
 * 있는 값만 정리하며, 값이 없으면 null을 돌려 화면이 「미확인」으로 적게 한다.
 */

import { LOGISTICS_RISK_POINTS } from "@/data/logisticsRiskPoints";
import type { StaticPoint } from "@/data/geoTypes";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { ChokepointAisObservation } from "@/lib/chokepointStressForUi";
import { stressForChokepoint } from "@/lib/chokepointStressForUi";
import type { ChokepointStress } from "@/lib/logisticsStress";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { MoverNews, MarketMover } from "@/lib/marketMovers";
import { pickMarketMovers, pickSpreadBadges } from "@/lib/marketMovers";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  selectTraderTriggers,
  traderTriggerKindLabel,
  TRADER_TRIGGER_ORDER,
  type TraderTriggerKind,
} from "@/lib/traderGeopoliticalTriggers";

/** 「5대 해협」 — 호르무즈 · 수에즈 · 바브엘만데브 · 말라카 · 대만 */
export const TRADER_BOARD_CHOKEPOINT_IDS: readonly string[] = [
  "choke-hormuz",
  "choke-suez",
  "choke-bab-el-mandeb",
  "choke-malacca",
  "choke-taiwan",
];

export type TraderBoardChokepoint = {
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  stress: ChokepointStress;
  /** IMF PortWatch 최근 통과량 변화율(%). 없으면 null */
  changePct: number | null;
  observedAt: string | null;
  /** 시연용 관측인가 — true면 화면에 DEMO 표시 */
  isDemo: boolean;
};

/**
 * 5대 해협의 물류 스트레스 — 지구본 초크포인트와 같은 계산(`stressForChokepoint`)을 쓴다.
 * UKMTO A급 사건이 없으면 등급은 `unknown`(관측 부족)이고, PortWatch 통과량 변화율은 따로 남는다.
 */
export function buildTraderBoardChokepoints(
  ukmtoIncidents: readonly UkmtoIncidentPoint[],
  byChokeId: Record<string, ChokepointAisObservation>,
  points: readonly StaticPoint[] = LOGISTICS_RISK_POINTS,
): TraderBoardChokepoint[] {
  const out: TraderBoardChokepoint[] = [];
  for (const id of TRADER_BOARD_CHOKEPOINT_IDS) {
    const point = points.find((p) => p.id === id);
    if (!point) continue;
    const ais = byChokeId[id] ?? null;
    const stress = stressForChokepoint(point, [...ukmtoIncidents], ais);
    const nameEn =
      typeof point.meta?.nameEn === "string" && point.meta.nameEn.trim()
        ? point.meta.nameEn
        : point.name;
    out.push({
      id,
      nameKo: point.name,
      nameEn,
      lat: point.lat,
      lng: point.lng,
      stress,
      changePct: ais && Number.isFinite(ais.changePct) ? ais.changePct : null,
      observedAt: ais?.observedAt ?? null,
      isDemo: ais?.isDemo === true,
    });
  }
  return out;
}

export type ChokepointLevelCounts = {
  elevated: number;
  watch: number;
  normal: number;
  unknown: number;
};

/** 해협 스트레스 등급별 개수 — 보드 머리의 한 줄 요약 */
export function countChokepointLevels(
  rows: readonly Pick<TraderBoardChokepoint, "stress">[],
): ChokepointLevelCounts {
  const counts: ChokepointLevelCounts = { elevated: 0, watch: 0, normal: 0, unknown: 0 };
  for (const row of rows) counts[row.stress.level] += 1;
  return counts;
}

/** 통과량 변화율 글자 — "+3.2%" · "-23.5%". 값이 없으면 null(화면은 「미확인」) */
export function formatTransitChangePct(pct: number | null | undefined): string | null {
  if (pct == null || !Number.isFinite(pct)) return null;
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

/** 거래대금 표시 — "$1.2M". 값이 없으면 null */
export function formatUsdCompact(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value) || value < 0) return null;
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${Math.round(value / 1_000)}K`;
  return `$${Math.round(value)}`;
}

/** 예측시장 24시간 급변 — Polymarket 24시간 변동 5%p 이상만(기존 pickMarketMovers 그대로) */
export function pickTraderBoardMovers(
  markets: readonly PolymarketMarket[],
  news: readonly MoverNews[],
  now: number,
  max = 5,
): MarketMover[] {
  return pickMarketMovers(markets, news, [], now, max);
}

/** Polymarket ↔ Kalshi 괴리 — 3%p 이상만(기존 pickSpreadBadges 그대로) */
export function pickTraderBoardSpreads(
  matches: readonly KalshiSpreadMatch[],
  now: number,
  max = 3,
): KalshiSpreadMatch[] {
  return pickSpreadBadges(matches, now, max);
}

/**
 * 「공급망 불가항력 · 수출통제」 갈래만 추린 뉴스 — TraderTriggersStrip에 넘긴다.
 * 판별 규칙은 기존 `selectTraderTriggers` 그대로(신뢰 매체 · 공식 발표 · 최근 72시간).
 */
export function selectSupplyChainTriggers(
  items: readonly NewsStreamItem[],
  now: number,
  limit = 40,
): NewsStreamItem[] {
  return selectTraderTriggers(items, { now, limit, maxAgeMs: 72 * 3_600_000 })
    .filter((entry) => entry.kind === "supply_force_majeure")
    .map((entry) => entry.item);
}

export type TraderTriggerKindCount = {
  kind: TraderTriggerKind;
  count: number;
};

/** 네 갈래 트리거 개수 — 「공급망 외 갈래」 안내 줄용. 순서는 TRADER_TRIGGER_ORDER */
export function countTraderTriggerKinds(
  items: readonly NewsStreamItem[],
  now: number,
  limit = 80,
): TraderTriggerKindCount[] {
  const entries = selectTraderTriggers(items, { now, limit, maxAgeMs: 72 * 3_600_000 });
  const counts = new Map<TraderTriggerKind, number>();
  for (const entry of entries) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  return TRADER_TRIGGER_ORDER.map((kind) => ({ kind, count: counts.get(kind) ?? 0 }));
}

/** 갈래 이름을 언어에 맞춰 — 컴포넌트의 안내 줄에서 쓴다 */
export function triggerKindLabel(kind: TraderTriggerKind, en: boolean): string {
  return traderTriggerKindLabel(kind, en ? "en" : "ko");
}
