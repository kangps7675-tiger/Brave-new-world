/**
 * 첫 화면 「핵심 선행 신호 히어로」 — 어느 신호 하나를 세울지 고르는 순수 계산.
 *
 * 새 방문자가 접속하고 3초 안에 「지금 뉴스보다 먼저 튄 신호 1건」을 보도록,
 * `buildLeadLagSignals`가 만들어 둔 신호 목록에서 가장 무거운 것 하나를 골라
 * 화면에 필요한 값(문장·출처·경과 시간·지도 좌표)으로 풀어 준다.
 *
 * 지키는 것
 *  - 신호가 없으면 null을 돌려준다. 문장이나 좌표를 지어내지 않는다.
 *  - 좌표는 주체 핵심어(`SUBJECTS`)의 focus만 쓴다. 없으면 null — 이동 버튼을 달지 않는다.
 *  - 「시차」는 신호 기준 시각(at)에서 지금까지 지난 시간으로만 적는다.
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import { primarySubjectOf, type LeadLagLang, type LeadLagSignal, type LeadLagSignalKind } from "@/lib/marketLeadLag";
import { subjectById } from "@/lib/polymarket/keywords";
import { facilityFocusForSignalId } from "@/lib/facilityFocus";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import { formatPredictionMove, physicalMovesFromItems, predictionMovesFromLinks } from "@/lib/liveDesk/signalBoard";
import { formatBaselineMultiple } from "@/lib/signalBaseline";

/**
 * PC 상단 히어로의 «실시간 시그널» 줄 — 정적 선행 피드(UN 보도자료 등)보다 먼저 뜬다.
 * 실시간 물리 이상치(평시 대비 배수) · 예측시장 급등락 · 트레이더 선행 트리거 요약.
 */
export type FirstSignalLivePriority = {
  kind: "physical" | "prediction" | "trigger";
  kindLabel: string;
  label: string;
  detail: string;
  ageLabel: string | null;
  focus: HeroSignalFocus | null;
  itemId: string | null;
};

export function buildLiveSignalPriority(input: {
  items: readonly StackItem[];
  links?: ReadonlyMap<string, NewsMarketLink> | null;
  triggerCount?: number;
  triggerLabel?: string | null;
  now: number;
  lang: LeadLagLang;
}): FirstSignalLivePriority | null {
  const en = input.lang === "en";
  const physical = physicalMovesFromItems(input.items, 1)[0] ?? null;
  const prediction = predictionMovesFromLinks(input.links, 1).find((row) => row.urgent) ?? null;
  const physicalScore = physical ? Math.max(0, physical.multiple - 1) * 100 : 0;
  const predictionScore = prediction ? Math.abs(prediction.change24h * 100) : 0;

  if (physical && physicalScore >= predictionScore) {
    const it = input.items.find((item) => item.id === physical.id);
    const focus = it && Number.isFinite(it.lat) && Number.isFinite(it.lng) ? { lat: it.lat, lng: it.lng } : null;
    return {
      kind: "physical",
      kindLabel: en ? "Physical anomaly" : "물리 이상치",
      label: `${en ? "Physical anomaly" : "물리 이상치"} ${formatBaselineMultiple(physical.multiple)} · ${physical.title}`,
      detail: en ? "vs peacetime baseline" : "평시 대비 배수",
      ageLabel: signalAgeLabel(it?.at ?? null, input.now, en),
      focus,
      itemId: physical.id,
    };
  }
  if (prediction) {
    return {
      kind: "prediction",
      kindLabel: en ? "Prediction market move" : "예측시장 급등락",
      label: `${en ? "Polymarket" : "폴리마켓"} ${formatPredictionMove(prediction.change24h)} · ${prediction.question}`,
      detail: `${Math.round(prediction.probability * 100)}% · 24h`,
      ageLabel: null,
      focus: null,
      itemId: prediction.id,
    };
  }
  if (input.triggerCount && input.triggerCount > 0) {
    return {
      kind: "trigger",
      kindLabel: en ? "Trader trigger" : "트레이더 트리거",
      label: en
        ? `${input.triggerCount} active trader trigger${input.triggerCount > 1 ? "s" : ""}${input.triggerLabel ? ` · ${input.triggerLabel}` : ""}`
        : `활성 트레이더 트리거 ${input.triggerCount}건${input.triggerLabel ? ` · ${input.triggerLabel}` : ""}`,
      detail: en ? "pre-positioning signal" : "사전준비 신호",
      ageLabel: null,
      focus: null,
      itemId: null,
    };
  }
  return null;
}

export type HeroSignalFocus = { lat: number; lng: number };

export type FirstSignalHeroModel = {
  signal: LeadLagSignal;
  /** 신호가 가리키는 지도 좌표 — 주체 핵심어에 좌표가 있을 때만 */
  focus: HeroSignalFocus | null;
  /** 신호 종류 이름 — 「해협 통항」 등 */
  kindLabel: string;
  /** 신호 기준 시각까지 얼마나 지났는가 — at이 없으면 null */
  ageLabel: string | null;
  /** 원문 그대로의 짧은 표기 — 「호르무즈 통항 −23.5%」 */
  label: string;
  /** 출처 — 「IMF PortWatch」 */
  source: string;
  /** 출처·기준일까지 적은 사실 한 줄 */
  detail: string;
  /** 사실 문장 */
  statement: string;
  url: string | null;
};

