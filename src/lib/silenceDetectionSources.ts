/**
 * 침묵 감지 신호 매핑 — 이미 수집·보관 중인 자료를 `SilenceSignalInput`으로 옮기는 순수 함수만 둔다.
 *
 * 쓰는 자료(추가 유료 API 0원 · LLM 0원)
 *  - IMF PortWatch 일일 초크포인트 통과량(해협 4곳): 최근 7일 일평균 vs 직전 90일·1년 전 같은 주 기준선
 *  - AIS 초크포인트 게이트 통과 이벤트(D1 `ais_zone_crossings`): 최근 24시간 vs 직전 7일 일평균
 *  - BGP 공지 프리픽스(RIPEstat 48시간 시계열, 6개국): 현재 vs 24시간 전
 *  - ADS-B 군용기 스냅숏(D1 `adsb_aircraft`): 현재 척수만 있고 일별 기준선은 아직 없다 → 「기준선 미확보」
 *
 * 여기서는 판정하지 않는다. 판정은 `silenceDetection.ts`의 `evaluateSilenceSignal`이 한다.
 */

import { STRAIT_TARGETS, STRAIT_TRANSIT_BASELINE_DAYS, STRAIT_TRANSIT_MIN_BASELINE_DAYS } from "@/lib/straitTransit";
import type { StraitTransitSnapshot } from "@/lib/straitTransit";
import { BGP_COUNTRIES } from "@/lib/bgpRouting";
import type { BgpCountryCode, BgpRoutingPayload } from "@/lib/bgpRouting";
import type { SilenceSignalInput, SilenceText } from "@/lib/silenceDetection";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** PortWatch 일일 자료가 이보다 오래됐으면 stale로 보고 판정에서 뺀다(주 1회 갱신) */
export const SILENCE_STRAIT_STALE_AGE_DAYS = 10;
/** PortWatch 기준선 창(일) — 표본 일수 표기에 쓴다 */
export const SILENCE_STRAIT_BASELINE_SAMPLES = STRAIT_TRANSIT_BASELINE_DAYS;
/** PortWatch 급감 임계 — 원자료의 severe_drop(-40%)과 같은 값 */
export const SILENCE_STRAIT_DROP_PCT = -40;

/** AIS 게이트 기준선 창(일) — 직전 7일 */
export const SILENCE_AIS_BASELINE_DAYS = 7;
/** 기준선 인정 최소 관측 일수 */
export const SILENCE_AIS_MIN_BASELINE_DAYS = 4;
/** 일평균 이보다 적으면 표본이 묽어 판정하지 않는다(건/일) */
export const SILENCE_AIS_BASELINE_FLOOR = 5;
/** AIS 수집기 스냅숏(`ais_vessels`)이 이보다 오래되면 수집기 지연으로 본다 */
export const SILENCE_AIS_COLLECTOR_STALE_MS = 2 * HOUR_MS;
/** ADS-B 군용 스냅숏 신선 창(`d1MaritimeAir`의 25분과 같은 값) */
export const SILENCE_ADSB_MIL_FRESH_MS = 25 * 60_000;
/** BGP 관측 시각이 이보다 오래되면 stale */
export const SILENCE_BGP_STALE_HOURS = 12;
/** BGP 프리픽스 급감 임계(%) */
export const SILENCE_BGP_DROP_PCT = -25;

/** D1에서 읽어 온 AIS 게이트 구역 하나의 집계 */
export type SilenceAisGateRollup = {
  zoneId: string;
  /** 최근 24시간 통과 이벤트 수 */
  currentCount: number;
  /** 직전 7일(최근 24시간 제외) 통과 이벤트 합계 */
  baselineTotal: number;
  /** 직전 7일 가운데 이벤트가 관측된 날 수 */
  baselineDaysWithData: number;
  /** 이 구역에서 마지막으로 관측된 이벤트 시각(ISO). 없으면 null */
  lastSeenAt: string | null;
};

/** D1 묶음 — 읽기 실패는 호출측이 null로 표현한다 */
export type SilenceDbRollup = {
  aisLastIngestedAt: string | null;
  adsbMilLastIngestedAt: string | null;
  adsbMilFreshCount: number;
  aisGates: SilenceAisGateRollup[];
};

/**
 * AIS 게이트 구역 이름 — `workers/cron-ingest/src/aisZones.ts`의 `AIS_GATE_ZONES`와 같은 id.
 * (워커 모듈은 Next tsconfig 밖이라 이름표만 여기에 둔다. 순서도 워커와 같다.)
 */
