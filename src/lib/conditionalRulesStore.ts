/**
 * 교차 조건 경보 규칙의 화면 쪽 저장소 — 감시자와 패널이 같은 목록을 본다.
 *
 * localStorage(`vg_conditional_rules_v1`)가 원본이고, 이 모듈은 그 사본 하나를 들고
 * 구독자에게 같은 배열 참조를 돌려준다(매번 새 배열이면 패널이 계속 다시 그려진다).
 * 저장이 막힌 브라우저에서도 이번 방문 동안은 목록이 살아 있게 메모리에 남긴다.
 */

import {
  applyConditionalTrigger,
  canAddConditionalRule,
  loadConditionalRules,
  saveConditionalRules,
  type ConditionalRule,
} from "@/lib/conditionalAlertRules";

type State = {
  rules: ConditionalRule[];
  /** 저장된 JSON에서 읽지 못해 버린 규칙 수 */
  dropped: number;
  hydrated: boolean;
};

const EMPTY: readonly ConditionalRule[] = Object.freeze([]);

let state: State = { rules: [], dropped: 0, hydrated: false };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function persist(): void {
  saveConditionalRules(state.rules);
}

function hydrate(): void {
  if (state.hydrated) return;
  const loaded = loadConditionalRules();
  state = { rules: loaded.rules, dropped: loaded.dropped, hydrated: true };
}

/** 화면(클라이언트)에서만 부른다 — SSR 스냅샷은 빈 배열이다 */
export function getConditionalRulesSnapshot(): readonly ConditionalRule[] {
  hydrate();
  return state.rules.length === 0 ? EMPTY : state.rules;
}

export function getConditionalRulesServerSnapshot(): readonly ConditionalRule[] {
  return EMPTY;
}

export function subscribeConditionalRules(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 저장된 JSON에서 버린 규칙 수 — 0이면 화면에 적지 않는다 */
export function getConditionalRulesDropped(): number {
  hydrate();
  return state.dropped;
}

export type AddRuleResult = { ok: true; rule: ConditionalRule } | { ok: false; reason: "limit" };

export function addConditionalRule(rule: ConditionalRule, proPreview: boolean): AddRuleResult {
  hydrate();
  if (!canAddConditionalRule(state.rules.length, proPreview)) return { ok: false, reason: "limit" };
  state = { ...state, rules: [...state.rules, rule] };
  persist();
  emit();
  return { ok: true, rule };
}

export function removeConditionalRule(id: string): void {
  hydrate();
  const next = state.rules.filter((rule) => rule.id !== id);
  if (next.length === state.rules.length) return;
  state = { ...state, rules: next };
  persist();
  emit();
}

export function setConditionalRuleEnabled(id: string, enabled: boolean): void {
  hydrate();
  let changed = false;
  const next = state.rules.map((rule) => {
    if (rule.id !== id || rule.enabled === enabled) return rule;
    changed = true;
    // 다시 켜면 «발동됨» 표시를 지운다 — 새로 감시를 시작하는 것이다
    return { ...rule, enabled, lastTriggeredAt: enabled ? null : rule.lastTriggeredAt };
  });
  if (!changed) return;
  state = { ...state, rules: next };
  persist();
  emit();
}

/** 발동 기록 — 쉬는 시간·한 번 발동 규칙은 여기서 멈춘다 */
export function markConditionalRuleTriggered(id: string, now: number = Date.now()): ConditionalRule | null {
  hydrate();
  let updated: ConditionalRule | null = null;
  const next = state.rules.map((rule) => {
    if (rule.id !== id) return rule;
    updated = applyConditionalTrigger(rule, now);
    return updated;
  });
  if (!updated) return null;
  state = { ...state, rules: next };
  persist();
  emit();
  return updated;
}

/** 테스트 전용 — 모듈 상태를 처음으로 */
export function resetConditionalRulesStoreForTests(): void {
  state = { rules: [], dropped: 0, hydrated: false };
  listeners.clear();
}
