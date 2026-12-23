/**
 * 예측시장 입구 깜빡임 — «시장과 관련된 Flash»가 뜬 순간 왼쪽 독 「예측시장」·상단 칩·모바일 「증시」 탭이
 * 잠깐 깜빡인다(2026-12-22, 필성 지시 "시장관련된건 예측시장이 깜빡깜빡").
 *
 * 무엇을 시장 관련 Flash로 보나
 *  - 폴리마켓 급등·급락(`surge`·`drop`) · 실물 자산 급변(`market_surge`) · 증시 장 시작·마감(`market_session`)
 *  - 배너에 예측 마켓 시세(`market`)·자산 급변(`marketSurge`)·장 세션(`marketSession`)·매크로 일정(`macro`)이 붙은 Flash
 *  - 긴급공시·무기수출(`filing`)·국책·인프라 투자(`capex`)처럼 시장이 바로 읽는 Flash
 *  - 선행 시장신호의 후속 교차확인(`retroactive` 중 signal.kind === "market" 또는 marketId가 있는 것)
 *  일반 지정학 속보·타격·선박·훈련·조건 경보·물리 신호는 아니다 — 소음이 되면 깜빡임의 뜻이 사라진다.
 *
 * 규칙
 *  - 첫 스냅샷은 기준선이다. 마운트 전에 이미 서 있던 Flash는 «본 것»으로만 남기고 울리지 않는다(첫 로드 무반응).
 *  - 같은 Flash id(테두리와 배너에 동시에 올라도)는 한 번만 본다.
 *  - 이미 깜빡이는 동안 새 시장 Flash가 와도 처음부터 다시 돌리지 않는다 — 같은 주의를 두 번 들지 않는다.
 *  - 예측시장 창을 열면(또는 깜빡임 시간이 다 하면) 지운다.
 *
 * 모션
 *  - 깜빡임은 opacity만 쓴다(box-shadow·filter·blur 금지 — 렌더링 최적화 PR #1089~#1093의 결).
 *  - 한 주기 0.8초 × 3번 = 2.4초 — 초당 3회를 넘지 않는다(WCAG 2.3.1 / WHO 광과민 기준).
 *  - 모션 줄이기(prefers-reduced-motion)·저사양(ultra-lite)이면 애니메이션 대신 정지 점(`static`)만 남긴다.
 */

import type { FlashAlert } from "@/lib/flashAlert";

/** 한 번의 깜빡임 주기(ms) */
export const PM_PULSE_CYCLE_MS = 800;
/** 깜빡이는 횟수 — 0.8초 × 3 = 2.4초 */
export const PM_PULSE_COUNT = 3;
/** 깜빡임이 이어지는 시간(ms) */
export const PM_PULSE_MS = PM_PULSE_CYCLE_MS * PM_PULSE_COUNT;
/** 모션 줄이기·저사양에서 깜빡임 대신 정지 점을 남기는 시간(ms) */
export const PM_STATIC_HOLD_MS = 6_000;
/** 이미 본 Flash id를 기억하는 상한 — 무한정 자라지 않게 */
export const PM_PULSE_SEEN_MAX = 200;

/** 입구에 그릴 표시 — 없음 · 깜빡임 · 정지 점 */
export type PredictionMarketPulseMode = "none" | "pulse" | "static";

/** 시장과 관련된 Flash인가 — 이 값이 true일 때만 예측시장 입구가 반응한다 */
export function isMarketRelatedFlash(alert: FlashAlert): boolean {
  if (
    alert.kind === "surge" ||
    alert.kind === "drop" ||
    alert.kind === "market_surge" ||
    alert.kind === "market_session"
  ) {
    return true;
  }
  if (alert.market != null || alert.marketSurge != null || alert.marketSession != null || alert.macro != null) {
    return true;
  }
  if (alert.category === "filing" || alert.category === "capex") return true;
  const retro = alert.retroactive;
  if (retro != null && (retro.signal.kind === "market" || retro.marketId != null)) return true;
  return false;
}

export type PredictionMarketPulseState = {
  /** 첫 스냅샷을 찍었는가 — 첫 스냅샷은 기준선일 뿐 울리지 않는다 */
  hydrated: boolean;
  /** 이미 본 Flash id (최근 PM_PULSE_SEEN_MAX개) */
  seen: string[];
  /** 지금 깜빡임을 일으킨 Flash id. 없으면 null */
  alertId: string | null;
  /** 깜빡임이 시작된 횟수 — 테스트·디버그가 «새로 울렸는가»를 본다 */
  pulseSeq: number;
};