export const SILENCE_AIS_GATE_LABELS: Record<string, SilenceText> = {
  hormuz: { ko: "호르무즈 해협", en: "Strait of Hormuz" },
  "bab-el-mandeb": { ko: "바브엘만데브 해협", en: "Bab el-Mandeb" },
  suez: { ko: "수에즈 운하", en: "Suez Canal" },
  malacca: { ko: "믈라카 해협", en: "Strait of Malacca" },
  "taiwan-strait": { ko: "대만 해협", en: "Taiwan Strait" },
  "bashi-channel": { ko: "바시 해협 (대만-필리핀)", en: "Bashi Channel" },
  bosporus: { ko: "보스포루스 해협", en: "Bosporus" },
  panama: { ko: "파나마 운하", en: "Panama Canal" },
  "great-belt": { ko: "덴마크 해협 (대벨트)", en: "Danish Straits (Great Belt)" },
  "gulf-of-finland": { ko: "핀란드만", en: "Gulf of Finland" },
  "bering-strait": { ko: "베링 해협", en: "Bering Strait" },
};

export const SILENCE_AIS_GATE_IDS: readonly string[] = Object.keys(SILENCE_AIS_GATE_LABELS);

function ageMsOf(iso: string | null | undefined, nowMs: number): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts) || !Number.isFinite(nowMs)) return null;
  return nowMs - ts;
}

const STRAIT_UNIT: SilenceText = { ko: "척/일", en: "ships/day" };
const STRAIT_BASELINE_NOTE: SilenceText = {
  ko: "최근 7일 일평균 vs 앞선 90일·1년 전 같은 주 기준선",
  en: "7-day daily avg vs. prior 90-day & prior-year same-week baseline",
};

/** 해협 통항 신호 4곳. 스냅숏이 null(상류 실패)이면 4곳 모두 수집 상태 확인 불가로 둔다 */
export function straitSignalsFromSnapshot(
  snapshot: StraitTransitSnapshot | null,
  nowMs: number,
): SilenceSignalInput[] {
  if (!snapshot) {
    return STRAIT_TARGETS.map((target) => ({
      id: `strait:${target.id}`,
      group: "strait" as const,
      label: target.name,
      source: "IMF PortWatch (IMF/Oxford)",
      sourceUrl: "https://portwatch.imf.org/datasets/42132aa4e2fc4d41bdaf9a445f688931/about",
      feedState: "unavailable" as const,
      current: null,
      baseline: null,
      baselineSampleDays: 0,
      minBaselineSamples: STRAIT_TRANSIT_MIN_BASELINE_DAYS,
      baselineNote: STRAIT_BASELINE_NOTE,
      lastSeenAt: null,
      observedAt: null,
      unit: STRAIT_UNIT,
      dropPctThreshold: SILENCE_STRAIT_DROP_PCT,
    }));
  }

  const byId = new Map(snapshot.straits.map((s) => [s.id, s]));
  return STRAIT_TARGETS.map((target) => {
    const strait = byId.get(target.id);
    const latestDate = strait?.latestDate ?? null;
    let feedState: SilenceSignalInput["feedState"] = "ok";
    if (!strait || !latestDate) {
      feedState = "unavailable";
    } else {
      const ageDays = ageMsOf(`${latestDate}T00:00:00.000Z`, nowMs);
      if (ageDays == null || ageDays > SILENCE_STRAIT_STALE_AGE_DAYS * DAY_MS) feedState = "stale";
    }
    const baseline = strait?.total.baselineAvg ?? null;
    return {
      id: `strait:${target.id}`,
      group: "strait" as const,
      label: strait?.name ?? target.name,
      source: strait?.source ?? snapshot.source,
      sourceUrl: strait?.sourceUrl ?? snapshot.sourceUrl,
      feedState,
      current: strait?.total.recentAvg ?? null,
      baseline,
      baselineSampleDays: baseline != null ? SILENCE_STRAIT_BASELINE_SAMPLES : 0,
      minBaselineSamples: STRAIT_TRANSIT_MIN_BASELINE_DAYS,
      baselineNote: STRAIT_BASELINE_NOTE,
      lastSeenAt: latestDate ? `${latestDate}T00:00:00.000Z` : null,
      observedAt: latestDate ? `${latestDate}T00:00:00.000Z` : null,
      unit: STRAIT_UNIT,
      dropPctThreshold: SILENCE_STRAIT_DROP_PCT,
    };
  });
}

function zoneLabel(zoneId: string): SilenceText {
  return SILENCE_AIS_GATE_LABELS[zoneId] ?? { ko: `AIS 게이트 ${zoneId}`, en: `AIS gate ${zoneId}` };
}

