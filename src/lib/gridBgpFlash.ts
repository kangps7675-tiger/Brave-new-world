/**
 * 전력 도매가 급등·BGP 프리픽스 급락을 화면 번쩍(flashAlert)으로 넘기는 전환 감지.
 *
 * 첫 스냅샷은 시장·국가별로 기준선으로만 기록하고 울리지 않는다.
 * 다음 스냅샷부터 «전에는 없던 경보»가 새로 생겼을 때만 한 번씩 넘긴다.
 * - 전력 도매가: 기존 보라색 톤(`kind: "market_surge"`)을 그대로 쓴다. 새 색은 만들지 않는다.
 * - BGP 라우팅: 기존 속보 톤(`kind: "breaking"`)을 그대로 쓴다.
 *
 * 실패한 스냅샷(ok:false·빠진 시장·빠진 국가)은 기준선을 지우지 않는다.
 * 상류가 잠깐 비었다가 돌아왔을 때 이미 울린 경보가 다시 울리지 않게 하려는 것이다.
 */

import type { FlashAlertInput } from "@/lib/flashAlert";
import { qualifyingEnergyEvidence, type EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import type {
  PowerGridAlertKind,
  PowerGridMarket,
  PowerGridPayload,
  PowerGridThresholds,
} from "@/lib/powerGrid";
import type { BgpAnomalyKind, BgpCountrySnapshot, BgpRoutingPayload } from "@/lib/bgpRouting";
import { buildBgpPhysicalInfo, buildPowerPhysicalInfo } from "@/lib/physicalAnomalyFlash";
import { POWER_FOCUS, powerFocusForMarket } from "@/lib/facilityFocus";

export type GridFlashTracker = {
  /** 시장 id → 마지막 스냅샷에 있던 경보 종류 */
  powerSeen: Record<string, PowerGridAlertKind[]>;
  /** 국가 코드 → 마지막 스냅샷에 있던 BGP 이상 종류 */
  bgpSeen: Record<string, BgpAnomalyKind[]>;
};

export function createGridFlashTracker(): GridFlashTracker {
  return { powerSeen: {}, bgpSeen: {} };
}

const POWER_NAME: Record<string, string> = { uk: "영국", de: "독일" };

/**
 * 배너를 누르면 지구본이 옮겨 갈 자리 — 도시가 아니라 실제 발전소.
 * 영국은 사이즈웰 B 원전, 독일은 노이라트 발전소. 좌표·출처는 `@/lib/facilityFocus`가 원천이다.
 */
export { POWER_FOCUS };

const POWER_PRIORITY: readonly PowerGridAlertKind[] = ["negative", "spike", "jump"];
const BGP_PRIORITY: readonly BgpAnomalyKind[] = ["prefix-drop", "prefix-surge", "asn-change"];

function pickByPriority<T extends string>(kinds: readonly T[], priority: readonly T[]): T | null {
  for (const kind of priority) {
    if (kinds.includes(kind)) return kind;
  }
  return null;
}

function symOf(market: PowerGridMarket): string {
  if (market.unit.startsWith("£")) return "£";
  if (market.unit.startsWith("€")) return "€";
  return market.currency === "GBP" ? "£" : "€";
}

function priceTextOf(market: PowerGridMarket): string {
  return `${symOf(market)}${market.price.toFixed(2)}/MWh`;
}

function signedPct(pct: number): string {
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

function spikeThresholdOf(market: PowerGridMarket, thresholds: PowerGridThresholds): number {
  return market.id === "uk" ? thresholds.ukSpikeGbp : thresholds.deSpikeEur;
}

/** 전력 도매가 경보 하나 → 보라색(`market_surge`) flash 입력 */
export function buildPowerFlashInput(
  market: PowerGridMarket,
  kind: PowerGridAlertKind,
  thresholds: PowerGridThresholds,
  nowMs: number,
  opts?: { evidence?: readonly EnergyFlashNewsItem[] | null },
): FlashAlertInput {
  const name = POWER_NAME[market.id] ?? market.nameKo;
  const price = priceTextOf(market);
  const pct = market.change24hPct;

  let title: string;
  if (kind === "negative") {
    title = `${name} 전력 도매가 마이너스 ${price}`;
  } else if (kind === "spike") {
    const limit = spikeThresholdOf(market, thresholds);
    title = `${name} 전력 도매가 ${price} · ${symOf(market)}${limit} 초과`;
  } else {
    const move = pct != null ? signedPct(pct) : "변동";
    title = `${name} 전력 도매가 24시간 ${move} · ${price}`;
  }

  const textParts = [market.periodLabel, pct != null ? `24시간 ${signedPct(pct)}` : null, market.sourceName].filter(
    (v): v is string => Boolean(v),
  );

  const focus = powerFocusForMarket(market.id);
  const evidence = Array.isArray(opts?.evidence) ? opts!.evidence! : [];
  return {
    kind: "market_surge",
    title,
    text: textParts.join(" · "),
    source: market.sourceName,
    category: null,
    lat: focus?.lat ?? null,
    lng: focus?.lng ?? null,
    at: nowMs,
    // 전력망 이상도 «물리 신호» — 연한 주황 배너와 영속 중복 차단(PHYSICAL)을 함께 탄다.
    physicalAnomaly: buildPowerPhysicalInfo(market, kind, thresholds),
    // 전력 도매가 급등은 «확인된 트리거 속보»(공격·사보타주·Tier-1 운영 이상 등)를 동반할 때만
    // Flash로 선다 — 동반 속보가 없으면 pushFlashAlert의 에너지 게이트가 막는다.
    ...(evidence.length > 0 ? { evidence } : {}),
  };
}

/* ── 전력 전환 감지 ───────────────────────────────────── */

export function ingestPowerGridFlash(
  tracker: GridFlashTracker,
  payload: PowerGridPayload | null | undefined,
  nowMs: number,
  opts?: { evidenceNews?: readonly EnergyFlashNewsItem[] | null },
): { tracker: GridFlashTracker; inputs: FlashAlertInput[] } {
  if (!payload || payload.ok !== true || !Array.isArray(payload.markets) || payload.markets.length === 0) {
    return { tracker, inputs: [] };
  }

  const seen: Record<string, PowerGridAlertKind[]> = { ...tracker.powerSeen };
  const inputs: FlashAlertInput[] = [];
  // 전력 도매가 입력에 붙일 «동반 트리거 속보» — 신뢰 출처·키워드를 통과한 것만
  const evidence = qualifyingEnergyEvidence(opts?.evidenceNews, nowMs);

  for (const market of payload.markets) {
    if (!market || typeof market.id !== "string") continue;
    const current = Array.isArray(market.alerts) ? market.alerts : [];
    const prev = tracker.powerSeen[market.id];
    // 처음 본 시장은 기준선만 기록한다
    if (prev) {
      const prevSet = new Set(prev);
      const newly = current.filter((kind) => !prevSet.has(kind));
      const picked = pickByPriority(newly, POWER_PRIORITY);
      if (picked) inputs.push(buildPowerFlashInput(market, picked, payload.thresholds, nowMs, { evidence }));
    }
    seen[market.id] = [...current];
  }

  return { tracker: { ...tracker, powerSeen: seen }, inputs };
}

/* ── BGP 전환 감지 ───────────────────────────────────── */

function countText(value: number): string {
  const rounded = Math.round(value);
  return Math.abs(rounded).toLocaleString("en-US");
}

type DeltaCandidate = { windowLabel: string; metric: string; pct: number; delta: number };

function pickDropDetail(snapshot: BgpCountrySnapshot): DeltaCandidate | null {
  const candidates: DeltaCandidate[] = [];
  if (snapshot.v4Change24h && snapshot.v4Change24h.pct <= -2 && snapshot.v4Change24h.delta <= -25) {
    candidates.push({ windowLabel: "24시간", metric: "IPv4", ...snapshot.v4Change24h });
  }
  if (snapshot.v6Change24h && snapshot.v6Change24h.pct <= -6 && snapshot.v6Change24h.delta <= -40) {
    candidates.push({ windowLabel: "24시간", metric: "IPv6", ...snapshot.v6Change24h });
  }
  if (snapshot.v4Step && snapshot.v4Step.pct <= -1 && snapshot.v4Step.delta <= -20) {
    const hours = snapshot.stepHours != null ? Math.max(1, Math.round(snapshot.stepHours)) : 1;
    candidates.push({ windowLabel: `최근 ${hours}시간`, metric: "IPv4", ...snapshot.v4Step });
  }
  if (candidates.length === 0) return null;
  return candidates.reduce((best, cur) => (cur.pct < best.pct ? cur : best));
}

function pickSurgeDetail(snapshot: BgpCountrySnapshot): DeltaCandidate | null {
  const candidates: DeltaCandidate[] = [];
  if (snapshot.v4Change24h && snapshot.v4Change24h.pct >= 5 && snapshot.v4Change24h.delta >= 25) {
    candidates.push({ windowLabel: "24시간", metric: "IPv4", ...snapshot.v4Change24h });
  }
  if (snapshot.v6Change24h && snapshot.v6Change24h.pct >= 10 && snapshot.v6Change24h.delta >= 50) {
    candidates.push({ windowLabel: "24시간", metric: "IPv6", ...snapshot.v6Change24h });
  }
  if (candidates.length === 0) return null;
  return candidates.reduce((best, cur) => (cur.pct > best.pct ? cur : best));
}

function pickAsnDetail(snapshot: BgpCountrySnapshot): DeltaCandidate | null {
  const candidates: DeltaCandidate[] = [];
  if (
    snapshot.asnsChange24h &&
    Math.abs(snapshot.asnsChange24h.pct) >= 2 &&
    Math.abs(snapshot.asnsChange24h.delta) >= 5
  ) {
    candidates.push({ windowLabel: "24시간", metric: "ASN", ...snapshot.asnsChange24h });
  }
  if (snapshot.asnsStep && Math.abs(snapshot.asnsStep.pct) >= 2 && Math.abs(snapshot.asnsStep.delta) >= 5) {
    const hours = snapshot.stepHours != null ? Math.max(1, Math.round(snapshot.stepHours)) : 1;
    candidates.push({ windowLabel: `최근 ${hours}시간`, metric: "ASN", ...snapshot.asnsStep });
  }
  if (candidates.length === 0) return null;
  return candidates.reduce((best, cur) => (Math.abs(cur.pct) > Math.abs(best.pct) ? cur : best));
}

function deltaDetail(d: DeltaCandidate): string {
  const sign = d.delta > 0 ? "+" : "-";
  const absPct = Math.abs(d.pct).toFixed(1);
  return `${d.windowLabel} ${d.metric} ${sign}${absPct}% (${sign}${countText(d.delta)}개)`;
}

/** BGP 이상 하나 → 주황색(`breaking`) flash 입력 */
export function buildBgpFlashInput(
  snapshot: BgpCountrySnapshot,
  kind: BgpAnomalyKind,
  nowMs: number,
): FlashAlertInput {
  let title: string;
  if (kind === "prefix-drop") {
    const detail = pickDropDetail(snapshot);
    title = `${snapshot.nameKo} BGP 프리픽스 감소${detail ? ` · ${deltaDetail(detail)}` : ""}`;
  } else if (kind === "prefix-surge") {
    const detail = pickSurgeDetail(snapshot);
    title = `${snapshot.nameKo} BGP 프리픽스 급증${detail ? ` · ${deltaDetail(detail)}` : ""}`;
  } else {
    const detail = pickAsnDetail(snapshot);
    title = `${snapshot.nameKo} BGP ASN 수 변화${detail ? ` · ${deltaDetail(detail)}` : ""}`;
  }

  const text = `IPv4 ${countText(snapshot.v4)} · IPv6 ${countText(snapshot.v6)} · ASN ${countText(snapshot.asns)} · RIPEstat RIS 시간별 집계`;
  return {
    kind: "breaking",
    title,
    text,
    source: "RIPEstat",
    category: "flash",
    lat: snapshot.lat,
    lng: snapshot.lng,
    at: nowMs,
    // BGP 장애도 «물리 신호» — 연한 주황 배너와 영속 중복 차단을 함께 탄다.
    physicalAnomaly: buildBgpPhysicalInfo(snapshot, kind),
  };
}

export function ingestBgpFlash(
  tracker: GridFlashTracker,
  payload: BgpRoutingPayload | null | undefined,
  nowMs: number,
): { tracker: GridFlashTracker; inputs: FlashAlertInput[] } {
  if (!payload || payload.ok !== true || !Array.isArray(payload.countries) || payload.countries.length === 0) {
    return { tracker, inputs: [] };
  }

  const seen: Record<string, BgpAnomalyKind[]> = { ...tracker.bgpSeen };
  const inputs: FlashAlertInput[] = [];

  for (const country of payload.countries) {
    if (!country || typeof country.code !== "string") continue;
    const current = Array.isArray(country.alerts) ? country.alerts : [];
    const prev = tracker.bgpSeen[country.code];
    if (prev) {
      const prevSet = new Set(prev);
      const newly = current.filter((kind) => !prevSet.has(kind));
      const picked = pickByPriority(newly, BGP_PRIORITY);
      if (picked) inputs.push(buildBgpFlashInput(country, picked, nowMs));
    }
    seen[country.code] = [...current];
  }

  return { tracker: { ...tracker, bgpSeen: seen }, inputs };
}
