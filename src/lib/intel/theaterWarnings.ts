/**
 * 전장별 징후·경보 평가 (Indications & Warnings).
 *
 * 속보 한 건마다 매긴 확전 계단(`assessEscalation`)을 전장별로 묶어
 * "지금 어느 계단에 있고, 왜 그런가"를 근거와 함께 낸다. 예측이 아니라 이미 들어온
 * 징후를 평가한 것이다. 계단을 매기는 규칙과 가중치는 `escalationAssessment`가 그대로 맡고,
 * 이 파일은 그 결과를 모으는 규칙만 정한다.
 *
 * 지키는 것
 *  - 계단은 근거가 받쳐 줄 때만 올린다. 서로 다른 독립 매체가 2곳 이상 보도했거나
 *    정부 공식 문서가 붙은 속보만 전장 계단을 올린다. 나머지는 「미확인 징후」로 따로 보인다.
 *  - 새 징후가 없으면 저절로 내려간다. 한 속보가 올린 계단은 `WARNING_STEP_DOWN_MS`마다
 *    한 칸씩 낮아진다. 같은 계단 이상의 새 속보가 들어와야 다시 유지된다.
 *  - 계단이 바뀐 기록을 남긴다. 기록은 받아 둔 속보에서 다시 계산하므로 저장이 필요 없고,
 *    같은 입력이면 같은 기록이 나온다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크 의존 없음).
 */

import type { Bilingual, EscalationKind, EscalationLevel } from "@/lib/intel/escalationAssessment";
import { ESCALATION_TIER_LABEL } from "@/lib/intel/escalationAssessment";
import type { NewsTheater } from "@/lib/news/types";

/* ── 정해 둔 값 ───────────────────────────────────────────────── */

/** 전장 계단을 올리려면 필요한 서로 다른 독립 매체 수 (정부 공식 문서가 있으면 1건으로 충분) */
export const WARNING_MIN_INDEPENDENT_SOURCES = 2;

/** 새 징후 없이 이만큼 지나면 계단을 한 칸 내린다 — 48시간 */
export const WARNING_STEP_DOWN_MS = 48 * 3_600_000;

/** 이보다 오래된 속보는 평가에 넣지 않는다. 3계단이 0까지 내려가는 시간(6일)보다 길게 둔다 */
export const WARNING_LOOKBACK_MS = 7 * 24 * 3_600_000;

/** 이 안에 계단이 바뀐 전장을 맨 위로 올린다 — 24시간 */
export const WARNING_CHANGED_WINDOW_MS = 24 * 3_600_000;

/** 근거 줄에 보이는 속보 수 */
export const WARNING_BASIS_LIMIT = 3;

/** 전장별 변화 기록을 몇 줄까지 남기나 */
export const WARNING_LOG_LIMIT = 8;

/* ── 타입 ─────────────────────────────────────────────────────── */

/** 0은 "근거로 확인된 계단 없음" */
export type WarningLevel = 0 | EscalationLevel;

export type WarningDoc = { title: string; url: string };

export type WarningSignal = {
  /** 사건 id — 사건 파일을 열 때 쓴다 */
  id: string;
  theater: NewsTheater;
  /** epoch ms */
  at: number;
  title: string;
  kind: EscalationKind;
  level: EscalationLevel;
  /** 이 속보가 받은 계단 이름(외교·수사 / 국지 교전 / 인프라·항로 / 핵·전략 …) */
  label: Bilingual;
  /** 서로 다른 독립 매체 수 */
  independentCount: number;
  /** 근거가 된 매체 이름 */
  sources: readonly string[];
  /** 붙은 정부 공식 문서 */
  docs: readonly WarningDoc[];
};

export type WarningBasis = WarningSignal & {
  /** 지금 시점에서 이 속보가 받쳐 주는 계단(시간이 지나 내려간 뒤) */
  effectiveLevel: WarningLevel;
  /** 독립 매체 2곳 이상, 또는 정부 공식 문서 */
  qualified: boolean;
};

export type WarningChange = {
  at: number;
  from: WarningLevel;
  to: WarningLevel;
  /** 올라갈 때는 그 계단을 만든 속보, 내려갈 때는 null(새 징후 없이 시간이 지남) */
  causeId: string | null;
  causeTitle: string | null;
};