const AIS_UNIT: SilenceText = { ko: "건/24h", en: "events/24h" };
const AIS_BASELINE_NOTE: SilenceText = {
  ko: "지난 7일 일평균 게이트 통과 이벤트",
  en: "Prior 7-day daily avg gate crossings",
};

/**
 * AIS 초크포인트 게이트 신호.
 * D1 묶음이 null(읽기 실패)이거나 `ais_vessels` 스냅숏이 2시간 넘게 오래됐으면
 * 모두 「수집 상태 확인 불가 · 침묵 판정 제외」로 둔다 — 0건을 침묵으로 오인하지 않는다.
 */
export function aisGateSignalsFromRollup(
  rollup: SilenceDbRollup | null,
  nowMs: number,
): SilenceSignalInput[] {
  if (!rollup) {
    return SILENCE_AIS_GATE_IDS.map((zoneId) => ({
      id: `ais:${zoneId}`,
      group: "ais_gate" as const,
      label: zoneLabel(zoneId),
      source: "CrossCheckGlobe AIS gate log (D1)",
      sourceUrl: null,
      feedState: "unavailable" as const,
      current: null,
      baseline: null,
      baselineSampleDays: 0,
      minBaselineSamples: SILENCE_AIS_MIN_BASELINE_DAYS,
      baselineFloor: SILENCE_AIS_BASELINE_FLOOR,
      baselineNote: AIS_BASELINE_NOTE,
      lastSeenAt: null,
      observedAt: null,
      unit: AIS_UNIT,
      dropPctThreshold: -40,
    }));
  }

  const aisAge = ageMsOf(rollup.aisLastIngestedAt, nowMs);
  const collectorState: SilenceSignalInput["feedState"] =
    aisAge == null ? "unavailable" : aisAge > SILENCE_AIS_COLLECTOR_STALE_MS ? "stale" : "ok";

  const byZone = new Map(rollup.aisGates.map((g) => [g.zoneId, g]));
  const zoneIds = [...SILENCE_AIS_GATE_IDS];
  for (const z of rollup.aisGates) if (!zoneIds.includes(z.zoneId)) zoneIds.push(z.zoneId);

  return zoneIds.map((zoneId) => {
    const gate = byZone.get(zoneId);
    const baselineTotal = gate?.baselineTotal ?? 0;
    const baseline = gate ? baselineTotal / SILENCE_AIS_BASELINE_DAYS : null;
    return {
      id: `ais:${zoneId}`,
      group: "ais_gate" as const,
      label: zoneLabel(zoneId),
      source: "CrossCheckGlobe AIS gate log (D1)",
      sourceUrl: null,
      feedState: collectorState,
      current: gate ? gate.currentCount : 0,
      baseline,
      baselineSampleDays: gate?.baselineDaysWithData ?? 0,
      minBaselineSamples: SILENCE_AIS_MIN_BASELINE_DAYS,
      baselineFloor: SILENCE_AIS_BASELINE_FLOOR,
      baselineNote: AIS_BASELINE_NOTE,
      lastSeenAt: gate?.lastSeenAt ?? null,
      observedAt: rollup.aisLastIngestedAt,
      unit: AIS_UNIT,
      dropPctThreshold: -40,
    };
  });
}

/**
 * ADS-B 군용기 스냅숏 — 현재 D1에 쌓인 신선한 척수만 있고 일별 평시 기준선은 없다.
 * 그래서 정상 상태여도 판정은 「기준선 미확보」로 남는다(0이어도 침묵이라 하지 않는다).
 */
export function adsbMilSignalFromRollup(rollup: SilenceDbRollup | null, nowMs: number): SilenceSignalInput {
  const base: Omit<SilenceSignalInput, "feedState" | "current" | "lastSeenAt"> = {
    id: "adsb:mil",
    group: "adsb",
    label: { ko: "ADS-B 군용기 스냅숏", en: "ADS-B military snapshot" },
    source: "ADSB.lol · D1 cron",
    sourceUrl: "https://globe.adsb.lol/",
    baseline: null,
    baselineSampleDays: 0,
    minBaselineSamples: 1,
    baselineNote: { ko: "일별 평시 기준선 미적립", en: "No daily baseline stored" },
    observedAt: rollup?.adsbMilLastIngestedAt ?? null,
    unit: { ko: "대", en: "aircraft" },
  };
  if (!rollup) return { ...base, feedState: "unavailable", current: null, lastSeenAt: null };
  const age = ageMsOf(rollup.adsbMilLastIngestedAt, nowMs);
  if (age == null) return { ...base, feedState: "unavailable", current: null, lastSeenAt: null };
  if (age > SILENCE_ADSB_MIL_FRESH_MS) {
    return { ...base, feedState: "stale", current: null, lastSeenAt: rollup.adsbMilLastIngestedAt };
  }
  return {
    ...base,
    feedState: "ok",
    current: rollup.adsbMilFreshCount,
    lastSeenAt: rollup.adsbMilLastIngestedAt,
  };
}

