/**
 * 지상 전략 시설 ↔ 실제 감지 신호(이상·타격) 매칭 — 순수 함수만 둔다.
 *
 * 원칙(1000% 트레이딩 정확성 가드, 2026-12-20)
 *  - 매칭은 **시설 id 태그 일치가 1순위**다. 태그가 없으면 임의 반경으로 붙이지 않는다.
 *    - 타격: 불꽃 제목·본문에 시설 이름(한/영, 2자 이상·영문 5자 이상)이 **실제로 언급되고**
 *      좌표가 시설 8km 안일 때만. 이름 없는 반경 매칭은 하지 않는다.
 *    - 이상(지진·열점): 에너지 감시 목록(`energyAnomaly.ENERGY_FACILITIES`)의 facilityId가
 *      이 시설에 태그된 경우만. 좌표 근접 매칭 없음.
 *    - VIIRS 열점(군사기지): 비미국 군사기지 5km 안, FRP ≥ 30MW, 신뢰도 low 제외.
 *  - 교차확인(confirmed) 타격만 경고 수준을 올린다. 단독·유력·자료 없음은 카드 참고 목록에만
 *    남기고 지도 색을 바꾸지 않는다.
 *  - 야경 급감 신호는 이 저장소에 검증된 자료 원천이 없어 쓰지 않는다(만들지 않는다).
 */

import type { FirmsFire } from "@/data/geoTypes";
import type { GroundFacility } from "@/data/groundFacilities";
import { haversineKm } from "@/data/groundFacilities";
import {
  MIN_THERMAL_FRP,
  THERMAL_CRITICAL_FRP,
  type EnergyAnomaly,
} from "@/lib/energyAnomaly";
import type { StrikeFlame } from "@/lib/strikeFlames";

export type GroundFacilityAlertLevel = "critical" | "warning";

export type GroundFacilityStrikeBasis = "tag" | "name-proximity";

export type GroundFacilityStrikeEvidence = {
  strike: StrikeFlame;
  basis: GroundFacilityStrikeBasis;
  distanceKm: number;
};

export type GroundFacilityThermalEvidence = {
  fire: FirmsFire;
  distanceKm: number;
};

export type GroundFacilitySignal = {
  facilityId: string;
  /** 지도 경고색 수준. null이면 평시. */
  level: GroundFacilityAlertLevel | null;
  anomalies: EnergyAnomaly[];
  /** verdict === "confirmed" — 교차확인된 타격 */
  confirmedStrikes: GroundFacilityStrikeEvidence[];
  /** 교차확인 전 보도(단독·유력·자료 없음) — 참고 목록에만 */
  unconfirmedStrikes: GroundFacilityStrikeEvidence[];
  /** 비(非)미국 군사기지 반경의 VIIRS 열점 */
  thermal: GroundFacilityThermalEvidence[];
};

/** 이름 언급만으로 인정하는 최대 거리(km) — 시설명이 속보에 실제로 나와야 한다. */
export const GROUND_STRIKE_NAME_KM = 8;
/** 군사기지 반경 열점 최대 거리(km) — 도심 화재를 기지 타격으로 오인하지 않게 좁게. */
export const GROUND_MILITARY_THERMAL_KM = 5;

/** 카드에 적는 매칭 규칙 한 줄 */
export const GROUND_SIGNAL_MATCH_RULE_KO =
  "매칭 규칙: 시설 id 태그 일치 · 타격은 시설명 언급+8km 이내 · VIIRS 열점은 군사기지 5km 이내·FRP 30MW 이상";
export const GROUND_SIGNAL_MATCH_RULE_EN =
  "Match rule: facility-id tag, or strike text naming the site within 8 km; VIIRS thermal within 5 km of a military site, FRP ≥ 30 MW";

const LEVEL_RANK: Record<GroundFacilityAlertLevel, number> = { warning: 1, critical: 2 };