export type TheaterWarning = {
  theater: NewsTheater;
  label: Bilingual;
  level: WarningLevel;
  levelLabel: Bilingual;
  /** 지금 계단을 받쳐 주는 속보(근거가 확인된 것만) */
  basis: WarningBasis[];
  /** 지금 계단보다 높지만 근거가 모자란 속보 — 계단에는 넣지 않는다 */
  unconfirmed: WarningBasis[];
  /** 최근 계단 변화(최신이 앞) */
  log: WarningChange[];
  /** 최근 `WARNING_CHANGED_WINDOW_MS` 안에 계단이 바뀌었나 */
  changed: boolean;
  /** 마지막 변화 시각 */
  lastChangeAt: number | null;
  /** 지금 계단이 다음에 저절로 내려가는 시각. 계단이 0이면 null */
  nextStepDownAt: number | null;
};

/* ── 이름표 ───────────────────────────────────────────────────── */

export const WARNING_THEATER_LABEL: Record<NewsTheater, Bilingual> = {
  "middle-east": { ko: "중동", en: "Middle East" },
  "russia-ukraine": { ko: "러시아·우크라이나", en: "Russia–Ukraine" },
  "china-taiwan": { ko: "중국·대만", en: "China–Taiwan" },
  korea: { ko: "한반도", en: "Korean Peninsula" },
  japan: { ko: "일본", en: "Japan" },
  "south-asia": { ko: "남아시아", en: "South Asia" },
  "southeast-asia": { ko: "동남아·남중국해", en: "Southeast Asia" },
  "south-america": { ko: "남미", en: "South America" },
  africa: { ko: "아프리카", en: "Africa" },
  arctic: { ko: "북극", en: "Arctic" },
  atlantic: { ko: "대서양", en: "Atlantic" },
  global: { ko: "기타 지역", en: "Elsewhere" },
};

const LEVEL_LABEL: Record<WarningLevel, Bilingual> = {
  0: { ko: "올라간 징후 없음", en: "No raised indications" },
  1: { ko: `1단계 · ${ESCALATION_TIER_LABEL.diplomatic.ko}`, en: `Step 1 · ${ESCALATION_TIER_LABEL.diplomatic.en}` },
  2: { ko: `2단계 · ${ESCALATION_TIER_LABEL.local.ko}`, en: `Step 2 · ${ESCALATION_TIER_LABEL.local.en}` },
  3: { ko: `3단계 · ${ESCALATION_TIER_LABEL.infrastructure.ko}`, en: `Step 3 · ${ESCALATION_TIER_LABEL.infrastructure.en}` },
};

export function warningLevelLabel(level: WarningLevel): Bilingual {
  return LEVEL_LABEL[level];
}

/* ── 계산 ─────────────────────────────────────────────────────── */