const BGP_UNIT: SilenceText = { ko: "개", en: "prefixes" };
const BGP_BASELINE_NOTE: SilenceText = {
  ko: "24시간 전 관측 대비 (RIPEstat 시간별)",
  en: "vs. observation 24h earlier (RIPEstat hourly)",
};

function bgpCountry(code: BgpCountryCode) {
  return BGP_COUNTRIES.find((c) => c.code === code)!;
}

/** BGP 공지 IPv4 프리픽스 신호 6개국. 상류 실패 국가는 그 나라만 수집 상태 확인 불가 */
export function bgpSignalsFromPayload(payload: BgpRoutingPayload | null, nowMs: number): SilenceSignalInput[] {
  if (!payload) {
    return BGP_COUNTRIES.map((country) => ({
      id: `bgp:${country.code}:v4`,
      group: "bgp" as const,
      label: { ko: `BGP IPv4 프리픽스 · ${country.nameKo}`, en: `BGP IPv4 prefixes · ${country.nameEn}` },
      source: "RIPE NCC (RIPEstat)",
      sourceUrl: "https://stat.ripe.net/",
      feedState: "unavailable" as const,
      current: null,
      baseline: null,
      baselineSampleDays: 0,
      minBaselineSamples: 1,
      baselineNote: BGP_BASELINE_NOTE,
      lastSeenAt: null,
      observedAt: null,
      unit: BGP_UNIT,
      dropPctThreshold: SILENCE_BGP_DROP_PCT,
    }));
  }

  const byCode = new Map(payload.countries.map((c) => [c.code, c]));
  return BGP_COUNTRIES.map((country) => {
    const snap = byCode.get(country.code);
    const label: SilenceText = {
      ko: `BGP IPv4 프리픽스 · ${country.nameKo}`,
      en: `BGP IPv4 prefixes · ${country.nameEn}`,
    };
    if (!snap) {
      return {
        id: `bgp:${country.code}:v4`,
        group: "bgp" as const,
        label,
        source: payload.attribution || "RIPE NCC (RIPEstat)",
        sourceUrl: payload.sourceUrl || "https://stat.ripe.net/",
        feedState: "unavailable" as const,
        current: null,
        baseline: null,
        baselineSampleDays: 0,
        minBaselineSamples: 1,
        baselineNote: BGP_BASELINE_NOTE,
        lastSeenAt: null,
        observedAt: null,
        unit: BGP_UNIT,
        dropPctThreshold: SILENCE_BGP_DROP_PCT,
      };
    }
    const age = ageMsOf(snap.observedAt, nowMs);
    const feedState: SilenceSignalInput["feedState"] =
      age == null || age > SILENCE_BGP_STALE_HOURS * HOUR_MS ? "stale" : "ok";
    const change = snap.v4Change24h;
    const baseline = change && Number.isFinite(change.delta) ? Math.max(0, snap.v4 - change.delta) : null;
    return {
      id: `bgp:${country.code}:v4`,
      group: "bgp" as const,
      label,
      source: payload.attribution || "RIPE NCC (RIPEstat)",
      sourceUrl: snap.sourceUrl || payload.sourceUrl || "https://stat.ripe.net/",
      feedState,
      current: snap.v4,
      baseline,
      baselineSampleDays: baseline != null ? 1 : 0,
      minBaselineSamples: 1,
      baselineNote: BGP_BASELINE_NOTE,
      lastSeenAt: snap.observedAt,
      observedAt: snap.observedAt,
      unit: BGP_UNIT,
      dropPctThreshold: SILENCE_BGP_DROP_PCT,
    };
  });
}

/** BGP 실패 국가 이름표 — 라우트가 전체 실패 시에도 같은 목록을 유지하도록 */
export function bgpFailureCountryLabel(code: BgpCountryCode): SilenceText {
  const c = bgpCountry(code);
  return { ko: `BGP IPv4 프리픽스 · ${c.nameKo}`, en: `BGP IPv4 prefixes · ${c.nameEn}` };
}