function worst(a: GroundFacilityAlertLevel | null, b: GroundFacilityAlertLevel | null) {
  if (!a) return b;
  if (!b) return a;
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

/** 속보 본문에 흔하게 나오는 일반명사 — 이름 매칭 토큰으로 쓰지 않는다. */
const STRIKE_NAME_STOPWORDS = new Set([
  "기지",
  "공군기지",
  "해군기지",
  "군사기지",
  "항구",
  "항만",
  "공항",
  "정유소",
  "원전",
  "발사장",
  "시설",
  "base",
  "air base",
  "naval base",
  "army base",
  "port",
  "station",
  "plant",
  "facility",
]);

/** 시설 이름에서 매칭에 쓸 토큰을 만든다(공백 정리·소문자·괄호 설명 제거). */
export function strikeNameTokens(facility: Pick<GroundFacility, "nameKo" | "nameEn">): string[] {
  const tokens: string[] = [];
  const pushTok = (raw: string, minLatin: number, minKo: number) => {
    const t = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    if (!t || STRIKE_NAME_STOPWORDS.has(t)) return;
    const hasKo = /[가-힣]/.test(t);
    if (hasKo ? t.length >= minKo : t.replace(/[^a-z0-9]/g, "").length >= minLatin) {
      tokens.push(t);
      const compact = t.replace(/[^a-z0-9가-힣]/g, "");
      if (compact !== t && (hasKo ? compact.length >= minKo : compact.length >= minLatin)) {
        tokens.push(compact);
      }
    }
  };
  pushTok(facility.nameKo, 5, 2);
  pushTok(facility.nameEn, 5, 2);
  return [...new Set(tokens)];
}

function strikeText(strike: StrikeFlame): string {
  return `${strike.title ?? ""} ${strike.body ?? ""}`.toLowerCase();
}

/** 불꽃 본문이 이 시설의 이름을 실제로 언급하는가. */
export function strikeMentionsFacility(
  strike: StrikeFlame,
  facility: Pick<GroundFacility, "nameKo" | "nameEn">,
): boolean {
  const text = strikeText(strike);
  if (!text.trim()) return false;
  const compactText = text.replace(/[^a-z0-9가-힣]/g, "");
  for (const tok of strikeNameTokens(facility)) {
    if (text.includes(tok)) return true;
    const compactTok = tok.replace(/[^a-z0-9가-힣]/g, "");
    if (compactTok.length >= 5 && compactText.includes(compactTok)) return true;
  }
  return false;
}

/**
 * 시설 목록·이상·타격·열점 → 시설별 신호 맵.
 * 신호가 하나도 없는 시설은 맵에 넣지 않는다.
 */
export function buildGroundFacilitySignals(
  facilities: readonly GroundFacility[],
  input: {
    anomalies?: readonly EnergyAnomaly[] | null;
    strikes?: readonly StrikeFlame[] | null;
    fires?: readonly FirmsFire[] | null;
  },
): Map<string, GroundFacilitySignal> {
  const out = new Map<string, GroundFacilitySignal>();
  if (facilities.length === 0) return out;

  const ensure = (facilityId: string): GroundFacilitySignal => {
    let s = out.get(facilityId);
    if (!s) {
      s = {
        facilityId,
        level: null,
        anomalies: [],
        confirmedStrikes: [],
        unconfirmedStrikes: [],
        thermal: [],
      };
      out.set(facilityId, s);
    }
    return s;
  };

  const byAnomalyId = new Map<string, GroundFacility>();
  const byStrikeId = new Map<string, GroundFacility>();
  for (const f of facilities) {
    for (const id of f.energyAnomalyIds ?? []) byAnomalyId.set(id, f);
    for (const id of f.strikeFacilityIds ?? []) byStrikeId.set(id, f);
  }

  /* ── 1) 에너지 시설 이상 (지진·열점) — facilityId 태그가 붙은 시설만 ── */
  for (const a of input.anomalies ?? []) {
    const facility = byAnomalyId.get(a.facilityId);
    if (!facility) continue;
    const s = ensure(facility.id);
    s.anomalies.push(a);
    s.level = worst(s.level, a.severity === "critical" ? "critical" : "warning");
  }

  /* ── 2) 공습 불꽃 — ① 시설 태그 일치 ② 시설명 언급 + 8km 이내만 ── */
  const military = facilities.filter((f) => f.kind === "military");
  for (const st of input.strikes ?? []) {
    let facility: GroundFacility | undefined;
    let basis: GroundFacilityStrikeBasis = "tag";
    let km = 0;
    const tagId = st.facility?.id;
    if (tagId && byStrikeId.has(tagId)) {
      facility = byStrikeId.get(tagId);
    } else if (Number.isFinite(st.lat) && Number.isFinite(st.lng)) {
      // 에너지·핵 시설은 태그가 없으면 붙이지 않는다. 군사기지는 이름이 본문에 있을 때만.
      let best: { facility: GroundFacility; km: number } | null = null;
      for (const m of military) {
        const d = haversineKm(st.lat, st.lng, m.lat, m.lng);
        if (d > GROUND_STRIKE_NAME_KM) continue;
        if (!strikeMentionsFacility(st, m)) continue;
        if (!best || d < best.km) best = { facility: m, km: d };
      }
      if (best) {
        facility = best.facility;
        basis = "name-proximity";
        km = best.km;
      }
    }
    if (!facility) continue;
    const evidence: GroundFacilityStrikeEvidence = { strike: st, basis, distanceKm: km };
    const sig = ensure(facility.id);
    if (st.verdict === "confirmed") {
      sig.confirmedStrikes.push(evidence);
      sig.level = worst(sig.level, "critical");
    } else {
      sig.unconfirmedStrikes.push(evidence);
    }
  }

  /* ── 3) VIIRS 열점 — 비(非)미국 군사기지 5km 안, FRP 30MW 이상, 저신뢰 제외 ── */
  for (const fire of input.fires ?? []) {
    const frp = fire.frp ?? 0;
    if (!(frp >= MIN_THERMAL_FRP)) continue;
    if (String(fire.confidence ?? "").toLowerCase() === "low") continue;
    if (!Number.isFinite(fire.lat) || !Number.isFinite(fire.lng)) continue;
    let best: { facility: GroundFacility; km: number } | null = null;
    for (const f of military) {
      const km = haversineKm(fire.lat, fire.lng, f.lat, f.lng);
      if (km <= GROUND_MILITARY_THERMAL_KM && (!best || km < best.km)) best = { facility: f, km };
    }
    if (!best) continue;
    const sig = ensure(best.facility.id);
    sig.thermal.push({ fire, distanceKm: best.km });
    sig.level = worst(sig.level, frp >= THERMAL_CRITICAL_FRP ? "critical" : "warning");
  }

  return out;
}

/** 지도 색칠용 — 경고 수준이 있는 시설만 담은 Map. */
export function groundFacilityAlertLevelMap(
  signals: ReadonlyMap<string, GroundFacilitySignal>,
): Map<string, GroundFacilityAlertLevel> {
  const out = new Map<string, GroundFacilityAlertLevel>();
  for (const [id, s] of signals) {
    if (s.level) out.set(id, s.level);
  }
  return out;
}

/** 시설 하나의 신호를 꺼낸다(없으면 null). */
export function groundFacilitySignalFor(
  signals: ReadonlyMap<string, GroundFacilitySignal>,
  facilityId: string | null | undefined,
): GroundFacilitySignal | null {
  if (!facilityId) return null;
  return signals.get(facilityId) ?? null;
}