function wholeCount(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

/** 이 속보가 전장 계단을 올릴 만큼 근거가 있나 */
export function signalQualifies(signal: Pick<WarningSignal, "independentCount" | "docs">): boolean {
  return wholeCount(signal.independentCount) >= WARNING_MIN_INDEPENDENT_SOURCES || signal.docs.length > 0;
}

/** 시각 t에서 이 속보가 받쳐 주는 계단. 아직 들어오지 않았으면 0 */
export function effectiveLevelAt(signal: Pick<WarningSignal, "at" | "level">, t: number): WarningLevel {
  if (!Number.isFinite(signal.at) || signal.at > t) return 0;
  const steps = Math.floor((t - signal.at) / WARNING_STEP_DOWN_MS);
  return Math.max(0, signal.level - steps) as WarningLevel;
}

/** 근거가 확인된 속보만으로 본 시각 t의 전장 계단 */
export function theaterLevelAt(signals: readonly WarningSignal[], t: number): WarningLevel {
  let best: WarningLevel = 0;
  for (const s of signals) {
    if (!signalQualifies(s)) continue;
    const lv = effectiveLevelAt(s, t);
    if (lv > best) best = lv;
  }
  return best;
}

/**
 * 계단이 바뀐 기록. 계단이 바뀔 수 있는 시각은 두 가지뿐이다 —
 * 근거 있는 속보가 들어온 때, 그리고 그 속보가 한 칸 내려가는 때.
 * 그 시각들을 차례로 보며 바뀐 곳만 남긴다.
 */
export function theaterChangeLog(signals: readonly WarningSignal[], now: number): WarningChange[] {
  const qualified = signals.filter((s) => signalQualifies(s) && Number.isFinite(s.at) && s.at <= now);
  const moments = new Map<number, WarningSignal | null>();
  for (const s of qualified) {
    const prev = moments.get(s.at);
    if (!prev || s.level > prev.level) moments.set(s.at, s);
    for (let k = 1; k <= s.level; k += 1) {
      const t = s.at + k * WARNING_STEP_DOWN_MS;
      if (t > now) break;
      if (!moments.has(t)) moments.set(t, null);
    }
  }
  const times = [...moments.keys()].sort((a, b) => a - b);
  const out: WarningChange[] = [];
  let level: WarningLevel = 0;
  for (const t of times) {
    const next = theaterLevelAt(qualified, t);
    if (next === level) continue;
    const cause = next > level ? moments.get(t) ?? null : null;
    out.push({ at: t, from: level, to: next, causeId: cause?.id ?? null, causeTitle: cause?.title ?? null });
    level = next;
  }
  return out.reverse();
}

function byStrength(a: WarningBasis, b: WarningBasis): number {
  if (b.effectiveLevel !== a.effectiveLevel) return b.effectiveLevel - a.effectiveLevel;
  return b.at - a.at;
}

/** 한 전장의 평가 */
export function assessTheater(
  theater: NewsTheater,
  signals: readonly WarningSignal[],
  now: number,
): TheaterWarning {
  const recent = signals.filter(
    (s) => s.theater === theater && Number.isFinite(s.at) && s.at <= now && now - s.at <= WARNING_LOOKBACK_MS,
  );
  const level = theaterLevelAt(recent, now);
  const rows: WarningBasis[] = recent.map((s) => ({
    ...s,
    effectiveLevel: effectiveLevelAt(s, now),
    qualified: signalQualifies(s),
  }));
  const basis = rows
    .filter((r) => r.qualified && r.effectiveLevel > 0 && r.effectiveLevel === level)
    .sort(byStrength)
    .slice(0, WARNING_BASIS_LIMIT);
  // 근거가 모자란 속보는 지금 계단보다 높을 때만 보인다 — 같거나 낮으면 평가를 바꾸지 않는다
  const unconfirmed = rows
    .filter((r) => !r.qualified && r.effectiveLevel > level)
    .sort(byStrength)
    .slice(0, WARNING_BASIS_LIMIT);
  const fullLog = theaterChangeLog(recent, now);
  const lastChangeAt = fullLog[0]?.at ?? null;
  let nextStepDownAt: number | null = null;
  if (level > 0) {
    // 지금 계단을 받쳐 주는 속보 중 가장 오래 버티는 것이 내려가는 때
    for (const r of rows) {
      if (!r.qualified || r.effectiveLevel !== level) continue;
      const steps = Math.floor((now - r.at) / WARNING_STEP_DOWN_MS);
      const t = r.at + (steps + 1) * WARNING_STEP_DOWN_MS;
      if (nextStepDownAt === null || t > nextStepDownAt) nextStepDownAt = t;
    }
  }
  return {
    theater,
    label: WARNING_THEATER_LABEL[theater],
    level,
    levelLabel: LEVEL_LABEL[level],
    basis,
    unconfirmed,
    log: fullLog.slice(0, WARNING_LOG_LIMIT),
    changed: lastChangeAt !== null && now - lastChangeAt <= WARNING_CHANGED_WINDOW_MS,
    lastChangeAt,
    nextStepDownAt,
  };
}

/**
 * 속보가 들어온 전장을 모두 평가한다.
 * 순서: 최근 계단이 바뀐 전장 → 계단 높은 순 → 미확인 징후가 있는 전장 → 최근 변화 순.
 * 계단도 미확인 징후도 없는 전장은 뺀다.
 */
export function assessTheaters(signals: readonly WarningSignal[], now: number): TheaterWarning[] {
  const theaters = [...new Set(signals.map((s) => s.theater))];
  return theaters
    .map((t) => assessTheater(t, signals, now))
    .filter((w) => w.level > 0 || w.unconfirmed.length > 0 || w.changed)
    .sort((a, b) => {
      if (a.changed !== b.changed) return a.changed ? -1 : 1;
      if (b.level !== a.level) return b.level - a.level;
      if ((b.unconfirmed.length > 0) !== (a.unconfirmed.length > 0)) return b.unconfirmed.length > 0 ? 1 : -1;
      return (b.lastChangeAt ?? 0) - (a.lastChangeAt ?? 0);
    });
}

/** 바뀐 기록 한 줄 — "1단계 → 2단계" / "2단계 → 1단계 (새 징후 없음)" */
export function warningChangeText(change: WarningChange, en: boolean): string {
  const name = (lv: WarningLevel) => (lv === 0 ? (en ? "none" : "없음") : en ? `Step ${lv}` : `${lv}단계`);
  const arrow = `${name(change.from)} → ${name(change.to)}`;
  if (change.to > change.from) return arrow;
  return en ? `${arrow} (no new indication)` : `${arrow} (새 징후 없음)`;
}