/** 히어로 위 작은 이름표 */
export const FIRST_SIGNAL_KICKER: Record<LeadLagLang, string> = {
  ko: "핵심 선행 신호",
  en: "Lead signal",
};

/** 실제로 수집된 신호가 없을 때 — 과장 없이 감시 중이라고만 적는다 */
export const FIRST_SIGNAL_EMPTY: Record<LeadLagLang, string> = {
  ko: "현재 최신 급변 신호 감시 중",
  en: "Watching for the latest lead signal",
};

/** 빈 상태 아래 한 줄 — 무엇이 잡히면 여기 서는지 */
export const FIRST_SIGNAL_EMPTY_NOTE: Record<LeadLagLang, string> = {
  ko: "수집한 선행 피드에서 새 신호가 기준을 넘으면 여기에 먼저 띄웁니다.",
  en: "When a collected lead feed crosses its threshold, it appears here first.",
};

const KIND_LABEL: Record<LeadLagSignalKind, Record<LeadLagLang, string>> = {
  chokepoint: { ko: "해협 통항", en: "Strait transit" },
  energy: { ko: "에너지", en: "Energy" },
  power: { ko: "전력", en: "Power" },
  dispatch: { ko: "공식 원문", en: "Official record" },
  frontline: { ko: "속보", en: "Flash" },
  macro: { ko: "매크로", en: "Macro" },
  treasury: { ko: "국채 입찰", en: "Treasury auction" },
};

export function signalKindLabel(signal: Pick<LeadLagSignal, "kind" | "badge">, lang: LeadLagLang): string {
  const base = KIND_LABEL[signal.kind]?.[lang] ?? signal.kind;
  if (signal.kind === "dispatch" && signal.badge) return `${base} · ${signal.badge}`;
  return base;
}

/** at(epoch ms)에서 now까지 지난 시간 — at이 없거나 숫자가 아니면 null */
export function signalAgeLabel(at: number | null | undefined, now: number, en: boolean): string | null {
  if (typeof at !== "number" || !Number.isFinite(at) || !Number.isFinite(now)) return null;
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return en ? "just now" : "방금";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  const days = Math.round(hours / 24);
  return en ? `${days}d ago` : `${days}일 전`;
}

/**
 * 신호의 지도 좌표 — 없으면 null.
 * 전력·EU 가스처럼 시설이 분명한 신호는 도시·국가 중심(주체 핵심어) 대신
 * 실제 시설 좌표(`facilityFocusForSignalId`)를 먼저 쓴다.
 */
export function focusForSignal(signal: LeadLagSignal): HeroSignalFocus | null {
  const facility = facilityFocusForSignalId(signal.id);
  if (facility) return { lat: facility.lat, lng: facility.lng };
  const primary = primarySubjectOf(signal);
  if (primary) {
    const focus = subjectById(primary)?.focus;
    if (focus) return { lat: focus.lat, lng: focus.lng };
  }
  for (const id of [...signal.subjects, ...signal.tags]) {
    const focus = subjectById(id)?.focus;
    if (focus) return { lat: focus.lat, lng: focus.lng };
  }
  return null;
}

/**
 * 히어로 점수 — 실시간 실물 신호(해협·에너지·전력·매크로·국채·속보)를 먼저, 공식 보도자료(dispatch)는
 * 신선할 때만 위로. 2일 전 UN 보도자료가 오늘 물리 이상치·시장 급등 신호를 덮지 않게 한다(2026-12-21).
 */
function heroScore(sig: LeadLagSignal, now: number): number {
  const ageH = typeof sig.at === "number" && Number.isFinite(sig.at) ? Math.max(0, (now - sig.at) / 3_600_000) : 48;
  if (sig.kind === "dispatch") {
    return sig.weight * (ageH <= 18 ? 0.75 : ageH <= 36 ? 0.4 : 0.2);
  }
  const fresh = ageH <= 6 ? 1 : ageH <= 24 ? 0.9 : ageH <= 72 ? 0.65 : 0.45;
  const mult = sig.kind === "frontline" ? 1.15 : sig.kind === "chokepoint" || sig.kind === "energy" || sig.kind === "power" ? 1.1 : 1;
  return sig.weight * mult * fresh;
}

/**
 * 신호 목록에서 히어로 1건을 고른다.
 * 실시간 실물 신호 우선, 같으면 더 최근 것.
 */
export function pickFirstSignalHero(
  signals: readonly LeadLagSignal[],
  args: { now: number; lang: LeadLagLang },
): FirstSignalHeroModel | null {
  if (!Array.isArray(signals) || signals.length === 0) return null;
  const top = [...signals].sort(
    (a, b) => heroScore(b, args.now) - heroScore(a, args.now) || (b.at ?? 0) - (a.at ?? 0),
  )[0];
  if (!top) return null;
  const en = args.lang === "en";
  return {
    signal: top,
    focus: focusForSignal(top),
    kindLabel: signalKindLabel(top, args.lang),
    ageLabel: signalAgeLabel(top.at, args.now, en),
    label: top.label,
    source: top.source,
    detail: top.detail,
    statement: top.statement,
    url: top.url ?? null,
  };
}