export const EMPTY_PREDICTION_MARKET_PULSE: PredictionMarketPulseState = {
  hydrated: false,
  seen: [],
  alertId: null,
  pulseSeq: 0,
};

function cleanAlerts(alerts: readonly (FlashAlert | null | undefined)[]): FlashAlert[] {
  return alerts.filter(
    (alert): alert is FlashAlert => alert != null && typeof alert.id === "string" && alert.id.length > 0,
  );
}

/**
 * 새 Flash 스냅샷(테두리·배너)을 받아 상태를 진행한다.
 *
 * - 첫 스냅샷: 지금 서 있는 Flash id를 «본 것»으로만 남기고 pulse는 null.
 * - 그 뒤 새 id: 시장 관련 Flash면 pulse로 돌려주고 alertId·pulseSeq를 올린다.
 *   시장과 무관한 Flash는 seen에만 남긴다.
 * - 이미 깜빡이는 중(alertId != null)이면 새 Flash는 seen에만 남기고 pulse는 null — 깜빡임을 이어 간다.
 */
export function advancePredictionMarketPulse(
  prev: PredictionMarketPulseState,
  alerts: readonly (FlashAlert | null | undefined)[],
): { state: PredictionMarketPulseState; pulse: FlashAlert | null } {
  const present = cleanAlerts(alerts);
  if (!prev.hydrated) {
    const initialSeen = [...new Set(present.map((alert) => alert.id))].slice(-PM_PULSE_SEEN_MAX);
    return {
      state: { hydrated: true, seen: initialSeen, alertId: null, pulseSeq: prev.pulseSeq },
      pulse: null,
    };
  }
  if (present.length === 0) return { state: prev, pulse: null };

  const seen = new Set(prev.seen);
  let marketAlert: FlashAlert | null = null;
  let changed = false;
  for (const alert of present) {
    if (seen.has(alert.id)) continue;
    seen.add(alert.id);
    changed = true;
    if (isMarketRelatedFlash(alert)) marketAlert = alert;
  }
  if (!changed) return { state: prev, pulse: null };

  const nextSeen = [...seen].slice(-PM_PULSE_SEEN_MAX);
  if (marketAlert == null) {
    return { state: { ...prev, seen: nextSeen }, pulse: null };
  }
  if (prev.alertId != null) {
    // 이미 깜빡이는 중 — 처음부터 다시 돌리지 않고 기존 깜빡임을 이어 간다
    return { state: { ...prev, seen: nextSeen }, pulse: null };
  }
  return {
    state: { hydrated: true, seen: nextSeen, alertId: marketAlert.id, pulseSeq: prev.pulseSeq + 1 },
    pulse: marketAlert,
  };
}

/** 예측시장 창을 열었거나 확인했을 때 — 깜빡임을 지운다(seen은 그대로 둔다) */
export function acknowledgePredictionMarketPulse(
  prev: PredictionMarketPulseState,
): PredictionMarketPulseState {
  if (prev.alertId == null) return prev;
  return { ...prev, alertId: null };
}

/** 깜빡임 시간이 다 했을 때 — 그 Flash가 아직 깜빡이는 중이면 지운다 */
export function clearPredictionMarketPulse(
  prev: PredictionMarketPulseState,
  alertId?: string | null,
): PredictionMarketPulseState {
  if (prev.alertId == null) return prev;
  if (alertId != null && prev.alertId !== alertId) return prev;
  return { ...prev, alertId: null };
}

/** 무엇을 그릴까 — 모션 줄이기·저사양이면 애니메이션 없이 정지 점 */
export function predictionMarketPulseMode(input: {
  active: boolean;
  reducedMotion: boolean;
  ultraLite: boolean;
}): PredictionMarketPulseMode {
  if (!input.active) return "none";
  if (input.reducedMotion || input.ultraLite) return "static";
  return "pulse";
}

/** 그 표시를 몇 ms 동안 둘까 */
export function predictionMarketPulseHoldMs(mode: PredictionMarketPulseMode): number {
  if (mode === "pulse") return PM_PULSE_MS;
  if (mode === "static") return PM_STATIC_HOLD_MS;
  return 0;
}

/** 입구 요소에 붙는 클래스 — globals.css의 .pm-flash-pulse / .pm-flash-pulse-static */
export function predictionMarketPulseClass(mode: PredictionMarketPulseMode): string {
  if (mode === "pulse") return "pm-flash-pulse";
  if (mode === "static") return "pm-flash-pulse-static";
  return "";
}
